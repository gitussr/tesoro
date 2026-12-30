/** What one sees of a broken component: no light, no movement, soot, black smoke and now and then a few sparks. */
import { Box3, CanvasTexture, Color, Group, InstancedMesh, BoxGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, type Material } from 'three';

const PUFFS = 20;
const SPARKS = 22;
/** Seconds from one shower of sparks to the next. */
const PAUSE = 1.9;
const random = (seed: number) => Math.abs(Math.sin(seed * 127.1 + 11.7) * 43758.5453) % 1;

/* ---------- Without power ---------- */

const dead = new Map<Material, Material>();
function withoutPower(material: Material): Material {
  let copy = dead.get(material);
  if (copy) return copy;
  copy = material.clone();
  if (copy instanceof MeshStandardMaterial) {
    copy.color.multiplyScalar(0.34);
    copy.emissive.set('#000000');
    copy.roughness = Math.max(copy.roughness, 0.85);
    copy.metalness *= 0.4;
  } else if (copy instanceof MeshBasicMaterial) {
    // A print keeps a little of its color, a lamp goes out.
    copy.color.multiplyScalar(copy.map ? 0.32 : 0.07);
  }
  dead.set(material, copy);
  return copy;
}
/** Switches a thing off. The result switches it on again. */
export function cutPower(thing: Object3D): () => void {
  const before: [Mesh, Material | Material[], boolean][] = [];
  thing.traverse((item) => {
    if (!(item instanceof Mesh)) return;
    before.push([item, item.material, item.visible]);
    if (Array.isArray(item.material)) item.material = item.material.map(withoutPower);
    else if (item.material.type === 'ShaderMaterial') item.visible = false;
    else item.material = withoutPower(item.material);
  });
  return () => before.forEach(([item, material, visible]) => {
    item.material = material;
    item.visible = visible;
  });
}

/* ---------- Smoke and sparks ---------- */

let smokeMap: CanvasTexture | undefined;
/** A lumpy cloud: black, with a grey edge where the light catches it, so that it also reads on a dark board. */
function smoke(): CanvasTexture {
  if (smokeMap) return smokeMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const pen = canvas.getContext('2d')!;
  for (let index = 0; index < 34; index++) {
    const angle = random(index) * Math.PI * 2;
    const far = Math.sqrt(random(index + 50)) * 66;
    const size = 26 + random(index + 90) * 30;
    const [x, y] = [128 + Math.cos(angle) * far, 128 + Math.sin(angle) * far];
    const tone = Math.round(44 + random(index + 130) * 26 + Math.max(0, 128 - y) * 1.15);
    const soft = pen.createRadialGradient(x, y - size * 0.2, 0, x, y, size);
    soft.addColorStop(0, `rgb(${tone} ${tone} ${tone + 5} / 0.5)`);
    soft.addColorStop(0.55, `rgb(${tone * 0.6} ${tone * 0.6} ${tone * 0.66} / 0.32)`);
    soft.addColorStop(1, 'rgb(10 10 12 / 0)');
    pen.fillStyle = soft;
    pen.fillRect(0, 0, 256, 256);
  }
  smokeMap = new CanvasTexture(canvas);
  smokeMap.colorSpace = SRGBColorSpace;
  return smokeMap;
}

export interface Wreck {
  group: Group;
  move(age: number): void;
  dispose(): void;
}

/** Smoke and sparks for a part, which stands in the scene already. */
export function buildWreck(part: Object3D): Wreck {
  const group = new Group();
  const box = new Box3().setFromObject(part);
  const middle = box.getCenter(new Vector3());
  const top = Math.min(box.max.y, 3) * 0.88;
  const wide = Math.min(1.1, (box.max.x - box.min.x) * 0.22);

  const puffs = Array.from({ length: PUFFS }, () => {
    const puff = new Sprite(new SpriteMaterial({ map: smoke(), transparent: true, opacity: 0, depthWrite: false }));
    puff.raycast = () => {};
    puff.renderOrder = 3;
    group.add(puff);
    return puff;
  });
  const hot = new Color('#8a4a22');
  const cold = new Color('#ffffff');

  // Thin streaks that point the way they fly.
  const sparks = new InstancedMesh(new BoxGeometry(0.05, 0.05, 1), new MeshBasicMaterial({ color: new Color(2.1, 1.15, 0.36), fog: false }), SPARKS);
  sparks.frustumCulled = false;
  sparks.raycast = () => {};
  group.add(sparks);
  const streak = new Object3D();
  const speed = new Vector3();

  return {
    group,
    move(age) {
      puffs.forEach((puff, index) => {
        const way = age * 0.26 - index / PUFFS;
        const rise = MathUtils.euclideanModulo(way, 1);
        const seed = index + Math.floor(way) * 31;
        const drift = Math.sin(rise * 3 + index) * 0.28 * rise;
        puff.position.set(middle.x + (random(seed) - 0.5) * wide * (1 + rise) + drift + rise * 0.55, top + rise ** 0.85 * 4, middle.z + (random(seed + 7) - 0.5) * wide);
        puff.scale.setScalar(0.9 + rise ** 0.8 * 2.7);
        puff.material.rotation = random(seed + 3) * 6.28 + rise * (index % 2 ? 0.7 : -0.7);
        // Before the first round a puff has not left the part yet.
        puff.material.opacity = way < 0 ? 0 : MathUtils.smoothstep(rise, 0, 0.1) * (1 - MathUtils.smoothstep(rise, 0.45, 1)) * 0.85;
        puff.material.color.lerpColors(hot, cold, MathUtils.smoothstep(rise, 0, 0.16));
      });
      const round = Math.floor(age / PAUSE);
      for (let index = 0; index < SPARKS; index++) {
        const seed = index + round * 57;
        // The first shower is the largest one.
        const active = round === 0 || index < 9 + random(round) * 7;
        const time = age - round * PAUSE - random(seed) * 0.4;
        const life = 0.45 + random(seed + 1) * 0.5;
        const angle = random(seed + 2) * Math.PI * 2;
        const out = 0.7 + random(seed + 3) * 1.9;
        const up = 1.6 + random(seed + 4) * 2.8;
        speed.set(Math.cos(angle) * out, up - 9 * time, Math.sin(angle) * out);
        streak.position.set(middle.x + speed.x * time, top + up * time - 4.5 * time * time, middle.z + speed.z * time);
        const seen = active && time > 0 && time < life && streak.position.y > 0.08;
        streak.scale.set(1, 1, 1).multiplyScalar(seen ? 1 - (time / life) * 0.6 : 0);
        streak.scale.z *= 0.08 + speed.length() * 0.06;
        streak.lookAt(streak.position.x + speed.x, streak.position.y + speed.y, streak.position.z + speed.z);
        streak.updateMatrix();
        sparks.setMatrixAt(index, streak.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      puffs.forEach((puff) => puff.material.dispose());
      sparks.geometry.dispose();
      (sparks.material as Material).dispose();
      sparks.dispose();
    },
  };
}
