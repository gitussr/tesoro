/**
 * The SORO of the Garage, in real 3D, in place of a drawn one. The drawing stays in the page, hidden, and still decides what
 * SORO does: this copy follows its `data-mood` and `data-task`, and rolls its wheels when the drawing is
 * moved. So a scene written for the drawing works for both. Loaded on demand, because Three.js is large.
 */
import {
  BoxGeometry, CapsuleGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from 'three';
import { buildLogo, buildRobot, calmFace, colors, faces, mesh, paint, type Face } from './robot';
import { contactShadow, realistic } from './surfaces';

/** The canvas is this many times wider than the drawing, so that raised arms and confetti fit. */
const ROOM = 2.4;
/** How much of the 3D world the canvas shows, chosen so that both robots have the same size. */
const VIEW = 1.75 * ROOM;

const moods: Record<string, Face> = {
  ready: { ...calmFace, smile: 0.9 },
  thinking: faces.thinking,
  happy: faces.happy,
  oops: faces.oops,
  proud: { ...faces.happy, joy: 0, star: 1 },
  effort: { ...calmFace, brow: 0, smile: -0.3, wide: 0.8, squeeze: 1 },
};

/** His body is squashed towards this height, so that it never sinks into the wheels. */
const AXLE = 0.36;

interface Pose {
  /** Turn of the whole robot: 1.57 faces the right side of the page. */
  turn: number;
  /** Lean into the work, and a step towards it. */
  lean: number;
  step: number;
  head: number;
  /** Arms: sideways (z) and forwards (x), left one first. */
  z: [number, number];
  x: [number, number];
}
const rest: Pose = { turn: 0.12, lean: 0, step: 0, head: 0, z: [-0.22, 0.22], x: [0, 0] };
const poses: Record<string, Pose> = {
  rest,
  push: { turn: 1.12, lean: 0.24, step: 0.2, head: -0.3, z: [0.12, -0.12], x: [-1.5, -1.5] },
  point: { turn: 0.38, lean: 0.03, step: 0, head: 0.05, z: [-0.55, 1.36], x: [0.1, -0.35] },
  down: { turn: 0.25, lean: 0.12, step: 0, head: 0, z: [-0.35, 0.42], x: [0.15, -0.6] },
  cheer: { turn: 0, lean: -0.06, step: 0, head: 0, z: [-2.55, 2.55], x: [0, 0] },
};

/** Throws when the browser has no WebGL. */
export function bringToLife(drawing: SVGElement): void {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = `position:absolute;left:50%;top:50%;width:${ROOM * 100}%;height:auto;aspect-ratio:1;max-width:none;translate:-50% -50%;pointer-events:none`;
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  // The reflections and the light of the Garage: a warm lamp from the side, and a cold edge from behind.
  realistic(renderer, scene, { sky: '#dcebff', ground: '#8fa9d6', sun: '#ffe6bd', strength: 0.45 });
  // The film look of the Garage greys the colours on a light page. This one keeps the blue of the logo.
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const camera = new PerspectiveCamera(20, 1, 1, 40);
  const far = VIEW / 2 / Math.tan(MathUtils.degToRad(10));
  // The height that puts his wheels where the drawing has them.
  const middle = 0.8;
  camera.position.set(0, middle + far * 0.2, far * 0.98);
  camera.lookAt(0, middle, 0);

  const sun = new DirectionalLight('#fff1e0', 2.3);
  sun.position.set(-4, 6, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -2.5 });
  const edge = new DirectionalLight('#6fc4ff', 2);
  edge.position.set(5, 2, -7);
  scene.add(sun, edge, new HemisphereLight('#ffffff', '#9db4dd', 0.9));

  const shade = new Group();
  shade.add(contactShadow(1.7, 1.5, 0.45));
  scene.add(shade);

  const { robot, body, head, arms, face, wheels } = buildRobot();
  const finger = mesh(new CapsuleGeometry(0.045, 0.16, 6, 12), colors.dark, 0, -0.58);
  const prize = buildLogo(0.5);
  prize.position.y = -0.74;
  prize.rotation.z = Math.PI;
  arms[1].add(finger, prize);
  // The wheels roll the way he looks, as in the Garage.
  for (const wheel of wheels) {
    wheel.rotation.order = 'YXZ';
    wheel.rotation.y = Math.PI / 2;
  }
  scene.add(robot);

  const confetti = ['#ff7a9c', '#ffb84d', '#35b46a', '#9a4df0', '#25c3dc', '#2f6bff'].flatMap((color, hue) =>
    [0, 1, 2].map((copy) => {
      const paper = mesh(new BoxGeometry(0.11, 0.07, 0.012), paint(color, 0.6));
      const seed = hue * 3 + copy;
      paper.position.set(Math.sin(seed * 2.4) * 1.5, 0, Math.cos(seed * 1.7) * 0.7);
      paper.receiveShadow = false;
      scene.add(paper);
      return { paper, seed };
    }),
  );

  const now = { ...rest, z: [...rest.z] as [number, number], x: [...rest.x] as [number, number] };
  const mood: Face = { ...calmFace };
  let frame = 0;
  let last = 0;
  let place: { x: number; y: number } | undefined;
  let speed = 0;
  let air = 0;
  let party = 0;
  const tip = new Vector3();

  function draw(time: number) {
    frame = requestAnimationFrame(draw);
    const delta = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    const beat = time / 1000;
    const task = drawing.dataset.task ?? 'rest';
    const pose = poses[task] ?? rest;
    const feeling = moods[drawing.dataset.mood ?? 'ready'] ?? calmFace;
    const near = (from: number, to: number, rate = 11) => MathUtils.damp(from, to, rate, delta);

    // Where the page has moved him since the last frame, in units of the 3D world. Scrolling does not count.
    const { left, top, width } = canvas.getBoundingClientRect();
    const here = { x: left + scrollX, y: top + scrollY };
    const unit = width / VIEW || 1;
    const dx = place ? (here.x - place.x) / unit : 0;
    const dy = place ? (here.y - place.y) / unit : 0;
    place = here;
    speed = near(speed, MathUtils.clamp(dx / delta, -4, 4), 9);
    air = near(air, Math.min(1, Math.abs(dy / delta) / 2), 14);

    // He turns towards where he is going, and every spin is a full circle.
    const drive = task === 'push' ? 0 : MathUtils.clamp(speed * 0.6, -1.25, 1.25);
    now.turn = near(now.turn, pose.turn + drive + Number(drawing.dataset.spins ?? 0) * Math.PI * 2, 8);
    for (const wheel of wheels) wheel.rotation.z += (dx * Math.sin(now.turn)) / 0.2;
    now.lean = near(now.lean, pose.lean);
    now.step = near(now.step, pose.step);
    now.head = near(now.head, pose.head);
    for (const side of [0, 1] as const) {
      now.z[side] = near(now.z[side], pose.z[side], 13);
      now.x[side] = near(now.x[side], pose.x[side], 13);
    }

    // The page leans and squashes the drawing. Here only his body gives way: the wheels stay round and upright.
    const { a, b, c, d } = new DOMMatrixReadOnly(getComputedStyle(bend).transform);
    const tilt = Math.atan2(b, a);
    const wide = Math.hypot(a, b);
    const tall = Math.hypot(c, d);

    const cheering = task === 'cheer' ? 1 : 0;
    const busy = task === 'push' ? 0.25 : 1;
    robot.position.x = now.step;
    robot.position.y = cheering * Math.abs(Math.sin(beat * 6.5)) * 0.13;
    robot.rotation.y = now.turn + cheering * Math.sin(beat * 3.2) * 0.45;
    body.rotation.x = now.lean + tilt * Math.sin(robot.rotation.y);
    body.rotation.z = -tilt * Math.cos(robot.rotation.y);
    body.scale.set(wide, tall, wide);
    body.position.y = AXLE * (1 - tall) + Math.sin(beat * 3.2) * 0.02 * busy;
    const look = parseFloat(drawing.style.getPropertyValue('--look-x')) || 0;
    head.rotation.y = near(head.rotation.y, now.head + look * 0.07 + Math.sin(beat * 0.8) * 0.08 * busy, 8);
    head.rotation.x = Math.sin(beat * 1.1) * 0.04;
    head.rotation.z = mood.tilt + Math.sin(beat * 1.6) * 0.04 * busy;
    arms.forEach((arm, side) => {
      const swing = side ? 1 : -1;
      const wobble = cheering ? Math.sin(beat * 11 + side) * 0.16 : task === 'point' && side ? Math.sin(beat * 9) * 0.09 : Math.sin(beat * 2.4 + side) * 0.05 * busy;
      arm.rotation.z = now.z[side as 0 | 1] + wobble * swing;
      arm.rotation.x = now.x[side as 0 | 1];
    });
    finger.scale.setScalar(near(finger.scale.x, task === 'point' ? 1 : 0.001, 16));
    prize.scale.setScalar(near(prize.scale.x, cheering ? 0.5 / 30 : 0.0001, 12));
    prize.rotation.y = beat * 2.5;

    party = near(party, cheering, 5);
    for (const { paper, seed } of confetti) {
      const fall = (beat * 0.42 + seed * 0.137) % 1;
      paper.visible = party > 0.05;
      paper.position.y = 3.3 - fall * 3.2;
      paper.rotation.set(beat * 3 + seed, beat * 2 + seed, seed);
      paper.scale.setScalar(party * Math.min(1, (1 - fall) * 6, fall * 8));
    }

    for (const key of Object.keys(calmFace) as (keyof Face)[]) mood[key] = near(mood[key], feeling[key], 12);
    mood.star = feeling.star;
    mood.squeeze = feeling.squeeze;
    face.draw({ ...mood, x: mood.x + look * 0.2 }, beat % 3.7 < 0.13 ? 0.1 : 1);
    // In the air his shadow is far below him, and faint.
    shade.position.set(robot.position.x, 0.01, 0);
    shade.scale.setScalar(1 - air * 0.6);
    renderer.render(scene, camera);
    // The tip of the antenna on the page, for the speech bubble.
    head.localToWorld(tip.set(0, 1.15, 0)).project(camera);
    if (bubble) bubble.style.translate = `${((tip.x * width) / 2).toFixed(1)}px ${((-tip.y * width) / 2).toFixed(1)}px`;
  }

  function resize() {
    const size = canvas.clientWidth;
    if (!size) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(size, size, false);
  }

  const bend = drawing.parentElement!;
  const actor = bend.parentElement!;
  const bubble = actor.querySelector<HTMLElement>('[data-speech]');
  actor.append(canvas);
  actor.dataset.solid = '';
  drawing.style.visibility = 'hidden';
  resize();
  new ResizeObserver(resize).observe(canvas);
  // Nothing is drawn while he is off the screen.
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    frame = 0;
    place = undefined;
    if (entry!.isIntersecting) frame = requestAnimationFrame(draw);
  }, { rootMargin: '100px' }).observe(actor.parentElement!);
  // The drawing comes back if the browser takes the graphics memory away.
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    delete actor.dataset.solid;
    if (bubble) bubble.style.translate = '';
    drawing.style.visibility = '';
  });
}
