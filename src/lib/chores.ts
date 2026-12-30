/** SORO is never idle: the tools it holds, and how it works with them. Used by every 3D scene it is in. */
import { ConeGeometry, CylinderGeometry, Group, MathUtils, SphereGeometry, TorusGeometry, type Object3D } from 'three';
import { box, colors, mesh, paint } from './robot';

export type Chore = 'type' | 'note' | 'sweep' | 'fix' | 'inspect' | 'water' | 'carry';

/** Arms: forward (x) and sideways (z), left then right. Then the head: down (x) and to the side (y). */
type Pose = [number, number, number, number, number, number];
interface Tool {
  group: Group;
  pose(time: number): Pose;
}

const wood = paint('#b9834c', 0.75);
const card = paint('#c99a63', 0.9);
const straw = paint('#e3b75a', 0.95);
const metal = paint('#9aa6b8', 0.3);
const glass = paint('#bfeaf5', 0.1);
glass.transparent = true;
glass.opacity = 0.45;
const { sin, abs, max, PI } = Math;

const tools: Record<Chore, (arm: Group) => Tool> = {
  type: () => {
    const group = new Group();
    const lid = mesh(box(0.56, 0.36, 0.03, 0.015), colors.dark, 0, 0.17, 0.2);
    lid.rotation.x = 0.25;
    lid.add(mesh(box(0.12, 0.12, 0.02, 0.01).rotateZ(PI / 4), colors.diamond, 0, 0, 0.02));
    group.add(mesh(box(0.56, 0.03, 0.36, 0.015), metal), lid);
    group.position.set(0, 0.56, 0.52);
    return { group, pose: (time) => [-1.05 + sin(time * 17) * 0.1, 0.28, -1.05 + sin(time * 17 + 2) * 0.1, -0.28, 0.16, sin(time * 1.4) * 0.16] };
  },
  note: () => {
    const group = new Group();
    const lines = [0.12, 0.04, -0.04].map((y) => mesh(box(0.24, 0.025, 0.012, 0.005), colors.blue, 0, y, -0.03));
    group.add(mesh(box(0.42, 0.52, 0.03, 0.015), wood), mesh(box(0.36, 0.44, 0.02, 0.01), colors.white, 0, -0.01, -0.02), mesh(box(0.16, 0.06, 0.05, 0.02), metal, 0, 0.25), ...lines);
    group.position.set(-0.16, 0.74, 0.5);
    group.rotation.set(0.75, 0.2, 0);
    return { group, pose: (time) => [-1.15, 0.2, -1.35 + sin(time * 9) * 0.05, -0.62 + sin(time * 13) * 0.12, 0.2, -0.16 + sin(time * 0.8) * 0.12] };
  },
  sweep: () => {
    const group = new Group();
    const brush = mesh(new ConeGeometry(0.2, 0.28, 10), straw, 0, -0.62);
    brush.scale.z = 0.45;
    group.add(mesh(new CylinderGeometry(0.025, 0.025, 1.15, 8), wood, 0, 0.02), brush);
    group.position.set(0.06, 0.79, 0.5);
    return {
      group,
      pose(time) {
        const swing = sin(time * 4.4);
        group.rotation.z = swing * 0.38;
        return [-1.2, 0.5 + swing * 0.12, -1.05, -0.34 + swing * 0.12, 0.22, swing * 0.18];
      },
    };
  },
  fix: (arm) => {
    const group = new Group();
    // The part that is being repaired stands in front of the right hand.
    group.add(mesh(box(0.36, 0.26, 0.36, 0.04), card, 0.46, 0.13, 0.78), mesh(new CylinderGeometry(0.13, 0.13, 0.08, 6), metal, 0.46, 0.3, 0.78));
    const hammer = new Group();
    hammer.add(mesh(new CylinderGeometry(0.028, 0.028, 0.42, 8).rotateX(PI / 2), wood, 0, 0, 0.14), mesh(box(0.12, 0.26, 0.12, 0.025), metal, 0, 0, 0.36));
    hammer.position.y = -0.42;
    arm.add(hammer);
    group.userData.held = hammer;
    // Slow up, fast down.
    return { group, pose: (time) => [-0.7, 0.1, -0.75 - abs(sin(time * 4)) ** 0.7 * 1.15, 0.02, 0.24, 0.26] };
  },
  inspect: () => {
    const group = new Group();
    group.add(mesh(new TorusGeometry(0.17, 0.028, 10, 28), colors.dark), mesh(new CylinderGeometry(0.155, 0.155, 0.015, 24).rotateX(PI / 2), glass), mesh(new CylinderGeometry(0.03, 0.03, 0.26, 8), wood, 0, -0.3));
    return {
      group,
      pose(time) {
        const sweep = sin(time * 1.5);
        group.position.set(0.42 + sweep * 0.05, 1.36, 0.68);
        return [-0.25, -0.1, -1.95, 0.12 + sweep * 0.08, 0.14 + sin(time * 2.1) * 0.07, 0.2 + sweep * 0.22];
      },
    };
  },
  water: () => {
    const group = new Group();
    const can = new Group();
    can.add(mesh(new CylinderGeometry(0.15, 0.17, 0.26, 18), colors.green), mesh(new CylinderGeometry(0.025, 0.04, 0.34, 8).rotateX(1), colors.green, 0, 0.05, 0.26), mesh(new TorusGeometry(0.12, 0.022, 8, 20), colors.green, 0, 0.16));
    const drops = Array.from({ length: 5 }, () => mesh(new SphereGeometry(0.032, 8, 6), colors.gem));
    group.add(can, ...drops);
    group.position.set(0.42, 0.62, 0.56);
    return {
      group,
      pose(time) {
        can.rotation.x = 0.45 + sin(time * 1.6) * 0.12;
        drops.forEach((drop, index) => {
          const fall = (time * 1.5 + index / drops.length) % 1;
          drop.position.set((index % 3) * 0.05 - 0.05, -0.02 - fall * 0.55, 0.44 + fall * 0.1);
        });
        return [-0.3, -0.15, -1.2 + sin(time * 1.6) * 0.08, 0.02, 0.2, 0.3];
      },
    };
  },
  carry: () => {
    const group = new Group();
    group.add(mesh(box(0.5, 0.4, 0.4, 0.03), card), mesh(box(0.09, 0.41, 0.41, 0.02), straw));
    group.position.set(0, 0.66, 0.54);
    return { group, pose: (time) => [-1.2, 0.02 + sin(time * 6) * 0.02, -1.2, -0.02, 0, sin(time * 1.1) * 0.12] };
  },
};

/** Takes turns, a few seconds each. */
export const takeTurns = (chores: readonly Chore[], time: number): Chore => chores[Math.floor(time / 6) % chores.length]!;

/**
 * Call the result in every frame, after the scene has posed the robot. Without a chore the hands get free.
 * `lookUp` lifts the face towards a camera that looks down.
 * With reduced motion the robot still holds its tool, but stands still.
 */
export function giveChores({ body, head, arms }: { body: Group; head: Group; arms: [Group, Group] }, lookUp = 0) {
  const owned = new Map<Chore, { tool: Tool; size: number }>();
  const now: Pose = [0, 0, 0, 0, 0, 0];
  let weight = 0;

  return (chore: Chore | undefined, time: number, delta: number, still: boolean) => {
    const near = (from: number, to: number, rate: number) => (still ? to : MathUtils.damp(from, to, rate, delta));
    if (chore && !owned.has(chore)) {
      const tool = tools[chore](arms[1]);
      body.add(tool.group);
      owned.set(chore, { tool, size: 0 });
    }
    for (const [name, item] of owned) {
      item.size = near(item.size, name === chore ? 1 : 0, 12);
      for (const part of [item.tool.group, item.tool.group.userData.held as Object3D | undefined]) {
        if (!part) continue;
        part.visible = item.size > 0.02;
        part.scale.setScalar(max(0.01, item.size));
      }
    }
    if (chore) {
      const goal = owned.get(chore)!.tool.pose(time);
      // The first tool is taken at once, the next one after a short move.
      goal.forEach((value, index) => (now[index] = weight < 0.05 ? value : near(now[index]!, value, 22)));
    }
    weight = near(weight, chore ? 1 : 0, 10);
    if (weight < 0.001) return;
    const mix = (from: number, index: number) => MathUtils.lerp(from, now[index]!, weight);
    arms[0].rotation.x = mix(arms[0].rotation.x, 0);
    arms[0].rotation.z = mix(arms[0].rotation.z, 1);
    arms[1].rotation.x = mix(arms[1].rotation.x, 2);
    arms[1].rotation.z = mix(arms[1].rotation.z, 3);
    // The head still follows the visitor a little.
    head.rotation.x = MathUtils.lerp(head.rotation.x, now[4] - lookUp, weight * 0.7);
    head.rotation.y = MathUtils.lerp(head.rotation.y, now[5], weight * 0.6);
  };
}
