/** The nine phase robots as solids, for the 3D world. They match the drawings in PhaseBot.astro. */
import { CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { giveChores } from './chores';
import { buildRocket } from './rocket';
import { box, buildFace, buildRobot, calmFace, colors, faces, mesh, paint } from './robot';

export interface Bot {
  body: Group;
  /** Called for every frame with the time in seconds. */
  move(time: number): void;
}

const main = ['#2f6bff', '#12b5cf', '#9a4df0', '#f0529c', '#f5802f', '#f7c325', '#2fae62', '#e8443f', '#7d8fa8'];
const steel = paint('#8b99ad', 0.3);
const ball = (radius: number, material: MeshStandardMaterial, x = 0, y = 0, z = 0) => mesh(new SphereGeometry(radius, 20, 14), material, x, y, z);
const rod = (radius: number, length: number, material: MeshStandardMaterial, x = 0, y = 0, z = 0) => mesh(new CapsuleGeometry(radius, length, 4, 10), material, x, y, z);

/** A dark screen with the animated face, in front of a body whose front is at `z`. */
function visor(y: number, z: number, scale = 1) {
  const group = new Group();
  const face = buildFace();
  face.screen.position.set(0, 0, 0.056);
  group.add(mesh(box(0.8, 0.48, 0.1, 0.05), colors.dark), face.screen);
  group.position.set(0, y, z);
  group.scale.setScalar(scale);
  let shown = '';
  return {
    group,
    /** Blinks, and laughs from time to time. Redraws only when something changed. */
    show(time: number, seed: number) {
      const blink = (time + seed) % 3.6 < 0.14 ? 0.1 : 1;
      const mood = (time + seed * 2) % 9 < 2 ? 'happy' : 'eager';
      if (shown === mood + blink) return;
      shown = mood + blink;
      face.draw({ ...calmFace, ...faces[mood] }, blink);
    },
  };
}

export function buildBot(phase: number): Bot {
  const skin = paint(main[phase - 1]!, 0.35);
  const body = new Group();
  const seed = phase * 0.83;

  if (phase === 1) {
    const { robot, body: torso, head, face, arms } = buildRobot();
    const work = giveChores({ body: torso, head, arms });
    return {
      body: robot,
      move(time) {
        face.draw(faces.eager, time % 3.4 < 0.14 ? 0.1 : 1);
        work('type', time, 0.03, !time);
      },
    };
  }

  const eyes = visor(1, 0.4);
  body.add(eyes.group);
  let act: (time: number) => void = () => {};

  if (phase === 2) {
    body.add(mesh(box(1.05, 1.5, 0.5, 0.12), skin, 0, 0.8));
    eyes.group.position.set(0, 1.22, 0.24);
    const keys = [0, 1, 2].flatMap((row) => [0, 1, 2].map((column) => mesh(box(0.2, 0.16, 0.12, 0.04), column === 2 ? colors.orange : colors.white, (column - 1) * 0.28, 0.8 - row * 0.23, 0.27)));
    const bars = [colors.orange, colors.green, colors.blue].map((material, index) => mesh(box(0.2, 1, 0.2, 0.03).translate(0, 0.5, 0), material, 0.8 + index * 0.27, 0, 0));
    body.add(...keys, ...bars);
    act = (time) => {
      keys.forEach((key, index) => (key.position.z = 0.27 - (Math.floor(time * 4) % 9 === (index * 4) % 9 ? 0.06 : 0)));
      bars.forEach((bar, index) => (bar.scale.y = 0.6 + index * 0.25 + Math.sin(time * 2 + index) * 0.25));
    };
  } else if (phase === 3) {
    const glass = new MeshStandardMaterial({ color: '#efe2ff', transparent: true, opacity: 0.3, roughness: 0.1 });
    const dome = mesh(new SphereGeometry(0.7, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 1);
    dome.castShadow = false;
    const spots = [[-0.35, 1.15], [-0.12, 1.45], [0.05, 1.12], [0.25, 1.42], [0.42, 1.14]] as const;
    const nodes = spots.map(([x, y]) => ball(0.09, new MeshStandardMaterial({ color: '#9a4df0', emissive: '#ffb84d', emissiveIntensity: 0 }), x, y));
    body.add(mesh(new SphereGeometry(0.75, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.95, 1), skin, 0, 1), mesh(new CylinderGeometry(0.76, 0.76, 0.1, 32), skin, 0, 1), dome, ...nodes);
    for (let index = 0; index < 4; index++) {
      const [a, b] = [spots[index]!, spots[index + 1]!];
      const wire = rod(0.018, Math.hypot(b[0] - a[0], b[1] - a[1]), colors.purple, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      wire.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
      body.add(wire);
    }
    eyes.group.position.set(0, 0.72, 0.64);
    eyes.group.rotation.x = 0.2;
    act = (time) => {
      body.position.y = 0.2 + Math.sin(time * 2) * 0.1;
      nodes.forEach((node, index) => ((node.material as MeshStandardMaterial).emissiveIntensity = Math.max(0, Math.sin(time * 4 - index * 1.1)) * 1.4));
    };
  } else if (phase === 4) {
    const tail = mesh(new ConeGeometry(0.22, 0.5, 4), skin, -0.38, 0.36);
    tail.rotation.set(0, Math.PI / 4, Math.PI);
    body.add(mesh(box(1.45, 1.05, 0.5, 0.22), skin, 0, 1), tail);
    eyes.group.position.set(0, 1.02, 0.24);
    eyes.group.scale.setScalar(1.3);
    const words = [colors.white, colors.orange, colors.gem].map((material) => mesh(box(0.2, 0.2, 0.2, 0.05), material));
    body.add(...words);
    act = (time) => {
      body.rotation.z = Math.sin(time * 5) * 0.04;
      words.forEach((word, index) => {
        const age = (time * 0.6 + index / 3) % 1;
        word.position.set(0.4 + Math.sin(age * 5 + index) * 0.2, 1.5 + age * 1.1, 0);
        word.rotation.set(age * 4, age * 5, 0);
        word.scale.setScalar(Math.sin(age * Math.PI) + 0.01);
      });
    };
  } else if (phase === 5) {
    const wrench = new Group();
    wrench.position.set(0.5, 0.85, 0);
    const jaw = mesh(new TorusGeometry(0.14, 0.05, 8, 18, Math.PI * 1.4), steel, 0.3, 0.88);
    jaw.rotation.z = Math.PI * 0.8;
    wrench.add(mesh(new CylinderGeometry(0.07, 0.07, 0.4, 10).rotateZ(-1).translate(0.15, 0.08, 0), skin), rod(0.05, 0.5, steel, 0.3, 0.45), jaw);
    body.add(
      mesh(box(1.25, 0.32, 0.8, 0.15), colors.dark, 0, 0.17), mesh(box(0.95, 0.5, 0.55, 0.1), skin, 0, 0.6), mesh(box(0.88, 0.55, 0.55, 0.12), colors.pale, 0, 1.12),
      mesh(new SphereGeometry(0.52, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin, 0, 1.36), mesh(new CylinderGeometry(0.66, 0.66, 0.07, 28), skin, 0, 1.37), wrench,
    );
    eyes.group.position.set(0, 1.12, 0.25);
    eyes.group.scale.setScalar(0.85);
    act = (time) => (wrench.rotation.z = Math.sin(time * 4.5) * 0.35);
  } else if (phase === 6) {
    const arms = [-1, 1].flatMap((side) => [0.5, -0.5].map((lift) => {
      const arm = new Group();
      arm.position.set(side * 0.5, 0.85 + lift * 0.4, 0);
      const limb = rod(0.07, 0.4, skin, side * 0.2, lift * 0.35);
      limb.rotation.z = side * lift > 0 ? -0.6 : 0.6;
      arm.add(limb, ball(0.12, colors.dark, side * 0.36, lift * 0.62));
      body.add(arm);
      return arm;
    }));
    const jobs = [mesh(box(0.22, 0.22, 0.22, 0.04), colors.blue), ball(0.14, paint('#e8443f')), mesh(new ConeGeometry(0.14, 0.26, 16), colors.green)];
    body.add(ball(0.62, skin, 0, 0.85), ...jobs);
    eyes.group.position.set(0, 0.92, 0.55);
    act = (time) => {
      arms.forEach((arm, index) => (arm.rotation.z = Math.sin(time * 5 + index * 1.6) * 0.18));
      jobs.forEach((job, index) => {
        const angle = time * 2.6 + (index / 3) * Math.PI * 2;
        job.position.set(Math.cos(angle) * 0.8, 1.9 + Math.sin(angle) * 0.38, 0);
        job.rotation.y = angle;
      });
    };
  } else if (phase === 7) {
    const lights = [0, 1, 2].flatMap((row) => [0, 1, 2].map((column) => ball(0.045, new MeshStandardMaterial({ color: '#1a743e', emissive: '#5dff9b' }), 0.12 + column * 0.14, 0.78 - row * 0.26, 0.38)));
    body.add(mesh(box(1.1, 1.75, 0.65, 0.1), skin, 0, 0.9), ...[0, 1, 2].map((row) => mesh(box(0.92, 0.19, 0.08, 0.03), colors.pale, 0, 0.78 - row * 0.26, 0.32)), ...lights);
    eyes.group.position.set(0, 1.35, 0.32);
    act = (time) => lights.forEach((light, index) => ((light.material as MeshStandardMaterial).emissiveIntensity = Math.sin(time * 9 + index * 2.3) > 0 ? 1.6 : 0));
  } else if (phase === 8) {
    const eye = ball(0.12, new MeshStandardMaterial({ color: '#ffd8d5', emissive: '#ff6b5e', emissiveIntensity: 1 }), 0, 1.02, 0.32);
    const tip = mesh(new ConeGeometry(0.66, 0.75, 6).scale(1, 1, 0.42), skin, 0, 0.42);
    tip.rotation.x = Math.PI;
    body.add(mesh(box(1.14, 0.75, 0.5, 0.1), skin, 0, 1.08), tip, mesh(new TorusGeometry(0.3, 0.08, 10, 24, Math.PI), steel, 0, 1.5), mesh(box(0.96, 0.3, 0.1, 0.05), colors.dark, 0, 1.02, 0.25), eye);
    eyes.group.visible = false;
    act = (time) => (eye.position.x = Math.sin(time * 2.2) * 0.33);
  } else {
    const { group, burn } = buildRocket();
    body.add(group);
    eyes.group.position.set(0, 1.05, 0.555);
    eyes.group.scale.setScalar(0.78);
    act = (time) => {
      // It hovers over its pad, and leans a little.
      body.position.y = 0.52 + Math.sin(time * 1.3) * 0.08;
      body.rotation.z = Math.sin(time * 0.9) * 0.035;
      burn(time);
    };
  }

  return {
    body,
    move(time) {
      act(time);
      eyes.show(time, seed);
    },
  };
}

/** The gem of a cleared stop. */
export const buildGem = (size = 0.34) => new Mesh(new OctahedronGeometry(size), colors.diamond);
