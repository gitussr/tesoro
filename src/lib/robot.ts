/**
 * SORO, the mascot of Tesoro, in 3D. Loaded on demand, because Three.js is large.
 * The camera is orthographic and 8 units wide, so the four stops always line up with the four
 * step buttons below the canvas. The robot is always alive while it is on screen, and nothing is
 * drawn while it is not.
 */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group,
  HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, OrthographicCamera,
  PCFShadowMap, PlaneGeometry, Scene, SRGBColorSpace, Shape, SphereGeometry, WebGLRenderer,
} from 'three';
import type { Chore, giveChores } from './chores';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Prop = 'tokens' | 'docs' | 'model' | 'calculator' | 'code' | 'plane' | 'bars' | 'reply';

export type Mood = 'curious' | 'focused' | 'thinking' | 'talking' | 'excited' | 'happy' | 'hopeful' | 'oops';

export interface Stage {
  canvas: HTMLCanvasElement;
  /** Shows the objects of one example and puts the robot at the first stop. */
  load(props: Prop[], mood: Mood): void;
  goTo(step: number, mood: Mood): void;
}

/** Every feature is a number, so one expression can melt into the next. */
export interface Face {
  /** Height of each eye: 1 is relaxed. */
  left: number;
  right: number;
  /** 1 turns the eyes into smiling arches. */
  joy: number;
  /** Brows: how high, and how far the inner ends rise (worry) or drop (effort). */
  brow: number;
  slant: number;
  /** Mouth: corners up or down, how far open, how wide. */
  smile: number;
  open: number;
  wide: number;
  /** Where the eyes look. */
  x: number;
  y: number;
  /** Tilt of the head. */
  tilt: number;
  /** 1 turns the eyes into gold stars, or squeezes them shut. */
  star: number;
  squeeze: number;
}

export const calmFace: Face = { left: 1, right: 1, joy: 0, brow: 0, slant: 0, smile: 0.5, open: 0, wide: 1, x: 0, y: 0, tilt: 0, star: 0, squeeze: 0 };
export const faces: Record<Mood | 'eager', Face> = {
  eager: { ...calmFace, left: 1.1, right: 1.1, smile: 1, open: 0.35 },
  curious: { ...calmFace, left: 1.12, right: 1.12, brow: 0.7, smile: 0.1, open: 0.5, wide: 0.45, x: 0.5, y: 0.3, tilt: -0.2 },
  focused: { ...calmFace, left: 0.5, right: 0.5, brow: -0.5, slant: -1, smile: 0.1, wide: 0.7, x: 0.8, y: 0.4 },
  thinking: { ...calmFace, left: 0.95, right: 0.95, brow: 0.5, slant: 0.3, smile: -0.4, wide: 0.55, x: 0.6, y: -1, tilt: 0.18 },
  talking: { ...calmFace, smile: 0.4, open: 0.8, wide: 0.7, x: 0.5 },
  excited: { ...calmFace, left: 1.4, right: 1.4, brow: 1, smile: 1, open: 1, wide: 1.1, x: 0.3 },
  happy: { ...calmFace, joy: 1, brow: 0.6, smile: 1, open: 0.8, wide: 1.2 },
  oops: { ...calmFace, left: 1.15, right: 1.15, brow: 0.4, slant: 1.3, smile: -1, wide: 0.7, y: 0.4, tilt: 0.12 },
  hopeful: { ...calmFace, left: 1.25, right: 1.25, brow: 0.7, slant: 1.2, smile: 0.7, wide: 0.7, tilt: -0.16 },
};

const TRAVEL = 0.85; // seconds between two stops
const HOP = 0.75; // seconds, for two small jumps
const stopX = (step: number) => step * 2 - 3;

export const paint = (color: string, roughness = 0.45) => new MeshStandardMaterial({ color, roughness });

export function mesh(geometry: BufferGeometry, material: MeshStandardMaterial, x = 0, y = 0, z = 0) {
  const result = new Mesh(geometry, material);
  result.position.set(x, y, z);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}
export const box = (w: number, h: number, d: number, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);

export const colors = {
  blue: paint('#2f6bff', 0.35),
  pale: paint('#dbe6fb'),
  dark: paint('#1b2130', 0.25),
  white: paint('#ffffff'),
  green: paint('#22a35a'),
  orange: paint('#f08a3c'),
  purple: new MeshStandardMaterial({ color: '#9a4df0', roughness: 0.2, flatShading: true }),
  diamond: new MeshStandardMaterial({ color: '#2f6bff', roughness: 0.25, flatShading: true }),
  gem: new MeshStandardMaterial({ color: '#7fe3f5', roughness: 0.15, flatShading: true }),
  eyes: new MeshStandardMaterial({ color: '#7fe3f5', emissive: '#7fe3f5', emissiveIntensity: 1.2 }),
};

/** The Tesoro logo as a solid: the same outlines as Logo.astro, whose drawing is 32 units wide. */
export function buildLogo(width: number) {
  const solid = (points: [number, number][], depth: number, bevel: number, material: MeshStandardMaterial, z: number) => {
    const shape = new Shape();
    points.forEach(([x, y], index) => (index ? shape.lineTo(x - 16, 15 - y) : shape.moveTo(x - 16, 15 - y)));
    const geometry = new ExtrudeGeometry(shape, {
      depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1,
    });
    return mesh(geometry, material, 0, 0, z);
  };
  const logo = new Group();
  logo.add(
    solid([[7, 3], [25, 3], [31, 12], [16, 30], [1, 12]], 1, 3, colors.diamond, 0),
    solid([[9.5, 8], [22.5, 8], [22.5, 11.8], [17.9, 11.8], [17.9, 20.5], [16, 23], [14.1, 20.5], [14.1, 11.8], [9.5, 11.8]], 1.8, 0, colors.white, 4),
  );
  logo.scale.setScalar(width / 30);
  return logo;
}

/** The face is drawn on a small canvas behind the visor glass. SORO has big shiny eyes, a small mouth and pink cheeks. */
export function buildFace(cute = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const pen = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const screen = new Mesh(cute ? new PlaneGeometry(0.94, 0.53) : new PlaneGeometry(0.78, 0.44), new MeshBasicMaterial({ map: texture, transparent: true }));
  screen.position.set(0, cute ? 0.4 : 0.35, cute ? 0.432 : 0.345);
  const [eyeWidth, eyeHeight, apart, eyeY] = cute ? [29, 68, 60, 70] : [21, 50, 56, 60];
  const [browWidth, tilt] = cute ? [7, 5] : [12, 8];

  function draw(face: Face, blink: number) {
    pen.clearRect(0, 0, 256, 144);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    for (const side of [-1, 1]) {
      const x = 128 + side * apart + face.x * 9;
      const y = eyeY + face.y * 9;
      const height = Math.max(8, eyeHeight * (side < 0 ? face.left : face.right) * blink);
      pen.fillStyle = face.star ? '#ffd257' : '#7fe9fb';
      pen.beginPath();
      if (face.star) {
        for (let point = 0; point < 10; point++) {
          const angle = (point * Math.PI) / 5 - Math.PI / 2;
          const reach = point % 2 ? 17 : 37;
          pen.lineTo(x + Math.cos(angle) * reach, y + 2 + Math.sin(angle) * reach);
        }
        pen.closePath();
        pen.fill();
      } else if (face.squeeze) {
        pen.strokeStyle = '#7fe9fb';
        pen.lineWidth = 12;
        pen.moveTo(x + side * 20, y - 18);
        pen.lineTo(x - side * 16, y + 3);
        pen.lineTo(x + side * 20, y + 24);
        pen.stroke();
      } else {
        pen.roundRect(x - eyeWidth, y - height / 2, eyeWidth * 2, height, Math.min(eyeWidth, height / 2));
        pen.fill();
      }
      if (cute && height > 26 && !face.star && !face.squeeze) {
        // A deep pupil with two sparkles.
        pen.fillStyle = '#123a63';
        pen.beginPath();
        pen.ellipse(x + face.x * 4, y + 3 + face.y * 3, 19, height * 0.35, 0, 0, Math.PI * 2);
        pen.fill();
        pen.fillStyle = '#ffffff';
        pen.beginPath();
        pen.arc(x - 6 + face.x * 3, y - height * 0.14, 8.5, 0, Math.PI * 2);
        pen.arc(x + 9 + face.x * 3, y + height * 0.19, 4.5, 0, Math.PI * 2);
        pen.fill();
      }
      if (face.joy > 0.02) {
        // Rising cheeks cover the lower part of the eye and leave an arch.
        pen.globalCompositeOperation = 'destination-out';
        pen.beginPath();
        pen.ellipse(x, y + (eyeHeight + 42) / 2 - face.joy * (eyeHeight / 2 - 1), eyeWidth + 2, cute ? 34 : 26, 0, 0, Math.PI * 2);
        pen.fill();
        pen.globalCompositeOperation = 'source-over';
      }
      if (cute) {
        pen.fillStyle = 'rgb(255 122 156 / 0.8)';
        pen.beginPath();
        pen.ellipse(128 + side * 101 + face.x * 5, 107 + face.y * 5, 17, 10, 0, 0, Math.PI * 2);
        pen.fill();
      }
      pen.strokeStyle = '#ffb84d';
      pen.lineWidth = browWidth;
      pen.globalAlpha = Math.min(1, Math.abs(face.brow) + Math.abs(face.slant));
      const top = (cute ? 21 : 25) - face.brow * 8;
      pen.beginPath();
      pen.moveTo(x - side * 17, top - face.slant * tilt);
      pen.lineTo(x + side * 17, top + face.slant * tilt);
      pen.stroke();
      pen.globalAlpha = 1;
    }
    // The mouth: a curve that opens downwards.
    const half = (cute ? 17 : 29) * face.wide;
    const corner = (cute ? 117 : 108) - face.smile * (cute ? 3 : 6);
    const bend = corner + face.smile * (cute ? 14 : 20);
    pen.strokeStyle = pen.fillStyle = '#7fe9fb';
    pen.lineWidth = cute ? 8 : 12;
    pen.beginPath();
    pen.moveTo(128 - half, corner);
    pen.quadraticCurveTo(128, bend, 128 + half, corner);
    if (face.open > 0.05) {
      pen.quadraticCurveTo(128, bend + face.open * (cute ? 24 : 34), 128 - half, corner);
      pen.fill();
    }
    pen.stroke();
    texture.needsUpdate = true;
  }
  return { screen, draw };
}

export function buildRobot() {
  const body = new Group();
  body.add(mesh(box(0.76, 0.62, 0.58, 0.24), colors.white, 0, 0.67));
  const logo = buildLogo(0.4);
  logo.position.set(0, 0.67, 0.27);
  body.add(logo, mesh(new CylinderGeometry(0.11, 0.11, 0.12, 20), colors.dark, 0, 1.05));

  const head = new Group();
  head.position.y = 1.08;
  head.add(
    mesh(new RoundedBoxGeometry(1.2, 0.86, 0.8, 6, 0.36), colors.blue, 0, 0.41),
    mesh(new RoundedBoxGeometry(1, 0.62, 0.3, 6, 0.149), colors.dark, 0, 0.4, 0.28),
    // Round ears.
    mesh(new CylinderGeometry(0.17, 0.17, 1.3, 28).rotateZ(Math.PI / 2), colors.pale, 0, 0.4),
    mesh(new CylinderGeometry(0.09, 0.09, 1.34, 24).rotateZ(Math.PI / 2), colors.orange, 0, 0.4),
    mesh(new CylinderGeometry(0.022, 0.022, 0.18, 8), colors.dark, 0, 0.9),
    mesh(new SphereGeometry(0.1, 20, 14), colors.orange, 0, 1.03),
  );
  const face = buildFace(true);
  head.add(face.screen);
  body.add(head);

  // Each arm turns at the shoulder.
  const arms = [-1, 1].map((side) => {
    const arm = new Group();
    arm.position.set(side * 0.44, 0.86, 0);
    arm.add(
      mesh(new CapsuleGeometry(0.095, 0.24, 6, 14), colors.blue, 0, -0.18),
      mesh(new SphereGeometry(0.125, 18, 14), colors.dark, 0, -0.42),
    );
    body.add(arm);
    return arm;
  });

  const robot = new Group();
  // Wheels roll along x. The pale bar shows that they turn.
  const wheels = [[-0.26, 0.3], [0.26, 0.3], [-0.26, -0.3], [0.26, -0.3]].map(([x, z]) => {
    const wheel = new Group();
    wheel.position.set(x!, 0.2, z!);
    wheel.add(
      mesh(new CylinderGeometry(0.2, 0.2, 0.14, 28).rotateX(Math.PI / 2), colors.dark),
      mesh(new BoxGeometry(0.26, 0.06, 0.16), colors.pale),
    );
    robot.add(wheel);
    return wheel;
  });
  robot.add(body);
  return { robot, body, head, arms: arms as [Group, Group], face, wheels };
}

const lines = (material: MeshStandardMaterial, widths: number[], z: number) =>
  widths.map((width, index) => mesh(box(width, 0.05, 0.03, 0.01), material, (width - 0.4) / 2, 0.5 - index * 0.13, z));

const props: Record<Prop, () => Mesh[]> = {
  tokens: () => [
    mesh(box(0.28, 0.28, 0.28), colors.purple, -0.17, 0.14),
    mesh(box(0.28, 0.28, 0.28), colors.orange, 0.17, 0.14),
    mesh(box(0.28, 0.28, 0.28), colors.green, 0, 0.43),
  ],
  docs: () => [
    mesh(box(0.56, 0.7, 0.05, 0.02), colors.orange, 0.08, 0.4, -0.12),
    mesh(box(0.56, 0.7, 0.05, 0.02), colors.white, 0, 0.36),
    ...lines(colors.blue, [0.4, 0.3, 0.36], 0.03),
  ],
  model: () => [mesh(new OctahedronGeometry(0.38), colors.purple, 0, 0.42)],
  calculator: () => [
    mesh(box(0.52, 0.72, 0.14), colors.dark, 0, 0.37),
    mesh(box(0.38, 0.16, 0.04, 0.02), colors.gem, 0, 0.57, 0.07),
    ...[-0.13, 0, 0.13].flatMap((x) =>
      [0.14, 0.27, 0.4].map((y) => mesh(box(0.09, 0.09, 0.05, 0.02), x > 0.1 ? colors.orange : colors.white, x, y, 0.07)),
    ),
  ],
  code: () => [mesh(box(0.72, 0.6, 0.08, 0.04), colors.dark, 0, 0.36), ...lines(colors.eyes, [0.24, 0.42, 0.32], 0.05)],
  plane: () => {
    const nose = mesh(new ConeGeometry(0.11, 0.2, 18).rotateZ(-Math.PI / 2), colors.white, 0.43, 0.5);
    const hull = mesh(new CylinderGeometry(0.11, 0.07, 0.62, 18).rotateZ(-Math.PI / 2), colors.white, 0.02, 0.5);
    return [nose, hull, mesh(box(0.2, 0.04, 0.86, 0.02), colors.blue, 0.05, 0.5), mesh(box(0.13, 0.24, 0.04, 0.02), colors.orange, -0.25, 0.63)];
  },
  bars: () => [
    mesh(box(0.18, 0.7, 0.18, 0.03), colors.pale, -0.23, 0.35),
    mesh(box(0.18, 0.4, 0.18, 0.03), colors.green, 0, 0.2),
    mesh(box(0.18, 0.56, 0.18, 0.03), colors.pale, 0.23, 0.28),
  ],
  reply: () => [
    mesh(box(0.72, 0.46, 0.16, 0.08), colors.green, 0, 0.5),
    mesh(new ConeGeometry(0.1, 0.22, 4).rotateX(Math.PI), colors.green, -0.18, 0.2),
    ...[-0.17, 0, 0.17].map((x) => mesh(new SphereGeometry(0.05, 14, 10), colors.white, x, 0.5, 0.09)),
  ],
};

/** How the robot works on each object. */
const duties: Record<Prop, Chore> = { tokens: 'inspect', docs: 'note', model: 'fix', calculator: 'type', code: 'type', plane: 'fix', bars: 'inspect', reply: 'type' };

/** Throws when the browser has no WebGL. */
export function createStage(hire: typeof giveChores): Stage {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;

  const scene = new Scene();
  const camera = new OrthographicCamera(-4, 4, 1.5, -1.5, 0.1, 30);
  camera.position.set(0, 4, 10);
  camera.lookAt(0, 0.95, 0);

  const sun = new DirectionalLight('#ffffff', 2.6);
  sun.position.set(-3, 6, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 512);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 3, bottom: -3 });
  sun.shadow.radius = 4;
  scene.add(sun, new HemisphereLight('#ffffff', '#8fa3c8', 2));

  const floor = paint('#8fd6a8', 0.9);
  const ground = mesh(box(7.9, 0.14, 1.7), floor, 0, -0.07);
  ground.castShadow = false;
  scene.add(ground);

  const { robot, body, head, arms, face, wheels } = buildRobot();
  scene.add(robot);
  const work = hire({ body, head, arms });
  let chores: Chore[] = [];
  const objects = new Group();
  scene.add(objects);

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let step = 0;
  let from = stopX(0);
  let elapsed = TRAVEL;
  let last = 0;
  let frame = 0;
  const look = { x: 0, y: 0 };
  const now = { ...calmFace, blink: 1 };
  let mood: Mood = 'curious';
  let hop = 0; // seconds of jumping left
  let onScreen = false;
  let pointed = -Infinity; // when the pointer last moved

  /** Moves a value towards a target. Returns the distance left. */
  function ease(target: object, key: string, goal: number, rate: number, delta: number) {
    const values = target as Record<string, number>;
    values[key] = calm.matches ? goal : MathUtils.damp(values[key]!, goal, rate, delta);
    return Math.abs(values[key]! - goal);
  }

  function draw(time: number) {
    // Idle movement is slow, so half of the frames are enough.
    if (last && elapsed >= TRAVEL && hop === 0 && time - last < 28) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const delta = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    const arriving = elapsed < TRAVEL;
    elapsed = calm.matches ? TRAVEL : Math.min(TRAVEL, elapsed + delta);
    const moving = elapsed < TRAVEL;

    if (arriving && !moving && (mood === 'happy' || mood === 'excited')) hop = HOP;
    hop = calm.matches ? 0 : Math.max(0, hop - delta);
    robot.position.y = Math.abs(Math.sin((hop / HOP) * Math.PI * 2)) * 0.16;

    // The robot stops left of the middle and its object stands on the right.
    const goal = stopX(step);
    const before = robot.position.x;
    robot.position.x = MathUtils.lerp(from, goal, MathUtils.smootherstep(elapsed / TRAVEL, 0, 1)) - 0.42;
    const travelled = robot.position.x - before;
    for (const wheel of wheels) wheel.rotation.z -= travelled / 0.2;
    const direction = moving ? Math.sign(goal - from) : 0;

    const beat = calm.matches ? 0 : time / 1000;
    // With no pointer to follow, it looks around by itself.
    if (beat && time - pointed > 2500) {
      look.x = Math.sin(beat * 0.7) * 0.6;
      look.y = Math.sin(beat * 0.45) * 0.35;
    }

    let left = 0;
    left += ease(body.rotation, 'y', direction ? direction * 0.95 : 0.22, 9, delta);
    left += ease(body.rotation, 'z', direction * -0.1, 8, delta);
    left += ease(head.rotation, 'y', moving ? 0 : 0.2 + look.x * 0.6, 8, delta);
    left += ease(head.rotation, 'x', moving ? 0 : look.y * 0.3, 8, delta);
    // Both arms go up in joy. Otherwise the right one points at the object.
    left += ease(arms[0].rotation, 'z', moving ? -0.25 : mood === 'happy' ? -2.3 : mood === 'thinking' ? -0.6 : -0.15, 8, delta);
    left += ease(arms[1].rotation, 'z', moving ? 0.25 : 1.75, 8, delta);
    const wanted = faces[moving ? 'eager' : mood];
    for (const key of Object.keys(wanted) as (keyof Face)[]) left += ease(now, key, wanted[key], 10, delta);
    left += ease(now, 'blink', (moving && elapsed < 0.16) || (beat && beat % 3.4 < 0.13) ? 0.1 : 1, 30, delta);
    head.rotation.z = now.tilt + Math.sin(beat * 1.6) * 0.05;
    body.position.y = Math.sin(beat * 3.2) * 0.025;
    arms[0].rotation.x = Math.sin(beat * 2.4) * 0.35;
    arms[1].rotation.x = Math.sin(beat * 2.4 + 1.5) * 0.18;
    work(hop > 0 ? undefined : moving ? 'carry' : chores[step], beat, delta, calm.matches);
    face.draw(now, now.blink);

    objects.children.forEach((object, index) => {
      const here = index === step && !moving;
      const size = here ? 1.15 : 0.8;
      left += ease(object.scale, 'x', size, 9, delta);
      object.scale.y = object.scale.z = object.scale.x;
      object.position.y = Math.max(0, Math.sin(beat * 2.2 - index * 0.9)) * (here ? 0.12 : 0.05);
      left += ease(object.rotation, 'y', here ? Math.PI * 2 - 0.3 : -0.3, here ? 5 : 30, delta);
    });

    renderer.render(scene, camera);
    const lively = hop > 0 || left > 0.004 || !calm.matches;
    frame = moving || (onScreen && lively) ? requestAnimationFrame(draw) : 0;
  }
  function wake() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(draw);
  }

  function resize() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(clientWidth, clientHeight, false);
    wake();
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    onScreen = entry!.isIntersecting;
    if (onScreen) wake();
  }).observe(canvas);
  calm.addEventListener('change', wake);

  function theme() {
    floor.color = new Color(document.documentElement.dataset.theme === 'dark' ? '#2c6b4c' : '#8fd6a8');
    wake();
  }
  new MutationObserver(theme).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  theme();

  // The robot looks at the pointer.
  addEventListener('pointermove', ({ clientX, clientY, pointerType }) => {
    if (calm.matches || pointerType === 'touch') return;
    const { left, top, width, height } = canvas.getBoundingClientRect();
    if (!width || top > innerHeight || top + height < 0) return;
    const x = left + ((robot.position.x + 4) / 8) * width;
    look.x = MathUtils.clamp((clientX - x) / 300, -1, 1);
    look.y = MathUtils.clamp((clientY - top - height / 2) / 300, -1, 1);
    pointed = performance.now();
    wake();
  }, { passive: true });

  // Tickle it.
  canvas.addEventListener('click', () => {
    if (calm.matches) return;
    hop = HOP;
    now.joy = 1;
    now.open = 1;
    wake();
  });

  return {
    canvas,
    load(names, feeling) {
      mood = feeling;
      chores = names.map((name) => duties[name]);
      for (const object of objects.children) object.traverse((part) => part instanceof Mesh && part.geometry.dispose());
      objects.clear();
      names.forEach((name, index) => {
        const object = new Group();
        object.add(...props[name]());
        object.position.x = stopX(index) + 0.52;
        object.scale.setScalar(0.8);
        object.rotation.y = -0.3;
        objects.add(object);
      });
      step = 0;
      from = stopX(0);
      elapsed = TRAVEL;
      wake();
    },
    goTo(next, feeling) {
      mood = feeling;
      if (next === step) return wake();
      from = robot.position.x + 0.42;
      step = next;
      elapsed = 0;
      wake();
    },
  };
}
