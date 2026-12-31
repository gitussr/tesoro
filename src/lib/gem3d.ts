/** A cut gem in real 3D that turns slowly, so that its facets flash. Loaded on demand, because Three.js is large. */
import { BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, MathUtils, Mesh, MeshPhysicalMaterial, NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { realistic } from './surfaces';

export interface Gem {
  /** A fast turn, for the moment when it arrives. */
  whirl(): void;
}

type Point = [number, number, number];

/** The cut: a flat top, a ring of triangles around it, and long facets down to the point. Each facet has its own blue. */
function cut(): BufferGeometry {
  const SIDES = 8;
  const ring = (radius: number, y: number, shift = 0): Point[] =>
    Array.from({ length: SIDES }, (_, index) => {
      const angle = ((index + shift) / SIDES) * Math.PI * 2;
      return [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
    });
  const top = ring(0.62, 0.66, 0.5);
  const wide = ring(1.04, 0.24);
  const middle = ring(0.6, -0.36, 0.5);
  const crown: Point = [0, 0.66, 0];
  const tip: Point = [0, -1.04, 0];

  const points: number[] = [];
  const shades: number[] = [];
  const facet = (shade: string, ...corners: Point[]) => {
    points.push(...corners.flat());
    const { r, g, b } = new Color(shade);
    for (const _ of corners) shades.push(r, g, b);
  };
  for (let index = 0; index < SIDES; index++) {
    const next = (index + 1) % SIDES;
    const even = index % 2 === 0;
    facet('#dbe8ff', crown, top[index]!, top[next]!);
    facet(even ? '#9dc0ff' : '#7fabff', top[index]!, wide[index]!, wide[next]!);
    facet(even ? '#5f95ff' : '#b9d2ff', top[index]!, wide[next]!, top[next]!);
    facet(even ? '#2f6bff' : '#5a90ff', wide[next]!, wide[index]!, middle[index]!);
    facet(even ? '#1f4fd8' : '#7aa8ff', wide[next]!, middle[index]!, middle[next]!);
    facet(even ? '#3f7bff' : '#1b46c4', middle[next]!, middle[index]!, tip);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(shades, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Puts the gem in place of the drawing in `host`. Throws when the browser has no WebGL. */
export function showGem(host: HTMLElement): Gem {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';

  const scene = new Scene();
  realistic(renderer, scene, { sky: '#ffffff', ground: '#3f6fe0', sun: '#fff1cf', strength: 1 });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const camera = new PerspectiveCamera(22, 1.04, 0.1, 20);
  camera.position.set(0, 1.35, 6);
  camera.lookAt(0, 0, 0);

  const gem = new Mesh(cut(), new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 }));
  gem.rotation.z = 0.12;
  const key = new DirectionalLight('#ffffff', 3.2);
  key.position.set(-3, 4, 5);
  const side = new DirectionalLight('#8fd0ff', 2);
  side.position.set(5, 0, 2);
  // The lower facets look down, so they need a light of their own.
  const below = new DirectionalLight('#cfe0ff', 2.2);
  below.position.set(-1, -3, 5);
  scene.add(gem, key, side, below);

  let frame = 0;
  let last = 0;
  let speed = 0.9;
  function draw(time: number) {
    frame = requestAnimationFrame(draw);
    const delta = Math.min(0.05, (time - last) / 1000 || 0.016);
    last = time;
    speed = MathUtils.damp(speed, 0.9, 2.2, delta);
    gem.rotation.y += speed * delta;
    gem.position.y = 0.16 + Math.sin(time / 600) * 0.05;
    renderer.render(scene, camera);
  }

  const resize = () => {
    const { clientWidth, clientHeight } = host;
    if (!clientWidth) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  };
  const drawing = host.querySelector<SVGElement>('[data-gem-drawing]')!;
  host.append(canvas);
  drawing.style.visibility = 'hidden';
  resize();
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry!.isIntersecting) frame = requestAnimationFrame(draw);
  }).observe(host);
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    drawing.style.visibility = '';
  });
  return { whirl: () => void (speed = 16) };
}
