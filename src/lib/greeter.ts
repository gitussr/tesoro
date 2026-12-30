/** SORO in 3D, face to face with the visitor on arrival. Loaded on demand, because Three.js is large. */
import { DirectionalLight, Group, HemisphereLight, MathUtils, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { giveChores, takeTurns } from './chores';
import { buildRobot, calmFace, faces, type Face, type Mood } from './robot';

export interface Greeter {
  canvas: HTMLCanvasElement;
  /** SORO reacts to what the visitor said. */
  react(mood: Mood): void;
  /** Frees the graphics memory. */
  close(): void;
}

/** Throws when the browser has no WebGL. */
export function createGreeter(): Greeter {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 30);
  const sun = new DirectionalLight('#fff3df', 3);
  sun.position.set(-3, 5, 6);
  sun.castShadow = true;
  scene.add(new HemisphereLight('#ffffff', '#4a5568', 1.8), sun);

  const { robot, body, head, arms, face } = buildRobot();
  const work = giveChores({ body, head, arms });
  // Turned towards the visitor, standing on nothing: the page is the floor.
  const stand = new Group();
  stand.add(robot);
  scene.add(stand);

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const expression: Face = { ...calmFace };
  let mood: Mood = 'curious';
  let energy = 1;
  let look = { x: 0, y: 0 };
  let frame = 0;
  let last = 0;
  const follow = ({ clientX, clientY }: PointerEvent) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    look = { x: MathUtils.clamp((clientX - left - width / 2) / (innerWidth / 2), -1, 1), y: MathUtils.clamp((clientY - top - height / 2) / (innerHeight / 2), -1, 1) };
  };
  addEventListener('pointermove', follow, { passive: true });

  function draw(now: number) {
    const time = calm.matches ? 0 : now / 1000;
    const delta = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    energy = calm.matches ? 0 : Math.max(0, energy - delta * 0.7);
    const wave = energy > 0 && (mood === 'happy' || mood === 'excited' || mood === 'curious');
    stand.position.y = Math.abs(Math.sin(time * 7)) * energy * 0.28;
    stand.rotation.y = MathUtils.damp(stand.rotation.y, look.x * 0.45, 5, delta);
    body.position.y = Math.sin(time * 2.6) * 0.03;
    head.rotation.y = MathUtils.damp(head.rotation.y, look.x * 0.5, 6, delta);
    head.rotation.x = MathUtils.damp(head.rotation.x, look.y * 0.3, 6, delta);
    head.rotation.z = Math.sin(time * 1.3) * 0.05 + (mood === 'thinking' ? 0.14 : 0);
    arms[0].rotation.z = -0.2 - Math.abs(Math.sin(time * 2)) * 0.1;
    arms[1].rotation.z = wave ? 2.4 + Math.sin(time * 11) * 0.35 : 0.2 + Math.abs(Math.sin(time * 2)) * 0.1;
    // It says hello, then writes down what it hears and goes on with its work.
    work(wave && energy > 0.2 ? undefined : takeTurns(['note', 'type', 'inspect'], time), time, delta, calm.matches);
    for (const key of Object.keys(expression) as (keyof Face)[]) expression[key] = MathUtils.damp(expression[key], faces[mood][key], calm.matches ? 999 : 9, delta);
    face.draw({ ...expression, x: expression.x * 0.4 + look.x, y: expression.y * 0.4 + look.y }, time && time % 3.7 < 0.13 ? 0.1 : 1);
    renderer.render(scene, camera);
    frame = calm.matches ? 0 : requestAnimationFrame(draw);
  }
  const sizes = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.position.set(0, 1.4, 5.9 / Math.min(1, camera.aspect));
    camera.lookAt(0, 1.08, 0);
    camera.updateProjectionMatrix();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  });
  sizes.observe(canvas);

  return {
    canvas,
    react(next) {
      mood = next;
      energy = 1;
      if (calm.matches) requestAnimationFrame(draw);
    },
    close() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      removeEventListener('pointermove', follow);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
