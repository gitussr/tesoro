/**
 * Three SOROs play cricket on the footer: a batter, a bowler and a wicket keeper, with runs, fours, sixes and a score. Now and then the ball flies off and lands
 * on a block of the page. Then they hire a drone with a crane under it, which picks the ball up and brings it back.
 * Loaded on demand, because Three.js is large.
 *
 * On the plane z = 0 one unit is always `unit` pixels, so a place on the page is easy to turn into a place in the scene.
 */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, buildFace, buildLogo, buildRobot, calmFace, colors, faces, mesh, paint, type Face } from './robot';
import { say, sfx, type Sound } from './soro-voice';
import { realistic } from './surfaces';

export interface Cricket {
  pause(value: boolean): void;
}

/** The eye of the camera: how far away, and how high above the grass. */
const FAR = 26;
const HIGH = 4.6;
/** The front edge of the grass, where the block of the footer begins. */
const EDGE = -0.8;
const BALL = 0.21;
/** The crane under the drone: lattice sections that slide out of each other. */
const SECTION = 0.6;
const SECTIONS = 12;
/** From the top of the claw to the ball in it. */
const GRIP = 0.68;

const smooth = (t: number) => t * t * (3 - 2 * t);
const speedUp = (t: number) => t * t;
const slowDown = (t: number) => 1 - (1 - t) ** 2;
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;

/** One lattice section, as one piece. */
function truss(width: number): BufferGeometry {
  const bars: BufferGeometry[] = [];
  const half = width / 2;
  for (const x of [-half, half]) for (const z of [-half, half]) bars.push(new BoxGeometry(0.045, SECTION, 0.045).translate(x, SECTION / 2, z));
  const steps = 3;
  const rise = SECTION / steps;
  const slope = Math.atan2(width, rise);
  for (let step = 0; step < steps; step++) {
    const y = (step + 0.5) * rise;
    const lean = step % 2 ? slope : -slope;
    for (const side of [-half, half]) {
      bars.push(new BoxGeometry(0.03, Math.hypot(width, rise), 0.03).rotateZ(lean).translate(0, y, side));
      bars.push(new BoxGeometry(0.03, Math.hypot(width, rise), 0.03).rotateX(lean).translate(side, y, 0));
    }
  }
  return mergeGeometries(bars);
}

/** A cricket ball: dark red leather with a polish, a raised seam with rows of stitches, and a gold stamp on each half. */
function buildBall() {
  const [wide, tall] = [1024, 512];
  const sheet = (background: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = wide;
    canvas.height = tall;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = background;
    pen.fillRect(0, 0, wide, tall);
    return { canvas, pen };
  };
  const leather = sheet('#b8121f');
  const relief = sheet('#808080');
  // The grain, and the marks of the grass.
  for (let index = 0; index < 5200; index++) {
    const [x, y, size] = [Math.random() * wide, Math.random() * tall, 1 + Math.random() * 3];
    leather.pen.fillStyle = Math.random() < 0.5 ? 'rgb(70 0 8 / 0.16)' : 'rgb(255 90 80 / 0.1)';
    leather.pen.fillRect(x, y, size * 2, size);
    relief.pen.fillStyle = Math.random() < 0.5 ? 'rgb(0 0 0 / 0.14)' : 'rgb(255 255 255 / 0.12)';
    relief.pen.fillRect(x, y, size * 2, size);
  }
  // The seam runs around the equator: a raised band between two grooves, with three rows of stitches on each side.
  const middle = tall / 2;
  leather.pen.fillStyle = '#7c0a14';
  leather.pen.fillRect(0, middle - 34, wide, 68);
  leather.pen.fillStyle = '#4d050b';
  leather.pen.fillRect(0, middle - 2, wide, 4);
  relief.pen.fillStyle = '#c4c4c4';
  relief.pen.fillRect(0, middle - 34, wide, 68);
  relief.pen.fillStyle = '#202020';
  relief.pen.fillRect(0, middle - 2, wide, 4);
  for (const row of [-27, -17, -7, 7, 17, 27]) {
    for (let x = 0; x < wide; x += 16) {
      for (const [pen, color] of [[leather.pen, '#f6ead2'], [relief.pen, '#ffffff']] as const) {
        pen.strokeStyle = color;
        pen.lineWidth = 6;
        pen.lineCap = 'round';
        pen.beginPath();
        pen.moveTo(x + 3, middle + row - 2);
        pen.lineTo(x + 11, middle + row + 2);
        pen.stroke();
      }
    }
  }
  leather.pen.fillStyle = '#e3b65a';
  leather.pen.textAlign = 'center';
  leather.pen.font = '800 46px "Plus Jakarta Sans Variable", sans-serif';
  for (const x of [wide * 0.25, wide * 0.75]) for (const y of [middle - 78, middle + 112]) leather.pen.fillText('SORO', x, y);

  const map = new CanvasTexture(leather.canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const ball = new Group();
  const skin = new Mesh(
    new SphereGeometry(BALL, 48, 32),
    new MeshPhysicalMaterial({ map, bumpMap: new CanvasTexture(relief.canvas), bumpScale: 2.2, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.22 }),
  );
  skin.castShadow = true;
  // The seam faces the reader at a slant, as in the hand of a bowler.
  skin.rotation.set(0.5, 0, 0.45);
  ball.add(skin);
  return ball;
}

/** Resolves when the players stand on the pitch. Rejects when the browser has no WebGL. */
export async function playCricket(pitch: HTMLElement): Promise<Cricket> {
  const footer = pitch.parentElement!;
  const [batPlate, bowlPlate, keepPlate, dronePlate] = [...pitch.querySelectorAll<HTMLElement>('[data-plate]')] as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];

  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;bottom:0;max-width:none;pointer-events:none';
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  realistic(renderer, scene, { sky: '#dcebff', ground: '#8fa9d6', sun: '#ffe6bd', strength: 0.45 });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const camera = new PerspectiveCamera();
  camera.position.set(0, HIGH, FAR);
  const sun = new DirectionalLight('#fff1e0', 2.3);
  sun.position.set(-5, 11, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 1024);
  sun.shadow.radius = 4;
  sun.shadow.normalBias = 0.03;
  const rim = new DirectionalLight('#6fc4ff', 1.6);
  rim.position.set(6, 3, -7);
  scene.add(sun, rim, new HemisphereLight('#ffffff', '#9db4dd', 0.9));

  // ---------- The ground ----------

  const grass = [paint('#4cbf6b', 0.95), paint('#5fce7b', 0.95)];
  const chalk = paint('#ffffff', 0.9);
  const field = new Group();
  scene.add(field);

  /** The whole ground is in play, from one wicket to the other. */
  function lay(width: number, left: number, right: number) {
    field.traverse((part) => part instanceof Mesh && part.geometry.dispose());
    field.clear();
    const slab = mesh(box(width, 0.42, 3.4, 0.16), grass[0]!, 0, -0.21, -0.1);
    slab.castShadow = false;
    field.add(slab);
    const flat = (w: number, d: number, material: MeshStandardMaterial, x: number, z: number, y: number) => {
      const strip = mesh(new BoxGeometry(w, 0.01, d), material, x, y, z);
      strip.castShadow = false;
      field.add(strip);
    };
    // The boundary: a white rope around the field, with a flag at each corner.
    const [side, back, front] = [width / 2 - 0.18, -1.62, 1.42];
    const rope = (length: number, x: number, z: number, across: boolean) => {
      const line = new CylinderGeometry(0.065, 0.065, length, 10);
      field.add(mesh(across ? line.rotateX(Math.PI / 2) : line.rotateZ(Math.PI / 2), chalk, x, 0.065, z));
    };
    rope(side * 2, 0, back, false);
    rope(side * 2, 0, front, false);
    for (const end of [-side, side]) {
      rope(front - back, end, (front + back) / 2, true);
      field.add(mesh(new CylinderGeometry(0.025, 0.025, 0.8, 8), colors.white, end, 0.4, back), mesh(new BoxGeometry(0.34, 0.2, 0.02), end < 0 ? colors.orange : colors.blue, end - Math.sign(end) * 0.18, 0.7, back));
    }
    // Mown stripes, the dry pitch in the middle, and a chalk line in front of each wicket.
    for (let x = -width / 2 + 1.2; x < width / 2 - 1.2; x += 2.4) flat(1.2, 3.1, grass[1]!, x, -0.1, 0.001);
    flat(right - left + 2.6, 1.15, paint('#e9cd98', 0.95), (left + right) / 2, 0.2, 0.006);
    for (const [home, side] of [[left, -1], [right, 1]] as const) {
      flat(0.07, 1.15, chalk, home - side * 0.55, 0.2, 0.012);
      const x = home + side * 0.95;
      for (const z of [-0.16, 0, 0.16]) field.add(mesh(new CylinderGeometry(0.035, 0.035, 0.95, 10), colors.orange, x, 0.475, 0.2 + z));
      field.add(mesh(new BoxGeometry(0.05, 0.05, 0.42), colors.white, x, 0.97, 0.2));
    }
  }

  // ---------- The score ----------

  const board = new Group();
  board.position.z = -1.3;
  const chart = document.createElement('canvas');
  chart.width = 512;
  chart.height = 160;
  const digits = new CanvasTexture(chart);
  digits.colorSpace = SRGBColorSpace;
  const panel = new Mesh(new PlaneGeometry(2.72, 0.85), new MeshBasicMaterial({ map: digits }));
  panel.position.set(0, 1.12, 0.09);
  board.add(mesh(box(2.94, 1.06, 0.16, 0.08), colors.blue, 0, 1.12), panel);
  for (const x of [-1, 1]) board.add(mesh(new CylinderGeometry(0.05, 0.05, 0.7, 12), colors.dark, x, 0.35));
  scene.add(board);
  const score = { runs: 0, wickets: 0 };
  function show(shout?: string) {
    const pen = chart.getContext('2d')!;
    pen.fillStyle = shout ? '#ffd03d' : '#101a35';
    pen.fillRect(0, 0, 512, 160);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = shout ? '#2c2000' : '#ffffff';
    pen.font = '800 104px "Plus Jakarta Sans Variable", sans-serif';
    pen.fillText(shout ?? `${score.runs} / ${score.wickets}`, 256, 86, 480);
    digits.needsUpdate = true;
  }
  show();

  // ---------- The players ----------

  /** `near` is the arm on the side of the reader. It holds the bat, or bowls. Angles: 0 hangs down, minus is forwards, plus is backwards. */
  function createPlayer(side: -1 | 1, plate: HTMLElement, shirt = colors.blue, trim = colors.orange) {
    const { robot, body, head, arms, face, wheels } = buildRobot();
    // The batter is SORO in his own blue. The other team has another colour, and keeps the blue gem on the chest.
    robot.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      if (part.material === colors.blue) part.material = shirt;
      else if (part.material === colors.orange) part.material = trim;
    });
    for (const wheel of wheels) {
      wheel.rotation.order = 'YXZ';
      wheel.rotation.y = Math.PI / 2;
    }
    scene.add(robot);
    const near = side < 0 ? arms[0] : arms[1];
    const far = side < 0 ? arms[1] : arms[0];
    return {
      robot, body, head, face, wheels, near, far, plate, side,
      home: 0,
      /** Where he looks between two balls. */
      turn: -side * 1.05,
      pose: { x: 0, y: 0, z: 0, near: -0.5, out: 0.3, far: 0, farOut: 0.35, lean: 0.05 },
      mood: 'ready' as keyof typeof moods,
      feeling: { ...calmFace },
      last: 0,
      quiet: 0,
    };
  }
  const moods: Record<string, Face> = {
    ready: { ...calmFace, smile: 0.9 },
    eager: faces.eager,
    happy: faces.happy,
    oops: faces.oops,
    wonder: { ...faces.curious, y: -1 },
    effort: { ...calmFace, brow: 0, smile: -0.3, wide: 0.8, squeeze: 1 },
  };
  type Player = ReturnType<typeof createPlayer>;
  const batter = createPlayer(-1, batPlate);
  /** The bowler and the keeper are one team. */
  const orange = paint('#ff7a1f', 0.35);
  const bowler = createPlayer(1, bowlPlate, orange, colors.blue);
  const keeper = createPlayer(-1, keepPlate, orange, colors.blue);
  const players = [batter, bowler, keeper];
  /** The keeper waits low, with both gloves in front of him. */
  const crouch = { near: -1.15, out: -0.35, far: -1.15, farOut: -0.35, lean: 0.3, y: 0 };
  Object.assign(keeper.pose, crouch);
  const glove = paint('#ffd23d', 0.6);
  for (const hand of [keeper.near, keeper.far]) hand.add(mesh(box(0.34, 0.36, 0.2, 0.1), glove, 0, -0.5), mesh(box(0.3, 0.1, 0.22, 0.04), colors.white, 0, -0.32));

  const bat = new Group();
  bat.position.y = -0.4;
  bat.rotation.y = 0.5;
  bat.add(
    mesh(new CylinderGeometry(0.045, 0.045, 0.24, 12), colors.dark, 0, -0.08),
    mesh(box(0.23, 0.52, 0.09, 0.04), paint('#e8b36a', 0.6), 0, -0.42),
    mesh(box(0.235, 0.09, 0.095, 0.03), colors.blue, 0, -0.27),
  );
  batter.near.add(bat);

  const ball = buildBall();
  scene.add(ball);

  const gem = buildLogo(0.5);
  gem.visible = false;
  scene.add(gem);

  // ---------- The drone with its crane ----------

  const yellow = paint('#ffc227', 0.38);
  const silver = new MeshStandardMaterial({ color: '#cfd7e4', roughness: 0.28, metalness: 0.7 });
  const lamp = new MeshStandardMaterial({ color: '#ff5a3c', emissive: '#ff3a1c', emissiveIntensity: 1 });
  const blur = new MeshBasicMaterial({ color: '#8fa6cc', transparent: true, opacity: 0.22, depthWrite: false });

  const drone = new Group();
  drone.visible = false;
  // It has a face, because it is a robot too.
  const { screen, draw: drawDrone } = buildFace(true);
  screen.position.set(0, 0.02, 0.475);
  screen.scale.setScalar(0.9);
  const light = mesh(new SphereGeometry(0.08, 16, 12), lamp, 0, 0.42);
  drone.add(
    mesh(box(1.2, 0.72, 0.8, 0.3), yellow), mesh(box(0.98, 0.52, 0.2, 0.099), colors.dark, 0, 0.02, 0.36), screen, light,
    mesh(new CylinderGeometry(0.26, 0.2, 0.16, 24), colors.dark, 0, -0.4),
  );
  const rotors = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([side, front]) => {
    const [x, z] = [side! * 1.12, front! * 0.62];
    const beam = mesh(new CylinderGeometry(0.06, 0.075, 0.85, 12).rotateZ(Math.PI / 2), colors.dark, side! * 0.75, 0.16, z * 0.75);
    beam.rotation.y = -side! * front! * 0.42;
    const rotor = new Group();
    rotor.position.set(x, 0.36, z);
    rotor.add(mesh(new BoxGeometry(0.92, 0.02, 0.09), colors.white), mesh(new CylinderGeometry(0.06, 0.06, 0.1, 14), colors.orange, 0, 0.02));
    const disc = new Mesh(new CylinderGeometry(0.47, 0.47, 0.01, 32), blur);
    disc.position.copy(rotor.position);
    drone.add(beam, mesh(new CylinderGeometry(0.11, 0.09, 0.26, 18), colors.blue, x, 0.2, z), mesh(new TorusGeometry(0.5, 0.035, 10, 36).rotateX(Math.PI / 2), colors.blue, x, 0.36, z), rotor, disc);
    return rotor;
  });
  scene.add(drone);

  const crane = new Group();
  crane.visible = false;
  const sections = Array.from({ length: SECTIONS }, (_, index) => mesh(truss(0.36 - index * 0.022), yellow));
  const claw = new Group();
  claw.add(mesh(new CylinderGeometry(0.1, 0.18, 0.18, 18), colors.dark, 0, -0.09));
  const prongs = [0, 1, 2].map((index) => {
    const turn = new Group();
    turn.rotation.y = (index / 3) * Math.PI * 2 + 0.5;
    const prong = new Group();
    prong.position.set(0, -0.16, 0.12);
    prong.add(mesh(new BoxGeometry(0.08, 0.42, 0.05).translate(0, -0.21, 0), silver), mesh(new BoxGeometry(0.08, 0.28, 0.05).translate(0, -0.14, 0).rotateX(0.8), silver, 0, -0.4, 0));
    turn.add(prong);
    claw.add(turn);
    return prong;
  });
  crane.add(...sections, claw);
  scene.add(crane);

  /** Where the drone hangs in the air, how long its crane is, and how far the claw is open. */
  const flight = { x: 0, y: 0, z: 0, arm: SECTION, open: 0.2 };
  let sway = 0;
  let swing = 0;
  let before = 0;

  function poseDrone(delta: number, beat: number) {
    if (!drone.visible) return;
    const speed = MathUtils.clamp((flight.x - before) / delta, -14, 14);
    before = flight.x;
    drone.position.set(flight.x, flight.y + Math.sin(beat * 2.6) * 0.05, flight.z);
    drone.rotation.z = MathUtils.damp(drone.rotation.z, -speed * 0.035, 7, delta);
    drone.rotation.y = MathUtils.damp(drone.rotation.y, speed * 0.05, 6, delta);
    rotors.forEach((rotor, index) => (rotor.rotation.y += delta * (index % 2 ? 31 : -31)));
    // The crane swings behind the drone, and comes to rest.
    swing += (-sway * 30 - swing * 6 - speed * 0.7) * delta;
    sway = MathUtils.clamp(sway + swing * delta, -0.45, 0.45);
    crane.position.copy(drone.position);
    crane.position.y -= 0.42;
    crane.rotation.z = sway;
    const slide = (flight.arm - SECTION) / (SECTIONS - 1);
    sections.forEach((section, index) => (section.position.y = -SECTION - index * slide));
    claw.position.y = -flight.arm;
    for (const prong of prongs) prong.rotation.x = -flight.open;
    lamp.emissiveIntensity = beat % 0.7 < 0.2 ? 3 : 0.2;
    const loaded = holder === 'drone';
    drawDrone({ ...faces.happy, joy: loaded ? 1 : 0, x: MathUtils.clamp((ball.position.x - flight.x) / 3, -1, 1), y: loaded ? 0 : 0.8 }, beat % 3.1 < 0.12 ? 0.1 : 1);
  }

  // ---------- Time ----------

  interface Move { spent: number; length: number; step(t: number): void; done(): void }
  const moves = new Set<Move>();
  /** Time only passes while the scene is drawn, so nothing happens behind the reader's back. */
  const run = (length: number, step: (t: number) => void = () => {}) => new Promise<void>((done) => moves.add({ spent: 0, length, step, done }));
  const wait = (length: number) => run(length);
  function to<T extends object>(target: T, goal: Partial<Record<keyof T, number>>, length: number, ease = smooth) {
    const values = target as Record<string, number>;
    const from: Record<string, number> = {};
    for (const key of Object.keys(goal)) from[key] = values[key]!;
    return run(length, (t) => {
      for (const [key, end] of Object.entries(goal)) values[key] = MathUtils.lerp(from[key]!, end as number, ease(t));
    });
  }

  // ---------- The game ----------

  let unit = 46;
  let width = 0;
  let height = 0;
  /** How far the picture reaches down over the block of the footer, in pixels, and its lowest point in the scene. */
  let deep = 0;
  let low = EDGE;
  let hushed = false;
  let holder: 'air' | 'bowler' | 'keeper' | 'drone' | HTMLElement = 'bowler';
  /** Where on the block the ball lies, from 0 to 1. */
  let share = 0.5;
  const spot = new Vector3();

  const noise = (name: Sound, delay = 0) => void (hushed || sfx(name, delay));
  /** Never more than three words. */
  function speak(plate: HTMLElement, text: string, mood = 'happy', length = 1.5) {
    plate.textContent = text;
    plate.dataset.on = '';
    if (!hushed) say(text, mood);
    void wait(length).then(() => plate.textContent === text && delete plate.dataset.on);
  }

  const handOf = (player: Player, target: Vector3) => player.near.localToWorld(target.set(0, -0.56, 0));
  /** Where a hand or the bat will be at some angle of the arm. */
  function ahead(player: Player, angle: number, reach: number) {
    const kept = { ...player.pose };
    Object.assign(player.pose, { near: angle, x: 0, y: 0, z: 0 });
    apply(player, 0);
    player.robot.updateMatrixWorld(true);
    const place = player.near.localToWorld(new Vector3(0, -reach, 0));
    player.pose = kept;
    return place;
  }

  function fly(end: Vector3, length: number, lift: number, start = ball.position.clone()) {
    holder = 'air';
    return run(length, (t) => {
      ball.position.lerpVectors(start, end, t);
      ball.position.y += 4 * lift * t * (1 - t);
    });
  }

  const HIT = -0.75;
  /** A run-up, a full turn of the arm, one bounce, and the bat. Ends when bat and ball meet, or in the gloves of the keeper. */
  async function bowl(miss: boolean) {
    bowler.mood = 'effort';
    batter.mood = 'eager';
    void to(batter.pose, { near: 0.95, lean: -0.05 }, 0.7);
    await to(bowler.pose, { x: 0.55, near: 0.7 }, 0.45);
    void to(bowler.pose, { x: -0.5, lean: 0.2 }, 0.5);
    await to(bowler.pose, { near: 3.35 }, 0.36, speedUp);
    void to(bowler.pose, { near: 5.6 }, 0.28, slowDown).then(() => {
      bowler.pose.near -= Math.PI * 2;
      bowler.mood = 'eager';
      return to(bowler.pose, { near: -0.4, x: 0, lean: 0.05 }, 0.6);
    });
    const meet = ahead(batter, HIT, 0.85);
    const distance = bowler.home - batter.home;
    const bounce = new Vector3(meet.x + distance * 0.22, BALL, meet.z);
    const time = 0.3 + distance * 0.026;
    await fly(bounce, time, 0.3 + distance * 0.02);
    // He misses when he swings too late.
    void wait(time * 0.75 - (miss ? -0.12 : 0.1)).then(() => to(batter.pose, { near: HIT, lean: 0.1 }, 0.1, speedUp)).then(() => to(batter.pose, { near: -2.5, lean: 0.16 }, 0.22, slowDown));
    const gloves = ahead(keeper, -1.5, 0.6);
    if (!miss) {
      await fly(meet, time * 0.75, 0.32);
      return noise('bat');
    }
    // Past the outside of the bat, so past the reader's side of the wicket too.
    await fly(meet.setZ(meet.z + 0.35), time * 0.75, 0.32);
    void to(keeper.pose, { near: -1.5, far: -1.5, y: 0.12 }, 0.14);
    await fly(gloves, 0.22, 0.12);
    holder = 'keeper';
    noise('push');
  }

  /** The keeper has the ball. He shouts, and throws it back over the whole pitch. */
  async function appeal() {
    keeper.mood = bowler.mood = 'happy';
    batter.mood = 'oops';
    speak(keepPlate, pick(['Howzat!', 'Mine!', 'Too slow!']));
    void to(batter.pose, { near: -0.5, lean: 0 }, 0.5);
    await to(keeper.pose, { near: -2.9, far: -2.9, y: 0.35, lean: 0 }, 0.2, slowDown);
    await to(keeper.pose, { y: 0 }, 0.18, speedUp);
    await wait(0.7);
    await returnBall();
  }

  /** Bounces that die out, ending on the grass or on a block. */
  async function hop(end: Vector3, length: number, lift: number, times: number) {
    const start = ball.position.clone();
    let part = 0;
    const total = 2 - 2 ** (1 - times);
    for (let index = 0; index < times; index++) {
      const size = 0.5 ** index;
      part += size / total;
      await fly(new Vector3().lerpVectors(start, end, part), length * (size / total), lift * size * size);
    }
  }

  async function backToBowler() {
    holder = 'bowler';
    void to(batter.pose, { near: -0.5, lean: 0.05 }, 0.5);
    await to(bowler.pose, { near: -0.4, far: 0, farOut: 0.35, y: 0, lean: 0.05 }, 0.45);
  }

  /** The board shouts first, and counts after that. */
  function count(runs: number, shout?: string) {
    score.runs += runs;
    if (shout) {
      show(shout);
      void wait(2.2).then(() => show());
    } else show();
  }

  async function celebrate(player: Player) {
    player.mood = 'happy';
    void to(player.pose, { near: -2.9, far: -2.7 }, 0.25);
    for (let index = 0; index < 2; index++) {
      await to(player.pose, { y: 0.35 }, 0.17, slowDown);
      await to(player.pose, { y: 0 }, 0.17, speedUp);
    }
    await wait(0.4);
    await to(player.pose, { near: -0.5, far: 0, lean: 0.05 }, 0.4);
  }

  /** Any player rolls somewhere, and looks where he goes. */
  async function goTo(player: Player, x: number, z: number, length: number) {
    const from = player.home + player.pose.x;
    void to(player, { turn: Math.sign(x - from || 1) * 1.4 }, 0.2);
    await to(player.pose, { x: x - player.home, z, lean: 0.24 }, length);
    void to(player.pose, { lean: 0.05 }, 0.2);
  }
  const face = (player: Player) => to(player, { turn: -player.side * 1.05 }, 0.25);

  /** Into the field. The batter runs to the other wicket and back while the bowler fetches the ball and throws it to the keeper. */
  async function runs() {
    const distance = bowler.home - batter.home;
    const place = new Vector3(batter.home + distance * 0.62, BALL, -0.95);
    const lap = 0.9 + distance * 0.045;
    batter.mood = 'eager';
    const running = (async () => {
      await wait(0.25);
      speak(batPlate, 'Run!');
      void to(batter.pose, { near: -0.9, far: -0.6 }, 0.3);
      noise('roll');
      await goTo(batter, bowler.home - 0.75, 0.85, lap);
      count(1);
      noise('brake');
      await goTo(batter, batter.home, 0.85, lap);
      count(1);
      noise('ding');
      batter.mood = 'happy';
      void to(batter.pose, { z: 0, near: -0.5, far: 0 }, 0.3);
      await face(batter);
    })();
    await hop(place, 1.3, 1.1, 4);
    bowler.mood = 'effort';
    await goTo(bowler, place.x + 0.75, -0.75, 0.5 + distance * 0.025);
    void to(bowler.pose, { near: -0.8, lean: 0.35 }, 0.15);
    await wait(0.15);
    holder = 'bowler';
    noise('pop');
    await to(bowler.pose, { near: -2.9, lean: -0.1 }, 0.3);
    // He throws when the batter is almost home.
    await wait(Math.max(0, lap * 2 - 1.3 - 0.5 - distance * 0.025 - 1));
    void to(bowler.pose, { near: -0.6, lean: 0.2 }, 0.2);
    const gloves = ahead(keeper, -1.5, 0.6);
    void to(keeper.pose, { near: -1.5, far: -1.5 }, 0.3);
    await fly(gloves, 0.4 + distance * 0.02, 0.9);
    holder = 'keeper';
    noise('push');
    await running;
    if (Math.random() < 0.6) speak(keepPlate, pick(['So close!', 'Safe!']));
    keeper.mood = 'ready';
    await goTo(bowler, bowler.home, 0, 0.5 + distance * 0.025);
    await face(bowler);
    await returnBall();
  }

  /** Along the ground to the rope: four runs. */
  async function four() {
    const rope = bowler.home + 1.18;
    bowler.mood = 'oops';
    speak(batPlate, 'Go, go!');
    await hop(new Vector3(rope, BALL, -1), 1.1 + (rope - batter.home) * 0.035, 0.9, 5);
    noise('fanfare');
    count(4, 'FOUR!');
    void celebrate(batter);
    await wait(0.5);
    await goTo(bowler, bowler.home + 0.5, -0.9, 0.7);
    void to(bowler.pose, { near: -0.8, lean: 0.3 }, 0.15);
    await wait(0.2);
    holder = 'bowler';
    await goTo(bowler, bowler.home, 0, 0.7);
    await face(bowler);
    await backToBowler();
  }

  /** Over the rope without a bounce, and off the page: six runs. Somebody out there throws it back. */
  async function six() {
    const out = width / unit / 2 + 1.5;
    bowler.mood = keeper.mood = 'wonder';
    await fly(new Vector3(out, 3.2, -0.4), 1.7, Math.max(1.2, Math.min(3.2, (height - deep) / unit - 5.5)));
    noise('fanfare');
    count(6, 'SIX!');
    speak(batPlate, 'Over the rope!');
    await celebrate(batter);
    await wait(0.4);
    void to(bowler.pose, { near: -2.8, far: -2.8, farOut: 0.1 }, 0.4);
    await fly(ahead(bowler, -2.8, 0.56), 0.9, 1, new Vector3(out, 3.6, 0));
    noise('pop');
    await backToBowler();
  }

  /** The keeper throws the ball back over the whole pitch. */
  async function returnBall() {
    void to(bowler.pose, { near: -2.8, far: -2.8, farOut: 0.1 }, 0.5);
    await wait(0.2);
    void to(keeper.pose, crouch, 0.5);
    await fly(ahead(bowler, -2.8, 0.56), 1.1, 1.6);
    noise('pop');
    await backToBowler();
  }

  /** High, and into the hands of the bowler: out. */
  async function lob() {
    batter.mood = 'oops';
    bowler.mood = 'wonder';
    const catching = to(bowler.pose, { near: -2.8, far: -2.8, farOut: 0.1 }, 0.5);
    await fly(ahead(bowler, -2.8, 0.56), 1.45, Math.min(3.4, (height - deep) / unit - 4.4));
    await catching;
    noise('pop');
    holder = 'bowler';
    bowler.mood = 'happy';
    speak(bowlPlate, 'Got it!');
    score.wickets = (score.wickets + 1) % 10;
    count(0, 'OUT!');
    await to(bowler.pose, { y: 0.3 }, 0.16, slowDown);
    await to(bowler.pose, { y: 0 }, 0.16, speedUp);
    await wait(0.4);
    await backToBowler();
  }

  /** A block of the page that the reader can see, with room above it for the crane. */
  function findBlock(): boolean {
    const area = canvas.getBoundingClientRect();
    const floor = area.bottom - deep + EDGE * unit;
    const highest = Math.max(area.top, 0) + unit * (SECTION + GRIP + 0.95);
    const lowest = Math.min(floor - unit * 1.6, innerHeight - 40);
    const places: { block: HTMLElement; share: number }[] = [];
    for (const block of document.querySelectorAll<HTMLElement>('.page :is(section, article, aside, header, li, a, div, figure, pre, h1, h2, h3, img, table), footer .play')) {
      const { left, top, width: wide, height: tall } = block.getBoundingClientRect();
      if (top < highest || top > (footer.contains(block) ? area.bottom - 14 : lowest) || wide < 110 || tall < 22) continue;
      const style = getComputedStyle(block);
      const solid = style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none' || style.boxShadow !== 'none' || /^(H\d|IMG|PRE)$/.test(block.tagName);
      if (!solid || style.position === 'fixed') continue;
      for (const part of [0.2, 0.4, 0.6, 0.8]) {
        const x = left + wide * part;
        if (Math.abs(x - area.left - width / 2) > (width / 2) - unit) continue;
        const front = document.elementFromPoint(x, top + 4);
        if (front && block.contains(front)) places.push({ block, share: part });
      }
    }
    if (!places.length) return false;
    const place = pick(places);
    holder = place.block;
    share = place.share;
    return true;
  }

  /** The top of the block, in the scene. */
  function onBlock(block: HTMLElement, target: Vector3) {
    const area = canvas.getBoundingClientRect();
    const { left, top, width: wide } = block.getBoundingClientRect();
    const x = (left + wide * share - area.left - width / 2) / unit;
    const y = (area.bottom - top) / unit + low + BALL * 0.9;
    // On the footer the ball lies in front of the grass. Nearer to the camera, the same pixel is another place.
    const z = y < EDGE ? 2 : 0;
    const nearer = (FAR - z) / FAR;
    return target.set(x * nearer, HIGH + (y - HIGH) * nearer, z);
  }

  async function lose() {
    if (!findBlock()) return six();
    const block = holder as HTMLElement;
    const end = onBlock(block, new Vector3());
    batter.mood = 'happy';
    bowler.mood = keeper.mood = 'wonder';
    speak(batPlate, 'Big hit!');
    count(6, 'SIX!');
    // Out of sight above the page, and down again somewhere on the page.
    await fly(end.clone(), 1.9, height / unit + 1.5);
    const shake = () => block.animate([{ translate: '0 0' }, { translate: '0 5px' }, { translate: '0 0' }], { duration: 260, easing: 'ease-out', composite: 'add' });
    shake();
    noise('land');
    await fly(end, 0.42, 0.9);
    noise('push');
    await fly(end, 0.26, 0.35);
    holder = block;
    batter.mood = bowler.mood = keeper.mood = 'oops';
    void to(batter.pose, { near: -0.5, lean: 0 }, 0.5);
    speak(bowlPlate, 'Lost ball!', 'oops');
    await wait(1.7);
    await fetch(block);
  }

  /** The drone is hired for one gem, and flies away when the work is done. */
  async function fetch(block: HTMLElement) {
    const edge = width / unit / 2 + 2.4;
    const top = height / unit + low;
    const goal = onBlock(block, new Vector3());
    const side = goal.x > 0 ? 1 : -1;
    /** The ball lies on the footer, below the pitch: the drone stays above the heads and lets the crane down in front of the grass. */
    const down = goal.y < EDGE;
    /** High enough above the block, and still below the header. */
    const level = () => Math.max(goal.y + GRIP + SECTION + 0.45, Math.min(top - 0.6, down ? 3.7 : goal.y + GRIP + 3));
    speak(batPlate, 'Hire a crane!', 'happy', 1.8);
    batter.mood = 'eager';
    await wait(1.1);

    Object.assign(flight, { x: side * edge, y: level(), z: down ? goal.z : 0.4, arm: SECTION, open: 0.2 });
    before = flight.x;
    drone.visible = crane.visible = true;
    noise('drone');
    noise('drone', 1);
    const meeting = batter.home + 2.4;
    batter.mood = bowler.mood = keeper.mood = 'wonder';
    await to(flight, { x: meeting, y: Math.min(level(), 4.6) }, 1 + Math.abs(flight.x - meeting) * 0.07);
    speak(dronePlate, 'Beep beep!', 'ready', 1.4);

    // The batter pays.
    noise('gem');
    await to(batter.pose, { far: -2.2 }, 0.3);
    const purse = batter.far.localToWorld(new Vector3(0, -0.5, 0));
    gem.visible = true;
    await run(0.7, (t) => {
      gem.position.lerpVectors(purse, drone.position, t);
      gem.position.y += 4 * 0.7 * t * (1 - t);
      gem.rotation.y = t * 9;
    });
    gem.visible = false;
    noise('yes');
    void to(batter.pose, { far: 0 }, 0.4);

    noise('drone');
    onBlock(block, goal);
    await to(flight, { x: goal.x, y: level(), z: goal.z }, 1 + Math.abs(goal.x - flight.x) * 0.08);
    noise('drone');
    void to(flight, { open: 0.95 }, 0.5);
    await wait(0.9);
    // The page may have moved a little in the meantime.
    onBlock(block, goal);
    await to(flight, { x: goal.x, arm: flight.y - 0.42 - goal.y - GRIP }, down ? 1.8 : 1.3);
    noise('brake');
    await to(flight, { open: 0.22 }, 0.3);
    holder = 'drone';
    batter.mood = bowler.mood = keeper.mood = 'happy';
    speak(dronePlate, 'Got it!');
    await to(flight, { arm: SECTION + 0.2 }, down ? 1.4 : 0.8);

    noise('drone');
    void to(bowler.pose, { near: -2.8, far: -2.8, farOut: 0.1 }, 0.6);
    const hands = ahead(bowler, -2.8, 0.56);
    await to(flight, { x: hands.x, y: hands.y + 0.7 + GRIP + SECTION + 0.62, z: hands.z }, 1.2 + Math.abs(hands.x - flight.x) * 0.08);
    await wait(0.9);
    void to(flight, { open: 0.95 }, 0.15);
    await fly(hands, 0.3, 0);
    holder = 'bowler';
    noise('pop');
    speak(bowlPlate, 'Thank you!');
    await to(bowler.pose, { y: 0.3 }, 0.16, slowDown);
    await to(bowler.pose, { y: 0 }, 0.16, speedUp);
    void backToBowler();

    speak(dronePlate, 'Bye bye!', 'happy', 1.2);
    void to(flight, { open: 0.2, arm: SECTION }, 0.6);
    await wait(0.5);
    noise('drone');
    const way = bowler.home > 0 ? 1 : -1;
    await to(flight, { x: way * edge, y: Math.min(top, flight.y + 2) }, 1.3, speedUp);
    drone.visible = crane.visible = false;
    speak(batPlate, 'Play on!', 'happy');
    // The scene goes on, but its sounds do not. After one round they play in silence.
    hushed = true;
  }

  async function game() {
    await wait(0.8);
    speak(bowlPlate, 'Ready?', 'ready', 1);
    await wait(1);
    // Few readers stay long down here, so the first balls show the best parts. After that it is a surprise.
    const opening = ['four', 'lost', 'runs', 'six'];
    let left = 4;
    for (;;) {
      let next = opening.shift();
      if (!next) {
        next = left-- <= 0 ? 'lost' : pick(['runs', 'runs', 'four', 'six', 'lob', 'miss']);
        if (next === 'lost') left = 3 + Math.floor(Math.random() * 3);
      }
      await bowl(next === 'miss');
      await { four, lost: lose, runs, six, lob, miss: appeal }[next]!();
      batter.mood = bowler.mood = keeper.mood = 'ready';
      await wait(0.7);
    }
  }

  // ---------- Drawing ----------

  const view = new Vector3();
  function apply(player: Player, beat: number) {
    const { robot, body, near, far, pose, side } = player;
    robot.position.set(player.home + pose.x, pose.y + Math.max(0, Math.sin(beat * 3.1 + side)) * 0.015, pose.z);
    robot.rotation.y = player.turn;
    body.rotation.x = pose.lean;
    near.rotation.set(pose.near, 0, side * pose.out);
    far.rotation.set(pose.far + Math.sin(beat * 2.2 + side) * 0.08, 0, -side * pose.farOut);
  }

  function animate(player: Player, beat: number, delta: number) {
    apply(player, beat);
    const { robot, head, wheels, feeling, face, plate } = player;
    for (const wheel of wheels) wheel.rotation.z += ((robot.position.x - player.last) * Math.sin(player.turn)) / 0.2;
    player.last = robot.position.x;
    // Both always watch the ball.
    robot.updateMatrixWorld(true);
    robot.worldToLocal(view.copy(ball.position));
    const wanted = MathUtils.clamp(Math.atan2(view.x, view.z), -0.95, 0.95);
    head.rotation.y = MathUtils.damp(head.rotation.y, wanted, 9, delta);
    head.rotation.x = MathUtils.damp(head.rotation.x, MathUtils.clamp(-Math.atan2(view.y - 1.5, Math.hypot(view.x, view.z)), -0.6, 0.3), 9, delta);
    head.rotation.z = feeling.tilt + Math.sin(beat * 1.6 + player.side) * 0.03;
    const goal = moods[player.mood]!;
    for (const key of Object.keys(calmFace) as (keyof Face)[]) feeling[key] = MathUtils.damp(feeling[key], goal[key], 12, delta);
    feeling.squeeze = goal.squeeze;
    face.draw(feeling, (beat + player.side) % 3.7 < 0.13 ? 0.1 : 1);
    head.localToWorld(view.set(0, 1.2, 0));
    hang(plate, view);
  }

  /** A plate hangs above a place in the scene, and stays inside the page. */
  function hang(plate: HTMLElement, place: Vector3) {
    if (!('on' in plate.dataset)) return;
    place.project(camera);
    const x = ((place.x + 1) / 2) * width;
    const wide = plate.offsetWidth;
    const left = MathUtils.clamp(x - wide / 2, 8, width - wide - 8);
    plate.style.setProperty('--tail', `${(x - left).toFixed(1)}px`);
    plate.style.translate = `${(left + parseFloat(canvas.style.left)).toFixed(1)}px ${(-((place.y + 1) / 2) * height - 10 + deep).toFixed(1)}px`;
  }

  let frame = 0;
  let last = 0;
  let seen = false;
  let paused = false;
  let beat = 0;
  function draw(time: number) {
    frame = requestAnimationFrame(draw);
    const delta = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    beat += delta;
    for (const move of [...moves]) {
      move.spent += delta;
      const t = Math.min(1, move.spent / move.length);
      move.step(t);
      if (t === 1) {
        moves.delete(move);
        move.done();
      }
    }
    for (const player of players) animate(player, beat, delta);
    const x = ball.position.x;
    if (holder === 'bowler') handOf(bowler, ball.position);
    else if (holder === 'keeper') handOf(keeper, ball.position).add(keeper.far.localToWorld(view.set(0, -0.56, 0))).multiplyScalar(0.5);
    else if (holder instanceof HTMLElement) onBlock(holder, ball.position);
    poseDrone(delta, beat);
    if (holder === 'drone') {
      crane.updateMatrixWorld(true);
      claw.localToWorld(ball.position.set(0, -GRIP, 0));
    }
    ball.rotation.z -= (ball.position.x - x) / BALL / 2;
    if (drone.visible) hang(dronePlate, view.set(flight.x, flight.y + 0.6, flight.z));
    renderer.render(scene, camera);
  }

  function wake() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    if (seen && !paused) frame = requestAnimationFrame(draw);
  }

  function resize() {
    const page = document.documentElement.clientWidth;
    const { left, width: wide, bottom } = footer.getBoundingClientRect();
    const spare = bottom - pitch.getBoundingClientRect().bottom;
    unit = page < 640 ? 31 : 46;
    width = page;
    // At the end of the page the picture reaches up to the top of the window.
    deep = page < 640 ? 130 : 50;
    low = EDGE - deep / unit;
    height = Math.round(MathUtils.clamp(innerHeight - spare, unit * 6, unit * 13)) + deep;
    canvas.style.bottom = `${-deep}px`;
    canvas.style.left = `${-left - pitch.offsetLeft + footer.offsetLeft}px`;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.setSize(width, height, false);

    const near = 1;
    const shrink = near / FAR;
    const side = (width / unit / 2) * shrink;
    camera.near = near;
    camera.far = 60;
    camera.projectionMatrix.makePerspective(-side, side, (height / unit + low - HIGH) * shrink, (low - HIGH) * shrink, near, 60);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    const inner = parseFloat(getComputedStyle(footer).paddingLeft);
    const ground = (wide - 2 * inner - 24) / unit / 1.075;
    batter.home = 2.95 - ground / 2;
    bowler.home = ground / 2 - 1.6;
    keeper.home = batter.home - 2;
    lay(ground, batter.home, bowler.home);
    board.position.x = (batter.home + bowler.home) / 2;
    board.scale.setScalar(page < 640 ? 0.85 : 1);
    Object.assign(sun.shadow.camera, { left: -ground / 2 - 1, right: ground / 2 + 1, top: 13, bottom: -5, far: 40 });
    sun.shadow.camera.updateProjectionMatrix();
    if (canvas.isConnected && !frame) renderer.render(scene, camera);
  }

  resize();
  // The graphics card prepares every material in the background. Without this, the page would stand still for a second or more.
  await renderer.compileAsync(scene, camera);
  pitch.append(canvas);
  pitch.dataset.solid = '';
  resize();
  for (const player of players) player.last = player.home;
  new ResizeObserver(resize).observe(footer);
  addEventListener('resize', resize);
  new IntersectionObserver(([entry]) => {
    seen = entry!.isIntersecting;
    wake();
  }).observe(pitch);
  canvas.addEventListener('webglcontextlost', () => {
    paused = true;
    wake();
    canvas.remove();
    delete pitch.dataset.solid;
  });
  void game();

  return {
    pause(value) {
      paused = value;
      wake();
    },
  };
}
