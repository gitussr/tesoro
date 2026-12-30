/** One set of fan blades for the whole cabinet: thin, curved, twisted wings around a round hub, as in a real PC fan. */
import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshStandardMaterial, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BLADES = 9;
const ALONG = 12;
const ACROSS = 10;

// Matte, so that no lamp flashes on a blade when it turns.
const skin = new MeshStandardMaterial({ color: '#33415a', roughness: 0.82, metalness: 0 });
const metal = new MeshStandardMaterial({ color: '#aab5c2', roughness: 0.55, metalness: 0.7 });

/** One wing of a fan with radius 1 that faces +z. */
function wing(turn: number): BufferGeometry {
  const spots: number[] = [];
  const order: number[] = [];
  for (const face of [1, -1]) {
    const first = spots.length / 3;
    for (let i = 0; i <= ALONG; i++) {
      const out = i / ALONG;
      const radius = 0.24 + out * 0.74;
      // It leans forward towards the tip, gets flatter, and its corners are round.
      const lean = 0.62 * out ** 1.6;
      const round = Math.sqrt(1 - Math.max(0, (out - 0.86) / 0.14) ** 2 * 0.72);
      const width = (0.62 - out * 0.08) * round;
      const pitch = 0.3 - out * 0.12;
      for (let j = 0; j <= ACROSS; j++) {
        const part = j / ACROSS;
        const angle = turn - lean + (part - 0.5) * width;
        // Thick near the front edge, and sharp at the back.
        const thick = 0.052 * (1 - out * 0.45) * Math.sqrt(part) * (1 - part) * (i === ALONG ? 0 : 1);
        const bow = 0.05 * (1 - (part * 2 - 1) ** 2);
        spots.push(Math.cos(angle) * radius, Math.sin(angle) * radius, (0.5 - part) * pitch * round + bow + face * thick);
      }
    }
    const row = ACROSS + 1;
    for (let i = 0; i < ALONG; i++) {
      for (let j = 0; j < ACROSS; j++) {
        const [a, b, c, d] = [first + i * row + j, first + (i + 1) * row + j, first + (i + 1) * row + j + 1, first + i * row + j + 1];
        if (face > 0) order.push(a, b, c, a, c, d);
        else order.push(a, c, b, a, d, c);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(spots, 3));
  geometry.setIndex(order);
  geometry.computeVertexNormals();
  return geometry;
}

const plain = (geometry: BufferGeometry) => {
  geometry.deleteAttribute('uv');
  return geometry;
};
let shapes: { wings: BufferGeometry; trim: BufferGeometry } | undefined;

function shape() {
  if (shapes) return shapes;
  const hub = new LatheGeometry([[0.27, -0.14], [0.27, 0.1], [0.262, 0.135], [0.24, 0.158], [0.2, 0.168], [0, 0.172]].map(([x, y]) => new Vector2(x, y)), 40).rotateX(Math.PI / 2);
  shapes = {
    wings: mergeGeometries([...Array.from({ length: BLADES }, (_, index) => wing((index * Math.PI * 2) / BLADES)), plain(hub)]),
    // A brushed cap and a thin ring, as on the sticker of a real one.
    trim: mergeGeometries([plain(new CylinderGeometry(0.125, 0.13, 0.014, 32).rotateX(Math.PI / 2).translate(0, 0, 0.177)), plain(new TorusGeometry(0.2, 0.006, 6, 40).translate(0, 0, 0.17))]),
  };
  return shapes;
}

/** Blades that face +z. Turn them with rotation.z; `depth` makes them flatter. */
export function buildBlades(radius: number, depth = 1): Group {
  const { wings, trim } = shape();
  const rotor = new Group();
  rotor.add(new Mesh(wings, skin), new Mesh(trim, metal));
  for (const piece of rotor.children) {
    piece.scale.set(radius, radius, radius * depth);
    piece.receiveShadow = true;
  }
  return rotor;
}
