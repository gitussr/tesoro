import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RGBAFormat,
  ShapeUtils,
  Vector2,
  Vector3,
} from 'three';
import { buildBlades } from './fan-blades';
import type { Realm } from './pilot';
import type { StationId } from './garage-jobs';
import { surface, contactShadow } from './surfaces';

export interface Look {
  sky: string;
  ground: string;
  wire: string;
  accent: string;
  metal: string;
  dark: string;
  light: [string, string];
}

export const looks: Record<Realm, Look> = {
  iron: {
    sky: '#e1f2f8',
    ground: '#138457',
    wire: '#ffc657',
    accent: '#36cfa5',
    metal: '#c3d5dc',
    dark: '#203849',
    light: ['#edfbff', '#fff1d3'],
  },
  water: {
    sky: '#dcf5f8',
    ground: '#159b9f',
    wire: '#ffcf68',
    accent: '#ff7965',
    metal: '#c2dce1',
    dark: '#174052',
    light: ['#e5fcff', '#ffeadc'],
  },
  paper: {
    sky: '#e5f3ff',
    ground: '#eef1e8',
    wire: '#e8a13a',
    accent: '#ed5148',
    metal: '#c0d0dc',
    dark: '#29465e',
    light: ['#f2faff', '#fff0df'],
  },
  root: {
    sky: '#fff2df',
    ground: '#d94c2e',
    wire: '#ffda76',
    accent: '#b9dc45',
    metal: '#e2e0d0',
    dark: '#36444b',
    light: ['#fff8e7', '#e6f5de'],
  },
};

export interface Place {
  group: Group;
  engines: Group[];
  power(solved: boolean[]): void;
  strike(): void;
  move(time: number): void;
}

type Point = [number, number];
type V = [number, number, number];
type Paint = string | Color;

const TAU = Math.PI * 2;
const GOLD = '#f6bb46';
const PALE_GOLD = '#ffe19a';
const TIN = '#dce5e9';
const STEEL = '#95aebd';
const COPPER = '#eb8747';
const CREAM = '#fff3d8';
const INK = '#263845';
const RUBBER = '#344958';
const BLUE = '#398dd4';
const RED = '#ef5746';
const GREEN = '#51d98c';

const SPOTS: Point[] = [
  [-10.4, -1.6],
  [-11, -5],
  [-10.4, -8.5],
  [-7, -10.5],
  [7, -10.5],
  [10.4, -8.5],
  [11, -5],
  [10.4, -1.6],
];

const realmSeed: Record<Realm, number> = {
  iron: 191,
  water: 487,
  paper: 821,
  root: 1153,
};

function randomSource(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const colors = new Map<string, Color>();

function color(value: Paint): Color {
  if (typeof value !== 'string') return value;
  let c = colors.get(value);
  if (!c) {
    c = new Color(value);
    colors.set(value, c);
  }
  return c;
}

function shade(value: Paint, amount: number): Color {
  return color(value).clone().multiplyScalar(amount);
}

function secondary(realm: Realm): string {
  switch (realm) {
    case 'iron': return '#438fd0';
    case 'water': return '#ffab72';
    case 'paper': return '#58b8e9';
    case 'root': return '#fff0c4';
  }
}

function maskDark(realm: Realm): string {
  switch (realm) {
    case 'iron': return '#086044';
    case 'water': return '#08777f';
    case 'paper': return '#c4d5dc';
    case 'root': return '#ad3828';
  }
}

function silkColor(realm: Realm): string {
  return realm === 'paper' ? '#386078' : '#f6f4df';
}

const materialCache = new Map<string, MeshStandardMaterial>();

function material(
  key: string,
  roughness: number,
  metalness: number,
): MeshStandardMaterial {
  let m = materialCache.get(key);
  if (!m) {
    m = new MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness,
    });
    materialCache.set(key, m);
  }
  return m;
}

const plasticMaterial = material('polymer', 0.43, 0.08);
const metalMaterial = material('machined', 0.285, 0.78);
const traceMaterial = material('traces', 0.32, 0.66);
const inkMaterial = material('ink', 0.64, 0.02);
const rotorMaterial = material('rotors', 0.34, 0.22);
rotorMaterial.side = DoubleSide;

/**
 * Compact geometry writer. Everything sharing a finish is emitted in one
 * indexed buffer. Coordinates are baked once, without per-part scene nodes.
 */
class Batch {
  readonly p: number[] = [];
  readonly n: number[] = [];
  readonly c: number[] = [];
  readonly uv: number[] = [];
  readonly ix: number[] = [];

  get count(): number {
    return this.p.length / 3;
  }

  vertex(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    paint: Paint,
    u = 0, v = 0,
  ): number {
    const i = this.count;
    const col = color(paint);
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.c.push(col.r, col.g, col.b);
    this.uv.push(u, v);
    return i;
  }

  quad(
    a: V, b: V, c: V, d: V,
    paint: Paint,
    uv: [number, number, number, number] = [0, 0, 1, 1],
  ): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];

    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;

    const i = this.count;
    this.vertex(...a, nx, ny, nz, paint, uv[0], uv[1]);
    this.vertex(...b, nx, ny, nz, paint, uv[2], uv[1]);
    this.vertex(...c, nx, ny, nz, paint, uv[2], uv[3]);
    this.vertex(...d, nx, ny, nz, paint, uv[0], uv[3]);
    this.ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  box(
    x: number, y: number, z: number,
    w: number, h: number, d: number,
    paint: Paint,
    angle = 0,
  ): void {
    const co = Math.cos(angle);
    const si = Math.sin(angle);
    const X = w / 2;
    const Y = h / 2;
    const Z = d / 2;

    const pt = (a: number, b: number, c: number): V => [
      x + a * co + c * si,
      y + b,
      z - a * si + c * co,
    ];

    const a = pt(-X, -Y, -Z);
    const b = pt(X, -Y, -Z);
    const c = pt(X, -Y, Z);
    const d0 = pt(-X, -Y, Z);
    const e = pt(-X, Y, -Z);
    const f = pt(X, Y, -Z);
    const g = pt(X, Y, Z);
    const h0 = pt(-X, Y, Z);

    this.quad(e, h0, g, f, paint);
    this.quad(a, b, c, d0, paint);
    this.quad(d0, c, g, h0, paint);
    this.quad(b, a, e, f, paint);
    this.quad(a, d0, h0, e, paint);
    this.quad(c, b, f, g, paint);
  }

  /** A clipped-corner solid with an actual narrow bevel around its top. */
  block(
    x: number, y: number, z: number,
    w: number, h: number, d: number,
    cut: number,
    paint: Paint,
    bevel = 0.018,
  ): void {
    const b = Math.min(bevel, h * 0.35, w * 0.1, d * 0.1);
    const a = Math.min(cut, w * 0.4, d * 0.4);
    const ring = (inset: number, yy: number): V[] => {
      const X = w / 2 - inset;
      const Z = d / 2 - inset;
      const k = Math.max(0.001, a - inset * 0.42);
      return [
        [x - X + k, yy, z - Z],
        [x + X - k, yy, z - Z],
        [x + X, yy, z - Z + k],
        [x + X, yy, z + Z - k],
        [x + X - k, yy, z + Z],
        [x - X + k, yy, z + Z],
        [x - X, yy, z + Z - k],
        [x - X, yy, z - Z + k],
      ];
    };

    const lo = ring(0, y - h / 2);
    const hi = ring(0, y + h / 2 - b);
    const top = ring(b, y + h / 2);
    const lip = shade(paint, 1.12);

    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      this.quad(lo[i]!, hi[i]!, hi[j]!, lo[j]!, paint);
      if (b > 0) this.quad(hi[i]!, top[i]!, top[j]!, hi[j]!, lip);
    }

    const first = this.count;
    for (let i = 0; i < 8; i++) {
      const p = top[i]!;
      this.vertex(...p, 0, 1, 0, paint);
    }
    for (let i = 1; i < 7; i++) {
      this.ix.push(first, first + i + 1, first + i);
    }
  }

  /**
   * Revolved profile, along Y or along Z. Profiles run from the rear
   * towards the front. Adjacent bands retain their hard machined edges.
   */
  lathe(
    x: number, y: number, z: number,
    profile: Point[],
    paint: Paint,
    segments = 16,
    front = false,
  ): void {
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, t0] = profile[k]!;
      const [r1, t1] = profile[k + 1]!;
      const dr = r1 - r0;
      const dt = t1 - t0;
      const len = Math.hypot(dr, dt) || 1;
      const base = this.count;

      for (let j = 0; j <= segments; j++) {
        const a = TAU * j / segments;
        const co = Math.cos(a);
        const si = Math.sin(a);
        const nr = dt / len;
        const nt = -dr / len;

        for (let s = 0; s < 2; s++) {
          const r = s === 0 ? r0 : r1;
          const t = s === 0 ? t0 : t1;
          if (front) {
            this.vertex(
              x + co * r, y + si * r, z + t,
              co * nr, si * nr, nt, paint, j / segments, s,
            );
          } else {
            this.vertex(
              x + co * r, y + t, z - si * r,
              co * nr, nt, -si * nr, paint, j / segments, s,
            );
          }
        }
      }

      for (let j = 0; j < segments; j++) {
        const i = base + j * 2;
        if (r0 > 0) this.ix.push(i, i + 2, i + 1);
        if (r1 > 0) this.ix.push(i + 1, i + 2, i + 3);
      }
    }
  }

  cylinder(
    x: number, y: number, z: number,
    r: number, h: number,
    paint: Paint,
    segments = 16,
    front = false,
  ): void {
    this.lathe(x, y, z, [
      [r, -h / 2], [r, h / 2], [0, h / 2],
    ], paint, segments, front);
  }

  ring(
    x: number, y: number, z: number,
    outer: number, inner: number, h: number,
    paint: Paint,
    segments = 20,
    front = false,
  ): void {
    this.lathe(x, y, z, [
      [outer, -h / 2],
      [outer, h / 2],
      [inner, h / 2],
      [inner, -h / 2],
    ], paint, segments, front);
  }

  disc(
    x: number, y: number, z: number,
    r: number, paint: Paint,
    segments = 10,
  ): void {
    this.lathe(x, y, z, [[r, 0], [0, 0]], paint, segments);
  }

  /** Flat PCB ribbon, with its physical width independent of length. */
  line(
    a: Point, b: Point,
    y: number, width: number, paint: Paint,
  ): void {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz);
    if (l < 0.00001) return;

    const ox = -dz / l * width / 2;
    const oz = dx / l * width / 2;
    this.quad(
      [a[0] + ox, y, a[1] + oz],
      [b[0] + ox, y, b[1] + oz],
      [b[0] - ox, y, b[1] - oz],
      [a[0] - ox, y, a[1] - oz],
      paint,
    );
  }

  path(points: Point[], y: number, width: number, paint: Paint): void {
    for (let i = 1; i < points.length; i++) {
      this.line(points[i - 1]!, points[i]!, y, width, paint);
      if (i + 1 < points.length) {
        const p = points[i]!;
        this.disc(p[0], y, p[1], width * 0.51, paint, 8);
      }
    }
  }

  outline(
    x: number, z: number, w: number, d: number,
    y: number, width: number, paint: Paint,
  ): void {
    const X = w / 2;
    const Z = d / 2;
    this.line([x - X, z - Z], [x + X, z - Z], y, width, paint);
    this.line([x + X, z - Z], [x + X, z + Z], y, width, paint);
    this.line([x + X, z + Z], [x - X, z + Z], y, width, paint);
    this.line([x - X, z + Z], [x - X, z - Z], y, width, paint);
  }

  /** Low-sided, smoothly shaded swept cable with transported cross section. */
  tube(points: V[], radius: number, paint: Paint, sides = 6): void {
    if (points.length < 2) return;

    const tangent = new Vector3();
    const normal = new Vector3();
    const binormal = new Vector3();
    const prev = new Vector3();
    const base = this.count;

    for (let i = 0; i < points.length; i++) {
      const a = points[Math.max(0, i - 1)]!;
      const b = points[Math.min(points.length - 1, i + 1)]!;
      const p = points[i]!;

      tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();

      if (i === 0) {
        if (Math.abs(tangent.y) < 0.92) normal.set(0, 1, 0);
        else normal.set(1, 0, 0);
      } else {
        normal.copy(prev);
      }

      normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
      if (normal.lengthSq() < 0.1) {
        normal.set(0, 0, 1).cross(tangent).normalize();
      }
      binormal.crossVectors(tangent, normal).normalize();
      prev.copy(normal);

      for (let j = 0; j < sides; j++) {
        const a0 = j * TAU / sides;
        const co = Math.cos(a0);
        const si = Math.sin(a0);
        const nx = normal.x * co + binormal.x * si;
        const ny = normal.y * co + binormal.y * si;
        const nz = normal.z * co + binormal.z * si;

        this.vertex(
          p[0] + nx * radius,
          p[1] + ny * radius,
          p[2] + nz * radius,
          nx, ny, nz, paint, j / sides, i / (points.length - 1),
        );
      }

      if (i > 0) {
        for (let j = 0; j < sides; j++) {
          const k = (j + 1) % sides;
          const a0 = base + (i - 1) * sides + j;
          const b0 = base + (i - 1) * sides + k;
          this.ix.push(a0, b0, a0 + sides, b0, b0 + sides, a0 + sides);
        }
      }
    }
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.ix);
    g.computeBoundingSphere();
    return g;
  }

  add(
    parent: Group,
    mat: MeshStandardMaterial | MeshBasicMaterial,
    name: string,
    cast = false,
    receive = true,
  ): Mesh | undefined {
    if (!this.ix.length) return undefined;
    const mesh = new Mesh(this.geometry(), mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }
}

function bezier(a: V, b: V, c: V, d: V, steps: number): V[] {
  const points: V[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = 1 - t;
    const A = s * s * s;
    const B = 3 * s * s * t;
    const C = 3 * s * t * t;
    const D = t * t * t;
    points.push([
      A * a[0] + B * b[0] + C * c[0] + D * d[0],
      A * a[1] + B * b[1] + C * c[1] + D * d[1],
      A * a[2] + B * b[2] + C * c[2] + D * d[2],
    ]);
  }
  return points;
}

/* -------------------------------------------------------------------------- */
/* Procedural manufacturing marks and perforated case sheet                     */
/* -------------------------------------------------------------------------- */

const glyphs: Record<string, number[]> = {
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 16, 30, 1, 1, 30],
  '6': [14, 16, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 1, 14],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [15, 16, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
};

let letteringMaterial: MeshBasicMaterial | undefined;
let shadowMaterial: MeshBasicMaterial | undefined;

function rgbaTexture(
  size: number,
  pixel: (x: number, y: number) => number,
): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.max(0, Math.min(255, pixel(x, y)));
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function lettering(): MeshBasicMaterial {
  if (letteringMaterial) return letteringMaterial;

  const atlas = rgbaTexture(256, (x, y) => {
    const column = Math.floor(x / 16);
    const row = Math.floor(y / 16);
    const ch = String.fromCharCode(column + row * 16);
    const rows = glyphs[ch];
    if (!rows) return 0;
    const px = Math.floor(((x % 16) - 3) / 2);
    const py = 6 - Math.floor(((y % 16) - 1) / 2);
    if (px < 0 || px > 4 || py < 0 || py > 6) return 0;
    return (rows[py]! & (1 << (4 - px))) !== 0 ? 255 : 0;
  });

  letteringMaterial = new MeshBasicMaterial({
    map: atlas,
    vertexColors: true,
    alphaTest: 0.3,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  return letteringMaterial;
}

function label(
  batch: Batch,
  text: string,
  x: number, z: number, y: number,
  height: number, paint: Paint,
): void {
  const advance = height * 0.78;
  const left = x - text.length * advance * 0.5;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 32) continue;
    const u = (code % 16) / 16;
    const v = Math.floor(code / 16) / 16;
    const X = left + i * advance;
    batch.quad(
      [X, y, z + height / 2],
      [X + height, y, z + height / 2],
      [X + height, y, z - height / 2],
      [X, y, z - height / 2],
      paint,
      [u, v, u + 1 / 16, v + 1 / 16],
    );
  }
}

function softShadowMaterial(): MeshBasicMaterial {
  if (shadowMaterial) return shadowMaterial;

  const map = rgbaTexture(64, (x, y) => {
    const dx = (x + 0.5) / 32 - 1;
    const dy = (y + 0.5) / 32 - 1;
    const r = dx * dx + dy * dy;
    return 255 * Math.pow(Math.max(0, 1 - r), 2.1);
  });

  shadowMaterial = new MeshBasicMaterial({
    map,
    vertexColors: true,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  return shadowMaterial;
}

function shadowQuad(
  b: Batch, x: number, z: number,
  width: number, depth: number, y = 0.019,
): void {
  const w = width / 2;
  const d = depth / 2;
  b.quad(
    [x - w, y, z + d],
    [x + w, y, z + d],
    [x + w, y, z - d],
    [x - w, y, z - d],
    '#102f3c',
  );
}

/* -------------------------------------------------------------------------- */
/* Main printed circuit board                                                  */
/* -------------------------------------------------------------------------- */

const boardMaterials = new Map<Realm, MeshStandardMaterial>();

function boardMaterial(realm: Realm): MeshStandardMaterial {
  let m = boardMaterials.get(realm);
  if (!m) {
    m = surface('circuit', {
      color: looks[realm].ground,
      repeat: [5.4, 5.1],
      roughness: 0.41,
      metalness: 0.12,
      normal: 0.32,
    });
    // Darker than everything that stands on it.
    m.color.multiplyScalar(0.5);
    boardMaterials.set(realm, m);
  }
  return m;
}

const screwCenters: Point[] = [
  [-16.05, -15.05],
  [16.05, -15.05],
  [16.05, 15.05],
  [-16.05, 15.05],
];

function boardPerimeter(inset: number): Point[] {
  const x = 17 - inset;
  const z = 16 - inset;
  const k = 0.64;
  return [
    [-x + k, -z], [x - k, -z],
    [x, -z + k], [x, z - k],
    [x - k, z], [-x + k, z],
    [-x, z - k], [-x, -z + k],
  ];
}

function makeBoard(
  group: Group,
  realm: Realm,
  edge: Batch,
  metal: Batch,
  silk: Batch,
): void {
  const rim = boardPerimeter(0.045);
  const outer = boardPerimeter(0);
  const contour = rim.map(([x, z]) => new Vector2(x, z));
  const holes: Vector2[][] = [];

  for (const [x, z] of screwCenters) {
    const hole: Vector2[] = [];
    for (let i = 0; i < 16; i++) {
      const a = -i * TAU / 16;
      hole.push(new Vector2(x + 0.235 * Math.cos(a), z + 0.235 * Math.sin(a)));
    }
    holes.push(hole);

    metal.ring(x, -0.095, z, 0.251, 0.235, 0.206, STEEL, 16);
    metal.lathe(x, 0.006, z, [[0.46, 0], [0.25, 0]], GOLD, 20);
    metal.lathe(x, 0.009, z, [[0.396, 0], [0.28, 0]], TIN, 20);

    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      const px = x + Math.cos(a) * 0.424;
      const pz = z + Math.sin(a) * 0.424;
      silk.disc(px, 0.014, pz, 0.025, maskDark(realm), 6);
    }
  }

  const faces = ShapeUtils.triangulateShape(contour, holes);
  const points = contour.concat(...holes);
  const board = new Batch();

  for (const p of points) {
    board.vertex(
      p.x, 0, p.y, 0, 1, 0, '#ffffff',
      (p.x + 17) / 34, (16 - p.y) / 32,
    );
  }

  for (const face of faces) {
    const a = face[0]!;
    const b = face[1]!;
    const c = face[2]!;
    const p = points[a]!;
    const q = points[b]!;
    const r = points[c]!;
    const cross = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    if (cross < 0) board.ix.push(a, b, c);
    else board.ix.push(a, c, b);
  }

  board.add(group, boardMaterial(realm), 'Solder mask');

  const layers: [number, number, Paint][] = [
    [-0.045, -0.084, maskDark(realm)],
    [-0.084, -0.099, '#e5b864'],
    [-0.099, -0.173, '#c6c998'],
    [-0.173, -0.188, '#dca34e'],
    [-0.188, -0.245, maskDark(realm)],
  ];

  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const a = outer[i]!;
    const b = outer[j]!;
    const c = rim[i]!;
    const d = rim[j]!;

    edge.quad(
      [a[0], -0.045, a[1]],
      [c[0], 0, c[1]],
      [d[0], 0, d[1]],
      [b[0], -0.045, b[1]],
      shade(looks[realm].ground, 1.24),
    );

    for (const [top, bottom, paint] of layers) {
      edge.quad(
        [a[0], bottom, a[1]],
        [a[0], top, a[1]],
        [b[0], top, b[1]],
        [b[0], bottom, b[1]],
        paint,
      );
    }
  }
}

function via(
  metal: Batch, ink: Batch,
  x: number, z: number, radius = 0.066,
): void {
  metal.disc(x, 0.008, z, radius, GOLD, 8);
  ink.disc(x, 0.010, z, radius * 0.49, '#173e45', 7);
}

function littleChip(
  body: Batch, metal: Batch,
  x: number, y: number, z: number,
  w: number, d: number, h: number,
  pins: number,
  paint: Paint = INK,
): void {
  body.box(x, y + h * 0.5, z, w, h, d, paint);
  for (const side of [-1, 1]) {
    for (let i = 0; i < pins; i++) {
      const zz = z + ((i + 0.5) / pins - 0.5) * d * 0.92;
      metal.box(
        x + side * (w / 2 + 0.048),
        y + h * 0.28,
        zz,
        0.13, h * 0.42, Math.min(0.066, d / pins * 0.56), TIN,
      );
    }
  }
  metal.disc(x - w * 0.32, y + h + 0.002, z - d * 0.3, 0.031, STEEL, 7);
}

let smdGeometry: BufferGeometry | undefined;

function resistorGeometry(): BufferGeometry {
  if (!smdGeometry) {
    const b = new Batch();
    b.box(0, 0.49, 0, 0.69, 0.94, 0.94, '#ffffff');
    b.box(-0.419, 0.5, 0, 0.162, 1, 1, '#d9e5e8');
    b.box(0.419, 0.5, 0, 0.162, 1, 1, '#d9e5e8');
    smdGeometry = b.geometry();
  }
  return smdGeometry;
}

let icGeometry: BufferGeometry | undefined;

function packageGeometry(): BufferGeometry {
  if (!icGeometry) {
    const b = new Batch();
    b.box(0, 0.54, 0, 0.79, 0.92, 1, INK);
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 0.176;
      for (const s of [-1, 1]) {
        b.box(s * 0.445, 0.25, z, 0.11, 0.42, 0.087, TIN);
      }
    }
    b.disc(-0.258, 1.008, -0.335, 0.044, STEEL, 7);
    icGeometry = b.geometry();
  }
  return icGeometry;
}

interface Instance {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  angle: number;
  paint: Paint;
}

function instances(
  group: Group,
  geometry: BufferGeometry,
  items: Instance[],
  name: string,
): void {
  if (!items.length) return;

  const mesh = new InstancedMesh(geometry, plasticMaterial, items.length);
  mesh.name = name;
  const transform = new Object3D();

  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    transform.position.set(item.x, 0.012, item.z);
    transform.rotation.y = item.angle;
    transform.scale.set(item.w, item.h, item.d);
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    mesh.setColorAt(i, color(item.paint));
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  group.add(mesh);
}

interface RouteData {
  points: Point[];
  lengths: number[];
  length: number;
}

function routeData(route: Point[]): RouteData | undefined {
  const points: Point[] = [];
  for (const p of route) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const last = points[points.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.001) {
      points.push([p[0], p[1]]);
    }
  }

  if (points.length < 2) return undefined;

  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (Math.hypot(...first) < Math.hypot(...last)) points.reverse();

  const lengths = [0];
  let length = 0;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
    lengths.push(length);
  }
  return { points, lengths, length };
}

function nearRoute(x: number, z: number, routes: RouteData[], limit: number): boolean {
  for (const route of routes) {
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1]!;
      const b = route.points[i]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1,
        ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz),
      ));
      const px = x - a[0] - dx * t;
      const pz = z - a[1] - dz * t;
      if (px * px + pz * pz < limit * limit) return true;
    }
  }
  return false;
}

interface TraceAnimation {
  realm: Realm;
  update: (phase: number) => void;
}

const traceAnimations = new WeakMap<Object3D, TraceAnimation>();

function makeRouteAnimation(
  group: Group, realm: Realm, routes: RouteData[],
): void {
  if (!routes.length) return;

  const geometry = new BufferGeometry();
  const positions = new Float32Array(routes.length * 3 * 4 * 3);
  const vertexColors = new Float32Array(positions.length);
  const indices: number[] = [];

  for (let i = 0; i < routes.length * 3; i++) {
    const j = i * 4;
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
    const c = color(i % 3 === 0 ? '#fff6cc' : i % 3 === 1 ? '#ffe29a' : '#ffd065');
    for (let k = 0; k < 4; k++) c.toArray(vertexColors, (j + k) * 3);
  }

  const position = new Float32BufferAttribute(positions, 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', new Float32BufferAttribute(vertexColors, 3));
  geometry.setIndex(indices);

  const mat = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
    side: DoubleSide,
  });

  const mesh = new Mesh(geometry, mat);
  mesh.name = 'Signal travelling to CPU';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 2;
  group.add(mesh);

  const update = (phase: number): void => {
    if (phase < 0 || phase >= 1) {
      mesh.visible = false;
      return;
    }

    mesh.visible = true;
    mat.opacity = Math.min(1, phase * 10, (1 - phase) * 7) * 0.94;

    for (let r = 0; r < routes.length; r++) {
      const route = routes[r]!;
      for (let k = 0; k < 3; k++) {
        const s = phase * (route.length + 0.95) - k * 0.3;
        const j = (r * 3 + k) * 4;

        if (s < 0 || s > route.length) {
          for (let v = 0; v < 4; v++) position.setXYZ(j + v, 0, -1, 0);
          continue;
        }

        let i = 1;
        while (i < route.lengths.length - 1 && route.lengths[i]! < s) i++;

        const a = route.points[i - 1]!;
        const b = route.points[i]!;
        const len = route.lengths[i]! - route.lengths[i - 1]!;
        const dx = (b[0] - a[0]) / len;
        const dz = (b[1] - a[1]) / len;
        const distance = s - route.lengths[i - 1]!;
        const x = a[0] + dx * distance;
        const z = a[1] + dz * distance;
        const w = 0.061 - k * 0.009;
        const h = 0.128 - k * 0.018;

        position.setXYZ(j, x - dx * h - dz * w, 0.034, z - dz * h + dx * w);
        position.setXYZ(j + 1, x + dx * h - dz * w, 0.034, z + dz * h + dx * w);
        position.setXYZ(j + 2, x + dx * h + dz * w, 0.034, z + dz * h - dx * w);
        position.setXYZ(j + 3, x - dx * h + dz * w, 0.034, z - dz * h - dx * w);
      }
    }
    position.needsUpdate = true;
  };

  traceAnimations.set(group, { realm, update });
}

export function buildGround(realm: Realm, routes: [number, number][][]): Group {
  const group = new Group();
  group.name = `Motherboard / ${realm}`;

  const palette = looks[realm];
  const rng = randomSource(realmSeed[realm]);
  const silk = silkColor(realm);
  const mask = maskDark(realm);
  const body = new Batch();
  const metal = new Batch();
  const ink = new Batch();
  const print = new Batch();
  const traces = new Batch();
  const shadows = new Batch();

  const data: RouteData[] = [];
  for (const route of routes) {
    const r = routeData(route);
    if (r) data.push(r);
  }

  makeBoard(group, realm, body, metal, ink);

  // Fine routing underneath the solder mask, arranged in parallel buses.
  const hiddenCopper = shade(palette.ground, realm === 'paper' ? 0.78 : 1.26);
  const hiddenDark = shade(palette.ground, realm === 'paper' ? 0.68 : 0.73);

  for (const side of [-1, 1]) {
    for (let bus = 0; bus < 8; bus++) {
      const startZ = -12.4 + bus * 3.48;
      const count = 3 + Math.floor(rng() * 4);
      const endX = 2.7 + rng() * 5.2;
      const delta = (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 1.3);

      for (let i = 0; i < count; i++) {
        const offset = i * 0.13;
        const z = startZ + offset;
        const knee = 10.8 + offset;
        const x = side * (endX + offset);

        const points: Point[] = [
          [side * 15.65, z],
          [side * knee, z],
          [side * (knee - Math.abs(delta)), z + delta],
          [x, z + delta],
        ];
        ink.path(points, 0.003, 0.042, i % 3 === 0 ? hiddenDark : hiddenCopper);

        if (i % 2 === 0 && !nearRoute(x, z + delta, data, 0.22)) {
          via(metal, ink, x, z + delta, 0.053);
        }
      }
    }

    // High-density edge connector fingers.
    for (let i = 0; i < 34; i++) {
      const z = 2.1 + i * 0.325;
      metal.box(side * 16.33, 0.009, z, 0.69, 0.016, 0.207, GOLD);
      ink.line(
        [side * 15.97, z],
        [side * (15.4 - (i % 4) * 0.15), z],
        0.005, 0.043, hiddenCopper,
      );
    }
  }

  for (let set = 0; set < 4; set++) {
    const x = -6.5 + set * 4.23;
    for (let i = 0; i < 5; i++) {
      const X = x + i * 0.14;
      ink.path([
        [X, 15.45],
        [X, 9.8 + i * 0.14],
        [X + 0.78, 9.02 + i * 0.14],
        [X + 0.78, 6.95],
      ], 0.004, 0.041, i % 2 ? hiddenDark : hiddenCopper);
      via(metal, ink, X + 0.78, 6.95);
    }
  }

  // Exposed, plated main buses with darker etched borders and a fine bevel.
  for (const route of data) {
    const p = route.points;
    ink.path(p, 0.011, 0.224, mask);
    traces.path(p, 0.014, 0.168, palette.wire);
    traces.path(p, 0.017, 0.075, PALE_GOLD);

    for (let i = 0; i < p.length; i++) {
      const [x, z] = p[i]!;
      if (i === 0 || i === p.length - 1) {
        traces.disc(x, 0.019, z, 0.221, GOLD, 12);
        traces.disc(x, 0.021, z, 0.137, TIN, 12);
      } else {
        traces.disc(x, 0.018, z, 0.099, palette.wire, 10);
      }
    }

    // Narrow raised shoulders catch light at grazing camera angles.
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1]!;
      const b = p[i]!;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      for (const side of [-1, 1]) {
        const ox = -dz / len * 0.079 * side;
        const oz = dx / len * 0.079 * side;
        traces.box(
          (a[0] + b[0]) / 2 + ox, 0.015,
          (a[1] + b[1]) / 2 + oz,
          len, 0.009, 0.011, GOLD, -Math.atan2(dz, dx),
        );
      }
    }
  }

  const resistors: Instance[] = [];
  const chips: Instance[] = [];

  function clear(x: number, z: number, radius: number): boolean {
    if (Math.abs(x) + radius > 16.42 || Math.abs(z) + radius > 15.4) return false;
    if (Math.abs(x) < 8.5 + radius && z > -8.5 - radius && z < 6.5 + radius) {
      return false;
    }
    if (z < -12.15 || Math.abs(x) > 15.35) return false;
    if (nearRoute(x, z, data, radius + 0.16)) return false;
    for (const [sx, sz] of SPOTS) {
      if (Math.abs(x - sx) < 1.28 + radius && Math.abs(z - sz) < 1.2 + radius) {
        return false;
      }
    }
    return true;
  }

  // Components share regularly spaced assembly centres, with small variations.
  let serial = 0;
  for (let row = 0; row < 13; row++) {
    for (let col = 0; col < 14; col++) {
      const x = -14.1 + col * 2.16 + (rng() - 0.5) * 0.21;
      const z = -11.1 + row * 2.08 + (rng() - 0.5) * 0.19;
      if (!clear(x, z, 0.86)) continue;
      serial++;

      if (serial % 3 === 0 && chips.length < 21) {
        const w = 0.77 + rng() * 0.32;
        const d = 0.81 + rng() * 0.39;
        chips.push({
          x, z, w, d, h: 0.145 + rng() * 0.08,
          angle: 0, paint: '#ffffff',
        });
        shadowQuad(shadows, x, z, w * 1.9, d * 1.65);
        ink.outline(x, z, w + 0.18, d + 0.17, 0.007, 0.026, silk);
        label(print, `U${chips.length + 2}`, x, z + d * 0.5 + 0.24, 0.012, 0.2, silk);

        for (let p = 0; p < 4; p++) {
          const zz = z + (p - 1.5) * 0.19;
          ink.line([x - 0.58, zz], [x - 0.9, zz], 0.005, 0.039, hiddenCopper);
          ink.line([x + 0.58, zz], [x + 0.9, zz], 0.005, 0.039, hiddenCopper);
        }
      } else {
        const number = 2 + Math.floor(rng() * 3);
        const vertical = serial % 4 === 0;
        const capacitor = serial % 2 === 0;
        const w = 0.39 + rng() * 0.14;
        const d = 0.18 + rng() * 0.075;

        for (let i = 0; i < number; i++) {
          if (resistors.length >= 174) break;
          const offset = (i - (number - 1) / 2) * 0.344;
          const px = x + (vertical ? offset : 0);
          const pz = z + (vertical ? 0 : offset);

          resistors.push({
            x: px, z: pz, w, d,
            h: capacitor ? 0.143 : 0.098,
            angle: vertical ? Math.PI / 2 : 0,
            paint: capacitor
              ? (i % 2 ? '#f3d496' : '#e7be79')
              : (i % 2 ? '#527083' : '#344958'),
          });

          shadowQuad(shadows, px, pz, vertical ? 0.43 : 0.74, vertical ? 0.74 : 0.43);

          for (const side of [-1, 1]) {
            const X = px + (vertical ? 0 : side * w * 0.43);
            const Z = pz + (vertical ? side * w * 0.43 : 0);
            metal.line(
              [X - (vertical ? d * 0.53 : 0.081), Z],
              [X + (vertical ? d * 0.53 : 0.081), Z],
              0.01, vertical ? 0.16 : d * 1.15, TIN,
            );
          }
        }

        const bw = vertical ? number * 0.344 + 0.09 : w + 0.22;
        const bd = vertical ? w + 0.22 : number * 0.344 + 0.09;
        ink.outline(x, z, bw, bd, 0.007, 0.021, silk);
        label(
          print, `${capacitor ? 'C' : 'R'}${serial + 6}`,
          x, z + bd * 0.5 + 0.175, 0.012, 0.168, silk,
        );
        via(metal, ink, x + bw / 2 + 0.125, z - bd / 2, 0.058);
      }
    }
  }

  // Flush test points in the playable area.
  for (let i = 0; i < 34; i++) {
    const x = (rng() - 0.5) * 16.1;
    const z = -8.1 + rng() * 14.1;
    if (Math.hypot(x, z) < 2.5 || nearRoute(x, z, data, 0.38)) continue;
    via(metal, ink, x, z, 0.063);
    if (i % 3 === 0) {
      via(metal, ink, x + 0.17, z, 0.063);
      ink.line([x, z + 0.11], [x + 0.17, z + 0.11], 0.008, 0.019, silk);
    }
  }

  label(print, 'R12', -7.55, 1.88, 0.013, 0.23, silk);
  label(print, 'C7', 7.12, 1.6, 0.013, 0.23, silk);
  label(print, 'U3', -2.48, -1.83, 0.013, 0.22, silk);
  label(print, 'PCB-08', 6.75, 5.55, 0.013, 0.22, silk);
  label(print, 'REV 2.1', -6.65, 5.55, 0.013, 0.19, silk);

  instances(group, resistorGeometry(), resistors, 'SMD resistors and ceramic capacitors');
  instances(group, packageGeometry(), chips, 'Surface-mounted controller ICs');

  body.add(group, plasticMaterial, 'Laminated board edges');
  metal.add(group, metalMaterial, 'Solder, vias and edge contacts');
  traces.add(group, traceMaterial, 'Gold-plated station buses');
  ink.add(group, inkMaterial, 'Silkscreen and buried copper');
  print.add(group, lettering(), 'Assembly reference markings', false, false);
  shadows.add(group, softShadowMaterial(), 'Component contact shadows', false, false);

  makeRouteAnimation(group, realm, data);
  return group;
}

/* -------------------------------------------------------------------------- */
/* Cooling assemblies and power electronics                                    */
/* -------------------------------------------------------------------------- */

interface Unit {
  group: Group;
  plastic: Batch;
  metal: Batch;
  rotors: Mesh[];
  indicators: Array<[number, number]>;
  pulseBands: Array<[number, number]>;
  bodyMesh?: Mesh;
  on: boolean;
  speed: number;
  phase: number;
}

function newUnit(index: number): Unit {
  const group = new Group();
  const names = [
    'Cooling fan',
    'Capacitor bank',
    'Heat sink and fan',
    'Copper toroidal chokes',
    'Voltage regulator',
    'Dual-fan graphics card',
    'Battery cell',
    'Crystal oscillator',
  ];
  group.name = names[index]!;
  group.userData.job = index;
  const [x, z] = SPOTS[index]!;
  group.position.set(x, 0, z);
  group.rotation.y = Math.atan2(-x, 10.8 - z) * 0.86;
  return {
    group,
    plastic: new Batch(),
    metal: new Batch(),
    rotors: [],
    indicators: [],
    pulseBands: [],
    on: false,
    speed: 0,
    phase: index * 0.91,
  };
}

function indicator(
  unit: Unit,
  x: number, y: number, z: number,
  radius = 0.076,
): void {
  unit.metal.ring(x, y, z, radius * 1.47, radius, 0.044, TIN, 10, true);
  const start = unit.plastic.count;
  unit.plastic.lathe(x, y, z, [
    [radius, -0.015],
    [radius, 0.035],
    [radius * 0.76, 0.061],
    [0, 0.066],
  ], RED, 10, true);
  unit.indicators.push([start, unit.plastic.count]);
}

function unitBase(unit: Unit, palette: Look, height = 0.23): void {
  const p = unit.plastic;
  const m = unit.metal;

  p.block(0, height / 2 + 0.023, 0, 2.2, height, 1.69, 0.13, palette.dark);
  p.block(0, height + 0.06, 0, 2.09, 0.086, 1.56, 0.12, palette.accent, 0.012);
  m.box(0, 0.113, 0.849, 1.28, 0.108, 0.035, STEEL);

  for (let i = 0; i < 8; i++) {
    m.box((i - 3.5) * 0.143, 0.116, 0.877, 0.074, 0.086, 0.03, GOLD);
  }
  for (const side of [-1, 1]) {
    m.cylinder(side * 0.87, height + 0.117, 0.581, 0.073, 0.035, TIN, 8);
    p.box(side * 0.87, height + 0.136, 0.581, 0.085, 0.005, 0.015, RUBBER, 0.42);
  }
  indicator(unit, 0.865, 0.145, 0.855, 0.072);
}

function fan(
  unit: Unit,
  x: number, y: number, z: number,
  radius: number,
  palette: Look,
): void {
  const p = unit.plastic;
  const m = unit.metal;
  const r = radius;
  const frame = new Batch();

  p.cylinder(x, y, z - 0.14 * r, r * 0.975, 0.09 * r, palette.dark, 24, true);
  p.ring(x, y, z, r, r * 0.875, 0.26 * r, RUBBER, 24, true);
  m.ring(x, y, z + 0.131 * r, r * 0.982, r * 0.932, 0.029 * r, TIN, 24, true);
  p.ring(x, y, z + 0.143 * r, r * 0.915, r * 0.881, 0.023 * r, palette.accent, 24, true);

  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const xx = x + Math.cos(a) * r * 1.09;
    const yy = y + Math.sin(a) * r * 1.09;
    p.box(xx, yy, z - 0.015 * r, r * 0.326, r * 0.326, r * 0.205, palette.dark);
    m.cylinder(xx, yy, z + 0.103 * r, r * 0.068, r * 0.044, TIN, 8, true);
    p.cylinder(xx, yy, z + 0.129 * r, r * 0.023, r * 0.009, RUBBER, 6, true);
  }

  frame.lathe(0, 0, 0, [
    [r * 0.253, -r * 0.075],
    [r * 0.253, r * 0.117],
    [r * 0.209, r * 0.158],
    [0, r * 0.158],
  ], palette.dark, 20, true);

  frame.cylinder(0, 0, r * 0.167, r * 0.161, r * 0.026, palette.accent, 16, true);
  frame.cylinder(0, 0, r * 0.189, r * 0.073, r * 0.022, TIN, 12, true);

  const rotor = frame.add(unit.group, rotorMaterial, 'Balanced fan rotor');
  if (rotor) {
    rotor.position.set(x, y, z);
    rotor.add(buildBlades(r * 0.86, 0.8));
    unit.rotors.push(rotor);
  }
}

function capacitor(
  unit: Unit,
  x: number, z: number, bottom: number,
  radius: number, height: number, paint: Paint,
): void {
  const p = unit.plastic;
  const m = unit.metal;
  const r = radius;
  const top = bottom + height;

  p.cylinder(x, bottom + 0.064, z, r * 1.048, 0.128, RUBBER, 16);
  p.lathe(x, bottom, z, [
    [r * 0.94, 0.09],
    [r, 0.15],
    [r, height - 0.074],
    [r * 0.938, height - 0.019],
    [0, height - 0.019],
  ], paint, 18);

  m.cylinder(x, top - 0.012, z, r * 0.86, 0.046, TIN, 18);
  m.ring(x, top + 0.012, z, r * 0.91, r * 0.81, 0.038, STEEL, 18);

  for (let j = 0; j < 3; j++) {
    const a = j * TAU / 3;
    p.line(
      [x, z],
      [x + Math.cos(a) * r * 0.635, z + Math.sin(a) * r * 0.635],
      top + 0.013, 0.023, '#637c89',
    );
  }

  p.box(x - r * 0.53, bottom + height * 0.53, z + r * 0.84,
    r * 0.266, height * 0.75, r * 0.056, CREAM);

  for (let i = 0; i < 4; i++) {
    p.box(x - r * 0.53, bottom + height * (0.285 + i * 0.157),
      z + r * 0.88, r * 0.172, 0.025, 0.012, RUBBER);
  }

  const start = p.count;
  p.ring(x, bottom + height * 0.79, z, r * 1.008, r * 0.996,
    0.071, '#b7dbe9', 18);
  unit.pulseBands.push([start, p.count]);

  m.ring(x, bottom + 0.145, z, r * 1.017, r * 0.975, 0.045, STEEL, 16);
}

function toroid(
  unit: Unit,
  x: number, y: number, z: number,
  major: number, minor: number,
  paint: Paint,
): void {
  const p = unit.plastic;
  const m = unit.metal;

  const core: V[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = TAU * i / 24;
    core.push([x + major * Math.cos(a), y + major * Math.sin(a), z]);
  }
  p.tube(core, minor, paint, 8);

  const winding: V[] = [];
  const turns = 16;
  const samples = turns * 6;
  for (let i = 0; i <= samples; i++) {
    const a = -Math.PI * 0.47 + TAU * 0.927 * i / samples;
    const t = TAU * turns * i / samples;
    const r = major + (minor + 0.029) * Math.cos(t);
    winding.push([
      x + r * Math.cos(a),
      y + r * Math.sin(a),
      z + (minor + 0.029) * Math.sin(t),
    ]);
  }
  m.tube(winding, 0.035, COPPER, 5);

  const first = winding[0]!;
  const last = winding[winding.length - 1]!;
  m.tube([first, [x + 0.12, y - major - 0.06, z], [x + 0.12, 0.33, z]], 0.036, COPPER, 5);
  m.tube([last, [x - 0.12, y - major - 0.06, z], [x - 0.12, 0.33, z]], 0.036, COPPER, 5);

  for (const s of [-1, 1]) {
    m.cylinder(x + s * 0.12, 0.348, z, 0.087, 0.057, TIN, 8);
  }
}

function constructUnit(index: number, realm: Realm): Unit {
  const u = newUnit(index);
  const p = u.plastic;
  const m = u.metal;
  const l = looks[realm];
  const second = secondary(realm);
  unitBase(u, l);

  switch (index) {
    case 0: {
      p.block(0, 1.49, -0.145, 2.18, 2.22, 0.55, 0.15, l.dark);
      p.box(0, 2.595, -0.13, 1.7, 0.095, 0.54, l.accent);
      for (const s of [-1, 1]) {
        m.box(s * 0.945, 1.49, -0.39, 0.102, 1.97, 0.24, l.metal);
        p.box(s * 0.963, 0.52, 0.062, 0.112, 0.33, 0.18, l.accent);
      }
      fan(u, 0, 1.51, 0.27, 1.035, l);
      p.tube(bezier(
        [-0.91, 0.61, -0.28], [-1.07, 0.49, 0.19],
        [-0.95, 0.37, 0.59], [-0.55, 0.33, 0.69], 6,
      ), 0.044, RED, 5);
      break;
    }

    case 1: {
      capacitor(u, -0.49, -0.36, 0.323, 0.465, 2.79, second);
      capacitor(u, 0.49, -0.36, 0.323, 0.465, 2.49, l.dark);
      capacitor(u, -0.485, 0.417, 0.323, 0.367, 1.91, l.dark);
      capacitor(u, 0.485, 0.417, 0.323, 0.367, 2.11, second);
      m.box(0, 0.446, 0.19, 1.92, 0.103, 0.09, TIN);
      break;
    }

    case 2: {
      m.block(0, 0.514, -0.08, 2.1, 0.344, 1.36, 0.094, STEEL);
      for (let i = 0; i < 13; i++) {
        const x = (i - 6) * 0.154;
        const h = 2.62 + (i % 3 === 1 ? 0.096 : 0);
        m.box(x, 0.655 + h / 2, -0.16, 0.078, h, 1.03,
          i % 3 === 0 ? TIN : l.metal);
      }
      for (const x of [-0.72, 0.72]) {
        m.tube(bezier(
          [x, 0.44, 0.52], [x, 0.85, 0.69],
          [x, 3.57, 0.59], [x, 3.44, -0.48], 9,
        ), 0.071, COPPER);
      }
      p.box(0, 1.831, 0.478, 1.88, 1.88, 0.17, l.dark);
      fan(u, 0, 1.831, 0.639, 0.92, l);
      break;
    }

    case 3: {
      p.block(0, 0.486, -0.014, 2.08, 0.27, 1.41, 0.095, maskDark(realm));
      toroid(u, -0.508, 1.315, 0.19, 0.345, 0.13, l.accent);
      toroid(u, 0.508, 1.315, 0.19, 0.345, 0.13, second);
      m.box(0, 0.635, -0.47, 1.82, 0.09, 0.16, COPPER);
      for (let i = 0; i < 5; i++) {
        p.box((i - 2) * 0.354, 0.814, -0.445, 0.252, 0.297, 0.261, l.dark);
        m.box((i - 2) * 0.354, 0.971, -0.445, 0.208, 0.031, 0.214, STEEL);
      }
      break;
    }

    case 4: {
      p.block(0, 0.64, 0, 2.08, 0.57, 1.4, 0.12, maskDark(realm));
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.64;
        p.block(x, 1.238, 0.195, 0.582, 0.63, 0.74, 0.058, l.dark);
        m.block(x, 1.588, 0.195, 0.554, 0.104, 0.708, 0.046, l.metal);
        p.box(x, 1.259, 0.576, 0.32, 0.043, 0.025, l.accent);
        for (let k = 0; k < 3; k++) {
          m.box(x + (k - 1) * 0.145, 0.977, 0.617, 0.057, 0.241, 0.12, TIN);
        }
      }
      for (let i = 0; i < 11; i++) {
        const x = (i - 5) * 0.171;
        m.box(x, 1.51, -0.468, 0.09, 1.167, 0.319, i % 2 ? STEEL : TIN);
      }
      p.box(0, 2.105, -0.467, 1.92, 0.064, 0.337, second);
      m.box(0, 0.745, 0.716, 1.746, 0.14, 0.04, STEEL);
      break;
    }

    case 5: {
      p.block(0, 2.12, -0.14, 2.16, 3.57, 0.43, 0.14, l.dark);
      p.box(0, 2.13, -0.38, 2.02, 3.45, 0.16, maskDark(realm));
      for (let i = 0; i < 17; i++) {
        const y = 0.55 + i * 0.195;
        m.box(0, y, -0.538, 1.87, 0.084, 0.276, i % 2 ? STEEL : l.metal);
      }
      m.box(-1.022, 2.11, 0.014, 0.112, 3.53, 0.42, TIN);
      p.box(1.014, 2.105, 0.017, 0.116, 3.48, 0.414, l.accent);
      p.box(0, 3.85, 0.055, 1.86, 0.14, 0.37, l.accent);
      fan(u, 0, 1.317, 0.218, 0.849, l);
      fan(u, 0, 2.987, 0.218, 0.849, l);
      for (let i = 0; i < 8; i++) {
        m.box(-0.695 + i * 0.196, 0.431, 0.124, 0.109, 0.16, 0.081, GOLD);
      }
      p.box(0.515, 3.994, -0.192, 0.74, 0.209, 0.426, RUBBER);
      for (let i = 0; i < 4; i++) {
        m.box(0.272 + i * 0.164, 4.108, -0.193, 0.101, 0.035, 0.2, TIN);
      }
      break;
    }

    case 6: {
      p.block(0, 1.373, -0.23, 2.09, 2.076, 0.441, 0.178, l.dark);
      p.ring(0, 1.471, 0.084, 1.002, 0.87, 0.26, RUBBER, 24, true);
      m.lathe(0, 1.471, 0.217, [
        [0.856, -0.164],
        [0.89, -0.102],
        [0.89, 0.063],
        [0.824, 0.118],
        [0, 0.118],
      ], TIN, 28, true);
      m.ring(0, 1.471, 0.351, 0.775, 0.716, 0.029, STEEL, 24, true);
      p.box(0, 1.47, 0.354, 0.53, 0.081, 0.02, '#728d9c');
      p.box(0, 1.47, 0.356, 0.081, 0.53, 0.02, '#728d9c');
      for (const s of [-1, 1]) {
        m.box(s * 0.833, 1.47, 0.375, 0.226, 0.463, 0.092, GOLD);
        m.box(s * 0.842, 1.47, 0.428, 0.108, 0.326, 0.038, PALE_GOLD);
        p.box(s * 0.828, 0.603, 0.081, 0.259, 0.293, 0.34, l.accent);
      }
      m.box(0, 0.68, 0.387, 0.415, 0.167, 0.102, STEEL);
      break;
    }

    case 7: {
      p.block(0, 0.494, -0.049, 2.11, 0.3, 1.482, 0.099, maskDark(realm));
      p.block(0, 1.181, -0.293, 1.693, 1.097, 0.697, 0.11, l.dark);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const y = 0.748 + i * 0.169;
          m.box(side * 0.895, y, -0.222, 0.183, 0.071, 0.58, TIN);
        }
      }

      m.block(0, 2.085, -0.284, 1.46, 0.77, 0.617, 0.237, l.metal, 0.046);
      m.block(0, 2.472, -0.284, 1.39, 0.092, 0.553, 0.22, TIN, 0.019);
      p.box(0, 2.118, 0.034, 0.749, 0.053, 0.016, '#7992a2');

      for (let i = 0; i < 4; i++) {
        p.box(-0.241 + i * 0.163, 1.249, 0.065, 0.082, 0.346, 0.035, l.accent);
      }
      littleChip(p, m, 0, 0.653, 0.43, 0.699, 0.445, 0.139, 4);
      for (const x of [-0.744, 0.744]) {
        m.cylinder(x, 0.816, 0.407, 0.119, 0.34, GOLD, 10);
        p.cylinder(x, 1, 0.407, 0.102, 0.04, second, 10);
      }
      break;
    }
  }

  u.bodyMesh = p.add(u.group, plasticMaterial, 'Moulded housings and status lenses', true);
  m.add(u.group, metalMaterial, 'Metalwork and electrical contacts', true);
  return u;
}

/* -------------------------------------------------------------------------- */
/* The computer chassis, deliberately light and open behind the play space     */
/* -------------------------------------------------------------------------- */

function chassis(group: Group, realm: Realm): void {
  const p = new Batch();
  const m = new Batch();
  const l = looks[realm];
  const second = secondary(realm);
  const rng = randomSource(realmSeed[realm] + 944);
  const wall = '#2c3a46';
  const recess = '#93b1c3';

  // Recessed daylight through the punched steel case.
  p.box(0, 0.85, -16.65, 35.12, 1.7, 0.348, wall);

  for (const s of [-1, 1]) {
    p.box(s * 17.42, 0.57, -1.77, 0.37, 1.19, 29.6, wall);

  }

  // Rear I/O shield and its pressed openings.
  m.block(-7.51, 2.246, -14.73, 6.85, 4.44, 1.132, 0.166, l.metal);
  p.box(-7.51, 2.215, -14.137, 6.42, 4.025, 0.099, recess);

  function ioPort(
    x: number, y: number, w: number, h: number,
    tongue: Paint, pins: number,
  ): void {
    m.box(x, y, -13.996, w, h, 0.275, TIN);
    p.box(x, y, -13.843, w - 0.123, h - 0.109, 0.053, RUBBER);
    p.box(x, y - h * 0.119, -13.802, w * 0.75, h * 0.32, 0.061, tongue);
    for (let i = 0; i < pins; i++) {
      m.box(x + ((i + 0.5) / pins - 0.5) * w * 0.67, y - 0.014,
        -13.764, w * 0.043, h * 0.106, 0.022, GOLD);
    }
  }

  for (let i = 0; i < 3; i++) {
    ioPort(-9.992 + i * 1.337, 3.35, 1.134, 0.706, i === 1 ? l.accent : BLUE, 4);
    ioPort(-9.992 + i * 1.337, 2.334, 1.134, 0.706, i === 1 ? RED : BLUE, 4);
  }
  ioPort(-5.401, 2.99, 1.558, 1.491, '#69b789', 8);
  ioPort(-8.981, 1.15, 2.939, 0.679, second, 9);

  for (let i = 0; i < 3; i++) {
    const x = -6.68 + i * 0.827;
    const cap = [GREEN, '#ff8e80', '#5db9eb'][i]!;
    m.cylinder(x, 1.209, -13.922, 0.333, 0.338, TIN, 14, true);
    p.ring(x, 1.209, -13.731, 0.303, 0.159, 0.098, cap, 14, true);
    p.cylinder(x, 1.209, -13.746, 0.157, 0.045, RUBBER, 12, true);
  }

  // The rear ATX connector, two rows of crimp terminals.
  p.block(6.746, 1.278, -14.112, 6.036, 2.491, 1.85, 0.16, '#e4e9e5');
  p.box(6.746, 1.297, -13.161, 5.726, 2.092, 0.056, '#b0c3cb');

  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 10; i++) {
      const x = 4.269 + i * 0.55;
      const y = 0.831 + row * 0.892;
      p.box(x, y, -13.117, 0.428, 0.643, 0.089, '#4b6779');
      m.box(x, y, -13.056, 0.195, 0.37, 0.065, TIN);
      p.box(x, y, -13.017, 0.077, 0.211, 0.017, INK);
    }
  }
  p.box(6.746, 2.656, -13.776, 1.638, 0.328, 0.747, '#edf1e9');

  const wires: Paint[] = ['#1b3f9e', '#2f6bff', '#17233f', '#6c9bff'];

  for (let i = 0; i < 10; i++) {
    const x = 4.283 + i * 0.538;
    const rise = 5.7 + rng() * 1.77;
    const end = 9.81 + i * 0.19;
    p.tube(bezier(
      [x, 2.421, -14.174],
      [x, rise, -14.08],
      [end, rise + 0.63, -15.328],
      [end, 3.988 + i * 0.085, -16.245],
      10,
    ), 0.126, wires[i % wires.length]!, 6);
  }

  // Two tall memory modules, behind the hanging screen's reserved volume.
  for (let i = 0; i < 2; i++) {
    const z = -12.91 - i * 0.576;
    p.block(-0.828, 0.282, z, 5.143, 0.492, 0.435, 0.068, l.dark);
    p.box(-0.828, 1.679, z, 4.87, 2.431, 0.146, i === 0 ? maskDark(realm) : second);
    p.box(-0.828, 2.93, z, 4.78, 0.129, 0.223, i === 0 ? l.accent : CREAM);

    for (let j = 0; j < 6; j++) {
      const x = -2.802 + j * 0.792;
      p.box(x, 1.735, z + 0.115, 0.617, 1.352, 0.129, l.dark);
      p.box(x, 1.959, z + 0.185, 0.397, 0.052, 0.018, '#829eaa');
    }
    for (const s of [-1, 1]) {
      p.box(-0.828 + s * 2.534, 0.708, z, 0.21, 0.836, 0.459, CREAM);
    }
  }

  p.add(group, plasticMaterial, 'Case, cables, memory and I/O inserts');
  m.add(group, metalMaterial, 'Chassis, heat pipes and aluminium fins');
}

function tintRange(
  mesh: Mesh,
  ranges: Array<[number, number]>,
  value: Color,
): void {
  const attr = mesh.geometry.getAttribute('color');
  for (const [start, end] of ranges) {
    for (let i = start; i < end; i++) {
      attr.setXYZ(i, value.r, value.g, value.b);
    }
  }
  attr.needsUpdate = true;
}

export function buildPlace(realm: Realm): Place {
  const group = new Group();
  group.name = `Computer interior / ${realm}`;
  const shadows = new Batch();
  const units: Unit[] = [];

  chassis(group, realm);

  for (let i = 0; i < 8; i++) {
    const unit = constructUnit(i, realm);
    units.push(unit);
    group.add(unit.group);
    const [x, z] = SPOTS[i]!;
    shadowQuad(shadows, x, z + 0.05, 3.7, 2.96, 0.025);
  }

  const shadowMesh = shadows.add(
    group, softShadowMaterial(), 'Chassis and unit contact shadows', false, false,
  );
  if (shadowMesh) shadowMesh.renderOrder = 1;

  const engines = units.map(u => u.group);
  const statusOn = new Color('#4ce68d');
  const statusOff = new Color('#ef5545');
  const bandOff = new Color('#94b2c0');
  const bandOn = new Color('#a2f0d2');
  const scratch = new Color();

  let lastTime: number | undefined;
  let strikeAge = Infinity;
  let burst = 0;
  let activeTraces: TraceAnimation[] = [];

  function power(solved: boolean[]): void {
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      u.on = solved[i] === true;
      if (!u.on) u.speed = 0;

      if (u.bodyMesh) {
        tintRange(u.bodyMesh, u.indicators, u.on ? statusOn : statusOff);
        if (u.pulseBands.length) {
          tintRange(u.bodyMesh, u.pulseBands, u.on ? bandOn : bandOff);
        }
      }
    }
  }

  function findTraces(): TraceAnimation[] {
    // The ground and place are independently built scene siblings.
    // Resolve their relationship only when a successful step is struck.
    let node: Object3D | null = group.parent;
    while (node) {
      const matches: TraceAnimation[] = [];
      node.traverse(o => {
        const a = traceAnimations.get(o);
        if (a && a.realm === realm) matches.push(a);
      });
      if (matches.length) return matches;
      node = node.parent;
    }
    return [];
  }

  function strike(): void {
    for (const trace of activeTraces) trace.update(-1);
    activeTraces = findTraces();
    strikeAge = 0;
    burst = 1;
    for (const trace of activeTraces) trace.update(0);
  }

  function move(time: number): void {
    if (!Number.isFinite(time)) return;

    const dt = lastTime === undefined
      ? 0
      : Math.max(0, Math.min(0.1, time - lastTime));
    lastTime = time;

    if (strikeAge < 1.25) {
      strikeAge += dt;
      burst = Math.max(0, 1 - strikeAge / 1.25);
      const phase = strikeAge / 0.88;
      if (!activeTraces.length && phase < 0.12) activeTraces = findTraces();
      for (const trace of activeTraces) trace.update(phase);
      if (phase >= 1) activeTraces = [];
    } else {
      burst = 0;
    }

    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      if (!u.on) continue;

      const target = (0.55 + i * 0.03) * (1 + burst * 0.8);
      u.speed += (target - u.speed) * (1 - Math.exp(-dt * 6.2));

      for (let j = 0; j < u.rotors.length; j++) {
        const rotor = u.rotors[j]!;
        rotor.rotation.z = (rotor.rotation.z - dt * u.speed * (1 + j * 0.094)) % TAU;
      }

      if (u.bodyMesh && u.pulseBands.length) {
        const t = 0.5 + 0.5 * Math.sin(time * 3.13 + u.phase);
        scratch.copy(bandOff).lerp(bandOn, 0.33 + t * 0.67);
        scratch.multiplyScalar(1 + burst * 0.26);
        tintRange(u.bodyMesh, u.pulseBands, scratch);
      }
    }
  }

  power([]);
  return { group, engines, power, strike, move };
}

/* -------------------------------------------------------------------------- */
/* Station modules                                                             */
/* -------------------------------------------------------------------------- */

function dockPort(
  p: Batch, m: Batch,
  x: number, y: number, z: number,
  w: number, h: number, depth: number,
  tongue: Paint, contacts: number,
): void {
  m.box(x, y, z, w, h, depth, TIN);
  const face = z + depth / 2;
  p.box(x, y, face + 0.006, w - 0.065, h - 0.061, 0.018, INK);
  p.box(x, y - h * 0.094, face + 0.019, w * 0.757, h * 0.315, 0.018, tongue);
  for (let k = 0; k < contacts; k++) {
    m.box(
      x + ((k + 0.5) / contacts - 0.5) * w * 0.7,
      y - 0.003, face + 0.032,
      Math.min(0.028, w / contacts * 0.43), h * 0.116, 0.009, GOLD,
    );
  }
}

function dockBase(p: Batch, m: Batch, realm: Realm): void {
  const l = looks[realm];
  p.block(0, 0.073, 0, 2.45, 0.132, 2.45, 0.28, l.dark, 0.024);
  m.block(0, 0.153, 0, 2.416, 0.071, 2.416, 0.266, STEEL, 0.01);
  p.block(0, 0.211, 0, 2.377, 0.074, 2.377, 0.238, maskDark(realm), 0.009);
  p.block(0, 0.255, 0, 2.324, 0.03, 2.324, 0.214, l.ground, 0.005);

  // Flush mechanical details preserve the complete standing surface.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const z = -0.764 + j * 0.254;
      m.box(s * 1.168, 0.216, z, 0.082, 0.072, 0.128, GOLD);
    }
  }

  for (let i = 0; i < 10; i++) {
    m.box((i - 4.5) * 0.173, 0.139, 1.213, 0.098, 0.089, 0.037, GOLD);
  }

  for (const s of [-1, 1]) {
    p.box(s * 0.943, 0.152, 1.135, 0.16, 0.086, 0.09, l.accent);
    m.disc(s * 0.957, 0.27, 0.82, 0.057, TIN, 8);
    p.line(
      [s * 0.957 - 0.036, 0.82], [s * 0.957 + 0.036, 0.82],
      0.27, 0.012, INK,
    );
  }
}

function rearStick(
  p: Batch, m: Batch,
  x: number, z: number,
  w: number, height: number, paint: Paint,
): void {
  p.box(x, 0.373, z, w + 0.126, 0.206, 0.108, RUBBER);
  p.box(x, 0.442 + height / 2, z, w, height, 0.048, paint);
  p.box(x, 0.46 + height, z, w, 0.052, 0.071, CREAM);

  for (let i = 0; i < 5; i++) {
    const xx = x + ((i + 0.5) / 5 - 0.5) * w * 0.932;
    p.box(xx, 0.48 + height * 0.54, z + 0.039, w * 0.156, height * 0.57, 0.044, INK);
    m.box(xx, 0.571, z + 0.036, w * 0.124, 0.133, 0.034, GOLD);
  }
  for (const s of [-1, 1]) {
    p.box(x + s * (w / 2 + 0.027), 0.503, z, 0.078, 0.325, 0.126, CREAM);
  }
}

export function buildDock(id: StationId, realm: Realm): Group {
  const group = new Group();
  group.name = `Station / ${id}`;
  const p = new Batch();
  const m = new Batch();
  const l = looks[realm];
  const second = secondary(realm);
  dockBase(p, m, realm);

  switch (id) {
    case 'ask': {
      // An electret microphone capsule and three colour-coded audio sockets.
      p.box(-0.694, 0.697, -1.149, 0.492, 0.854, 0.146, l.dark);
      m.box(-0.694, 1.207, -1.147, 0.116, 0.456, 0.098, STEEL);
      m.cylinder(-0.694, 1.523, -1.157, 0.245, 0.124, TIN, 18, true);
      p.cylinder(-0.694, 1.523, -1.087, 0.206, 0.022, RUBBER, 16, true);
      m.ring(-0.694, 1.523, -1.069, 0.225, 0.196, 0.025, STEEL, 18, true);

      for (let row = -2; row <= 2; row++) {
        for (let col = -2; col <= 2; col++) {
          if (row * row + col * col > 5) continue;
          m.cylinder(-0.694 + col * 0.066, 1.523 + row * 0.066,
            -1.069, 0.015, 0.008, '#aec5ce', 6, true);
        }
      }

      p.box(0.378, 0.666, -1.163, 1.128, 0.789, 0.132, l.dark);
      const jackColors = ['#79caa6', '#ff8178', '#67bcef'];
      for (let j = 0; j < 3; j++) {
        const x = 0.007 + j * 0.37;
        m.cylinder(x, 0.697, -1.092, 0.167, 0.071, TIN, 12, true);
        p.ring(x, 0.697, -1.047, 0.146, 0.085, 0.039, jackColors[j]!, 12, true);
        p.cylinder(x, 0.697, -1.054, 0.083, 0.019, INK, 10, true);
      }
      break;
    }

    case 'memory': {
      rearStick(p, m, 0, -1.193, 1.978, 1.284, secondary(realm));
      rearStick(p, m, 0, -1.095, 1.897, 0.813, maskDark(realm));
      break;
    }

    case 'search': {
      p.box(-0.49, 0.975, -1.159, 0.977, 1.373, 0.119, maskDark(realm));
      m.ring(-0.49, 1.559, -1.09, 0.076, 0.038, 0.024, GOLD, 10, true);
      p.box(-0.491, 1.226, -1.074, 0.707, 0.382, 0.061, l.dark);
      p.box(-0.491, 0.749, -1.074, 0.707, 0.348, 0.061, INK);
      m.box(-0.491, 1.236, -1.036, 0.411, 0.045, 0.014, STEEL);

      for (let i = 0; i < 7; i++) {
        m.box(-0.79 + i * 0.1, 0.437, -1.066, 0.057, 0.158, 0.036, GOLD);
      }

      dockPort(p, m, 0.564, 0.751, -1.158, 0.826, 0.887, 0.159, '#75b99d', 8);
      p.box(0.564, 0.498, -1.055, 0.333, 0.196, 0.028, RUBBER);
      p.box(0.279, 1.087, -1.057, 0.107, 0.065, 0.029, GREEN);
      p.box(0.844, 1.087, -1.057, 0.107, 0.065, 0.029, PALE_GOLD);
      break;
    }

    case 'math': {
      // The integrated heat spreader is the plane beneath the robot.
      m.block(0, 0.264, 0, 2.207, 0.012, 2.207, 0.151, TIN, 0.002);
      p.box(0, 0.525, -1.174, 1.956, 0.502, 0.112, l.dark);
      for (let j = 0; j < 11; j++) {
        const x = (j - 5) * 0.166;
        m.box(x, 0.739, -1.158, 0.09, 0.827, 0.143, j % 2 ? TIN : STEEL);
      }
      m.box(0, 1.151, -1.159, 1.873, 0.074, 0.146, l.metal);
      p.box(0, 0.568, -1.086, 1.688, 0.099, 0.031, l.accent);
      break;
    }

    case 'tools': {
      p.box(0, 0.736, -1.172, 2.04, 0.915, 0.121, l.dark);
      dockPort(p, m, -0.523, 0.634, -1.115, 0.811, 0.361, 0.126, BLUE, 4);
      dockPort(p, m, -0.523, 1.039, -1.115, 0.811, 0.361, 0.126, l.accent, 4);

      for (let j = 0; j < 2; j++) {
        const y = 0.622 + j * 0.401;
        p.box(0.518, y, -1.114, 0.829, 0.322, 0.134, j === 0 ? RED : second);
        p.box(0.518, y, -1.039, 0.685, 0.164, 0.027, INK);
        for (let k = 0; k < 5; k++) {
          m.box(0.292 + k * 0.112, y, -1.021, 0.044, 0.074, 0.014, GOLD);
        }
      }

      for (let j = 0; j < 3; j++) {
        const x = -0.411 + j * 0.284;
        p.tube(bezier(
          [x, 1.171, -1.174],
          [x - 0.086, 1.794 + j * 0.083, -1.17],
          [0.47 + j * 0.174, 1.848 + j * 0.082, -1.175],
          [0.528 + j * 0.157, 1.151, -1.174],
          8,
        ), 0.036, [RED, GOLD, second][j]!, 5);
      }
      break;
    }

    case 'check': {
      p.box(-0.23, 0.872, -1.16, 1.222, 1.15, 0.11, maskDark(realm));
      p.box(-0.23, 0.897, -1.077, 0.817, 0.809, 0.075, l.dark);
      m.cylinder(-0.482, 1.123, -1.033, 0.042, 0.014, TIN, 8, true);

      for (const s of [-1, 1]) {
        for (let j = 0; j < 5; j++) {
          m.box(-0.23 + s * 0.458, 0.586 + j * 0.155, -1.064, 0.143, 0.057, 0.052, TIN);
        }
      }

      for (let j = 0; j < 3; j++) {
        const x = 0.545 + j * 0.215;
        const h = 0.892 + j * 0.165;
        p.box(x, 0.473, -1.131, 0.168, 0.347, 0.154, j === 0 ? RED : l.dark);
        m.cylinder(x, 0.598 + h / 2, -1.131, 0.048, h, GOLD, 8);
        m.lathe(x, 0.598 + h, -1.131,
          [[0.048, 0], [0.015, 0.132], [0, 0.149]], TIN, 8);
      }
      break;
    }

    case 'answer': {
      p.box(0, 0.867, -1.171, 2.037, 1.177, 0.132, l.dark);
      dockPort(p, m, 0, 1.138, -1.115, 1.656, 0.437, 0.132, second, 12);
      dockPort(p, m, 0, 0.562, -1.115, 1.432, 0.408, 0.132, RUBBER, 10);

      for (const s of [-1, 1]) {
        m.cylinder(s * 0.901, 0.566, -1.079, 0.092, 0.093, TIN, 6, true);
        p.cylinder(s * 0.901, 0.566, -1.026, 0.038, 0.017, INK, 6, true);
      }
      p.box(0, 1.509, -1.155, 1.863, 0.112, 0.147, l.accent);
      for (let j = 0; j < 5; j++) {
        m.box((j - 2) * 0.236, 1.51, -1.075, 0.125, 0.043, 0.016, TIN);
      }
      break;
    }
  }

  p.add(group, plasticMaterial, `${id} housing`, true);
  m.add(group, metalMaterial, `${id} contacts`, true);

  const shadow = contactShadow(2.85, 2.85, 0.29);
  shadow.position.y = 0.027;
  shadow.name = 'Dock contact shadow';
  group.add(shadow);
  return group;
}
