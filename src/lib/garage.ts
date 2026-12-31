/**
 * The 3D garage inside a computer. The player sends SORO to the stations, and every right step adds a
 * part to the car on the lift. The rules of the game live in pages/garage.astro; this file only shows it.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Fog, Group, HemisphereLight, MathUtils,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, Path, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial,
  Raycaster, SRGBColorSpace, Scene, Shape, SphereGeometry, SpotLight, Sprite, SpriteMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { buildBot, type Bot } from './bots3d';
import { giveChores, takeTurns, type Chore } from './chores';
import type { Station, StationId } from './garage-jobs';
import { buildDock, buildGround, buildPlace, looks, type Place } from './machine-worlds';
import type { Net } from './connection';
import type { Realm } from './pilot';
import { contactShadow, realistic } from './surfaces';
import { buildBeam } from './beam';
import { createFilm } from './film';
import { buildProcessor, TOP, RIM, type Port } from './processor';
import { buildParts, turnFans, type PartId } from './parts';
import { repairs } from './repairs';
import { buildWreck, cutPower, type Wreck } from './wreck';
import { buildLadybug } from './ladybug';
import { BAY, buildLoop, floorPipes, type Loop } from './water-loop';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, buildRobot, calmFace, colors, faces, mesh, paint, type Face } from './robot';

export interface Garage {
  canvas: HTMLCanvasElement;
  /** A new request drives in. */
  load(request: string): void;
  /** Writes on the big screen: what is known now, and which steps are done. */
  show(plan: Plan): void;
  /** How many pixels the controls cover at the top and the bottom. The scene stays between them. */
  frame(top: number, bottom: number): void;
  /** Closer (1) or further away (-1), and 0 for the normal view. */
  zoom(way: -1 | 0 | 1): void;
  /** Flies from the outside into the computer. */
  enter(): void;
  /** Drives SORO to a station. */
  goTo(id: StationId): Promise<void>;
  /** A right step: something flies to the car, which is now this complete (0 to 1). */
  build(from: StationId, complete: number): Promise<void>;
  /** A wrong step. */
  fail(at: StationId): Promise<void>;
  /** A component breaks: it stops, black smoke and sparks come out, and it gets a sign. The camera shows it. */
  damage(part: PartId): Promise<void>;
  /** The camera goes to a broken component, or back to SORO. */
  look(part?: PartId): void;
  /** The component works again. Without a name: all of them, at once. */
  repair(part?: PartId): void;
  /** The units on the edge of the board: one for each job, and it works when the job is solved. */
  power(solved: boolean[]): void;
  /** The electricity: 'slow' is dim and turns slowly, 'off' stops the whole computer until it is back. Only SORO has its own battery. */
  supply(net: Net): void;
  /** The finished car leaves as the answer. */
  ship(): Promise<void>;
}
export interface Plan {
  title: string;
  /** Names of the stations that helped so far, in order. */
  done: string[];
  /** All steps of the job. The answer comes on top. */
  total: number;
  tone?: 'good' | 'bad';
}
export interface GarageEvents {
  /** SORO was driven to a station by hand, or away from it. */
  near(id: StationId | undefined): void;
  /** A station was tapped, or Enter was pressed beside it. */
  use(id: StationId): void;
  /** SORO drove over something: a power cell, or a bug that wanted to eat one. */
  collect(what: 'cell' | 'bug'): void;
  /** How fast SORO drives, from 0 to 1. */
  drive(pace: number): void;
  /** Another component was tapped. */
  about(part: PartId): void;
  /** The unit of a job was tapped. */
  job(index: number): void;
}

const places: Record<StationId, [number, number]> = {
  ask: [-8.1, -0.2], memory: [-7.1, -4.7], search: [-2.75, -7.5], math: [2.75, -7.5], tools: [7.1, -4.7], check: [8.1, -0.2], answer: [4.2, 5.5],
};
/** What SORO does at each station. */
const duties: Record<StationId, Chore> = { ask: 'note', memory: 'note', search: 'inspect', math: 'type', tools: 'fix', check: 'inspect', answer: 'carry' };
const HOME = { x: 0, z: 6.3 };
const SPEED = 7.5;
/** The height on which the station robots stand. */
const STAGE = 0.57;

function texture(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const result = new CanvasTexture(canvas);
  result.colorSpace = SRGBColorSpace;
  result.anisotropy = 8;
  return result;
}
const glow = (color: string, strength = 1.2) => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: strength, roughness: 0.4 });

/** The pipe of each station: its own port at the processor, so that no two pipes meet, and where it bends on its way there. */
const routes: Record<StationId, { port: Port; bend: [number, number] }> = {
  ask: { port: { x: -RIM, z: 0.7, side: 'x' }, bend: [-6.4, BAY.z + 0.7] },
  memory: { port: { x: -RIM, z: -0.7, side: 'x' }, bend: [-3.9, BAY.z - 0.7] },
  search: { port: { x: -1.2, z: -RIM, side: 'z' }, bend: [-1.2, -4.4] },
  math: { port: { x: 1.2, z: -RIM, side: 'z' }, bend: [1.2, -4.4] },
  tools: { port: { x: RIM, z: -0.7, side: 'x' }, bend: [3.9, BAY.z - 0.7] },
  check: { port: { x: RIM, z: 0.7, side: 'x' }, bend: [6.4, BAY.z + 0.7] },
  answer: { port: { x: 1.1, z: RIM, side: 'z' }, bend: [1.1, 3.9] },
};
const ports: Port[] = [...Object.values(routes).map(({ port }) => port), { x: -0.42, z: -RIM, side: 'z' }, { x: 0.42, z: -RIM, side: 'z' }];
const wire = (id: StationId): [number, number][] => {
  const { port, bend } = routes[id];
  return [places[id], bend, [BAY.x + port.x, BAY.z + port.z]];
};

/** A longer lens than the eye makes the scene feel large; the camera stands further away for it. */
const LENS = 34;
const REACH = Math.tan((46 * Math.PI) / 360) / Math.tan((LENS * Math.PI) / 360);

/** Throws when the browser has no WebGL. */
export function createGarage(stations: Station[], events: GarageEvents): Garage {
  const renderer = new WebGLRenderer({ powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  const scene = new Scene();
  const air = new Color();
  const fog = new Fog('#000000', 19, 62);
  scene.background = air;
  scene.fog = fog;
  const camera = new PerspectiveCamera(LENS, 1, 0.1, 90);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let supply: Net = 'on';
  /** How much of the electricity arrives now, and the time of everything that runs on it. */
  let volts = 1;
  let clock = 0;
  /** The light of the processor and of the room at full power. */
  let coreLevel = 11;
  let room = 1;
  /** Switches things on again after a power cut. */
  let unlit: (() => void)[] = [];
  const film = createFilm(renderer, scene, camera);
  // Lit like a film set: a warm lamp from the side, hardly any fill, and a strong cold light from behind.
  const sun = new DirectionalLight('#ffd2a0', 3.5);
  sun.position.set(-9, 11, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -12, far: 40 });
  const ambient = new HemisphereLight('#ffffff', '#ffffff', 0.2);
  const edge = new DirectionalLight('#6fc4ff', 2);
  // Low, so that it draws edges and does not mirror in the shiny board.
  edge.position.set(6, 1.3, -15);
  // The processor lights what is around it, and a lamp follows SORO, the lead.
  const core = new PointLight('#39b8ff', 11, 11, 1.8);
  core.position.set(BAY.x, 2.4, BAY.z);
  const lamp = new SpotLight('#fff0da', 95, 15, 0.3, 0.9, 1.7);
  scene.add(ambient, sun, edge, core, lamp, lamp.target);

  /* ---------- The machine around it ---------- */

  const black = paint('#222222', 0.6);
  const light = glow('#ffffff', 0.7);
  const lifted = glow('#ffffff', 1.6);
  interface Scenery { place: Place; loop: Loop; board: Group; docks: Map<StationId, Group>; socket: Group }
  const built = new Map<Realm, Scenery>();
  let scenery: Scenery | undefined;
  let solved: boolean[] = [];

  function showSolved() {
    scenery?.place.power(solved);
    scenery?.loop.fill(solved.filter(Boolean).length / 8);
  }
  /** Moves the garage to the world the visitor lives in. */
  function settle() {
    // A new world starts with light, and loses it again below.
    const dark = supply === 'off';
    if (dark) switchOn();
    const realm = (document.documentElement.dataset.realm ?? 'iron') as Realm;
    const look = looks[realm] ?? looks.iron;
    if (scenery) {
      scene.remove(scenery.place.group, scenery.board, scenery.loop.group);
      lift.remove(scenery.socket);
      for (const post of posts) post.group.remove(scenery.docks.get(post.id)!);
    }
    if (!built.has(realm)) {
      built.set(realm, {
        place: buildPlace(realm),
        loop: buildLoop(posts.map(({ line }) => line)),
        board: buildGround(realm, []),
        docks: new Map(posts.map(({ id }) => [id, buildDock(id, realm)])),
        socket: Object.assign(buildProcessor(ports), { userData: { part: 'processor' } }),
      });
    }
    scenery = built.get(realm)!;
    scene.add(scenery.place.group, scenery.board, scenery.loop.group);
    lift.add(scenery.socket);
    for (const post of posts) post.group.add(scenery.docks.get(post.id)!);
    showSolved();
    realistic(renderer, scene, { sky: look.light[0], ground: look.light[1], sun: '#ffe6bd', strength: 0.36 });
    // The room around the glass cabinet is dark, so that the coolant shines.
    air.set('#081a30');
    fog.color.set('#081a30');
    ambient.color.set(look.light[0]);
    ambient.groundColor.set(look.light[1]);
    black.color.set(look.dark);
    for (const material of [light, lifted]) {
      material.color.set(look.accent);
      material.emissive.set(look.accent);
    }
    room = scene.environmentIntensity;
    if (dark) switchOff();
    drawPlan();
    wake();
  }
  // The big screen shows the plan: every step that SORO has made, and how many are still to come.
  const SCREEN = { width: 1280, height: 336 };
  const screenPen = document.createElement('canvas');
  Object.assign(screenPen, SCREEN);
  const screenMap = new CanvasTexture(screenPen);
  screenMap.colorSpace = SRGBColorSpace;
  screenMap.anisotropy = 8;
  const screen = new Mesh(new PlaneGeometry(13, 3.41), new MeshBasicMaterial({ map: screenMap, fog: false, toneMapped: false }));
  screen.position.z = 0.2;
  const monitor = new Group();
  monitor.position.set(0, 5.35, -10.6);
  monitor.add(mesh(box(13.5, 3.9, 0.3, 0.15), black), screen);
  scene.add(monitor);
  let plan: Plan = { title: '', done: [], total: 1 };

  function drawPlan() {
    const pen = screenPen.getContext('2d')!;
    const { title, done, total, tone } = plan;
    const accent = tone === 'bad' ? '#ff9c8c' : '#5fa0ff';
    pen.fillStyle = '#0d0f12';
    pen.fillRect(0, 0, SCREEN.width, SCREEN.height);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = tone ? accent : '#f5efe3';
    // Long results get a smaller type, never a cut.
    let size = 76;
    do pen.font = `800 ${size}px "Inter Variable", sans-serif`;
    while (pen.measureText(title).width > SCREEN.width - 100 && (size -= 4) > 40);
    pen.fillText(title, SCREEN.width / 2, 74);

    const names = [...Array.from({ length: total }, (_, index) => done[index] ?? ''), 'Answer'];
    const shipped = done.length > total;
    const gap = Math.min(250, (SCREEN.width - 180) / Math.max(1, names.length - 1));
    const start = SCREEN.width / 2 - (gap * (names.length - 1)) / 2;
    names.forEach((name, index) => {
      const x = start + index * gap;
      const made = index < total ? index < done.length : shipped;
      const next = index === done.length;
      if (index) {
        pen.fillStyle = made || next ? accent : '#4a4d55';
        pen.fillRect(x - gap + 44, 196, gap - 88, 8);
      }
      pen.beginPath();
      pen.arc(x, 200, 38, 0, Math.PI * 2);
      pen.lineWidth = 7;
      pen.strokeStyle = made || next ? accent : '#6b6f79';
      pen.fillStyle = made ? accent : '#0d0f12';
      pen.fill();
      pen.stroke();
      pen.fillStyle = made ? '#0d0f12' : next ? accent : '#a3a7b1';
      pen.font = '800 44px "Inter Variable", sans-serif';
      pen.fillText(made ? '✓' : String(index + 1), x, 203);
      pen.fillStyle = made || next ? '#f5efe3' : '#a3a7b1';
      pen.font = `700 ${names.length > 6 ? 38 : 44}px "Inter Variable", sans-serif`;
      pen.fillText(name || (next ? '?' : ''), x, 284);
    });
    screenMap.needsUpdate = true;
  }

  // Bits that float through the air.
  const bits = new BufferGeometry();
  const spots = new Float32Array(50 * 3).map((_, index) => (Math.abs(Math.sin(index * 127.1) * 43758.5) % 1) * [22, 9, 22][index % 3]! - [11, 0, 12][index % 3]!);
  bits.setAttribute('position', new BufferAttribute(spots, 3));
  const dust = new PointsMaterial({ color: '#ffffff', size: 0.06, transparent: true, opacity: 0.7, depthWrite: false });
  scene.add(new Points(bits, dust));

  /* ---------- Stations ---------- */

  const poolMap = texture(256, 256, (pen) => {
    const light = pen.createRadialGradient(128, 128, 20, 128, 128, 126);
    light.addColorStop(0, '#ffffff');
    light.addColorStop(0.45, '#6a6a6a');
    light.addColorStop(1, '#000000');
    pen.fillStyle = light;
    pen.fillRect(0, 0, 256, 256);
  });
  /** A plate with cut corners. */
  const plate = (size: number, cut: number, hole = 0) => {
    const corners = (half: number, off: number) => ([[-half + off, -half], [half - off, -half], [half, -half + off], [half, half - off], [half - off, half], [-half + off, half], [-half, half - off], [-half, -half + off]] as const).map(([px, py]) => new Vector2(px, py));
    const shape = new Shape(corners(size / 2, cut));
    if (hole) shape.holes.push(new Path(corners(size / 2 - hole, cut - hole * 0.6)));
    return shape;
  };
  const solid = (shape: Shape, depth: number, bevel = 0) =>
    new ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3 }).rotateX(-Math.PI / 2).translate(0, bevel, 0);
  const chipShape = solid(plate(2.62, 0.42), 0.22, 0.045);
  const seamShape = solid(plate(2.7, 0.44), 0.05);
  const lineShape = solid(plate(2.3, 0.34, 0.035), 0.004);
  const feetShape = mergeGeometries([0, 1, 2, 3].flatMap((side) => Array.from({ length: 9 }, (_, index) => new BoxGeometry(0.1, 0.06, 0.2).translate((index - 4) * 0.2, 0, 1.4).rotateY((side * Math.PI) / 2))));
  const chipMetal = new MeshStandardMaterial({ color: '#26303f', roughness: 0.34, metalness: 0.85 });
  const gold = new MeshStandardMaterial({ color: '#f6bb46', roughness: 0.3, metalness: 0.85 });
  const posts = stations.map((station) => {
    const [x, z] = places[station.id];
    const group = new Group();
    group.position.set(x, 0, z);
    const ring = mesh(solid(plate(3.3, 0.55, 0.07), 0.05), lifted, 0, 0.05);
    ring.castShadow = false;
    ring.visible = false;
    group.add(ring);
    // Every robot stands on its own chip: dark brushed metal, golden feet, and one thin line of light in its colour.
    const rim = new MeshBasicMaterial({ color: station.color, toneMapped: false });
    const chip = mesh(chipShape, chipMetal, 0, 0.33);
    const seam = new Mesh(seamShape, rim);
    seam.position.y = 0.285;
    const line = new Mesh(lineShape, rim);
    line.position.y = 0.553;
    const feet = mesh(feetShape, gold, 0, 0.3);
    const pool = new Mesh(new PlaneGeometry(7.4, 7.4).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: poolMap, color: station.color, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    pool.position.y = 0.06;
    pool.renderOrder = 2;
    // Light cannot be tapped.
    pool.raycast = () => {};
    group.add(chip, seam, line, feet, pool);
    const stand = new Group();
    stand.position.y = STAGE;
    stand.scale.setScalar(1.32);
    const bot: Bot = buildBot(station.bot);
    stand.add(bot.body);
    group.add(stand);
    const sign = new Sprite(new SpriteMaterial({
      map: texture(320, 96, (pen) => {
        pen.fillStyle = '#0d1a3d';
        pen.beginPath();
        pen.roundRect(4, 4, 312, 88, 30);
        pen.fill();
        pen.fillStyle = station.color;
        pen.beginPath();
        pen.roundRect(10, 10, 300, 70, 24);
        pen.fill();
        pen.fillStyle = '#0d1a3d';
        pen.font = '750 50px "Inter Variable", sans-serif';
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillText(station.name, 160, 48);
      }),
      depthTest: false,
      fog: false,
      toneMapped: false,
    }));
    // Further away means larger, so that all names read equally well.
    const size = 1 + Math.max(0, 3.4 - z) * 0.045;
    sign.scale.set(1.85 * size, 0.555 * size, 1);
    sign.renderOrder = 5;
    group.add(sign);
    scene.add(group);
    // A drop of light that runs through the pipe to the processor all day long.
    const packet = mesh(new SphereGeometry(0.08, 16, 12), light);
    packet.castShadow = false;
    scene.add(packet);
    return { ...station, x, z, group, stand, bot, ring, sign, packet, line: wire(station.id), jump: 0, shake: 0 };
  });
  const postOf = (id: StationId) => posts.find((post) => post.id === id)!;

  /* ---------- Broken components ---------- */

  interface Broken { part: Object3D; turn: number; sign: Sprite; wreck?: Wreck; post?: StationId; restore: (() => void)[]; age: number }
  const broken = new Map<PartId, Broken>();
  const partOf = (id: PartId) => parts3d.children.find((item) => item.userData.part === id);

  function breakPart(id: PartId) {
    const part = partOf(id);
    if (!part || broken.has(id)) return;
    const sign = new Sprite(new SpriteMaterial({
      map: texture(352, 104, (pen) => {
        pen.fillStyle = '#3d0f12';
        pen.beginPath();
        pen.roundRect(4, 4, 344, 96, 30);
        pen.fill();
        pen.fillStyle = '#ffe9e4';
        pen.beginPath();
        pen.roundRect(11, 11, 330, 76, 24);
        pen.fill();
        // A warning triangle.
        pen.fillStyle = '#c4231c';
        pen.beginPath();
        pen.moveTo(58, 20);
        pen.lineTo(88, 74);
        pen.lineTo(28, 74);
        pen.closePath();
        pen.fill();
        pen.fillStyle = '#ffffff';
        pen.fillRect(54.5, 38, 7, 18);
        pen.fillRect(54.5, 61, 7, 7);
        pen.fillStyle = '#7c1512';
        pen.font = '800 46px "Inter Variable", sans-serif';
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        pen.fillText('Broken', 214, 51);
      }),
      depthTest: false, fog: false, toneMapped: false,
    }));
    sign.scale.set(2.3, 0.68, 1);
    sign.position.set(part.position.x, 4.1, part.position.z);
    sign.renderOrder = 6;
    // A tap on the sign is a tap on the part.
    sign.userData.part = id;
    // Its station has no power either: the robot stands still in the dark, and nothing runs through its pipe.
    const post = posts.find((item) => repairs[item.id].part === id);
    const wreck = calm.matches ? undefined : buildWreck(part);
    if (wreck) scene.add(wreck.group);
    const restore = [part, ...(post ? [post.stand] : [])].map(cutPower);
    post?.sign.material.color.set('#7d8696');
    scene.add(sign);
    broken.set(id, { part, turn: part.rotation.z, sign, wreck, post: post?.id, restore, age: 0 });
  }
  function mend(id: PartId) {
    const item = broken.get(id);
    if (!item) return;
    broken.delete(id);
    item.part.rotation.z = item.turn;
    item.part.position.y = 0;
    item.restore.forEach((switchOn) => switchOn());
    if (item.post) postOf(item.post).sign.material.color.set('#ffffff');
    scene.remove(item.sign);
    item.sign.material.map?.dispose();
    item.sign.material.dispose();
    if (item.wreck) {
      scene.remove(item.wreck.group);
      item.wreck.dispose();
    }
  }
  /** Broken parts hang crooked, smoke and throw sparks. */
  function smoulder(delta: number, live: number) {
    for (const item of broken.values()) {
      item.age += delta;
      const fall = calm.matches ? 1 : MathUtils.smoothstep(item.age, 0, 0.35);
      item.part.rotation.z = item.turn + fall * 0.09;
      item.part.position.y = -fall * 0.08;
      item.sign.position.y = 4.1 + Math.sin(live * 1.8) * 0.07;
      item.wreck?.move(item.age);
    }
  }
  /* ---------- Electricity ---------- */

  function switchOff() {
    const things = [parts3d, ...posts.map(({ group }) => group), ...(scenery ? [scenery.place.group, scenery.loop.group, scenery.socket] : [])];
    unlit = things.map(cutPower);
    for (const { sign, stand } of posts) {
      // The faces of the station robots are screens too.
      stand.traverse((item) => {
        if (!(item instanceof Mesh) || !(item.material instanceof MeshBasicMaterial) || !item.visible) return;
        item.visible = false;
        unlit.push(() => (item.visible = true));
      });
      const color = sign.material.color.getHex();
      sign.material.color.set('#232c3d');
      unlit.push(() => sign.material.color.setHex(color));
    }
  }
  /** In reverse, because a thing can be inside another one. */
  function switchOn() {
    for (const on of unlit.reverse()) on();
    unlit = [];
  }
  /** Moves every lamp towards what the supply gives. */
  function electricity(delta: number) {
    const sway = supply === 'slow' && !calm.matches ? Math.sin(last / 610) * 0.05 + Math.sin(last / 233) * 0.03 : 0;
    const goal = { on: 1, slow: 0.4 + sway, off: 0 }[supply];
    volts = calm.matches ? goal : MathUtils.damp(volts, goal, supply === 'off' ? 9 : 4, delta);
    clock += delta * volts;
    sun.intensity = 3.5 * volts;
    // Without power only the cold light from behind is left, and the lamp that SORO carries.
    edge.intensity = 2 * Math.max(volts, 0.3);
    ambient.intensity = 0.2 * Math.max(volts, 0.35);
    core.intensity = coreLevel * volts;
    lamp.intensity = 95 + (1 - volts) * 60;
    scene.environmentIntensity = room * Math.max(volts, 0.12);
    // The big screen goes out like an old television: first a line, then nothing.
    const tube = supply === 'off' ? 0 : 1;
    screen.scale.y = calm.matches ? tube : MathUtils.damp(screen.scale.y, Math.max(tube, 0.012), 14, delta);
    screen.scale.x = calm.matches ? tube : MathUtils.damp(screen.scale.x, screen.scale.y < 0.03 ? 0 : 1, 12, delta);
    screen.visible = screen.scale.x > 0.01;
  }
  /** Nothing moves but SORO, who looks around with its lamp. */
  function standStill(delta: number, time: number) {
    const live = calm.matches ? 0 : time;
    const look = Math.sin(live * 0.9);
    robot.position.y = 0;
    robot.rotation.z = 0;
    robot.rotation.y += Math.atan2(Math.sin(-robot.rotation.y), Math.cos(-robot.rotation.y)) * Math.min(1, delta * 4);
    body.position.y = Math.sin(live * 3.2) * 0.02;
    body.rotation.x = MathUtils.damp(body.rotation.x, 0, 8, delta);
    head.rotation.z = Math.sin(live * 1.6) * 0.05;
    head.rotation.y = look * 0.7;
    work('inspect', live, delta, calm.matches);
    for (const key of Object.keys(expression) as (keyof Face)[]) expression[key] = MathUtils.damp(expression[key], faces.oops[key], calm.matches ? 99 : 8, delta);
    face.draw(expression, live && live % 3.4 < 0.13 ? 0.1 : 1);
    shade.position.set(robot.position.x, 0.06, robot.position.z);
    scenery?.place.move(calm.matches ? 0 : clock);
    scenery?.loop.move(calm.matches ? 0 : clock);
    turnFans(calm.matches ? 0 : clock, (id) => broken.has(id));
    aim(delta);
  }
  /** Bits fly up from a place. */
  const burst = (x: number, z: number, high: number) => tween(0.75, (age) => {
    sparks.forEach((spark, index) => {
      const angle = (index / sparks.length) * Math.PI * 2;
      spark.visible = age < 1;
      spark.position.set(x + Math.cos(angle) * age * 2.2, high + Math.sin(age * Math.PI) * (1.2 + (index % 3) * 0.5) - age, z + Math.sin(angle) * age * 2.2);
      spark.scale.setScalar(1.2 - age);
    });
  });

  /* ---------- The lift and the car ---------- */

  const parts3d = buildParts();
  scene.add(parts3d);
  const lift = new Group();
  lift.position.set(BAY.x, 0, BAY.z);
  const beam = buildBeam();
  const car = new Group();
  lift.add(beam.group, car);
  scene.add(lift);

  const coat = new MeshStandardMaterial({ color: '#2f6bff', roughness: 0.2, metalness: 0.15 });
  const parts: Group[] = [];
  const part = (...pieces: Mesh[]) => {
    const group = new Group();
    group.add(...pieces);
    parts.push(group);
    car.add(group);
  };
  // The floor of the car comes with its first part, so that the processor can be seen before.
  const floor = mesh(box(2.5, 0.16, 1.1, 0.06), new MeshStandardMaterial({ color: '#8d99a8', roughness: 0.3, metalness: 0.9 }), 0, 0.42);
  car.add(floor);
  const tyre = (x: number, z: number) => {
    const wheel = mesh(new CylinderGeometry(0.34, 0.34, 0.26, 22).rotateX(Math.PI / 2), colors.dark, x, 0.36, z);
    wheel.add(mesh(new CylinderGeometry(0.16, 0.16, 0.28, 14).rotateX(Math.PI / 2), colors.white));
    return wheel;
  };
  part(tyre(-0.8, 0.6), tyre(0.8, 0.6), tyre(-0.8, -0.6), tyre(0.8, -0.6));
  part(mesh(box(2.75, 0.5, 1.22, 0.2), coat, 0, 0.72));
  part(mesh(box(1.35, 0.52, 1.04, 0.2), colors.gem, -0.12, 1.15), mesh(box(1.1, 0.12, 0.96, 0.05), coat, -0.12, 1.42));
  part(mesh(new SphereGeometry(0.13, 14, 10), glow('#fff3b0', 1.4), 1.36, 0.75, 0.4), mesh(new SphereGeometry(0.13, 14, 10), glow('#fff3b0', 1.4), 1.36, 0.75, -0.4));
  part(mesh(box(0.1, 0.4, 0.1, 0.03), colors.dark, -1.2, 1.08, 0.4), mesh(box(0.1, 0.4, 0.1, 0.03), colors.dark, -1.2, 1.08, -0.4), mesh(box(0.42, 0.09, 1.4, 0.04), colors.orange, -1.25, 1.3));
  part(mesh(new OctahedronGeometry(0.24), colors.diamond, 0.35, 1.72));

  /* ---------- SORO ---------- */

  const { robot, body, head, arms, face, wheels } = buildRobot();
  for (const wheel of wheels) {
    wheel.rotation.order = 'YXZ';
    wheel.rotation.y = Math.PI / 2;
  }
  robot.position.set(HOME.x, 0, HOME.z);
  robot.rotation.order = 'YXZ';
  scene.add(robot);
  const shade = contactShadow(1.5, 1.3, 0.5);
  scene.add(shade);
  const work = giveChores({ body, head, arms }, 0.4);
  const orb = mesh(new OctahedronGeometry(0.28), glow('#ffd45e', 1.6));
  const sparks = Array.from({ length: 14 }, () => mesh(box(0.09, 0.09, 0.09, 0.02), glow('#ffb84d', 1.8)));
  orb.visible = false;
  for (const spark of sparks) spark.visible = false;
  scene.add(orb, ...sparks);

  /* ---------- Pipes on the board ---------- */

  const pipes = floorPipes(posts.map(({ line }) => line));
  const pipeSpots = pipes.flatMap((path) => path.getSpacedPoints(Math.ceil(path.getLength() / 0.08)));
  /** How high something stands here: 0 on the board, and up to the top of a pipe. The slope starts `reach` from its middle. */
  function surface(x: number, z: number, reach: number) {
    let nearest = Infinity;
    for (const spot of pipeSpots) nearest = Math.min(nearest, (spot.x - x) ** 2 + (spot.z - z) ** 2);
    return 0.23 * (1 - MathUtils.smoothstep(Math.sqrt(nearest), 0.12, reach));
  }

  /* ---------- Power cells, and the bugs that want to eat them ---------- */

  const BUG = 1.15;

  const seeds = (index: number) => Math.abs(Math.sin(index * 78.233) * 43758.5453) % 1;
  let drops = 0;
  /** A free place on the board. */
  function freeSpot() {
    for (;;) {
      const [x, z] = [(seeds(++drops) - 0.5) * 15, seeds(++drops) * 11.5 - 6.5];
      if (!surface(x, z, 0.7) && Math.hypot(x - BAY.x, z - BAY.z) > 2.9 && Math.hypot(x - HOME.x, z - HOME.z) > 1.4 && posts.every((post) => Math.hypot(post.x - x, post.z - z) > 2.1)) return { x, z };
    }
  }
  const copper = new MeshStandardMaterial({ color: '#d98a3d', roughness: 0.25, metalness: 0.9, emissive: '#d9822b', emissiveIntensity: 0.18 });
  const wrap = new MeshStandardMaterial({ color: '#15171d', roughness: 0.3, metalness: 0.4 });
  const tin = new MeshStandardMaterial({ color: '#dfe5ea', roughness: 0.22, metalness: 0.95 });
  const cells = Array.from({ length: 4 }, () => {
    const cell = new Group();
    cell.add(
      mesh(new CylinderGeometry(0.18, 0.18, 0.46, 32), wrap, 0, 0.24),
      mesh(new CylinderGeometry(0.182, 0.182, 0.2, 32), copper, 0, 0.55),
      mesh(new CylinderGeometry(0.165, 0.18, 0.02, 32), tin, 0, 0.66),
      mesh(new CylinderGeometry(0.17, 0.165, 0.02, 32), tin, 0, 0.01),
      mesh(new CylinderGeometry(0.058, 0.062, 0.06, 20), tin, 0, 0.695),
    );
    const { x, z } = freeSpot();
    cell.position.set(x, 0.02, z);
    scene.add(cell);
    return { cell, away: 0 };
  });
  const bugs = Array.from({ length: 2 }, (_, index) => {
    const { body: bug, walk } = buildLadybug();
    bug.rotation.order = 'YXZ';
    bug.scale.setScalar(BUG);
    const { x, z } = freeSpot();
    bug.position.set(x, 0, z);
    scene.add(bug);
    return { bug, walk, walked: index, goal: freeSpot(), away: 0, pace: 0.62 + index * 0.16 };
  });

  function roam(delta: number, live: number) {
    cells.forEach((item) => {
      item.away = Math.max(0, item.away - delta);
      const { cell } = item;
      if (!cell.visible && !item.away) {
        const { x, z } = freeSpot();
        cell.position.set(x, 0.02, z);
        cell.visible = true;
      }
      if (cell.visible && Math.hypot(cell.position.x - robot.position.x, cell.position.z - robot.position.z) < 0.85) {
        cell.visible = false;
        item.away = 7;
        events.collect('cell');
      }
    });
    for (const item of bugs) {
      const { bug } = item;
      if (item.away) {
        item.away = Math.max(0, item.away - delta);
        bug.scale.y = 0.12 * BUG;
        if (item.away < 5) bug.visible = false;
        if (item.away) continue;
        const { x, z } = freeSpot();
        bug.position.set(x, 0, z);
        bug.scale.y = BUG;
        bug.visible = true;
      }
      const [dx, dz] = [item.goal.x - bug.position.x, item.goal.z - bug.position.z];
      const far = Math.hypot(dx, dz);
      if (far < 0.3) {
        // The next thing it smells is the nearest cell.
        const smell = cells.filter(({ cell }) => cell.visible).sort((a, b) => a.cell.position.distanceTo(bug.position) - b.cell.position.distanceTo(bug.position))[0];
        if (smell && far < 0.3 && smell.cell.position.distanceTo(bug.position) < 0.8) {
          smell.cell.visible = false;
          smell.away = 5;
          item.goal = freeSpot();
        } else item.goal = smell ? { x: smell.cell.position.x, z: smell.cell.position.z } : freeSpot();
      } else if (live) {
        // Uphill is slower.
        const move = item.pace * (1 - 0.5 * Math.min(1, Math.abs(bug.rotation.x))) * delta;
        const [fromX, fromZ] = [bug.position.x, bug.position.z];
        bug.position.x += (dx / far) * move;
        bug.position.z += (dz / far) * move;
        for (const { x, z, r } of [{ ...BAY, r: 2.5 }, ...posts.map((post) => ({ x: post.x, z: post.z, r: 1.9 }))]) {
          const away = Math.hypot(bug.position.x - x, bug.position.z - z) || 0.01;
          if (away >= r) continue;
          // Around it, always on the same side.
          const angle = Math.atan2(bug.position.z - z, bug.position.x - x) + item.pace * delta;
          bug.position.x = x + Math.cos(angle) * r;
          bug.position.z = z + Math.sin(angle) * r;
        }
        // It walks around SORO and around the other bug, never through them. Only a driving SORO rolls over it.
        const others = bugs.filter((other) => other !== item && !other.away).map((other) => ({ at: other.bug.position, r: 0.95 }));
        if (!keys.size && !target) others.push({ at: robot.position, r: 1.35 });
        for (const { at, r } of others) {
          const away = Math.hypot(bug.position.x - at.x, bug.position.z - at.z) || 0.01;
          if (away >= r) continue;
          const [outX, outZ] = [(bug.position.x - at.x) / away, (bug.position.z - at.z) / away];
          const out = Math.min(r - away, 2.6 * delta);
          bug.position.x += outX * out - outZ * move;
          bug.position.z += outZ * out + outX * move;
        }
        const [goneX, goneZ] = [bug.position.x - fromX, bug.position.z - fromZ];
        item.walked += Math.hypot(goneX, goneZ);
        item.walk(item.walked);
        const heading = Math.atan2(goneX, goneZ) + Math.sin(item.walked * 2.3) * 0.16;
        bug.rotation.y += Math.atan2(Math.sin(heading - bug.rotation.y), Math.cos(heading - bug.rotation.y)) * Math.min(1, delta * 6);
        // It climbs over a pipe: up one side, across the top, down the other side.
        const { x, z } = bug.position;
        const [aheadX, aheadZ] = [Math.sin(bug.rotation.y) * 0.26, Math.cos(bug.rotation.y) * 0.26];
        const ease = Math.min(1, delta * 12);
        bug.position.y += (surface(x, z, 0.62) - bug.position.y) * Math.min(1, delta * 20);
        bug.rotation.x += (Math.atan2(surface(x - aheadX, z - aheadZ, 0.62) - surface(x + aheadX, z + aheadZ, 0.62), 0.52) - bug.rotation.x) * ease;
        bug.rotation.z += (Math.atan2(surface(x + aheadZ, z - aheadX, 0.62) - surface(x - aheadZ, z + aheadX, 0.62), 0.52) - bug.rotation.z) * ease;
      }
      // Only a driving SORO catches a bug, so points never come from nowhere.
      if ((keys.size || target) && Math.hypot(bug.position.x - robot.position.x, bug.position.z - robot.position.z) < 0.7) {
        item.away = 6;
        events.collect('bug');
      }
    }
  }

  /* ---------- Movement ---------- */

  const keys = new Set<string>();
  /** With `free`, the player tapped the floor, and may change their mind. */
  let target: { x: number; z: number; left: number; free?: boolean; done(): void } | undefined;
  let tweens: { age: number; length: number; run(amount: number): void; done(): void }[] = [];
  let mood: keyof typeof faces = 'curious';
  let moodLeft = 0;
  let near: StationId | undefined;
  let freely = false;
  let zoom = 1;
  let speed = 0;
  let last = 0;
  let frame = 0;
  let onScreen = false;
  let shock = 0;
  let playing = false;
  const expression: Face = { ...calmFace };
  const eye = new Vector3(0, 1, 0);
  /** The view chosen by the player: how close, and how far from SORO. */
  const view = { near: 1, x: 0, z: 0 };
  const seen = { near: 1, x: 0, z: 0 };
  /** The station that the camera shows from close by, and how far it has moved in. */
  let star: { x: number; z: number; pull?: number } | undefined;
  const shot = { amount: 0, x: 0, z: 0, pull: 0.4 };
  const middle = () => ({ x: robot.position.x * (camera.aspect > 1.1 ? 0.55 : 0.85), z: robot.position.z * 0.6 });
  function frameView(near: number, x: number, z: number) {
    const { x: homeX, z: homeZ } = middle();
    view.near = MathUtils.clamp(near, 0.24, 1.45);
    view.x = MathUtils.clamp(x, -15 - homeX, 15 - homeX);
    view.z = MathUtils.clamp(z, -13 - homeZ, 10 - homeZ);
    wake();
  }

  function tween(length: number, run: (amount: number) => void) {
    return new Promise<void>((done) => {
      if (calm.matches) {
        run(1);
        wake();
        return done();
      }
      run(0);
      tweens.push({ age: 0, length, run, done });
      wake();
    });
  }
  function feel(next: keyof typeof faces, seconds = 1.6) {
    mood = next;
    moodLeft = seconds;
  }

  /** In front of the station, on the side of the lift. */
  function parking(id: StationId) {
    const { x, z } = postOf(id);
    const straight = Math.atan2(BAY.z + 1.5 - z, BAY.x - x);
    // Beside the pipe, never on top of it.
    const spots = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6].map((turn) => ({ x: x + Math.cos(straight + turn) * 2.3, z: z + Math.sin(straight + turn) * 2.3 }));
    return spots.find((spot) => !surface(spot.x, spot.z, 1.15)) ?? spots[0]!;
  }

  /** Slides SORO around the lift and the stations. */
  function avoid() {
    const solid = [{ ...BAY, r: 2.45 }, ...posts.map(({ x, z }) => ({ x, z, r: 1.85 }))];
    for (const { x, z, r } of solid) {
      const [dx, dz] = [robot.position.x - x, robot.position.z - z];
      const distance = Math.hypot(dx, dz) || 0.01;
      if (distance >= r) continue;
      robot.position.x = x + (dx / distance) * r;
      robot.position.z = z + (dz / distance) * r;
      if (!target) continue;
      // Straight ahead is blocked, so it goes around on the shorter side.
      const side = Math.sign(dx * (target.z - z) - dz * (target.x - x)) || 1;
      robot.position.x -= (dz / distance) * side * speed * 0.013;
      robot.position.z += (dx / distance) * side * speed * 0.013;
    }
    robot.position.x = MathUtils.clamp(robot.position.x, -8.8, 8.8);
    robot.position.z = MathUtils.clamp(robot.position.z, -8, 6);
  }

  /** The part of the canvas that no control covers: as it is, and as it should be. */
  const inset = { top: 0, bottom: 0 };
  const wanted = { top: 0, bottom: 0 };
  function aim(delta: number) {
    const rate = calm.matches ? 1 : 1 - Math.exp(-delta * 4);
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth && clientHeight) {
      inset.top += (wanted.top - inset.top) * rate;
      inset.bottom += (wanted.bottom - inset.bottom) * rate;
      const free = Math.max(140, clientHeight - inset.top - inset.bottom);
      camera.aspect = clientWidth / free;
      camera.setViewOffset(clientWidth, free, 0, -inset.top, clientWidth, clientHeight);
    }
    const wide = camera.aspect > 1.1;
    const home = middle();
    eye.x += (home.x - eye.x) * rate;
    eye.z += (home.z - eye.z) * rate;
    const quick = calm.matches ? 1 : 1 - Math.exp(-delta * 11);
    for (const key of ['near', 'x', 'z'] as const) seen[key] += (view[key] - seen[key]) * quick;
    // At a station the camera moves in, goes lower and looks from the side. The player's own zoom comes first.
    const scenic = supply === 'off' ? { x: robot.position.x, z: robot.position.z, pull: 0.9 } : !calm.matches && star && view.near === 1 && !view.x && !view.z ? star : undefined;
    shot.amount += (Number(!!scenic) - shot.amount) * (calm.matches ? 1 : 1 - Math.exp(-delta * 2.2));
    if (scenic) {
      shot.x += (scenic.x - shot.x) * rate;
      shot.z += (scenic.z - shot.z) * rate;
      shot.pull += ((scenic.pull ?? 0.4) - shot.pull) * rate;
    }
    const lean = shot.amount * (wide ? 1 : 0.6);
    const drift = calm.matches ? 0 : last / 1000;
    const close = seen.near * zoom * (wide ? 1.4 : 1.24) * REACH * (1 - lean * 0.26);
    const spotX = eye.x + seen.x + (shot.x - eye.x) * lean * shot.pull;
    const spotZ = eye.z + seen.z + (shot.z - eye.z) * lean * (shot.pull - 0.24);
    const sideways = (Math.sin(drift * 0.15) * 0.12 - Math.sign(shot.x) * lean * 2.1) * Math.min(1, close);
    const jolt = shock > 0 ? Math.sin(shock * 60) * shock * 0.25 : 0;
    camera.position.set(spotX + jolt + sideways, 0.5 + (wide ? 4.35 - lean * 0.9 : 6.2) * close, spotZ + (wide ? 8.8 : 10.6) * close);
    camera.lookAt(spotX - eye.x * 0.1 * seen.near + jolt, 1.3, spotZ - 3.2 * Math.min(1, seen.near));
    // The screen follows SORO, so that no control covers the plan. On a phone it is smaller too.
    monitor.scale.setScalar(wide ? 0.8 : 0.68);
    monitor.position.x = eye.x * (wide ? 0.6 : 0.9) + (spotX - eye.x - seen.x) - sideways * 0.7;
    monitor.position.y = 5.35 - lean * 0.75;
  }

  function step(delta: number, time: number) {
    electricity(delta);
    if (supply === 'off') {
      standStill(delta, time);
      return volts > 0.01 || screen.visible;
    }
    const live = calm.matches ? 0 : clock;
    for (const item of [...tweens]) {
      item.age += delta;
      item.run(Math.min(1, item.age / item.length));
      if (item.age < item.length) continue;
      tweens = tweens.filter((other) => other !== item);
      item.done();
    }

    let x = Number(keys.has('right')) - Number(keys.has('left'));
    let z = Number(keys.has('down')) - Number(keys.has('up'));
    if (target) {
      x = target.x - robot.position.x;
      z = target.z - robot.position.z;
      target.left -= delta;
      if (Math.hypot(x, z) < 0.25 || target.left < 0) {
        // It never gets stuck: after a while it is simply there.
        if (!target.free) robot.position.set(target.x, 0, target.z);
        const { done } = target;
        target = undefined;
        x = z = 0;
        done();
      }
    }
    const length = Math.hypot(x, z);
    speed = MathUtils.damp(speed, length ? SPEED : 0, length ? 7 : 14, delta);
    if (length) {
      const move = Math.min(speed * delta, target ? length : Infinity);
      robot.position.x += (x / length) * move;
      robot.position.z += (z / length) * move;
      avoid();
      for (const wheel of wheels) wheel.rotation.z -= move / 0.2;
    }
    const heading = length ? Math.atan2(x, z) : 0;
    const turn = Math.atan2(Math.sin(heading - robot.rotation.y), Math.cos(heading - robot.rotation.y));
    robot.rotation.y += turn * Math.min(1, delta * (length ? 11 : 5));

    if (!target) {
      const beside = posts.find((post) => Math.hypot(post.x - robot.position.x, post.z - robot.position.z) < 2.3)?.id;
      if (beside !== near) {
        near = beside;
        if (keys.size || freely) events.near(near);
      }
    }

    moodLeft = Math.max(0, moodLeft - delta);
    shock = Math.max(0, shock - delta);
    const now = moodLeft ? mood : length ? 'eager' : 'curious';
    const cheer = now === 'happy' || now === 'excited';
    robot.position.y = cheer ? Math.abs(Math.sin(live * 7)) * 0.3 : 0;
    robot.rotation.z = shock ? Math.sin(live * 45) * 0.09 : 0;
    body.position.y = Math.sin(live * 3.2) * 0.03;
    body.rotation.x = MathUtils.damp(body.rotation.x, length ? 0.12 : 0, 8, delta);
    head.rotation.z = Math.sin(live * 1.6) * 0.06;
    head.rotation.y = length ? 0 : Math.sin(live * 0.8) * 0.35;
    arms[0].rotation.z = cheer ? -2.3 : -0.2;
    arms[1].rotation.z = cheer ? 2.3 : 0.2;
    arms[0].rotation.x = Math.sin(live * (length ? 9 : 2.4)) * 0.4;
    arms[1].rotation.x = -arms[0].rotation.x;
    work(cheer || shock ? undefined : length ? 'carry' : near ? duties[near] : takeTurns(['type', 'fix', 'inspect', 'sweep'], live), live, delta, calm.matches);
    for (const key of Object.keys(expression) as (keyof Face)[]) expression[key] = MathUtils.damp(expression[key], faces[now][key], calm.matches ? 99 : 10, delta);
    face.draw(expression, live && live % 3.4 < 0.13 ? 0.1 : 1);

    posts.forEach((post, index) => {
      const off = broken.has(repairs[post.id].part);
      post.packet.visible = !off;
      if (!off) post.bot.move(live);
      post.jump = Math.max(0, post.jump - delta);
      post.shake = Math.max(0, post.shake - delta);
      post.stand.position.y = STAGE + Math.abs(Math.sin(post.jump * 7)) * 0.4;
      post.stand.rotation.z = post.shake ? Math.sin(post.shake * 40) * 0.12 : 0;
      post.stand.rotation.y = MathUtils.clamp(Math.atan2(robot.position.x - post.x, robot.position.z - post.z), -0.9, 0.9);
      post.ring.visible = near === post.id;
      post.sign.position.y = 3.62 + Math.sin(live * 1.8 + index) * 0.07;
      // Close to the camera a sign gets smaller, so that it never covers the view.
      const size = (1 + Math.max(0, 3.4 - post.z) * 0.045) * Math.min(1, Math.hypot(camera.position.x - post.x, camera.position.y - 3.6, camera.position.z - post.z) / 8);
      post.sign.scale.set(2.05 * size, 0.615 * size, 1);
      pipes[index]!.getPointAt((live * 0.2 + index * 0.37) % 1, post.packet.position);
    });
    smoulder(delta, live);
    roam(playing ? delta : 0, live);
    shade.position.set(robot.position.x, 0.06, robot.position.z);
    scenery?.place.move(live);
    scenery?.loop.move(live);
    turnFans(live, (id) => broken.has(id));
    const specks = bits.attributes.position as BufferAttribute;
    for (let index = 0; index < specks.count; index++) {
      const y = specks.getY(index) + (calm.matches ? 0 : delta * (0.25 + (index % 5) * 0.09));
      specks.setY(index, y > 9 ? 0 : y);
    }
    specks.needsUpdate = true;
    if (orb.visible) orb.rotation.y = live * 6;
    parts[5]!.rotation.y = live * 1.4;
    aim(delta);
    return !!target || keys.size > 0 || tweens.length > 0 || moodLeft > 0 || shock > 0 || speed > 0.05;
  }

  let busy = false;
  let climb = 0;
  let slow = 0;
  let level = 0;
  let ratio = 1.5;
  let round = 0;
  function draw(time: number) {
    // Idle movement is slow, so half of the frames are enough.
    if (last && !busy && time - last < 28) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const delta = Math.min(0.05, (time - last) / 1000 || 0.016);
    // A machine that cannot keep up gets a simpler picture, in three steps, never a slow game. Sharpness goes last.
    if (busy && level < 3 && last) {
      const took = time - last;
      slow = took < 400 ? MathUtils.clamp(slow + (took > (level < 2 ? 24 : 34) ? 1 : -1), 0, 30) : slow;
      if (slow === 30) {
        slow = 0;
        level++;
        film.lighten(level === 1 ? 1 : 2);
        if (level === 3) {
          ratio = 1;
          fit();
        }
      }
    }
    last = time;
    const [fromX, fromZ] = [robot.position.x, robot.position.z];
    busy = step(delta, time / 1000);
    // SORO rolls over the pipes, not through them.
    const { x, z } = robot.position;
    const ease = calm.matches ? 1 : 1 - Math.exp(-delta * 16);
    const [aheadX, aheadZ] = [Math.sin(robot.rotation.y) * 0.3, Math.cos(robot.rotation.y) * 0.3];
    climb += (surface(x, z, 0.8) - climb) * ease;
    robot.position.y += climb;
    robot.rotation.x += (Math.atan2(surface(x - aheadX, z - aheadZ, 0.8) - surface(x + aheadX, z + aheadZ, 0.8), 0.6) * 0.6 - robot.rotation.x) * ease;
    if (!calm.matches) events.drive(Math.min(1, Math.hypot(robot.position.x - fromX, robot.position.z - fromZ) / delta / SPEED));
    lamp.position.set(x - 2.4, 8.5, z + 4.2);
    lamp.target.position.set(x, 0.9, z);
    // Shadows of slow things: every second frame is enough.
    renderer.shadowMap.needsUpdate = ++round % 2 === 0;
    film.shoot(Math.min(1, shock * 1.4));
    // A drive or a delivery always ends, also when the reader has scrolled away.
    frame = busy || (onScreen && !calm.matches) ? requestAnimationFrame(draw) : 0;
  }
  function wake() {
    busy = true;
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(draw);
  }

  function fit() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.25), ratio));
    renderer.setSize(clientWidth, clientHeight, false);
    film.size(clientWidth, clientHeight, Math.min(Math.max(devicePixelRatio, 1.25), ratio));
    aim(1);
    renderer.shadowMap.needsUpdate = true;
    film.shoot(0);
    wake();
  }
  new ResizeObserver(fit).observe(canvas);
  new IntersectionObserver(([entry]) => {
    onScreen = entry!.isIntersecting;
    if (onScreen) wake();
  }).observe(canvas);
  calm.addEventListener('change', wake);

  new MutationObserver(settle).observe(document.documentElement, { attributeFilter: ['data-realm'] });
  settle();

  /* ---------- Controls ---------- */

  const ray = new Raycaster();
  function point(clientX: number, clientY: number) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2), camera);
  }
  /** The place on the board below the pointer. */
  function ground(clientX: number, clientY: number) {
    point(clientX, clientY);
    const { origin, direction } = ray.ray;
    const far = direction.y < -0.02 ? Math.min(40, (1 - origin.y) / direction.y) : 40;
    return { x: origin.x + direction.x * far, z: origin.z + direction.z * far };
  }
  /** Goes closer to what is below the pointer. */
  function zoomAt(factor: number, clientX: number, clientY: number) {
    const near = MathUtils.clamp(view.near * factor, 0.24, 1.45);
    const part = 1 - near / view.near;
    const spot = ground(clientX, clientY);
    if (near >= 1) return frameView(near, view.x * 0.6, view.z * 0.6);
    frameView(near, view.x + (spot.x - eye.x - view.x) * part, view.z + (spot.z - eye.z - view.z) * part);
  }
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoomAt(Math.exp(MathUtils.clamp(event.deltaY * (event.deltaMode ? 30 : 1), -240, 240) * 0.0016), event.clientX, event.clientY);
  }, { passive: false });

  // One finger or the mouse moves the view, two fingers zoom.
  const fingers = new Map<number, { x: number; y: number }>();
  let dragged = 0;
  canvas.addEventListener('pointerdown', (event) => {
    if (!fingers.size) dragged = 0;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  canvas.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y];
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(finger.x - other.x, finger.y - other.y);
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (before > 10 && after > 10) zoomAt(before / after, (event.clientX + other.x) / 2, (event.clientY + other.y) / 2);
      dragged = 99;
    } else {
      dragged += Math.hypot(dx, dy);
      if (dragged < 7) return void fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      const scale = (14 * view.near) / canvas.clientHeight;
      frameView(view.near, view.x - dx * scale, view.z - dy * scale * 1.5);
    }
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  for (const name of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(name, (event) => fingers.delete(event.pointerId));

  canvas.addEventListener('click', ({ clientX, clientY }) => {
    if (dragged >= 7) return;
    point(clientX, clientY);
    const hits = posts.map((post) => ({ post, hit: ray.intersectObject(post.group, true)[0] })).filter(({ hit }) => hit);
    hits.sort((a, b) => a.hit!.distance - b.hit!.distance);
    if (hits[0]) return events.use(hits[0].post.id);
    if (ray.intersectObject(robot, true)[0]) {
      feel('happy', 1);
      return wake();
    }
    const unit = scenery?.place.engines.findIndex((engine) => ray.intersectObject(engine, true).length) ?? -1;
    if (unit >= 0) return events.job(unit);
    const thing = ray.intersectObjects([...[...broken.values()].map(({ sign }) => sign), parts3d, ...(scenery ? [scenery.loop.group, scenery.socket] : [])], true).find(({ object }) => {
      for (let item: Object3D | null = object; item; item = item.parent) if (item.userData.part) return true;
      return false;
    });
    if (thing) {
      let item: Object3D = thing.object;
      while (!item.userData.part) item = item.parent!;
      return events.about(item.userData.part as PartId);
    }
    // Anywhere else: drive there. SORO is not sent away while it is at work.
    if (target && !target.free) return;
    const { origin, direction } = ray.ray;
    const far = -origin.y / direction.y;
    if (far < 0) return;
    const [x, z] = [MathUtils.clamp(origin.x + direction.x * far, -8.8, 8.8), MathUtils.clamp(origin.z + direction.z * far, -8, 6)];
    freely = true;
    near = undefined;
    if (calm.matches) {
      robot.position.set(x, 0, z);
      avoid();
    } else target = { x, z, left: 4, free: true, done: () => {} };
    wake();
  });
  const names: Record<string, string> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  canvas.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const way = ({ '+': 1, '=': 1, '-': -1, '0': 0 } as Record<string, 1 | -1 | 0>)[event.key];
    if (way !== undefined) return zoomBy(way);
    if (event.key === 'Enter' && near) return events.use(near);
    const key = names[event.code];
    if (!key) return;
    event.preventDefault();
    if (target?.free) target = undefined;
    keys.add(key);
    frameView(Math.min(1, view.near), 0, 0);
  });
  addEventListener('keyup', (event) => keys.delete(names[event.code] ?? ''));
  canvas.addEventListener('blur', () => keys.clear());

  function zoomBy(way: -1 | 0 | 1) {
    if (!way) return frameView(1, 0, 0);
    frameView(view.near * (way > 0 ? 0.72 : 1.39), view.x, view.z);
  }

  const complete = (amount: number) => {
    const shown = Math.round(amount * parts.length);
    floor.visible = shown > 0;
    return parts.filter((item, index) => {
      const fresh = index < shown && !item.visible;
      item.visible = index < shown;
      return fresh;
    });
  };
  const pop = (amount: number) => 1 + Math.sin(amount * Math.PI) * 0.5 - (1 - amount) ** 3;

  return {
    canvas,
    zoom: zoomBy,
    show(next) {
      plan = next;
      drawPlan();
      wake();
    },
    load(request) {
      star = undefined;
      frameView(1, 0, 0);
      complete(0);
      coat.color.set(['#2f6bff', '#f0529c', '#2fae62', '#f5802f', '#9a4df0', '#12b5cf', '#e8443f', '#f7c325'][request.length % 8]!);
      const start = { x: robot.position.x, z: robot.position.z };
      const far = Math.hypot(start.x - HOME.x, start.z - HOME.z) > 0.3;
      void tween(0.9, (amount) => {
        const ease = MathUtils.smootherstep(amount, 0, 1);
        car.position.y = TOP + (1 - ease) * 7;
        car.rotation.y = 0.45 + (1 - ease) * 4;
        car.scale.setScalar(1);
        if (far) robot.position.set(MathUtils.lerp(start.x, HOME.x, ease), 0, MathUtils.lerp(start.z, HOME.z, ease));
      });
      feel('curious', 1);
    },
    frame(top, bottom) {
      Object.assign(wanted, { top, bottom });
      wake();
    },
    power(next) {
      solved = next;
      showSolved();
      wake();
    },
    supply(net) {
      if (net === supply) return;
      if (supply === 'off') switchOn();
      supply = net;
      if (net === 'off') {
        keys.clear();
        speed = 0;
        frameView(1, 0, 0);
        switchOff();
      }
      wake();
    },
    enter() {
      playing = true;
      void tween(2.6, (amount) => (zoom = 1 - (1 - MathUtils.smootherstep(amount, 0, 1)) * 0.55));
    },
    goTo(id) {
      const { x, z } = parking(id);
      // The view follows SORO again.
      frameView(1, 0, 0);
      keys.clear();
      freely = false;
      near = id;
      if (calm.matches) {
        robot.position.set(x, 0, z);
        wake();
        return Promise.resolve();
      }
      return new Promise((done) => {
        star = postOf(id);
        target = { x, z, left: 5, done };
        wake();
      });
    },
    async build(from, amount) {
      const post = postOf(from);
      post.jump = 0.9;
      feel('happy', 1.6);
      orb.visible = true;
      await tween(0.8, (age) => {
        orb.position.set(MathUtils.lerp(post.x, BAY.x, age), 1.6 + Math.sin(age * Math.PI) * 2.6, MathUtils.lerp(post.z, BAY.z, age));
      });
      orb.visible = false;
      // Back to the whole board, where the new part lands.
      star = undefined;
      scenery?.place.strike();
      scenery?.loop.strike();
      const fresh = complete(amount);
      await tween(0.45, (age) => fresh.forEach((item) => item.scale.setScalar(Math.max(0.01, pop(age)))));
    },
    async fail(at) {
      const post = postOf(at);
      post.shake = 0.8;
      shock = calm.matches ? 0 : 0.7;
      feel('oops', 2.6);
      if (calm.matches) return wake();
      await burst(post.x, post.z, 1.2);
      star = undefined;
    },
    async damage(id) {
      const part = partOf(id);
      breakPart(id);
      if (!part) return;
      frameView(1, 0, 0);
      const { x, z } = part.position;
      star = { x, z, pull: 0.95 };
      if (!calm.matches) shock = 0.35;
      await burst(x, z, 1.6);
      // Time to see it.
      await tween(1.5, () => {});
      star = undefined;
    },
    look(id) {
      const part = id && partOf(id);
      if (part) frameView(1, 0, 0);
      star = part ? { x: part.position.x, z: part.position.z, pull: 0.95 } : undefined;
      wake();
    },
    repair(id) {
      const part = id && partOf(id);
      for (const item of id ? [id] : [...broken.keys()]) mend(item);
      if (part) {
        feel('happy', 1.6);
        void burst(part.position.x, part.position.z, 1.4);
      }
      wake();
    },
    async ship() {
      star = undefined;
      const fresh = complete(1);
      postOf('answer').jump = 1.6;
      scenery?.place.strike();
      scenery?.loop.strike();
      feel('excited', 3.4);
      await tween(0.45, (age) => fresh.forEach((item) => item.scale.setScalar(Math.max(0.01, pop(age)))));
      const turn = car.rotation.y;
      // The camera moves in, the beam charges, and the car floats up and off.
      star = { x: BAY.x, z: BAY.z };
      await tween(3, (age) => {
        beam.play(age, age * 3);
        const charge = MathUtils.smoothstep(age, 0, 0.36);
        const rise = Math.max(0, age - 0.36) / 0.5;
        car.position.y = TOP + charge * 0.7 + Math.min(1, rise) ** 2.4 * 12;
        car.rotation.y = turn + charge * 0.8 + rise * 6;
        car.scale.setScalar(calm.matches || rise >= 1 ? 0.001 : 1 - rise * 0.6);
        coreLevel = 11 + Math.sin(Math.min(1, age * 1.1) * Math.PI) * 26;
      });
      coreLevel = 11;
      star = undefined;
    },
  };
}
