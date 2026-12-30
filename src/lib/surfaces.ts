import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Color,
  DataTexture,
  EquirectangularReflectionMapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  UnsignedByteType,
  WebGLRenderer,
} from 'three';
import type { Texture, WebGLRenderTarget } from 'three';

export type SurfaceKind =
  | 'grass'
  | 'soil'
  | 'rock'
  | 'bark'
  | 'leaves'
  | 'planks'
  | 'stone'
  | 'iron'
  | 'steel'
  | 'brass'
  | 'ceramic'
  | 'moss'
  | 'wetrock'
  | 'circuit';

interface SurfaceOptions {
  color?: string;
  repeat?: [number, number];
  roughness?: number;
  metalness?: number;
  normal?: number;
}

interface Recipe {
  seed: number;
  roughness: number;
  metalness: number;
  normal: number;
}

interface Maps {
  color: DataTexture;
  normal: DataTexture;
  orm: DataTexture;
}

const recipes: Record<SurfaceKind, Recipe> = {
  grass:   { seed: 1103, roughness: 0.96, metalness: 0,    normal: 0.72 },
  soil:    { seed: 2047, roughness: 0.98, metalness: 0,    normal: 0.88 },
  rock:    { seed: 3137, roughness: 0.94, metalness: 0,    normal: 0.95 },
  bark:    { seed: 4271, roughness: 0.97, metalness: 0,    normal: 0.95 },
  leaves:  { seed: 5197, roughness: 0.82, metalness: 0,    normal: 0.48 },
  planks:  { seed: 6211, roughness: 0.91, metalness: 0,    normal: 0.72 },
  stone:   { seed: 7349, roughness: 0.88, metalness: 0,    normal: 0.65 },
  iron:    { seed: 8363, roughness: 0.92, metalness: 0.92, normal: 0.72 },
  steel:   { seed: 9413, roughness: 0.59, metalness: 0.98, normal: 0.28 },
  brass:   { seed: 1049, roughness: 0.69, metalness: 0.97, normal: 0.38 },
  ceramic: { seed: 1151, roughness: 0.48, metalness: 0,    normal: 0.18 },
  moss:    { seed: 1261, roughness: 0.99, metalness: 0,    normal: 0.87 },
  wetrock: { seed: 1367, roughness: 0.67, metalness: 0,    normal: 0.85 },
  circuit: { seed: 1483, roughness: 0.78, metalness: 1,    normal: 0.62 },
};

const TAU = Math.PI * 2;

function clamp(x: number, low = 0, high = 1): number {
  return Math.max(low, Math.min(high, x));
}

function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function byte(x: number): number {
  return Math.round(clamp(x, 0, 255));
}

function randomSource(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Periodic value noise. Integer lattice dimensions ensure the field
 * continues across both texture boundaries, including its derivatives.
 */
function noiseField(
  size: number,
  cellsX: number,
  cellsY: number,
  random: () => number,
): Float32Array {
  const lattice = new Float32Array(cellsX * cellsY);
  const out = new Float32Array(size * size);

  for (let i = 0; i < lattice.length; i++) {
    lattice[i] = random();
  }

  for (let y = 0; y < size; y++) {
    const fy = (y * cellsY) / size;
    const iy = Math.floor(fy);
    const a = (iy % cellsY) * cellsX;
    const b = ((iy + 1) % cellsY) * cellsX;
    const ty = fy - iy;
    const v = ty * ty * (3 - 2 * ty);

    for (let x = 0; x < size; x++) {
      const fx = (x * cellsX) / size;
      const ix = Math.floor(fx);
      const j = (ix + 1) % cellsX;
      const tx = fx - ix;
      const u = tx * tx * (3 - 2 * tx);

      const p = lattice[a + ix]!;
      const q = lattice[b + ix]!;
      const top = p + (lattice[a + j]! - p) * u;
      const bottom = q + (lattice[b + j]! - q) * u;

      out[y * size + x] = top + (bottom - top) * v;
    }
  }

  return out;
}

function makeTexture(
  pixels: Uint8Array,
  size: number,
  color = false,
): DataTexture {
  const texture = new DataTexture(
    pixels,
    size,
    size,
    RGBAFormat,
    UnsignedByteType,
  );

  texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 2;
  texture.flipY = false;
  texture.needsUpdate = true;

  return texture;
}

/**
 * DataTexture rows increase in the positive UV-V direction.
 * Both derivatives therefore use the negative height gradient.
 */
function sobelNormals(
  height: Float32Array,
  size: number,
  strength: number,
): Uint8Array {
  const pixels = new Uint8Array(size * size * 4);
  const mask = size - 1;

  for (let y = 0; y < size; y++) {
    const ym = ((y - 1) & mask) * size;
    const yc = y * size;
    const yp = ((y + 1) & mask) * size;

    for (let x = 0; x < size; x++) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;

      const tl = height[ym + xm]!;
      const tc = height[ym + x]!;
      const tr = height[ym + xp]!;
      const ml = height[yc + xm]!;
      const mr = height[yc + xp]!;
      const bl = height[yp + xm]!;
      const bc = height[yp + x]!;
      const br = height[yp + xp]!;

      const dx = tr + 2 * mr + br - tl - 2 * ml - bl;
      const dy = bl + 2 * bc + br - tl - 2 * tc - tr;

      const nx = -dx * strength * 0.125;
      const ny = -dy * strength * 0.125;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);

      const o = (yc + x) * 4;
      pixels[o] = byte(127.5 + nx * inv * 127.5);
      pixels[o + 1] = byte(127.5 + ny * inv * 127.5);
      pixels[o + 2] = byte(127.5 + inv * 127.5);
      pixels[o + 3] = 255;
    }
  }

  return pixels;
}

function generateMaps(kind: SurfaceKind): Maps {
  const size =
    kind === 'grass' ||
    kind === 'planks' ||
    kind === 'circuit' ||
    kind === 'rock'
      ? 256
      : 128;

  const count = size * size;
  const mask = size - 1;
  const random = randomSource(recipes[kind].seed);

  const broad = noiseField(size, 4, 4, random);
  const medium = noiseField(size, 11, 11, random);
  const fine = noiseField(size, 29, 29, random);
  const grit = noiseField(size, 61, 61, random);

  const directional =
    kind === 'bark'
      ? noiseField(size, 37, 5, random)
      : kind === 'planks'
        ? noiseField(size, 5, 73, random)
        : kind === 'steel'
          ? noiseField(size, 3, 112, random)
          : kind === 'rock' || kind === 'wetrock'
            ? noiseField(size, 6, 32, random)
            : undefined;

  const albedo = new Uint8Array(count * 4);
  const orm = new Uint8Array(count * 4);
  const height = new Float32Array(count);

  function write(
    i: number,
    r: number,
    g: number,
    b: number,
    h: number,
    rough: number,
    metal = 1,
    ao = 1,
  ): void {
    const o = i * 4;

    albedo[o] = byte(r);
    albedo[o + 1] = byte(g);
    albedo[o + 2] = byte(b);
    albedo[o + 3] = 255;

    height[i] = h;

    // Standard glTF-style packed occlusion, roughness and metalness.
    orm[o] = byte(ao * 255);
    orm[o + 1] = byte(rough * 255);
    orm[o + 2] = byte(metal * 255);
    orm[o + 3] = 255;
  }

  function paint(
    x: number,
    y: number,
    r: number,
    g: number,
    b: number,
    h: number,
    rough: number,
    metal: number,
    amount: number,
    ao = 1,
  ): void {
    const i = ((Math.round(y) & mask) * size) + (Math.round(x) & mask);
    const o = i * 4;
    const a = clamp(amount);
    const k = 1 - a;

    write(
      i,
      albedo[o]! * k + r * a,
      albedo[o + 1]! * k + g * a,
      albedo[o + 2]! * k + b * a,
      height[i]! * k + h * a,
      (orm[o + 1]! / 255) * k + rough * a,
      (orm[o + 2]! / 255) * k + metal * a,
      (orm[o]! / 255) * k + ao * a,
    );
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;

      const a = broad[i]!;
      const b = medium[i]!;
      const c = fine[i]!;
      const d = grit[i]!;
      const e = random();
      const f = directional?.[i] ?? 0.5;

      const variation =
        (a - 0.5) * 0.49 +
        (b - 0.5) * 0.27 +
        (c - 0.5) * 0.15 +
        (d - 0.5) * 0.09;

      switch (kind) {
        case 'grass': {
          const dry = smooth(0.47, 0.83, a * 0.63 + b * 0.37);
          const light = 203 + variation * 85 + (e - 0.5) * 14;

          write(
            i,
            light * 0.87 + dry * 23,
            light * 1.04 - dry * 9,
            light * 0.70 - dry * 13,
            0.32 + variation * 0.33 + d * 0.09 + e * 0.045,
            0.86 + c * 0.13,
            1,
            0.89 + c * 0.11,
          );
          break;
        }

        case 'soil': {
          const pebble = smooth(0.73, 0.94, c * 0.62 + d * 0.38);
          const pore = smooth(0.79, 0.99, e) * (1 - c);
          const light = 184 + variation * 96 + e * 18 + pebble * 27 - pore * 37;

          write(
            i,
            light * 1.07,
            light * 0.87,
            light * 0.67,
            0.35 + variation * 0.52 + d * 0.10 + pebble * 0.17 - pore * 0.14,
            0.88 + d * 0.12,
            1,
            0.81 + c * 0.17 - pore * 0.16,
          );
          break;
        }

        case 'rock':
        case 'wetrock': {
          const wet = kind === 'wetrock';
          const warp = a * 0.13 + b * 0.044 + c * 0.012;
          const layer = Math.sin(TAU * (v * 9 + warp * 3));
          const strata = Math.pow(Math.abs(layer), 0.42);
          const fracture = Math.abs(
            b * 0.68 + a * 0.22 + c * 0.10 - 0.49,
          );
          const crack =
            (1 - smooth(0.006, 0.034, fracture)) *
            smooth(0.24, 0.62, a + d * 0.15);
          const seam = (1 - strata) * (0.32 + f * 0.68);
          const mineral = smooth(0.68, 0.93, c * 0.7 + d * 0.3);
          const moisture = wet ? smooth(0.28, 0.73, a * 0.7 + b * 0.3) : 0;

          const light =
            196 + variation * 92 + (f - 0.5) * 24 +
            mineral * 21 - crack * 64 - seam * 23 - moisture * 26;

          write(
            i,
            light * (0.99 + a * 0.035),
            light * (0.99 + b * 0.022),
            light * (0.98 + c * 0.042),
            0.43 + variation * 0.63 + f * 0.09 +
              d * 0.045 - crack * 0.25 - seam * 0.12,
            wet
              ? 0.76 - moisture * 0.48 + d * 0.09
              : 0.79 + c * 0.19,
            1,
            0.89 + c * 0.10 - crack * 0.36 - seam * 0.15,
          );
          break;
        }

        case 'bark': {
          const phase = u * 15 + a * 0.88 + b * 0.27 + c * 0.075;
          const ridge = Math.abs(Math.sin(TAU * phase));
          const split = (1 - smooth(0.025, 0.24, ridge)) * (0.4 + b * 0.6);
          const flakes = smooth(0.48, 0.78, f);
          const light =
            182 + variation * 62 + (f - 0.5) * 49 +
            flakes * 18 - split * 63 + (e - 0.5) * 12;

          write(
            i,
            light * 1.08,
            light * 0.89,
            light * 0.73,
            0.34 + f * 0.25 + variation * 0.32 +
              flakes * 0.055 - split * 0.25 + d * 0.035,
            0.84 + c * 0.16,
            1,
            0.86 + c * 0.13 - split * 0.32,
          );
          break;
        }

        case 'leaves': {
          const veinX = Math.abs(u - 0.5);
          const spine = 1 - smooth(0.003, 0.017, veinX);
          const branch = Math.abs(
            Math.sin(TAU * (v * 7 - veinX * 2.8 + a * 0.11)),
          );
          const vein = (1 - smooth(0.015, 0.14, branch)) *
            (1 - smooth(0.2, 0.5, veinX));

          const light = 207 + variation * 66 + spine * 19 + vein * 13;

          write(
            i,
            light * 0.88,
            light * 1.05,
            light * 0.74,
            0.38 + variation * 0.22 + spine * 0.09 + vein * 0.05 + d * 0.017,
            0.73 + c * 0.20,
            1,
            0.96 + d * 0.04,
          );
          break;
        }

        case 'planks': {
          const board = v * 4;
          const boardIndex = Math.floor(board);
          const local = board - boardIndex;
          const edge = Math.min(local, 1 - local);
          const gap = 1 - smooth(0.009, 0.031, edge);
          const bevel = 1 - smooth(0.012, 0.079, edge);

          const knotX = 0.17 + boardIndex * 0.217;
          const dx = u - knotX - Math.round(u - knotX);
          const dy = (local - 0.47) * 0.28;
          const radius = Math.sqrt(dx * dx * 0.42 + dy * dy);
          const knot = 1 - smooth(0.012, 0.069, radius);

          const grain = Math.sin(
            TAU * (v * 49 + a * 1.22 + b * 0.24 + knot * 1.45),
          );
          const rings = Math.sin(radius * 510) * knot;
          const fiber = (f - 0.5) * 35 + grain * 5;
          const boardLight = Math.sin(boardIndex * 17.37) * 8;
          const light =
            198 + boardLight + variation * 51 + fiber +
            rings * 17 - knot * 29 - gap * 96 - bevel * 9;

          write(
            i,
            light * 1.09,
            light * 0.94,
            light * 0.76,
            0.48 + grain * 0.022 + f * 0.12 +
              variation * 0.16 - gap * 0.32 - bevel * 0.09 +
              rings * 0.035,
            0.78 + c * 0.17 + gap * 0.05,
            1,
            0.95 - gap * 0.53 - bevel * 0.10,
          );
          break;
        }

        case 'stone': {
          const fleck = smooth(0.7, 0.92, d * 0.68 + e * 0.32);
          const pore = smooth(0.84, 0.98, e) * (1 - c);
          const vein =
            (1 - smooth(0.004, 0.025, Math.abs(a + b * 0.2 - 0.63))) * 0.7;

          const light =
            214 + variation * 54 + (e - 0.5) * 12 +
            fleck * 18 - pore * 35 - vein * 14;

          write(
            i,
            light * 1.015,
            light,
            light * 0.974,
            0.43 + variation * 0.24 + d * 0.04 +
              fleck * 0.046 - pore * 0.13 - vein * 0.035,
            0.80 + c * 0.17,
            1,
            0.95 - pore * 0.27,
          );
          break;
        }

        case 'iron': {
          const rust = smooth(
            0.49,
            0.69,
            a * 0.50 + b * 0.27 + c * 0.16 + e * 0.07,
          );
          const pit = smooth(0.75, 0.95, d * 0.53 + e * 0.47);
          const light = 180 + variation * 61 + (e - 0.5) * 18 - pit * 58;

          write(
            i,
            light * (1 - rust) + (157 + c * 43) * rust,
            light * (1 - rust) + (80 + c * 39) * rust,
            light * (1 - rust) + (42 + c * 24) * rust,
            0.46 + variation * 0.19 + e * 0.04 +
              rust * (c - 0.45) * 0.17 - pit * 0.22,
            0.53 + rust * 0.39 + d * 0.08,
            0.98 - rust * 0.91,
            0.97 - pit * 0.38 - rust * 0.10,
          );
          break;
        }

        case 'steel': {
          const brush = (f - 0.5) * 34 + (e - 0.5) * 9;
          const light = 220 + variation * 19 + brush;

          write(
            i,
            light * 0.97,
            light * 0.99,
            light * 1.02,
            0.49 + (f - 0.5) * 0.105 + e * 0.017,
            0.49 + f * 0.30 + c * 0.10,
            1,
            0.99,
          );
          break;
        }

        case 'brass': {
          const tarnish = smooth(0.48, 0.78, a * 0.6 + b * 0.4);
          const patina = smooth(0.66, 0.85, b * 0.7 + c * 0.3);
          const light = 232 + variation * 34 + (e - 0.5) * 11 - tarnish * 37;

          write(
            i,
            light - patina * 67,
            light * 0.82 + patina * 11,
            light * 0.52 + patina * 22,
            0.47 + variation * 0.09 + d * 0.028 - tarnish * 0.024,
            0.48 + tarnish * 0.30 + d * 0.10,
            1 - patina * 0.72,
            0.99 - tarnish * 0.09,
          );
          break;
        }

        case 'ceramic': {
          const pinhole = smooth(0.965, 0.998, e) * smooth(0.54, 0.8, b);
          const light = 238 + variation * 21 + (d - 0.5) * 5 - pinhole * 42;

          write(
            i,
            light * 1.012,
            light,
            light * 0.982,
            0.49 + variation * 0.05 + d * 0.011 - pinhole * 0.11,
            0.54 + a * 0.17 + c * 0.09 + pinhole * 0.18,
            1,
            1 - pinhole * 0.24,
          );
          break;
        }

        case 'moss': {
          const cushion = smooth(0.24, 0.75, b * 0.58 + c * 0.42);
          const tip = smooth(0.54, 0.95, d * 0.69 + e * 0.31);
          const light =
            175 + variation * 77 + cushion * 22 + tip * 26 + e * 9;

          write(
            i,
            light * 0.83,
            light * 1.03,
            light * 0.62,
            0.24 + cushion * 0.22 + variation * 0.32 +
              tip * 0.12 + e * 0.04,
            0.90 + c * 0.10,
            1,
            0.78 + cushion * 0.19,
          );
          break;
        }

        case 'circuit': {
          const light = 1 + variation * 0.15 + (e - 0.5) * 0.035;

          write(
            i,
            55 * light,
            113 * light,
            86 * light,
            0.33 + variation * 0.035 + e * 0.008,
            0.59 + c * 0.13,
            0.035,
            0.98,
          );
          break;
        }
      }
    }
  }

  if (kind === 'grass' || kind === 'moss') {
    const blades = kind === 'grass' ? 3100 : 850;

    for (let k = 0; k < blades; k++) {
      const x = random() * size;
      const y = random() * size;
      const index = Math.floor(y) * size + Math.floor(x);
      const patch = broad[index]!;

      const angle =
        patch * TAU * 0.63 + (random() - 0.5) * 2.6;
      const length =
        kind === 'grass' ? 2.5 + random() * 8.5 : 1 + random() * 3.5;

      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const bend = (random() - 0.5) * 2.1;
      const light = 167 + random() * 75;
      const dry = random() < 0.12;
      const base = height[index]!;
      const steps = Math.ceil(length * 1.35);

      for (let j = 0; j <= steps; j++) {
        const t = j / steps;
        const offset = bend * t * t;
        const px = x + dx * length * t - dy * offset;
        const py = y + dy * length * t + dx * offset;

        paint(
          px,
          py,
          light * (dry ? 1.01 : 0.83),
          light * (dry ? 0.92 : 1.05),
          light * (dry ? 0.60 : 0.68),
          base + 0.055 + t * 0.055,
          0.88,
          1,
          0.54 + 0.29 * Math.sin(t * Math.PI),
          0.96,
        );
      }
    }
  }

  if (kind === 'steel' || kind === 'brass' || kind === 'planks') {
    const scratches = kind === 'steel' ? 100 : 49;

    for (let k = 0; k < scratches; k++) {
      const x = random() * size;
      const y = random() * size;
      const length = 4 + random() * size * 0.32;
      const slope = (random() - 0.5) * (kind === 'steel' ? 0.035 : 0.15);

      for (let j = 0; j < length; j++) {
        const px = (Math.floor(x + j) & mask);
        const py = (Math.floor(y + j * slope) & mask);
        const i = py * size + px;
        const o = i * 4;
        const amount = 0.13 * Math.sin((j / length) * Math.PI);

        paint(
          px,
          py,
          albedo[o]! + 34,
          albedo[o + 1]! + 30,
          albedo[o + 2]! + 25,
          height[i]! - 0.09,
          0.78,
          1,
          amount,
          0.95,
        );
      }
    }
  }

  if (kind === 'circuit') {
    function trace(
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      exposed: boolean,
    ): void {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);

      for (let j = 0; j <= steps; j++) {
        const t = j / steps;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;

        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const radius = dx * dx + dy * dy;
            if (radius > 4) continue;

            const edge = radius > 1;

            paint(
              x + dx,
              y + dy,
              exposed ? 213 : 84,
              exposed ? 147 : 142,
              exposed ? 82 : 104,
              edge ? 0.375 : 0.435,
              exposed ? 0.43 : 0.62,
              exposed ? 0.96 : 0.06,
              edge ? 0.25 : 0.96,
            );
          }
        }
      }
    }

    function via(x: number, y: number): void {
      for (let dy = -6; dy <= 6; dy++) {
        for (let dx = -6; dx <= 6; dx++) {
          const r = Math.sqrt(dx * dx + dy * dy);
          if (r > 5.5) continue;

          if (r < 1.9) {
            paint(x + dx, y + dy, 31, 42, 35, 0.16, 0.93, 0.1, 1, 0.43);
          } else if (r < 4.3) {
            paint(x + dx, y + dy, 226, 170, 99, 0.49, 0.41, 0.97, 1);
          } else {
            paint(x + dx, y + dy, 43, 88, 65, 0.32, 0.76, 0.05, 0.8);
          }
        }
      }
    }

    for (let k = 0; k < 29; k++) {
      const x = Math.floor(random() * 16) * 16 + 8;
      const y = Math.floor(random() * 16) * 16 + 8;
      const direction = random() < 0.5 ? -1 : 1;
      const rise = random() < 0.5 ? -1 : 1;
      const run = (1 + Math.floor(random() * 4)) * 16;
      const turn = (1 + Math.floor(random() * 2)) * 8;
      const exposed = random() < 0.28;

      const x1 = x + direction * run;
      const x2 = x1 + direction * turn;
      const y2 = y + rise * turn;
      const y3 = y2 + rise * 24;

      trace(x, y, x1, y, exposed);
      trace(x1, y, x2, y2, exposed);
      trace(x2, y2, x2, y3, exposed);

      via(x, y);
      via(x2, y3);
    }

    // Small rectangular solder pads and their darker mask clearances.
    for (let k = 0; k < 5; k++) {
      const x = Math.floor(random() * 8) * 32;
      const y = Math.floor(random() * 8) * 32;

      for (let pin = 0; pin < 4; pin++) {
        for (let row = 0; row < 2; row++) {
          const cx = x + pin * 7;
          const cy = y + row * 17;

          for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              const edge = Math.abs(dx) === 2 || Math.abs(dy) === 4;

              paint(
                cx + dx,
                cy + dy,
                edge ? 68 : 211,
                edge ? 102 : 217,
                edge ? 77 : 202,
                edge ? 0.34 : 0.51,
                edge ? 0.72 : 0.43,
                edge ? 0.06 : 0.94,
                1,
              );
            }
          }
        }
      }
    }
  }

  const normalStrength =
    kind === 'grass' ? 5.5 :
    kind === 'rock' || kind === 'wetrock' ? 6.2 :
    kind === 'bark' ? 6.0 :
    kind === 'circuit' ? 5.0 :
    5.4;

  return {
    color: makeTexture(albedo, size, true),
    normal: makeTexture(sobelNormals(height, size, normalStrength), size),
    orm: makeTexture(orm, size),
  };
}

const mapCache = new Map<SurfaceKind, Maps>();
const repeatCache = new Map<string, Maps>();

function getMaps(kind: SurfaceKind, x: number, y: number): Maps {
  let maps = mapCache.get(kind);

  if (!maps) {
    maps = generateMaps(kind);
    mapCache.set(kind, maps);
  }

  if (x === 1 && y === 1) return maps;

  const key = `${kind}/${x}/${y}`;
  const existing = repeatCache.get(key);
  if (existing) return existing;

  // Texture clones share the immutable pixel source.
  // Their UV transforms remain independent.
  function repeated(source: DataTexture): DataTexture {
    const texture = source.clone();
    texture.repeat.set(x, y);
    texture.needsUpdate = true;
    return texture;
  }

  const result: Maps = {
    color: repeated(maps.color),
    normal: repeated(maps.normal),
    orm: repeated(maps.orm),
  };

  repeatCache.set(key, result);
  return result;
}

/**
 * Creates an independently tintable PBR material.
 * The underlying maps are shared across all materials of the same kind.
 */
export function surface(
  kind: SurfaceKind,
  options: SurfaceOptions = {},
): MeshStandardMaterial {
  const recipe = recipes[kind];
  const [rx, ry] = options.repeat ?? [1, 1];
  const maps = getMaps(kind, rx, ry);

  const material = new MeshStandardMaterial({
    color: options.color ?? '#ffffff',
    map: maps.color,
    normalMap: maps.normal,
    roughnessMap: maps.orm,
    metalnessMap: maps.orm,
    aoMap: maps.orm,
    aoMapIntensity: 0.72,
    roughness: options.roughness ?? recipe.roughness,
    metalness: options.metalness ?? recipe.metalness,
    envMapIntensity: 0.78,
  });

  // All packed channels intentionally use the primary geometry UVs.
  material.normalScale.setScalar(options.normal ?? recipe.normal);
  material.name = `surface:${kind}`;

  return material;
}

interface EnvironmentState {
  target: WebGLRenderTarget;
  renderer: WebGLRenderer;
  signature: string;
}

const environments = new WeakMap<Scene, EnvironmentState>();

/**
 * A small linear-radiance panorama with a soft horizon, warm ground bounce,
 * a broad daylight lobe and a restrained solar highlight.
 */
function makePanorama(sky: Color, ground: Color, sun: Color): DataTexture {
  const width = 256;
  const height = 128;
  const pixels = new Uint8Array(width * height * 4);

  const sx = -0.563;
  const sy = 0.751;
  const sz = 0.345;

  for (let y = 0; y < height; y++) {
    const latitude = ((y + 0.5) / height - 0.5) * Math.PI;
    const dy = Math.sin(latitude);
    const horizontal = Math.cos(latitude);
    const skyWeight = smooth(-0.20, 0.24, dy);
    const horizon = Math.exp(-Math.abs(dy) * 5.5);

    for (let x = 0; x < width; x++) {
      const longitude = ((x + 0.5) / width - 0.5) * TAU;
      const dx = Math.cos(longitude) * horizontal;
      const dz = Math.sin(longitude) * horizontal;
      const dot = Math.max(0, dx * sx + dy * sy + dz * sz);
      const sunlight = Math.pow(dot, 18) * 0.24 + Math.pow(dot, 160) * 0.35;

      const air = skyWeight * (0.57 + Math.max(0, dy) * 0.17);
      const bounce = (1 - skyWeight) * (0.29 + Math.max(0, -dy) * 0.10);
      const offset = (y * width + x) * 4;

      pixels[offset] = byte(
        (sky.r * air + ground.r * bounce + horizon * 0.19 + sun.r * sunlight) * 255,
      );
      pixels[offset + 1] = byte(
        (sky.g * air + ground.g * bounce + horizon * 0.19 + sun.g * sunlight) * 255,
      );
      pixels[offset + 2] = byte(
        (sky.b * air + ground.b * bounce + horizon * 0.19 + sun.b * sunlight) * 255,
      );
      pixels[offset + 3] = 255;
    }
  }

  const texture = new DataTexture(
    pixels,
    width,
    height,
    RGBAFormat,
    UnsignedByteType,
  );

  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = NoColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;

  return texture;
}

/**
 * Tone mapping and reflections. The scene brings its own lights.
 * Create the renderer with alpha:true for a transparent page background.
 */
export function realistic(
  renderer: WebGLRenderer,
  scene: Scene,
  light: {
    sky: string;
    ground: string;
    sun: string;
    strength?: number;
  },
): void {
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearAlpha(0);

  const strength = Math.max(0, light.strength ?? 1);
  const signature = `${light.sky}/${light.ground}/${light.sun}`;
  const previous = environments.get(scene);

  if (
    previous &&
    previous.renderer === renderer &&
    previous.signature === signature
  ) {
    scene.environment = previous.target.texture;
    scene.environmentIntensity = 0.78 * strength;
    return;
  }

  if (previous) {
    previous.target.dispose();
  }

  const sky = new Color(light.sky);
  const ground = new Color(light.ground);
  const sun = new Color(light.sun);

  const panorama = makePanorama(sky, ground, sun);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromEquirectangular(panorama);

  panorama.dispose();
  generator.dispose();

  scene.environment = target.texture;
  scene.environmentIntensity = 0.78 * strength;

  // Leave scene.background untouched so the page remains visible.
  environments.set(scene, {
    target,
    renderer,
    signature,
  });
}

let shadowTexture: Texture | undefined;
let shadowGeometry: PlaneGeometry | undefined;

function getShadowTexture(): Texture {
  if (shadowTexture) return shadowTexture;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const context = canvas.getContext('2d');

  if (context) {
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.22, 'rgba(255,255,255,0.88)');
    gradient.addColorStop(0.48, 'rgba(255,255,255,0.49)');
    gradient.addColorStop(0.75, 'rgba(255,255,255,0.13)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');

    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);

    shadowTexture = new CanvasTexture(canvas);
  } else {
    const pixels = new Uint8Array(size * size * 4);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5) / 64 - 1;
        const dy = (y + 0.5) / 64 - 1;
        const r2 = dx * dx + dy * dy;
        const o = (y * size + x) * 4;

        pixels[o] = 255;
        pixels[o + 1] = 255;
        pixels[o + 2] = 255;
        pixels[o + 3] = byte(255 * Math.pow(clamp(1 - r2), 3));
      }
    }

    shadowTexture = makeTexture(pixels, size);
  }

  shadowTexture.colorSpace = NoColorSpace;
  return shadowTexture;
}

/** A feathered local occlusion shadow for robots, trees and props. */
export function contactShadow(
  width: number,
  depth: number,
  opacity = 0.27,
): Mesh {
  if (!shadowGeometry) {
    shadowGeometry = new PlaneGeometry(1, 1);
    shadowGeometry.rotateX(-Math.PI / 2);
  }

  const material = new MeshBasicMaterial({
    color: '#26382d',
    map: getShadowTexture(),
    transparent: true,
    opacity: clamp(opacity),
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    toneMapped: false,
  });

  const mesh = new Mesh(shadowGeometry, material);
  mesh.name = 'Soft contact shadow';
  mesh.scale.set(width, 1, depth);
  mesh.position.y = 0.004;
  mesh.renderOrder = 1;
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  return mesh;
}
