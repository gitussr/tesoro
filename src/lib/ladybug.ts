/** The bug that eats power cells: a ladybird with a split, glossy shell, and six legs that really walk. */
import { BufferGeometry, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const red = new MeshPhysicalMaterial({ color: '#c8200f', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
const black = new MeshPhysicalMaterial({ color: '#0e0f13', roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.15 });
const cream = new MeshStandardMaterial({ color: '#f3ead6', roughness: 0.5 });

const UP = new Vector3(0, 1, 0);
type Spot = [number, number, number];

function limb(from: Spot, to: Spot, thick: number, thin: number): BufferGeometry {
  const [start, end] = [new Vector3(...from), new Vector3(...to)];
  const way = end.clone().sub(start);
  return new CylinderGeometry(thin, thick, way.length(), 8).applyQuaternion(new Quaternion().setFromUnitVectors(UP, way.clone().normalize())).translate(...start.add(end).multiplyScalar(0.5).toArray());
}

/** The shell is an egg around this middle. */
const SHELL = { x: 0.25, y: 0.2, z: 0.31, up: 0.13 };
/** A flat dot that lies on the shell. */
function dot(side: number, back: number, size: number): BufferGeometry {
  const x = side;
  const y = Math.sqrt(Math.max(0, 1 - x * x - back * back));
  const normal = new Vector3(x / SHELL.x, y / SHELL.y, back / SHELL.z).normalize();
  return new SphereGeometry(size, 16, 10).scale(1, 0.14, 1).applyQuaternion(new Quaternion().setFromUnitVectors(UP, normal)).translate(x * SHELL.x, y * SHELL.y + SHELL.up, back * SHELL.z);
}

export interface Ladybug {
  body: Group;
  /** `walked` is the distance so far; the legs follow it. */
  walk(walked: number): void;
}

/** It faces +z and stands on y = 0. */
export function buildLadybug(): Ladybug {
  const body = new Group();
  const add = (parts: BufferGeometry[], material: MeshStandardMaterial, into = body) => {
    const mesh = new Mesh(mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part))), material);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
  };
  // The wing cases; a fine dark seam parts them.
  add([new SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(SHELL.x, SHELL.y, SHELL.z).translate(0, SHELL.up, 0)], red);
  const dark: BufferGeometry[] = [
    // The belly, the seam, the neck plate and the head.
    new SphereGeometry(1, 20, 12).scale(0.225, 0.075, 0.28).translate(0, 0.115, 0),
    new SphereGeometry(0.17, 20, 14).scale(1, 0.72, 0.62).translate(0, 0.165, 0.27),
    new SphereGeometry(0.095, 18, 12).scale(1.05, 0.8, 0.8).translate(0, 0.135, 0.375),
    dot(0, 0.72, 0.062),
  ];
  for (let index = 0; index < 22; index++) {
    const back = 0.7 - index * 0.078;
    const y = Math.sqrt(1 - back * back);
    dark.push(new SphereGeometry(0.0075, 6, 5).scale(1, 1, 2.6).translate(0, y * SHELL.y + SHELL.up, back * SHELL.z));
  }
  const pale: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    dark.push(dot(side * 0.52, 0.3, 0.056), dot(side * 0.6, -0.28, 0.06), dot(side * 0.3, -0.68, 0.045));
    pale.push(new SphereGeometry(0.045, 12, 8).scale(0.7, 0.9, 0.9).translate(side * 0.115, 0.2, 0.315), new SphereGeometry(0.016, 8, 6).translate(side * 0.04, 0.17, 0.44));
    // Feelers, with a small knob.
    dark.push(limb([side * 0.045, 0.17, 0.43], [side * 0.1, 0.225, 0.5], 0.007, 0.006), limb([side * 0.1, 0.225, 0.5], [side * 0.15, 0.215, 0.55], 0.006, 0.006), new CapsuleGeometry(0.012, 0.014, 4, 8).translate(side * 0.155, 0.214, 0.555));
  }
  add(dark, black);
  add(pale, cream);

  const legs = [-1, 1].flatMap((side) => [0.17, 0.0, -0.16].map((z, index) => {
    const leg = new Group();
    leg.position.set(side * 0.13, 0.11, z);
    const reach = (1 - index) * 0.07;
    add([
      limb([0, 0, 0], [side * 0.15, 0.045, reach * 0.6], 0.018, 0.015),
      new SphereGeometry(0.017, 8, 6).translate(side * 0.15, 0.045, reach * 0.6),
      limb([side * 0.15, 0.045, reach * 0.6], [side * 0.225, -0.095, reach], 0.014, 0.009),
      limb([side * 0.225, -0.095, reach], [side * 0.262, -0.106, reach * 1.25], 0.009, 0.007),
    ], black, leg);
    body.add(leg);
    // Three legs carry it while the other three step.
    return { leg, side, half: (index + (side > 0 ? 1 : 0)) % 2 };
  }));

  return {
    body,
    walk(walked) {
      for (const { leg, side, half } of legs) {
        const beat = walked * 17 + half * Math.PI;
        leg.rotation.y = -side * Math.sin(beat) * 0.34;
        leg.rotation.z = side * Math.max(0, Math.cos(beat)) * 0.24;
      }
    },
  };
}
