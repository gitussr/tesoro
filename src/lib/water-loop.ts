/**
 * The water cooling of the cabinet: two tanks, hard glass tubes, a radiator with fans on each side,
 * and thin pipes on the board from every station to the processor.
 * Each solved job fills the tanks a little more.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CurvePath, CylinderGeometry, Group, InstancedMesh, LineCurve3, Material, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, QuadraticBezierCurve3, RepeatWrapping, SRGBColorSpace, ShaderMaterial, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { RIM } from './processor';
import { buildBlades } from './fan-blades';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Point = [number, number];
type Spot = [number, number, number];

export interface Loop {
  group: Group;
  /** How many of the jobs are solved, from 0 to 1. */
  fill(amount: number): void;
  /** A right step pushes the coolant. */
  strike(): void;
  move(time: number): void;
}

/** Neon blue everywhere. The way back from the processor is a little deeper. */
const COLD = '#12b0ff';
const WARM = '#2f6bff';

const TANK = { x: 12.6, z: -12.2, radius: 1.2, height: 5.6, base: 0.75 };
const BUBBLES = 22;

/** Bubbles that run along the tube. */
function flowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#404040';
  pen.fillRect(0, 0, 512, 64);
  const seed = (index: number) => Math.abs(Math.sin(index * 91.7) * 43758.5453) % 1;
  // Bubbles: a thin ring with a bright spot.
  pen.strokeStyle = '#e8e8e8';
  pen.fillStyle = '#ffffff';
  for (let index = 0; index < 20; index++) {
    const [x, y, size] = [12 + seed(index + 200) * 488, 10 + seed(index + 230) * 44, 2 + seed(index + 260) ** 2 * 6];
    pen.lineWidth = 1.6;
    pen.beginPath();
    pen.arc(x, y, size, 0, Math.PI * 2);
    pen.stroke();
    pen.beginPath();
    pen.arc(x - size * 0.3, y - size * 0.3, size * 0.35, 0, Math.PI * 2);
    pen.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

const seen = /* glsl */ `
  attribute vec3 along;
  varying vec3 vNormal2;
  varying vec3 vToEye;
  varying vec2 vUv2;
  void main() {
    vec4 place = vec4(position, 1.0);
    vec3 way = normal;
    #ifdef USE_INSTANCING
      place = instanceMatrix * place;
      way = mat3(instanceMatrix) * way;
    #endif
    vec4 spot = modelViewMatrix * place;
    vNormal2 = normalize(normalMatrix * way);
    vToEye = -spot.xyz;
    // One looks along some tubes. Seen like that they would be all edge, and grey: so look at them from the side.
    vec3 line = normalMatrix * along;
    vToEye -= line * dot(vToEye, line) * 0.9;
    vUv2 = uv;
    gl_Position = projectionMatrix * spot;
  }
`;
/** Clear glass: nothing in the middle, a bright wall at the sides, and two sharp reflections of the lamps. */
const clearGlass = () => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  vertexShader: seen,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal2;
    varying vec3 vToEye;
    void main() {
      vec3 n = normalize(vNormal2);
      vec3 eye = normalize(vToEye);
      float side = 1.0 - max(dot(n, eye), 0.0);
      float wall = smoothstep(0.45, 0.8, side) * 0.55 + smoothstep(0.86, 1.0, side) * 0.4;
      float lamp = smoothstep(0.965, 0.985, dot(n, normalize(vec3(-0.45, 0.72, 0.62))));
      float window = smoothstep(0.985, 0.994, dot(n, normalize(vec3(0.62, 0.3, 0.7)))) * 0.55;
      float shine = max(lamp, window);
      vec3 color = mix(vec3(0.42, 0.66, 0.92), vec3(1.0), max(shine, smoothstep(0.88, 1.0, side) * 0.7));
      gl_FragColor = vec4(color, clamp(0.05 + wall + shine * 0.95, 0.0, 1.0));
      #include <colorspace_fragment>
    }
  `,
});
/** The thick wall of a tank: dark at the very edge, and a tall window mirrored in its curve. */
const tankGlass = () => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  vertexShader: seen,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal2;
    varying vec3 vToEye;
    varying vec2 vUv2;
    float band(float at, float from, float to, float soft) {
      return smoothstep(from - soft, from + soft, at) * (1.0 - smoothstep(to - soft, to + soft, at));
    }
    void main() {
      vec3 n = normalize(vNormal2);
      vec3 eye = normalize(vToEye);
      vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), eye));
      float across = dot(n, right);
      float side = abs(across);
      // The window, with its bars, and a thin second reflection.
      float window = band(across, -0.72, -0.42, 0.015) * band(vUv2.y, 0.1, 0.92, 0.012);
      window *= 1.0 - band(across, -0.585, -0.56, 0.006);
      window *= 1.0 - band(vUv2.y, 0.5, 0.52, 0.004);
      float thin = band(across, 0.6, 0.66, 0.012) * band(vUv2.y, 0.06, 0.95, 0.02);
      float wall = smoothstep(0.78, 0.9, side) * 0.45;
      float edge = smoothstep(0.93, 0.97, side) * 0.5;
      float rim = band(vUv2.y, 0.0, 0.018, 0.004) + band(vUv2.y, 0.982, 1.0, 0.004);
      vec3 color = mix(vec3(0.3, 0.52, 0.78), vec3(0.95, 0.98, 1.0), clamp(window + thin + edge + rim, 0.0, 1.0));
      gl_FragColor = vec4(color, clamp(0.05 + wall + edge * 0.6 + window * (0.3 + 0.25 * vUv2.y) + thin * 0.5 + rim * 0.5, 0.0, 0.92));
      #include <colorspace_fragment>
    }
  `,
});
/** The coolant in a tank: deep and dark below, clear and light near the surface. */
const tankCoolant = (color: string, clock: { value: number }) => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { tint: { value: new Color(color) }, clock },
  vertexShader: seen,
  fragmentShader: /* glsl */ `
    uniform vec3 tint;
    uniform float clock;
    varying vec3 vNormal2;
    varying vec3 vToEye;
    varying vec2 vUv2;
    void main() {
      float face = max(dot(normalize(vNormal2), normalize(vToEye)), 0.0);
      float high = vUv2.y;
      // Light that wanders through the water.
      float wave = sin(vUv2.x * 38.0 + sin(high * 9.0 + clock) * 2.0) * sin(high * 17.0 - clock * 0.8 + vUv2.x * 21.0);
      vec3 color = tint * mix(0.14, 0.72, face) * mix(0.45, 1.25, high * high);
      color += tint * smoothstep(0.55, 1.0, wave) * 0.08 * high;
      color += vec3(0.6, 0.85, 1.0) * smoothstep(0.965, 0.995, high) * 0.15;
      gl_FragColor = vec4(color, 0.86);
      #include <colorspace_fragment>
    }
  `,
});

/** Coolant inside a tube: a round, deep colour with bubbles, not a lamp. */
const coolant = (color: string, flow: CanvasTexture, state: { shift: { value: number }; push: { value: number } }) => new ShaderMaterial({
  uniforms: { tint: { value: new Color(color) }, flow: { value: flow }, ...state },
  vertexShader: seen,
  fragmentShader: /* glsl */ `
    uniform vec3 tint;
    uniform sampler2D flow;
    uniform float shift;
    uniform float push;
    varying vec3 vNormal2;
    varying vec3 vToEye;
    varying vec2 vUv2;
    void main() {
      vec3 n = normalize(vNormal2);
      float face = max(dot(n, normalize(vToEye)), 0.0);
      float light = 0.5 + 0.5 * dot(n, normalize(vec3(-0.35, 0.8, 0.5)));
      float detail = texture2D(flow, vec2(vUv2.x + shift, vUv2.y)).r;
      vec3 color = tint * mix(0.16, 0.95, face * light) * (1.0 + push * 0.7);
      color += vec3(0.75, 0.92, 1.0) * smoothstep(0.55, 1.0, detail) * face * 0.6;
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }
  `,
});

/** Long slanted reflections, by which one sees that there is glass. */
function reflections() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = 'rgb(90 150 255 / 0.10)';
  pen.fillRect(0, 0, 512, 128);
  for (const [x, width, light] of [[40, 46, 0.2], [100, 12, 0.24], [262, 70, 0.16], [348, 16, 0.22], [440, 34, 0.18]] as const) {
    pen.fillStyle = `rgb(205 226 255 / ${light})`;
    pen.beginPath();
    for (const [px, py] of [[x + 60, 0], [x + 60 + width, 0], [x + width, 128], [x, 128]] as const) pen.lineTo(px, py);
    pen.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A path with rounded corners. */
function pipe(points: Spot[], bend = 0.7) {
  const path = new CurvePath<Vector3>();
  const corners = points.map((point) => new Vector3(...point));
  let from = corners[0]!;
  for (let index = 1; index < corners.length; index++) {
    const corner = corners[index]!;
    const next = corners[index + 1];
    if (!next) {
      path.add(new LineCurve3(from, corner));
      break;
    }
    const room = Math.min(bend, corner.distanceTo(from) * 0.48, corner.distanceTo(next) * 0.48);
    const before = corner.clone().lerp(from, room / corner.distanceTo(from));
    const after = corner.clone().lerp(next, room / corner.distanceTo(next));
    path.add(new LineCurve3(from, before));
    path.add(new QuadraticBezierCurve3(before, corner, after));
    from = after;
  }
  return path;
}

/** Tells the glass which way the tube runs. */
function aim(tube: TubeGeometry): TubeGeometry {
  const around = tube.parameters.radialSegments + 1;
  const along = new Float32Array(tube.attributes.position!.count * 3);
  for (let index = 0; index < along.length / 3; index++) tube.tangents[Math.floor(index / around)]!.toArray(along, index * 3);
  return tube.setAttribute('along', new BufferAttribute(along, 3));
}

/** The picture repeats every four units, however long the piece is. */
function stretch<T extends BufferGeometry>(geometry: T, length: number): T {
  const uv = geometry.attributes.uv!;
  for (let index = 0; index < uv.count; index++) uv.setX(index, (uv.getX(index) * length) / 4);
  return geometry;
}

const LOW = 0.125;
/** Where the processor sits: in front of the stations, so that every pipe has room. */
export const BAY = { x: 0, z: 0.9 };
/** The middle lines of the pipes on the board: one for every station, then the two that cool the processor. */
export const floorPipes = (routes: Point[][]) => [
  ...routes.map((route) => pipe(route.map(([x, z]): Spot => [x, LOW, z]))),
  pipe([[-0.42, LOW, -11.2], [-0.42, LOW, BAY.z - RIM]]),
  pipe([[0.42, LOW, -11.2], [0.42, LOW, BAY.z - RIM]]),
];

export function buildLoop(routes: Point[][]): Loop {
  const group = new Group();
  const flow = flowTexture();
  const [cold, warm] = [COLD, WARM];
  const state = { shift: { value: 0 }, push: { value: 0 } };
  const liquids = { cold: coolant(cold, flow, state), warm: coolant(warm, flow, state) };
  const glass = clearGlass();
  const unseen = new MeshBasicMaterial();
  const metal = new MeshStandardMaterial({ color: '#a9b4bd', roughness: 0.58, metalness: 0.7 });
  const dark = new MeshStandardMaterial({ color: '#1a242c', roughness: 0.4, metalness: 0.45 });

  function add(parts: BufferGeometry[], material: Material, shadow = false) {
    const mesh = new Mesh(mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part))), material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    group.add(mesh);
    return mesh;
  }

  const [metals, darks, glasses]: BufferGeometry[][] = [[], [], []];
  const shine = { cold: [] as BufferGeometry[], warm: [] as BufferGeometry[] };
  const wet = { cold: [] as BufferGeometry[], warm: [] as BufferGeometry[] };

  /* ---------- Hard tubes ---------- */

  const fitting = ([x, y, z]: Spot, axis: 'x' | 'y' | 'z') => {
    for (const [radius, length] of [[0.34, 0.34], [0.4, 0.14]] as const) {
      const ring = new CylinderGeometry(radius, radius, length, 20);
      if (axis === 'x') ring.rotateZ(Math.PI / 2);
      if (axis === 'z') ring.rotateX(Math.PI / 2);
      metals!.push(ring.translate(x, y, z));
    }
  };
  const tube = (points: Spot[], kind: 'cold' | 'warm', size = 1) => {
    const path = pipe(points);
    const length = path.getLength();
    const steps = Math.round(length * 4);
    wet[kind].push(stretch(aim(new TubeGeometry(path, steps, 0.17 * size, 14)), length));
    shine[kind].push(new TubeGeometry(path, steps, 0.42 * size, 6));
    glasses!.push(aim(new TubeGeometry(path, steps, 0.28 * size, 20)));
  };
  for (const side of [-1, 1]) {
    const kind = side < 0 ? 'cold' : 'warm';
    const top = TANK.base + TANK.height + 0.5;
    // From the tank, over the back of the board, down to its channel.
    const down: Spot[] = [[side * TANK.x, top, TANK.z], [side * TANK.x, top + 1.1, TANK.z], [side * 5.95, top + 1.1, -11.7], [side * 5.95, 2.1, -11.7], [side * 0.42, 2.1, -11.3], [side * 0.42, 0.1, -11.3]];
    tube(side < 0 ? down : [...down].reverse(), kind);
    fitting([side * TANK.x, top, TANK.z], 'y');
    fitting([side * 0.42, 0.2, -11.3], 'y');
    fitting([side * 5.95, 4.4, -11.7], 'y');
    // Between the tank and its radiator: one low, one high.
    tube([[side * TANK.x, 1.5, TANK.z + 1], [side * TANK.x, 1.5, -9.9], [side * 15.7, 1.5, -9.9]], kind);
    tube([[side * (TANK.x + 1), 4.9, TANK.z], [side * 15.1, 4.9, TANK.z], [side * 15.1, 4.9, -9.4], [side * 15.7, 4.9, -9.4]], kind);
    fitting([side * TANK.x, 1.5, TANK.z + 1.25], 'z');
    fitting([side * 15.6, 1.5, -9.9], 'x');
    fitting([side * (TANK.x + 1.25), 4.9, TANK.z], 'x');
    fitting([side * 15.6, 4.9, -9.4], 'x');
  }

  // Thin pipes on the board: from every station to the processor, and the two that cool it.
  const low = LOW;
  for (const route of routes) {
    tube(route.map(([x, z]): Spot => [x, low, z]), 'cold', 0.37);
    // Metal sleeves at both ends.
    for (const [index, part] of [[0, 0.62], [1, 0.45]] as const) {
      const [[fromX, fromZ], [x, z]] = [route[index]!, route[index + 1]!];
      for (const [radius, length] of [[0.125, 0.2], [0.145, 0.07]] as const) {
        metals!.push(new CylinderGeometry(radius, radius, length, 20).rotateX(Math.PI / 2).rotateY(Math.atan2(x - fromX, z - fromZ)).translate(fromX + (x - fromX) * part, low, fromZ + (z - fromZ) * part));
      }
    }
  }
  tube([[-0.42, low, -11.2], [-0.42, low, BAY.z - RIM]], 'cold', 0.4);
  tube([[0.42, low, BAY.z - RIM], [0.42, low, -11.2]], 'warm', 0.4);

  // A wall of pipes behind the glass, on both sides of the big screen.
  for (const side of [-1, 1]) {
    const kind = side < 0 ? 'cold' : 'warm';
    for (let index = 0; index < 3; index++) {
      const [x, y] = [side * (7.4 + index * 1.2), 6.2 + index * 0.62];
      tube([[x, 0.4, -15.6], [x, y, -15.6], [side * 16.4, y, -15.6], [side * 16.4, y, 11 - index * 2]], index % 2 ? 'warm' : kind);
      metals!.push(new BoxGeometry(0.7, 0.16, 0.5).translate(x, 5.2, -15.75));
    }
  }

  /* ---------- Tanks ---------- */

  const levels: Mesh[] = [];
  const surfaces: Mesh[] = [];
  const clock = { value: 0 };
  const walls: BufferGeometry[] = [];
  const bubble = new InstancedMesh(new SphereGeometry(0.05, 12, 8), new MeshBasicMaterial({ color: '#8fd4ff', transparent: true, opacity: 0.28, depthWrite: false }), BUBBLES * 2);
  bubble.renderOrder = 2;
  bubble.frustumCulled = false;
  for (const side of [-1, 1]) {
    const { x, z, radius, height, base } = { ...TANK, x: TANK.x * side };
    walls.push(new CylinderGeometry(radius * 1.06, radius * 1.06, height, 64, 1, true).translate(x, base + height / 2, z));
    // A glass pipe hangs in the middle, down into the coolant.
    const rod = new CylinderGeometry(0.2, 0.2, height * 0.86, 20, 1, true).translate(x, base + height * 0.57, z);
    glasses!.push(rod.setAttribute('along', new BufferAttribute(new Float32Array(rod.attributes.position!.count * 3), 3)));
    // A foot with the pump, and a screwed lid.
    darks!.push(new BoxGeometry(3.1, 0.5, 3.1).translate(x, 0.25, z));
    for (const [r, h, y] of [[1.42, 0.4, base - 0.1], [1.42, 0.4, base + height + 0.1], [0.95, 0.24, base + height + 0.4]] as const) metals!.push(new CylinderGeometry(r, r, h, 36).translate(x, y, z));
    for (let index = 0; index < 4; index++) {
      const angle = Math.PI / 4 + (index * Math.PI) / 2;
      metals!.push(new CylinderGeometry(0.07, 0.07, height, 8).translate(x + Math.cos(angle) * 1.32, base + height / 2, z + Math.sin(angle) * 1.32));
    }
    const kind = side < 0 ? 'cold' : 'warm';
    const tint = kind === 'cold' ? cold : warm;
    const level = new Mesh(new CylinderGeometry(radius * 0.95, radius * 0.95, 1, 48, 1, true).translate(0, 0.5, 0), tankCoolant(tint, clock));
    level.renderOrder = 1;
    const surface = new Mesh(new CircleGeometry(radius * 0.95, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(0.55), transparent: true, opacity: 0.8, depthWrite: false }));
    surface.position.set(x, 0, z);
    surfaces.push(surface);
    group.add(surface);
    level.position.set(x, base + 0.1, z);
    level.userData.part = 'tank';
    levels.push(level);
    group.add(level);
    const lamp = new PointLight(kind === 'cold' ? cold : warm, 5, 13, 1.8);
    lamp.position.set(x * 0.86, 3.4, z + 2.6);
    group.add(lamp);
  }
  group.add(bubble);

  /* ---------- Radiators ---------- */

  const panes: BufferGeometry[] = [new PlaneGeometry(35, 9.2).translate(0, 4.95, -16.6)];
  for (const y of [0.3, 9.6]) metals!.push(new BoxGeometry(35.2, 0.3, 0.3).translate(0, y, -16.6));
  const rotors: Object3D[] = [];
  const size = 1.85;
  for (const side of [-1, 1]) {
    const face = side * 15.9;
    darks!.push(new BoxGeometry(0.9, 5.4, 18.4).translate(side * 16.7, 3.1, -1.9));
    for (let index = 0; index < 46; index++) metals!.push(new BoxGeometry(0.5, 4.7, 0.05).translate(side * 16.75, 3.1, -10.7 + index * 0.39));
    const halo: BufferGeometry[] = [];
    for (let index = 0; index < 4; index++) {
      const z = -8.6 + index * 4.45;
      // The frame of a fan: a square with a round hole.
      for (const edge of [-1, 1]) {
        darks!.push(new BoxGeometry(0.6, 0.3, 4.3).translate(face, 3.1 + edge * 2.05, z), new BoxGeometry(0.6, 4.3, 0.3).translate(face, 3.1, z + edge * 2.05));
      }
      darks!.push(new TorusGeometry(size + 0.16, 0.17, 10, 40).rotateY(Math.PI / 2).translate(face - side * 0.12, 3.1, z));
      halo.push(new TorusGeometry(size + 0.02, 0.055, 8, 48).rotateY(Math.PI / 2).translate(face - side * 0.27, 3.1, z));
      const rotor = buildBlades(size);
      const holder = new Group();
      holder.position.set(face - side * 0.02, 3.1, z);
      holder.rotation.y = (-side * Math.PI) / 2;
      holder.add(rotor);
      rotor.userData.part = 'radiator';
      rotors.push(rotor);
      group.add(holder);
    }
    add(halo, new MeshBasicMaterial({ color: side < 0 ? cold : warm }));
    // The glass walls: thick bright edges, and a window in between.
    for (const y of [0.3, 9.6]) metals!.push(new BoxGeometry(0.3, 0.3, 29.4).translate(side * 17.6, y, -2));
    for (const z of [-16.6, 12.6]) metals!.push(new BoxGeometry(0.34, 9.6, 0.34).translate(side * 17.6, 4.9, z));
    panes.push(new PlaneGeometry(29, 9.2).rotateY((-side * Math.PI) / 2).translate(side * 17.6, 4.95, -2));
  }

  add(metals!, metal, true);
  add(darks!, dark, true);
  for (const kind of ['cold', 'warm'] as const) add(wet[kind], liquids[kind]).userData.part = 'pipe';
  for (const kind of ['cold', 'warm'] as const) {
    // Never drawn. It is wider than the pipe, so that a finger finds it.
    const reach = add(shine[kind], unseen);
    reach.visible = false;
    reach.userData.part = 'pipe';
  }
  add(glasses!, glass).renderOrder = 3;
  add(walls, tankGlass()).renderOrder = 4;
  add(panes, new MeshBasicMaterial({ map: reflections(), transparent: true, depthWrite: false })).renderOrder = 1;

  // One ring of light around the processor.
  const ring = new Mesh(new TorusGeometry(2.3, 0.035, 8, 64).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: cold, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  ring.position.set(BAY.x, 0.07, BAY.z);
  group.add(ring);

  /* ---------- Movement ---------- */

  const dummy = new Object3D();
  let wanted = 0.4;
  let level = 0.4;
  let push = 0;
  let last: number | undefined;
  let turn = 0;
  const settle = () => {
    levels.forEach((item) => (item.scale.y = TANK.height * 0.96 * level));
    surfaces.forEach((item) => (item.position.y = TANK.base + 0.1 + TANK.height * 0.96 * level));
  };
  settle();

  return {
    group,
    fill(amount) {
      wanted = 0.4 + amount * 0.55;
    },
    strike() {
      push = 1;
    },
    move(time) {
      const delta = last === undefined ? 0 : Math.min(0.1, Math.max(0, time - last));
      last = time;
      push = Math.max(0, push - delta / 1.4);
      level += (wanted - level) * (delta ? 1 - Math.exp(-delta * 1.5) : 1);
      settle();
      state.shift.value = (state.shift.value - delta * (0.07 + push * 0.6)) % 1;
      state.push.value = push;
      clock.value = time;
      ring.material.opacity = 0.4 + push * 0.6;
      ring.scale.setScalar(1 + push * 0.05);
      // Slow on purpose: a calm background, not something to watch.
      turn -= delta * (0.4 + push * 0.5);
      rotors.forEach((rotor, index) => (rotor.rotation.z = turn + index));
      for (let index = 0; index < BUBBLES * 2; index++) {
        const side = index < BUBBLES ? -1 : 1;
        const own = (index * 0.618) % 1;
        const rise = (own + time * (0.09 + (index % 5) * 0.025)) % 1;
        const angle = index * 2.4 + time * 0.4;
        const away = TANK.radius * (0.25 + own * 0.6);
        dummy.position.set(side * TANK.x + Math.cos(angle) * away, TANK.base + 0.2 + rise * level * TANK.height * 0.92, TANK.z + Math.sin(angle) * away);
        dummy.scale.setScalar(0.5 + ((index * 7) % 5) * 0.28);
        dummy.updateMatrix();
        bubble.setMatrixAt(index, dummy.matrix);
      }
      bubble.instanceMatrix.needsUpdate = true;
    },
  };
}
