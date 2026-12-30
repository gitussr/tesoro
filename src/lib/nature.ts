import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  RGBAFormat,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  UnsignedByteType,
  Vector3,
} from 'three';
import { surface } from './surfaces';
import type { SurfaceKind } from './surfaces';

export interface Nature {
  group: Group;
  /** Absolute time in seconds. */
  move(time: number): void;
}

const TAU = Math.PI * 2;
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);

function randomSource(seed: number): () => number {
  let state = (seed ^ 0x9e3779b9) >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(x: number, low = 0, high = 1): number {
  return Math.max(low, Math.min(high, x));
}

function smooth(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function point(x: number, y: number, z: number): Vector3 {
  return new Vector3(x, y, z);
}

function colored(hex: string, brightness = 1): Color {
  return new Color(hex).multiplyScalar(brightness);
}

function varied(
  start: string,
  end: string,
  random: () => number,
): Color {
  return new Color(start)
    .lerp(new Color(end), random())
    .multiplyScalar(0.89 + random() * 0.21);
}

type UV = readonly [number, number];

interface Vertex {
  p: Vector3;
  uv: UV;
  color: Color;
  alpha: number;
}

function vertex(
  p: Vector3,
  u: number,
  v: number,
  color: Color,
  alpha = 1,
): Vertex {
  return { p, uv: [u, v], color, alpha };
}

/**
 * A compact geometry accumulator. Geometry with the same material is
 * emitted as one mesh, including disconnected stones, stems and boards.
 */
class Batch {
  private readonly positions: number[] = [];
  private readonly texcoords: number[] = [];
  private readonly colors: number[] = [];
  private readonly normals: number[] = [];

  constructor(private readonly includeAlpha = false) {}

  get empty(): boolean {
    return this.positions.length === 0;
  }

  private write(v: Vertex, normal: Vector3): void {
    this.positions.push(v.p.x, v.p.y, v.p.z);
    this.texcoords.push(v.uv[0], v.uv[1]);
    this.colors.push(v.color.r, v.color.g, v.color.b);

    if (this.includeAlpha) this.colors.push(v.alpha);

    this.normals.push(normal.x, normal.y, normal.z);
  }

  triangle(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    na?: Vector3,
    nb?: Vector3,
    nc?: Vector3,
  ): void {
    const normal = na ?? new Vector3()
      .subVectors(b.p, a.p)
      .cross(new Vector3().subVectors(c.p, a.p))
      .normalize();

    this.write(a, normal);
    this.write(b, nb ?? normal);
    this.write(c, nc ?? normal);
  }

  quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex): void {
    this.triangle(a, b, c);
    this.triangle(b, d, c);
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();

    geometry.setAttribute(
      'position',
      new Float32BufferAttribute(this.positions, 3),
    );
    geometry.setAttribute(
      'normal',
      new Float32BufferAttribute(this.normals, 3),
    );
    geometry.setAttribute(
      'uv',
      new Float32BufferAttribute(this.texcoords, 2),
    );
    geometry.setAttribute(
      'color',
      new Float32BufferAttribute(this.colors, this.includeAlpha ? 4 : 3),
    );

    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    return geometry;
  }
}

const materialCache = new Map<string, MeshStandardMaterial>();

function material(
  kind: SurfaceKind,
  tint = '#ffffff',
  twoSided = false,
): MeshStandardMaterial {
  const key = `${kind}/${tint}/${twoSided ? 1 : 0}`;
  const existing = materialCache.get(key);
  if (existing) return existing;

  const result = surface(kind, { color: tint });
  result.vertexColors = true;

  if (twoSided) result.side = DoubleSide;

  materialCache.set(key, result);
  return result;
}

function addBatch(
  group: Group,
  batch: Batch,
  mat: MeshStandardMaterial,
  name: string,
  cast = true,
  receive = true,
): Mesh {
  const mesh = new Mesh(batch.geometry(), mat);
  mesh.name = name;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  group.add(mesh);
  return mesh;
}

function staticNature(group: Group): Nature {
  return {
    group,
    move(_time: number): void {
      // Static geometry has no per-frame work.
    },
  };
}

interface RingPoint {
  p: Vector3;
  color: Color;
}

type Ring = RingPoint[];

/**
 * Rings run clockwise when seen from above.
 * The top-facing cap therefore reverses their winding.
 */
function cap(
  batch: Batch,
  ring: Ring,
  center: Vector3,
  centerColor: Color,
  uvScale: number,
  upward = true,
): void {
  const middle = vertex(
    center,
    center.x * uvScale,
    center.z * uvScale,
    centerColor,
  );

  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;

    const va = vertex(a.p, a.p.x * uvScale, a.p.z * uvScale, a.color);
    const vb = vertex(b.p, b.p.x * uvScale, b.p.z * uvScale, b.color);

    if (upward) {
      batch.triangle(middle, vb, va);
    } else {
      batch.triangle(middle, va, vb);
    }
  }
}

function connectRings(
  batch: Batch,
  upper: Ring,
  lower: Ring,
  uvScale = 1,
  verticalScale = uvScale,
): void {
  let distance = 0;

  for (let i = 0; i < upper.length; i++) {
    const j = (i + 1) % upper.length;
    const a = upper[i]!;
    const b = upper[j]!;
    const c = lower[i]!;
    const d = lower[j]!;

    const next = distance + a.p.distanceTo(b.p) * uvScale;

    batch.quad(
      vertex(a.p, distance, a.p.y * verticalScale, a.color),
      vertex(b.p, next, b.p.y * verticalScale, b.color),
      vertex(c.p, distance, c.p.y * verticalScale, c.color),
      vertex(d.p, next, d.p.y * verticalScale, d.color),
    );

    distance = next;
  }
}

/**
 * A tapered polygonal tube between arbitrary points.
 * Smooth radial normals preserve the shading of slim branches and rope.
 */
function tube(
  batch: Batch,
  start: Vector3,
  end: Vector3,
  radius0: number,
  radius1: number,
  sides: number,
  color0: Color,
  color1: Color = color0,
  uvScale = 1,
  phase = 0,
  closed = false,
): void {
  const direction = new Vector3().subVectors(end, start);
  const length = direction.length();
  if (length < 0.00001) return;

  direction.multiplyScalar(1 / length);

  const basis = Math.abs(direction.y) > 0.88 ? SIDE : UP;
  const axisX = new Vector3().crossVectors(direction, basis).normalize();
  const axisZ = new Vector3().crossVectors(axisX, direction).normalize();

  const lower: Vector3[] = [];
  const upper: Vector3[] = [];
  const normals: Vector3[] = [];

  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * TAU + phase;
    const radial = axisX.clone().multiplyScalar(Math.cos(angle))
      .addScaledVector(axisZ, Math.sin(angle));

    lower.push(start.clone().addScaledVector(radial, radius0));
    upper.push(end.clone().addScaledVector(radial, radius1));
    normals.push(
      radial.clone()
        .addScaledVector(direction, (radius0 - radius1) / length)
        .normalize(),
    );
  }

  const circumference = TAU * Math.max(radius0, radius1) * uvScale;

  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const u0 = (i / sides) * circumference;
    const u1 = ((i + 1) / sides) * circumference;
    const v = length * uvScale;

    const a = vertex(upper[i]!, u0, v, color1);
    const b = vertex(upper[j]!, u1, v, color1);
    const c = vertex(lower[i]!, u0, 0, color0);
    const d = vertex(lower[j]!, u1, 0, color0);

    batch.triangle(a, b, c, normals[i]!, normals[j]!, normals[i]!);
    batch.triangle(b, d, c, normals[j]!, normals[j]!, normals[i]!);

    if (closed) {
      batch.triangle(vertex(end, 0.5, 0.5, color1), b, a);
      batch.triangle(vertex(start, 0.5, 0.5, color0), c, d);
    }
  }
}

interface OutlinePoint {
  x: number;
  z: number;
}

/**
 * Rounded rectangle with straight-edge subdivisions. The cardinal limits
 * are exactly ±width/2 and ±depth/2.
 */
function roundedOutline(
  width: number,
  depth: number,
  radius: number,
  cornerSteps: number,
  spacing: number,
): OutlinePoint[] {
  const hx = width / 2;
  const hz = depth / 2;
  const r = Math.min(radius, hx, hz);
  const result: OutlinePoint[] = [];

  const centers: ReadonlyArray<readonly [number, number]> = [
    [hx - r, hz - r],
    [-hx + r, hz - r],
    [-hx + r, -hz + r],
    [hx - r, -hz + r],
  ];

  for (let k = 0; k < 4; k++) {
    const center = centers[k]!;
    const next = centers[(k + 1) % 4]!;
    const start = k * Math.PI / 2;
    const end = start + Math.PI / 2;

    for (let j = 0; j <= cornerSteps; j++) {
      const angle = mix(start, end, j / cornerSteps);

      result.push({
        x: center[0] + Math.cos(angle) * r,
        z: center[1] + Math.sin(angle) * r,
      });
    }

    const x0 = center[0] + Math.cos(end) * r;
    const z0 = center[1] + Math.sin(end) * r;
    const x1 = next[0] + Math.cos(end) * r;
    const z1 = next[1] + Math.sin(end) * r;

    const segments = Math.max(
      1,
      Math.min(16, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / spacing)),
    );

    for (let j = 1; j < segments; j++) {
      result.push({
        x: mix(x0, x1, j / segments),
        z: mix(z0, z1, j / segments),
      });
    }
  }

  return result;
}

export function buildIsland(
  width: number,
  depth: number,
  seed: number,
  tint: string,
): Nature {
  const group = new Group();
  group.name = `Floating island ${seed}`;

  const random = randomSource(seed);
  const w = Math.max(0.01, width);
  const d = Math.max(0.01, depth);
  const span = Math.min(w, d);

  const outline = roundedOutline(
    w,
    d,
    Math.min(0.58, span * 0.16),
    4,
    0.62,
  );

  const lawn = new Batch();
  const earth = new Batch();
  const rock = new Batch();

  const top: Ring = [];
  const lip: Ring = [];
  const turf: Ring = [];
  const soil: Ring = [];
  const ledge: Ring = [];
  const middle: Ring = [];
  const lower: Ring = [];
  const bottom: Ring = [];

  const thickness = clamp(span * 0.43, 0.65, 2.4);

  const erosion = outline.map(() => random());
  const strata = outline.map(() => random());
  const centerShiftX = (random() - 0.5) * w * 0.11;
  const centerShiftZ = (random() - 0.5) * d * 0.11;

  for (let i = 0; i < outline.length; i++) {
    const p = outline[i]!;
    const previous = (i + outline.length - 1) % outline.length;
    const next = (i + 1) % outline.length;

    const wear =
      erosion[previous]! * 0.22 +
      erosion[i]! * 0.56 +
      erosion[next]! * 0.22;

    const ridge = strata[i]!;
    const angle = Math.atan2(p.z / d, p.x / w);
    const bigShape = Math.sin(angle * 3 + seed * 0.17) * 0.045;
    const edgeLight = 0.91 + random() * 0.10;

    top.push({
      p: point(p.x, 0, p.z),
      color: colored('#ffffff', edgeLight),
    });

    lip.push({
      p: point(
        p.x * 0.999,
        -0.035 - wear * 0.018,
        p.z * 0.999,
      ),
      color: colored('#dae3ad', 0.85 + random() * 0.12),
    });

    turf.push({
      p: point(
        p.x * (0.993 - wear * 0.009),
        -0.102 - wear * 0.079,
        p.z * (0.993 - wear * 0.009),
      ),
      color: colored('#a4ac69', 0.78 + random() * 0.15),
    });

    soil.push({
      p: point(
        p.x * (0.965 - ridge * 0.024),
        -0.23 - wear * 0.11,
        p.z * (0.965 - ridge * 0.024),
      ),
      color: colored('#a17b55', 0.78 + random() * 0.21),
    });

    ledge.push({
      p: point(
        p.x * (0.93 + ridge * 0.041),
        -0.34 - ridge * 0.12,
        p.z * (0.93 + ridge * 0.041),
      ),
      color: colored('#79634d', 0.78 + random() * 0.20),
    });

    const middleScale = 0.78 + wear * 0.14 + bigShape;
    const lowerScale = 0.44 + ridge * 0.22 + bigShape;

    middle.push({
      p: point(
        p.x * middleScale + centerShiftX * 0.25,
        -0.44 - thickness * (0.20 + ridge * 0.17),
        p.z * middleScale + centerShiftZ * 0.25,
      ),
      color: colored('#a39b88', 0.74 + random() * 0.25),
    });

    lower.push({
      p: point(
        p.x * lowerScale + centerShiftX * 0.6,
        -0.46 - thickness * (0.50 + wear * 0.23),
        p.z * lowerScale + centerShiftZ * 0.6,
      ),
      color: colored('#8b887e', 0.65 + random() * 0.23),
    });

    const tipScale = 0.15 + ridge * 0.16;

    bottom.push({
      p: point(
        p.x * tipScale + centerShiftX,
        -0.47 - thickness * (0.77 + ridge * 0.19),
        p.z * tipScale + centerShiftZ,
      ),
      color: colored('#76776d', 0.59 + random() * 0.19),
    });
  }

  cap(lawn, top, point(0, 0, 0), colored('#ffffff'), 0.62);
  connectRings(lawn, top, lip, 0.62, 1.2);
  connectRings(lawn, lip, turf, 0.62, 1.2);

  const brownTurf = turf.map((entry) => ({
    p: entry.p,
    color: colored('#b59366', 0.83 + random() * 0.14),
  }));

  connectRings(earth, brownTurf, soil, 1.18, 1.4);
  connectRings(earth, soil, ledge, 1.18, 1.4);

  const rockLedge = ledge.map((entry) => ({
    p: entry.p,
    color: colored('#a79c86', 0.77 + random() * 0.22),
  }));

  connectRings(rock, rockLedge, middle, 0.71, 0.85);
  connectRings(rock, middle, lower, 0.71, 0.85);
  connectRings(rock, lower, bottom, 0.71, 0.85);

  cap(
    rock,
    bottom,
    point(centerShiftX, -0.47 - thickness * 1.06, centerShiftZ),
    colored('#666b62', 0.65),
    0.71,
    false,
  );

  // Outcrops share the main cliff draw call. Their uneven, offset tips
  // break the otherwise continuous tapered silhouette.
  const outcrops = Math.min(17, Math.max(4, Math.floor((w + d) * 0.82)));

  for (let k = 0; k < outcrops; k++) {
    const index = Math.floor(random() * lower.length);
    const anchor = lower[index]!.p;
    const base = anchor.clone().multiplyScalar(0.86);
    base.y = anchor.y + thickness * 0.17;

    const end = point(
      anchor.x * (0.69 + random() * 0.17),
      anchor.y - thickness * (0.17 + random() * 0.39),
      anchor.z * (0.69 + random() * 0.17),
    );

    const radius = Math.min(span * 0.085, 0.16 + random() * 0.27);

    tube(
      rock,
      base,
      end,
      radius,
      radius * (0.06 + random() * 0.22),
      5,
      colored('#918d81', 0.77 + random() * 0.14),
      colored('#686d65', 0.67),
      1.15,
      random() * TAU,
      true,
    );
  }

  // Short exposed roots hang below the turf line.
  const rootCount = Math.min(32, Math.floor((w + d) * 1.5));

  for (let k = 0; k < rootCount; k++) {
    const i = Math.floor(random() * turf.length);
    const root = turf[i]!.p;
    const length = 0.08 + random() * 0.19;
    const end = point(
      root.x * 0.986 + (random() - 0.5) * 0.044,
      root.y - length,
      root.z * 0.986 + (random() - 0.5) * 0.044,
    );

    tube(
      earth,
      root,
      end,
      0.009 + random() * 0.009,
      0.002,
      3,
      colored('#98734b'),
      colored('#765537'),
      2,
    );
  }

  addBatch(group, lawn, material('grass', tint), 'Grass and turf');
  addBatch(group, earth, material('soil'), 'Exposed soil and roots');
  addBatch(group, rock, material('rock'), 'Eroded cliff and hanging rock');

  return staticNature(group);
}

interface WindMaterial {
  material: MeshStandardMaterial;
  time: { value: number };
}

/**
 * Wind runs in the vertex shader. Instance transforms are uploaded once.
 * The displacement is small enough to keep roots visibly anchored.
 */
function windMaterial(
  kind: 'grass' | 'leaves',
  amplitude: number,
  speed: number,
  seed: number,
): WindMaterial {
  const mat = surface(kind);
  mat.vertexColors = true;
  mat.side = DoubleSide;

  const time = { value: 0 };
  const phase = (seed >>> 0) % 997;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms['natureTime'] = time;
    shader.uniforms['naturePhase'] = { value: phase * 0.071 };

    shader.vertexShader = `
      uniform float natureTime;
      uniform float naturePhase;
    ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
        #include <begin_vertex>

        vec3 natureOrigin = instanceMatrix[3].xyz;
        float natureWave =
          sin(natureTime * ${speed.toFixed(3)}
            + natureOrigin.x * 1.73
            + natureOrigin.z * 1.19
            + naturePhase)
          + 0.38 * sin(natureTime * ${(speed * 1.71).toFixed(3)}
            - natureOrigin.z * 2.21
            + natureOrigin.x * 0.86
            + naturePhase);

        float natureWeight = ${
          kind === 'grass'
            ? 'clamp(position.y * 7.0, 0.0, 1.0)'
            : 'clamp(0.48 + position.y * 0.55, 0.0, 1.0)'
        };

        transformed.x += natureWave * natureWeight * ${amplitude.toFixed(4)};
        transformed.z += natureWave * natureWeight * ${(amplitude * 0.37).toFixed(4)};
      `,
    );
  };

  mat.customProgramCacheKey = () =>
    `nature-wind-${kind}-${amplitude}-${speed}`;

  return { material: mat, time };
}

let tuftGeometry: BufferGeometry | undefined;

function getTuftGeometry(): BufferGeometry {
  if (tuftGeometry) return tuftGeometry;

  const batch = new Batch();
  const random = randomSource(8197);

  for (let blade = 0; blade < 5; blade++) {
    const angle = blade * 2.39996 + random() * 0.39;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const height = 0.085 + random() * 0.092;
    const width = 0.009 + random() * 0.008;
    const bend = 0.024 + random() * 0.049;

    const x = dx * random() * 0.035;
    const z = dz * random() * 0.035;

    const rootColor = colored('#83955b', 0.79);
    const middleColor = colored('#c5d28a', 0.95);
    const tipColor = colored('#e4e5a2', 1.05);

    const a = vertex(
      point(x - dz * width, -0.003, z + dx * width),
      0.18, 0, rootColor,
    );
    const b = vertex(
      point(x + dz * width, -0.003, z - dx * width),
      0.82, 0, rootColor,
    );

    const mx = x + dx * bend * 0.32;
    const mz = z + dz * bend * 0.32;

    const c = vertex(
      point(mx - dz * width * 0.64, height * 0.57, mz + dx * width * 0.64),
      0.26, 0.56, middleColor,
    );
    const d = vertex(
      point(mx + dz * width * 0.64, height * 0.57, mz - dx * width * 0.64),
      0.74, 0.56, middleColor,
    );

    const tip = vertex(
      point(x + dx * bend, height, z + dz * bend),
      0.5, 1, tipColor,
    );

    batch.quad(a, b, c, d);
    batch.triangle(c, d, tip);
  }

  tuftGeometry = batch.geometry();
  return tuftGeometry;
}

let pebbleGeometry: BufferGeometry | undefined;

function getPebbleGeometry(): BufferGeometry {
  if (pebbleGeometry) return pebbleGeometry;

  const geometry = new IcosahedronGeometry(1, 0);
  const position = geometry.getAttribute('position');
  const colors: number[] = [];

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);

    // A continuous deformation keeps duplicate face vertices coincident.
    const scale = 1 + Math.sin(x * 7.1 + z * 4.7 + y * 2.2) * 0.115;

    position.setXYZ(i, x * scale, y * scale, z * scale);

    const light = 0.79 + (y + 1) * 0.105;
    colors.push(light, light, light * 0.97);
  }

  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  pebbleGeometry = geometry;
  return geometry;
}

function insideRoundedTop(
  x: number,
  z: number,
  width: number,
  depth: number,
  margin: number,
): boolean {
  const radius = Math.min(0.58, Math.min(width, depth) * 0.16);
  const hx = width * 0.5 - margin;
  const hz = depth * 0.5 - margin;

  if (hx <= 0 || hz <= 0) return false;
  if (Math.abs(x) > hx || Math.abs(z) > hz) return false;

  const r = Math.max(0, radius - margin);
  const dx = Math.max(0, Math.abs(x) - hx + r);
  const dz = Math.max(0, Math.abs(z) - hz + r);

  return dx * dx + dz * dz <= r * r + 1e-8;
}

function flower(
  batch: Batch,
  x: number,
  z: number,
  random: () => number,
): void {
  const height = 0.105 + random() * 0.109;
  const lean = (random() - 0.5) * 0.048;
  const root = point(x, -0.003, z);
  const head = point(x + lean, height, z + lean * 0.65);

  tube(
    batch,
    root,
    head,
    0.0043,
    0.0027,
    3,
    colored('#537438'),
    colored('#92a657'),
    2,
  );

  const palette = ['#fff0c4', '#f4ce57', '#f2e8d1', '#e8a460'];
  const petal = colored(palette[Math.floor(random() * palette.length)]!);
  const center = colored('#c6832e');
  const radius = 0.021 + random() * 0.017;
  const phase = random() * TAU;

  for (let i = 0; i < 5; i++) {
    const angle = phase + (i / 5) * TAU;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);

    const left = point(
      head.x + dx * radius * 0.56 - dz * radius * 0.35,
      head.y + 0.003,
      head.z + dz * radius * 0.56 + dx * radius * 0.35,
    );
    const right = point(
      head.x + dx * radius * 0.56 + dz * radius * 0.35,
      head.y + 0.003,
      head.z + dz * radius * 0.56 - dx * radius * 0.35,
    );
    const tip = point(
      head.x + dx * radius,
      head.y + 0.006 + random() * 0.004,
      head.z + dz * radius,
    );

    const middle = vertex(head, 0.5, 0, center);
    const a = vertex(left, 0, 0.6, petal);
    const b = vertex(right, 1, 0.6, petal);
    const c = vertex(tip, 0.5, 1, petal);

    batch.triangle(middle, a, b);
    batch.triangle(a, c, b);
  }

  const leaf = colored('#8ca64f');
  const midpoint = root.clone().lerp(head, 0.47);

  batch.triangle(
    vertex(midpoint, 0.5, 0, leaf),
    vertex(point(midpoint.x + 0.024, midpoint.y + 0.014, midpoint.z - 0.012), 0, 0.5, leaf),
    vertex(point(midpoint.x + 0.048, midpoint.y + 0.026, midpoint.z + 0.004), 0.5, 1, leaf),
  );
}

export function buildMeadow(
  width: number,
  depth: number,
  seed: number,
  free: (x: number, z: number) => boolean,
): Nature {
  const group = new Group();
  group.name = `Meadow ${seed}`;

  const random = randomSource(seed ^ 0x145a38);
  const area = Math.max(0, width * depth);

  const tuftLimit = Math.min(480, Math.floor(area * 9));
  const stoneLimit = Math.min(65, Math.floor(area * 0.82));
  const flowerLimit = Math.min(58, Math.floor(area * 0.92));

  const wind = windMaterial('grass', 0.017, 1.68, seed);
  const dummy = new Object3D();

  const tufts = new InstancedMesh(
    getTuftGeometry(),
    wind.material,
    Math.max(1, tuftLimit),
  );

  const pebbles = new InstancedMesh(
    getPebbleGeometry(),
    material('stone'),
    Math.max(1, stoneLimit),
  );

  const flowers = new Batch();

  let tuftCount = 0;
  let stoneCount = 0;
  let flowerCount = 0;

  function allowed(x: number, z: number, radius: number): boolean {
    return (
      insideRoundedTop(x, z, width, depth, radius) &&
      free(x, z) &&
      free(x + radius, z) &&
      free(x - radius, z) &&
      free(x, z + radius) &&
      free(x, z - radius)
    );
  }

  // Clustered distribution leaves readable negative space between patches.
  const patchCount = Math.max(1, Math.ceil(tuftLimit / 7));

  for (let p = 0; p < patchCount * 2 && tuftCount < tuftLimit; p++) {
    const cx = (random() - 0.5) * width;
    const cz = (random() - 0.5) * depth;
    const cluster = 3 + Math.floor(random() * 9);
    const spread = 0.14 + random() * 0.37;

    const patchColor = varied('#729747', '#a6b760', random);

    for (let j = 0; j < cluster && tuftCount < tuftLimit; j++) {
      const angle = random() * TAU;
      const distance = Math.sqrt(random()) * spread;
      const x = cx + Math.cos(angle) * distance;
      const z = cz + Math.sin(angle) * distance;
      const size = 0.63 + random() * 0.72;

      if (!allowed(x, z, 0.073 * size)) continue;

      dummy.position.set(x, 0.001, z);
      dummy.rotation.set(0, random() * TAU, 0);
      dummy.scale.set(size, size * (0.73 + random() * 0.49), size);
      dummy.updateMatrix();

      tufts.setMatrixAt(tuftCount, dummy.matrix);
      tufts.setColorAt(
        tuftCount,
        patchColor.clone().multiplyScalar(0.88 + random() * 0.24),
      );

      tuftCount++;
    }
  }

  for (let i = 0; i < stoneLimit * 3 && stoneCount < stoneLimit; i++) {
    const x = (random() - 0.5) * width;
    const z = (random() - 0.5) * depth;
    const radius = 0.019 + Math.pow(random(), 1.8) * 0.079;

    if (!allowed(x, z, radius * 1.35)) continue;

    dummy.position.set(x, radius * 0.16, z);
    dummy.rotation.set(
      (random() - 0.5) * 0.38,
      random() * TAU,
      (random() - 0.5) * 0.33,
    );
    dummy.scale.set(
      radius * (0.81 + random() * 0.53),
      radius * (0.42 + random() * 0.33),
      radius * (0.72 + random() * 0.36),
    );
    dummy.updateMatrix();

    pebbles.setMatrixAt(stoneCount, dummy.matrix);
    pebbles.setColorAt(
      stoneCount,
      varied('#827d69', '#b6b09a', random),
    );

    stoneCount++;
  }

  for (let i = 0; i < flowerLimit * 3 && flowerCount < flowerLimit; i++) {
    const x = (random() - 0.5) * width;
    const z = (random() - 0.5) * depth;

    if (!allowed(x, z, 0.065)) continue;

    flower(flowers, x, z, random);
    flowerCount++;
  }

  if (tuftCount > 0) {
    tufts.count = tuftCount;
    tufts.name = 'Windblown grass tufts';
    tufts.receiveShadow = true;
    tufts.castShadow = false;
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    tufts.computeBoundingSphere();
    group.add(tufts);
  }

  if (stoneCount > 0) {
    pebbles.count = stoneCount;
    pebbles.name = 'Scattered weathered pebbles';
    pebbles.receiveShadow = true;
    pebbles.castShadow = false;
    pebbles.instanceMatrix.needsUpdate = true;
    if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
    pebbles.computeBoundingSphere();
    group.add(pebbles);
  }

  if (!flowers.empty) {
    addBatch(
      group,
      flowers,
      material('leaves', '#ffffff', true),
      'Wildflowers and stems',
      false,
      true,
    );
  }

  return {
    group,
    move(time: number): void {
      wind.time.value = time;
    },
  };
}

const crownGeometryCache = new Map<string, BufferGeometry>();

/**
 * Each foliage instance combines a shaded interior with folded outer
 * sprays. This gives a broken silhouette without transparent leaf sorting.
 */
function crownGeometry(pine: boolean): BufferGeometry {
  const key = pine ? 'pine' : 'leaf';
  const cached = crownGeometryCache.get(key);
  if (cached) return cached;

  const batch = new Batch();
  const random = randomSource(pine ? 314159 : 271828);

  const top: Ring = [];
  const middle: Ring = [];
  const low: Ring = [];

  const sides = pine ? 6 : 5;

  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * TAU;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const radius = 0.66 + random() * 0.19;

    top.push({
      p: point(dx * 0.33, 0.46 + random() * 0.13, dz * 0.33),
      color: colored('#d4e1a4'),
    });

    middle.push({
      p: point(dx * radius, random() * 0.14 - 0.09, dz * radius),
      color: colored('#a6bd78'),
    });

    low.push({
      p: point(dx * 0.45, -0.32 - random() * 0.15, dz * 0.45),
      color: colored('#718d58'),
    });
  }

  cap(batch, top, point(0, pine ? 0.91 : 0.66, 0), colored('#dae5aa'), 0.67);
  connectRings(batch, top, middle, 0.8);
  connectRings(batch, middle, low, 0.8);
  cap(batch, low, point(0, -0.53, 0), colored('#68814e'), 0.67, false);

  const sprays = pine ? 9 : 7;

  for (let i = 0; i < sprays; i++) {
    const angle = i * 2.39996 + random() * 0.4;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const y = random() * 0.59 - 0.23;
    const length = 0.82 + random() * 0.35;
    const width = pine ? 0.18 : 0.24 + random() * 0.13;

    const root = point(dx * 0.27, y + 0.08, dz * 0.27);
    const tip = point(
      dx * length,
      y + (pine ? -0.25 : random() * 0.14),
      dz * length,
    );

    const left = point(
      dx * 0.69 - dz * width,
      y - 0.03,
      dz * 0.69 + dx * width,
    );
    const right = point(
      dx * 0.69 + dz * width,
      y - 0.03,
      dz * 0.69 - dx * width,
    );

    const fold = point(dx * 0.66, y + 0.13, dz * 0.66);
    const dark = colored('#91a96b');
    const light = colored('#d5e29d', 0.92 + random() * 0.13);

    const a = vertex(root, 0.5, 0, dark);
    const b = vertex(left, 0, 0.5, light);
    const c = vertex(right, 1, 0.5, light);
    const d = vertex(fold, 0.5, 0.48, light);
    const e = vertex(tip, 0.5, 1, light);

    batch.triangle(a, b, d);
    batch.triangle(a, d, c);
    batch.triangle(b, e, d);
    batch.triangle(d, e, c);
  }

  const geometry = batch.geometry();
  crownGeometryCache.set(key, geometry);
  return geometry;
}

interface FoliagePlacement {
  position: Vector3;
  scale: Vector3;
  rotation: Vector3;
  color: Color;
}

export function buildTree(seed: number): Nature {
  const group = new Group();
  const random = randomSource(seed ^ 0x703a21);
  const species = ((Math.trunc(seed) % 3) + 3) % 3;

  const pine = species === 0;
  const birch = species === 1;

  group.name = pine ? 'Mountain pine' : birch ? 'Silver birch' : 'Broadleaf tree';

  const wood = new Batch();
  const marks = new Batch();
  const foliage: FoliagePlacement[] = [];

  const height = 1.82 + random() * 0.15;
  const trunkHeight = pine ? height * 0.93 : height * 0.72;
  const trunkRadius = pine ? 0.083 : birch ? 0.056 : 0.095;

  const leanX = (random() - 0.5) * 0.22;
  const leanZ = (random() - 0.5) * 0.18;
  const bend = random() * TAU;

  const barkBase = birch ? '#ddd4b5' : pine ? '#795639' : '#70503a';
  const barkTip = birch ? '#eee4cb' : pine ? '#92704a' : '#96704b';

  const trunk: Vector3[] = [];
  const trunkSegments = 6;

  function trunkPoint(t: number): Vector3 {
    return point(
      leanX * t + Math.sin(t * 4.5 + bend) * 0.052 * t,
      t * trunkHeight,
      leanZ * t + Math.cos(t * 3.8 + bend) * 0.042 * t,
    );
  }

  function trunkSize(t: number): number {
    return trunkRadius * (1.12 - t * 0.89) *
      (1 + 0.24 * Math.exp(-t * 18));
  }

  for (let i = 0; i <= trunkSegments; i++) {
    trunk.push(trunkPoint(i / trunkSegments));
  }

  for (let i = 0; i < trunkSegments; i++) {
    const t0 = i / trunkSegments;
    const t1 = (i + 1) / trunkSegments;

    tube(
      wood,
      trunk[i]!,
      trunk[i + 1]!,
      trunkSize(t0),
      trunkSize(t1) * 1.04,
      7,
      colored(barkBase).lerp(colored(barkTip), t0),
      colored(barkBase).lerp(colored(barkTip), t1),
      2.7,
      0.18,
      i === trunkSegments - 1,
    );
  }

  // Buttress roots emerge from the ground rather than a cylindrical base.
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * TAU + random() * 0.35;
    const reach = trunkRadius * (1.6 + random() * 1.45);

    tube(
      wood,
      trunkPoint(0.087),
      point(Math.cos(angle) * reach, -0.012, Math.sin(angle) * reach),
      trunkRadius * 0.52,
      0.012,
      5,
      colored(barkBase, 0.87),
      colored(barkBase, 0.68),
      2.7,
    );
  }

  if (birch) {
    for (let i = 0; i < 23; i++) {
      const t = 0.05 + random() * 0.81;
      const center = trunkPoint(t);
      const angle = random() * TAU;
      const r = trunkSize(t) * 1.025;
      const arc = 0.18 + random() * 0.66;
      const h = 0.004 + random() * 0.013;

      const a = point(
        center.x + Math.cos(angle - arc) * r,
        center.y - h,
        center.z + Math.sin(angle - arc) * r,
      );
      const b = point(
        center.x + Math.cos(angle) * r,
        center.y + h,
        center.z + Math.sin(angle) * r,
      );
      const c = point(
        center.x + Math.cos(angle + arc) * r,
        center.y - h * 0.35,
        center.z + Math.sin(angle + arc) * r,
      );

      const color = colored('#594f40', 0.78 + random() * 0.24);

      marks.triangle(
        vertex(a, 0, 0, color),
        vertex(b, 0.5, 1, color),
        vertex(c, 1, 0, color),
      );
    }
  }

  function addFoliage(
    position: Vector3,
    sx: number,
    sy: number,
    sz: number,
    angle: number,
    tint: Color,
  ): void {
    foliage.push({
      position,
      scale: point(sx, sy, sz),
      rotation: point(
        (random() - 0.5) * 0.35,
        angle,
        (random() - 0.5) * 0.28,
      ),
      color: tint,
    });
  }

  if (pine) {
    const tiers = 6;

    for (let tier = 0; tier < tiers; tier++) {
      const t = tier / (tiers - 1);
      const base = trunkPoint(0.25 + t * 0.62);
      const branches = 6 - Math.floor(t * 2.5);
      const reach = 0.42 * (1 - t * 0.71);

      for (let j = 0; j < branches; j++) {
        const angle = (j / branches) * TAU + tier * 1.37 + random() * 0.29;
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        const length = reach * (0.84 + random() * 0.31);

        const end = point(
          base.x + dx * length,
          base.y - 0.07 + t * 0.12 + random() * 0.047,
          base.z + dz * length,
        );

        tube(
          wood,
          base,
          end,
          0.023 * (1 - t * 0.54),
          0.006,
          4,
          colored('#745537'),
          colored('#8b6844'),
          2.5,
        );

        const scale = 0.18 + length * 0.32;
        const cluster = base.clone().lerp(end, 0.75);
        cluster.y += 0.083;

        addFoliage(
          cluster,
          scale * 1.12,
          scale * 0.93,
          scale * 0.85,
          angle,
          varied('#406b3e', '#73954d', random),
        );
      }
    }

    addFoliage(
      trunkPoint(0.978),
      0.16,
      0.24,
      0.16,
      random() * TAU,
      colored('#789b50'),
    );
  } else {
    const branchCount = birch ? 10 : 12;

    for (let i = 0; i < branchCount; i++) {
      const t = i / branchCount;
      const angle = i * 2.39996 + random() * 0.41;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);

      const base = trunkPoint(0.30 + t * 0.62);
      const spread = (birch ? 0.32 : 0.47) *
        (0.72 + random() * 0.42) * (1 - t * 0.31);

      const fork = point(
        base.x + dx * spread * 0.57,
        base.y + 0.18 + random() * 0.16,
        base.z + dz * spread * 0.57,
      );

      const end = point(
        base.x + dx * spread,
        Math.min(height - 0.19, fork.y + 0.10 + random() * 0.23),
        base.z + dz * spread,
      );

      const radius = (birch ? 0.021 : 0.034) * (1 - t * 0.44);

      tube(
        wood,
        base,
        fork,
        radius,
        radius * 0.62,
        5,
        colored(barkBase),
        colored(barkTip),
        2.4,
      );
      tube(
        wood,
        fork,
        end,
        radius * 0.64,
        0.005,
        4,
        colored(barkTip),
        colored(barkTip, 0.92),
        2.4,
      );

      const leafTint = () =>
        birch
          ? varied('#73963e', '#afbd59', random)
          : varied('#527d39', '#91a94a', random);

      const scale = (birch ? 0.20 : 0.245) * (0.86 + random() * 0.44);

      addFoliage(
        end,
        scale * 1.08,
        scale * (birch ? 1.12 : 0.91),
        scale,
        angle,
        leafTint(),
      );

      const sideAngle = angle + (random() < 0.5 ? 0.93 : -0.93);
      const twig = point(
        fork.x + Math.cos(sideAngle) * spread * 0.48,
        Math.min(height - 0.21, fork.y + 0.12 + random() * 0.13),
        fork.z + Math.sin(sideAngle) * spread * 0.48,
      );

      tube(
        wood,
        fork,
        twig,
        radius * 0.4,
        0.004,
        4,
        colored(barkTip),
        colored(barkTip),
        2.5,
      );

      addFoliage(
        twig,
        scale * 0.88,
        scale * 0.89,
        scale * 0.86,
        sideAngle,
        leafTint(),
      );

      if (i % 2 === 0) {
        const inner = fork.clone().lerp(end, 0.35);
        inner.y += 0.105;

        addFoliage(
          inner,
          scale,
          scale * 0.87,
          scale,
          angle + 0.54,
          leafTint(),
        );
      }
    }

    const crown = trunkPoint(1);
    crown.y = height - 0.165;

    addFoliage(
      crown,
      birch ? 0.22 : 0.29,
      0.25,
      birch ? 0.22 : 0.29,
      random() * TAU,
      varied('#7a9c44', '#a2b755', random),
    );
  }

  addBatch(group, wood, material('bark'), 'Bent trunk, roots and branches');

  if (!marks.empty) {
    addBatch(
      group,
      marks,
      material('bark', '#ffffff', true),
      'Birch bark markings',
      false,
      true,
    );
  }

  const wind = windMaterial('leaves', 0.046, 1.16, seed);
  const canopy = new InstancedMesh(
    crownGeometry(pine),
    wind.material,
    foliage.length,
  );

  const dummy = new Object3D();

  for (let i = 0; i < foliage.length; i++) {
    const item = foliage[i]!;

    dummy.position.copy(item.position);
    dummy.rotation.set(item.rotation.x, item.rotation.y, item.rotation.z);
    dummy.scale.copy(item.scale);
    dummy.updateMatrix();

    canopy.setMatrixAt(i, dummy.matrix);
    canopy.setColorAt(i, item.color);
  }

  canopy.name = 'Layered foliage';
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  canopy.instanceMatrix.needsUpdate = true;
  if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
  canopy.computeBoundingSphere();
  group.add(canopy);

  return {
    group,
    move(time: number): void {
      wind.time.value = time;
    },
  };
}

let pathMaterial: MeshStandardMaterial | undefined;

export function buildPath(length: number, seed: number): Mesh {
  const random = randomSource(seed ^ 0x5b274);
  const batch = new Batch(true);
  const distance = Math.max(0.001, length);
  const segments = Math.min(128, Math.max(8, Math.ceil(distance / 0.14)));

  const rows: Vertex[][] = [];
  const phase = random() * TAU;
  const edgeNoise = Array.from({ length: segments + 1 }, () => random());

  const fractions = [-1, -0.87, -0.69, -0.31, 0, 0.31, 0.69, 0.87, 1];
  const alpha = [0, 0.46, 0.91, 0.99, 1, 0.99, 0.91, 0.46, 0];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = (t - 0.5) * distance;

    const previous = edgeNoise[Math.max(0, i - 1)]!;
    const next = edgeNoise[Math.min(segments, i + 1)]!;
    const noise = previous * 0.24 + edgeNoise[i]! * 0.52 + next * 0.24;

    const center =
      Math.sin(t * TAU * 1.2 + phase) * 0.015 +
      Math.sin(t * TAU * 3.1 + phase) * 0.009;

    const leftWidth = 0.35 + (noise - 0.5) * 0.088;
    const rightWidth = 0.35 + Math.sin(t * 17 + phase) * 0.018 +
      (random() - 0.5) * 0.026;

    const row: Vertex[] = [];

    for (let j = 0; j < fractions.length; j++) {
      const f = fractions[j]!;
      const edge = Math.abs(f);
      const x = center + f * (f < 0 ? leftWidth : rightWidth);
      const rut = Math.exp(-Math.pow((edge - 0.39) * 7.5, 2));
      const light = 0.92 + random() * 0.085 - edge * 0.09 - rut * 0.055;

      const color = colored('#d2ac77', light)
        .lerp(colored('#99824e'), smooth(0.63, 1, edge) * 0.42);

      row.push(
        vertex(
          point(x, 0.01, z),
          x * 1.55 + 0.5,
          z * 1.55,
          color,
          alpha[j]!,
        ),
      );
    }

    rows.push(row);
  }

  for (let i = 0; i < segments; i++) {
    const a = rows[i]!;
    const b = rows[i + 1]!;

    for (let j = 0; j < fractions.length - 1; j++) {
      batch.quad(a[j]!, b[j]!, a[j + 1]!, b[j + 1]!);
    }
  }

  if (!pathMaterial) {
    pathMaterial = surface('soil', {
      roughness: 0.94,
      normal: 0.58,
    });
    pathMaterial.vertexColors = true;
    pathMaterial.transparent = true;
    pathMaterial.depthWrite = false;
    pathMaterial.polygonOffset = true;
    pathMaterial.polygonOffsetFactor = -1;
    pathMaterial.polygonOffsetUnits = -1;
  }

  const mesh = new Mesh(batch.geometry(), pathMaterial);
  mesh.name = 'Worn footpath';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = 2;

  return mesh;
}

/** Chamfered timber with grain running along the local X axis. */
function timber(
  batch: Batch,
  center: Vector3,
  width: number,
  height: number,
  depth: number,
  color: Color,
  bevel: number,
  uvOffset: number,
  rotationY = 0,
): void {
  const w = width * 0.5;
  const h = height * 0.5;
  const d = depth * 0.5;
  const b = Math.min(bevel, w * 0.4, h * 0.65, d * 0.4);

  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);

  function position(x: number, y: number, z: number): Vector3 {
    return point(
      center.x + x * cos + z * sin,
      center.y + y,
      center.z - x * sin + z * cos,
    );
  }

  const outer = [
    [w, d - b],
    [w - b, d],
    [-w + b, d],
    [-w, d - b],
    [-w, -d + b],
    [-w + b, -d],
    [w - b, -d],
    [w, -d + b],
  ] as const;

  const top: Vertex[] = [];
  const shoulder: Vertex[] = [];
  const bottom: Vertex[] = [];

  const endColor = color.clone().multiplyScalar(0.76);
  const bevelColor = color.clone().multiplyScalar(1.07);

  function boardUV(x: number, z: number): UV {
    return [
      x * 0.62 + uvOffset,
      0.035 + ((z + d) / Math.max(0.001, depth)) * 0.18 +
        Math.floor(uvOffset * 4) * 0.25,
    ];
  }

  for (const [x, z] of outer) {
    const tx = x * ((w - b * 0.65) / w);
    const tz = z * ((d - b * 0.65) / d);
    const uv = boardUV(tx, tz);

    top.push(vertex(position(tx, h, tz), uv[0], uv[1], color));
    shoulder.push(vertex(position(x, h - b, z), uv[0], uv[1], bevelColor));
    bottom.push(vertex(position(x, -h, z), uv[0], uv[1], endColor));
  }

  const centerUV = boardUV(0, 0);
  const topCenter = vertex(
    position(0, h, 0),
    centerUV[0],
    centerUV[1],
    color,
  );
  const bottomCenter = vertex(
    position(0, -h, 0),
    centerUV[0],
    centerUV[1],
    endColor,
  );

  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    batch.triangle(topCenter, top[j]!, top[i]!);
    batch.triangle(bottomCenter, bottom[i]!, bottom[j]!);
    batch.quad(top[i]!, top[j]!, shoulder[i]!, shoulder[j]!);

    const a = shoulder[i]!;
    const c = shoulder[j]!;
    const e = bottom[i]!;
    const f = bottom[j]!;
    const length = a.p.distanceTo(c.p);

    batch.quad(
      vertex(a.p, uvOffset, 0.19, a.color),
      vertex(c.p, uvOffset + length * 0.76, 0.19, c.color),
      vertex(e.p, uvOffset, 0.04, e.color),
      vertex(f.p, uvOffset + length * 0.76, 0.04, f.color),
    );
  }
}

export function buildBridge(width: number, length: number): Group {
  const group = new Group();
  group.name = 'Weathered timber and rope bridge';

  const w = Math.max(0.12, width);
  const l = Math.max(0.12, length);

  const random = randomSource(
    Math.round(w * 1009) ^ Math.round(l * 8191) ^ 0x36ac57,
  );

  const boards = new Batch();
  const posts = new Batch();
  const ropes = new Batch();
  const fasteners = new Batch();

  const count = Math.min(48, Math.max(2, Math.ceil(l / 0.225)));
  const pitch = l / count;
  const gap = Math.min(0.019, pitch * 0.11);

  for (let i = 0; i < count; i++) {
    const z = -l * 0.5 + pitch * (i + 0.5);
    const plankWidth = w * (0.982 + random() * 0.028);
    const thickness = 0.074 + random() * 0.016;
    const x = (random() - 0.5) * Math.min(0.025, w * 0.035);

    timber(
      boards,
      point(x, -thickness * 0.5, z),
      plankWidth,
      thickness,
      pitch - gap,
      varied('#a57c50', '#c69b66', random),
      0.009,
      random() * 3.8,
      (random() - 0.5) * 0.015,
    );

    for (const side of [-1, 1]) {
      const nailX = x + side * w * 0.37;

      tube(
        fasteners,
        point(nailX, -0.005, z),
        point(nailX, 0.0018, z),
        0.012,
        0.011,
        5,
        colored('#767064'),
        colored('#a19a86'),
        4,
        0,
        true,
      );
    }
  }

  for (const side of [-1, 1]) {
    const x = side * w * 0.37;

    timber(
      boards,
      point(x, -0.125, 0),
      l,
      0.11,
      Math.min(0.095, w * 0.13),
      colored('#87603e'),
      0.008,
      random() * 2,
      Math.PI / 2,
    );
  }

  const intervals = Math.min(12, Math.max(1, Math.ceil(l / 1.16)));
  const postRadius = Math.min(0.036, w * 0.048);

  for (const side of [-1, 1]) {
    const rail: Vector3[] = [];

    for (let i = 0; i <= intervals; i++) {
      const z = mix(-l * 0.5 + 0.035, l * 0.5 - 0.035, i / intervals);
      const x = side * (w * 0.5 - postRadius * 0.81);
      const top = point(
        x + (random() - 0.5) * 0.013,
        0.39 + random() * 0.028,
        z,
      );

      tube(
        posts,
        point(x, -0.145, z),
        top,
        postRadius * 1.1,
        postRadius,
        7,
        colored('#7f5c3e'),
        colored('#b68d5b'),
        3,
        random() * 0.37,
        true,
      );

      const attachment = top.clone();
      attachment.y -= 0.052;
      rail.push(attachment);

      // Two turns of binding at each rail attachment.
      for (let turn = 0; turn < 2; turn++) {
        const y = attachment.y - turn * 0.023;
        const radius = postRadius * 1.13;

        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * TAU;
          const b = ((j + 1) / 6) * TAU;

          tube(
            ropes,
            point(top.x + Math.cos(a) * radius, y, top.z + Math.sin(a) * radius),
            point(top.x + Math.cos(b) * radius, y + 0.001, top.z + Math.sin(b) * radius),
            0.010,
            0.010,
            4,
            colored('#bd9a66'),
            colored('#ad8958'),
            5,
          );
        }
      }
    }

    for (let i = 0; i < intervals; i++) {
      const a = rail[i]!;
      const b = rail[i + 1]!;
      const span = a.distanceTo(b);
      const sag = Math.min(0.115, span * 0.095);

      for (let level = 0; level < 2; level++) {
        const segments = 7;
        let previous = a.clone();
        previous.y -= level * 0.16;

        for (let j = 1; j <= segments; j++) {
          const t = j / segments;
          const current = a.clone().lerp(b, t);

          current.y -= level * 0.16 + 4 * t * (1 - t) * sag;
          current.x += side * Math.sin(t * Math.PI) * 0.013;

          const radius = level === 0 ? 0.016 : 0.011;

          tube(
            ropes,
            previous,
            current,
            radius,
            radius,
            5,
            colored('#b29363', 0.95 + 0.045 * Math.sin(j * 2.7)),
            colored('#c7a978'),
            7,
            j * 0.22,
          );

          previous = current;
        }
      }
    }
  }

  addBatch(group, boards, material('planks'), 'Chamfered boards and beams');
  addBatch(group, posts, material('bark'), 'Worn bridge posts');
  addBatch(group, ropes, material('bark'), 'Sagging hemp rails');
  addBatch(group, fasteners, material('iron'), 'Oxidized nail heads', false);

  return group;
}

let cloudTexture: DataTexture | undefined;

function getCloudTexture(): DataTexture {
  if (cloudTexture) return cloudTexture;

  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  const random = randomSource(0x847621);

  function lattice(n: number): Float32Array {
    const values = new Float32Array(n * n);
    for (let i = 0; i < values.length; i++) values[i] = random();
    return values;
  }

  const coarse = lattice(7);
  const medium = lattice(15);
  const fine = lattice(31);

  function sample(
    values: Float32Array,
    n: number,
    u: number,
    v: number,
  ): number {
    const px = u * (n - 1);
    const py = v * (n - 1);
    const x = Math.min(n - 2, Math.floor(px));
    const y = Math.min(n - 2, Math.floor(py));
    const tx = smooth(0, 1, px - x);
    const ty = smooth(0, 1, py - y);

    const a = values[y * n + x]!;
    const b = values[y * n + x + 1]!;
    const c = values[(y + 1) * n + x]!;
    const d = values[(y + 1) * n + x + 1]!;

    return mix(mix(a, b, tx), mix(c, d, tx), ty);
  }

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;

    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const dx = (u - 0.5) * 2;
      const dy = (v - 0.5) * 2;

      const n =
        sample(coarse, 7, u, v) * 0.57 +
        sample(medium, 15, u, v) * 0.29 +
        sample(fine, 31, u, v) * 0.14;

      const radius = Math.sqrt(dx * dx + dy * dy);
      const density = 1 - smooth(0.23, 0.96, radius + (n - 0.5) * 0.32);
      const rim = 1 - smooth(0.86, 1, radius);

      const light = clamp(
        0.83 + dy * 0.13 - dx * 0.046 + (n - 0.5) * 0.17,
      );

      const o = (y * size + x) * 4;

      pixels[o] = Math.round(mix(175, 255, light));
      pixels[o + 1] = Math.round(mix(195, 255, light));
      pixels[o + 2] = Math.round(mix(215, 252, light));
      pixels[o + 3] = Math.round(
        255 * clamp(density * rim * (0.69 + n * 0.31)),
      );
    }
  }

  cloudTexture = new DataTexture(
    pixels,
    size,
    size,
    RGBAFormat,
    UnsignedByteType,
  );

  cloudTexture.colorSpace = SRGBColorSpace;
  cloudTexture.magFilter = LinearFilter;
  cloudTexture.minFilter = LinearMipmapLinearFilter;
  cloudTexture.generateMipmaps = true;
  cloudTexture.needsUpdate = true;

  return cloudTexture;
}

const cloudMaterials = new Map<number, SpriteMaterial>();

function cloudMaterial(layer: number): SpriteMaterial {
  const cached = cloudMaterials.get(layer);
  if (cached) return cached;

  const colors = ['#c8d9e1', '#e8eff0', '#fffdf5'];
  const opacities = [0.49, 0.66, 0.78];

  const mat = new SpriteMaterial({
    map: getCloudTexture(),
    color: colors[layer]!,
    transparent: true,
    opacity: opacities[layer]!,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  });

  cloudMaterials.set(layer, mat);
  return mat;
}

/**
 * The returned group is positioned by the caller.
 * Call cloud.userData.move(time) from the same animation loop as Nature.move.
 * Only the inner group drifts, preserving the caller's placement.
 */
export function buildCloud(seed: number): Group {
  const random = randomSource(seed ^ 0x43e520);
  const group = new Group();
  const body = new Group();

  group.name = `Drifting cloud ${seed}`;
  body.name = 'Cloud billows';
  group.add(body);

  const width = 1.18 + random() * 0.83;
  const phase = random() * TAU;
  const speed = 0.075 + random() * 0.055;

  const puffs: ReadonlyArray<
    readonly [number, number, number, number, number, number]
  > = [
    [-0.23, -0.08, -0.12, 0.79, 0.43, 0],
    [0.19, -0.09, 0.01, 0.87, 0.46, 0],
    [-0.31, 0.02, 0.04, 0.59, 0.48, 1],
    [0.30, 0.025, -0.04, 0.63, 0.46, 1],
    [-0.04, 0.075, 0.01, 0.92, 0.58, 1],
    [-0.12, 0.16, 0.055, 0.65, 0.61, 2],
    [0.13, 0.12, 0.11, 0.68, 0.53, 2],
  ];

  for (const [x, y, z, sx, sy, layer] of puffs) {
    const sprite = new Sprite(cloudMaterial(layer));
    const scale = 0.91 + random() * 0.17;

    sprite.position.set(
      (x + (random() - 0.5) * 0.067) * width,
      (y + (random() - 0.5) * 0.046) * width,
      z * width,
    );
    sprite.scale.set(sx * width * scale, sy * width * scale, 1);
    sprite.renderOrder = -10 + layer;
    sprite.castShadow = false;
    sprite.receiveShadow = false;

    body.add(sprite);
  }

  group.userData['move'] = (time: number): void => {
    body.position.x =
      (Math.sin(time * speed + phase) - Math.sin(phase)) * 0.34;
    body.position.y =
      (Math.sin(time * speed * 1.81 + phase) - Math.sin(phase)) * 0.047;
    body.position.z =
      (Math.cos(time * speed * 0.73 + phase) - Math.cos(phase)) * 0.13;
  };

  return group;
}

let padGeometry: BufferGeometry | undefined;

function getPadGeometry(): BufferGeometry {
  if (padGeometry) return padGeometry;

  const batch = new Batch();
  const random = randomSource(0x654813);
  const outline: OutlinePoint[] = [];

  // Each of the eight principal corners is clipped by a narrow bevel.
  const corners: OutlinePoint[] = [];

  for (let i = 0; i < 8; i++) {
    const angle = Math.PI / 8 + (i / 8) * TAU;
    corners.push({
      x: Math.cos(angle) * 0.9,
      z: Math.sin(angle) * 0.9,
    });
  }

  for (let i = 0; i < corners.length; i++) {
    const previous = corners[(i + 7) % 8]!;
    const current = corners[i]!;
    const next = corners[(i + 1) % 8]!;
    const cut = 0.045 + random() * 0.024;

    outline.push({
      x: mix(current.x, previous.x, cut),
      z: mix(current.z, previous.z, cut),
    });
    outline.push({
      x: mix(current.x, next.x, cut),
      z: mix(current.z, next.z, cut),
    });
  }

  // Restore the precise outer radius after clipping.
  let maxRadius = 0;

  for (const p of outline) {
    maxRadius = Math.max(maxRadius, Math.hypot(p.x, p.z));
  }

  const normalization = 0.9 / maxRadius;
  const top: Ring = [];
  const bevel: Ring = [];
  const wall: Ring = [];
  const foot: Ring = [];

  for (const p of outline) {
    const x = p.x * normalization;
    const z = p.z * normalization;
    const wear = random();
    const inset = 0.943 - wear * 0.009;

    top.push({
      p: point(x * inset, 0.16, z * inset),
      color: colored('#ffffff', 0.96 + random() * 0.04),
    });

    bevel.push({
      p: point(x, 0.119 - wear * 0.008, z),
      color: colored('#f1ecdb', 0.93 + random() * 0.085),
    });

    wall.push({
      p: point(x * 0.997, 0.032 + random() * 0.006, z * 0.997),
      color: colored('#d1c9b6', 0.86 + random() * 0.12),
    });

    foot.push({
      p: point(x * 0.962, 0, z * 0.962),
      color: colored('#a59f8d', 0.81 + random() * 0.10),
    });
  }

  cap(batch, top, point(0, 0.16, 0), colored('#ffffff'), 0.85);
  connectRings(batch, top, bevel, 0.85, 1.4);
  connectRings(batch, bevel, wall, 0.85, 1.4);
  connectRings(batch, wall, foot, 0.85, 1.4);
  cap(batch, foot, point(0, 0, 0), colored('#a09b8d'), 0.85, false);

  padGeometry = batch.geometry();
  return padGeometry;
}

export function buildPad(color: string): Mesh {
  const mesh = new Mesh(getPadGeometry(), material('stone', color));

  mesh.name = 'Chamfered limestone stepping stone';
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
}
