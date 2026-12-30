/** The body of the rocket robot: polished enamel with metal rings, swept fins, an engine bell and a real-looking flame. */
import { AdditiveBlending, BufferGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Shape, SphereGeometry, SplineCurve, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, mesh } from './robot';

/** The outline from the engine to the tip: radius, height. */
const outline = new SplineCurve([[0.33, 0.3], [0.46, 0.55], [0.55, 0.92], [0.53, 1.3], [0.4, 1.68], [0.2, 1.98], [0.035, 2.14]].map(([x, y]) => new Vector2(x, y))).getPoints(72);
const wide = (y: number) => outline.reduce((best, spot) => (Math.abs(spot.y - y) < Math.abs(best.y - y) ? spot : best)).x;
const turned = (from: number, to: number, more = 0) => new LatheGeometry(outline.filter(({ y }) => y >= from && y <= to).map(({ x, y }) => new Vector2(x + more, y)), 56);
const hoop = (y: number, thick: number, more = 0) => new TorusGeometry(wide(y) + more, thick, 10, 56).rotateX(Math.PI / 2).translate(0, y, 0);
const join = (parts: BufferGeometry[]) => mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));

const facing = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Upright like the rocket, but turned to the camera.
    vec4 spot = modelViewMatrix * vec4(0.0, position.y, 0.0, 1.0);
    spot.x += position.x * length(modelMatrix[0].xyz);
    gl_Position = projectionMatrix * spot;
  }
`;
const flat = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const burning = /* glsl */ `
  uniform float clock;
  varying vec2 vUv;
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float smoke(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x), mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), f.x), f.y);
  }
  float whirl(vec2 p) {
    return smoke(p) * 0.55 + smoke(p * 2.1 + 7.3) * 0.3 + smoke(p * 4.3 + 2.1) * 0.15;
  }
  void main() {
    // 0 at the engine, 1 at the end of the flame.
    float down = 1.0 - vUv.y;
    float across = (vUv.x - 0.5) * 2.0;
    float gas = whirl(vec2(across * 3.2, down * 3.4 - clock * 2.6));
    across += (gas - 0.5) * 0.42 * down;
    // Narrow at the bell, a little belly, then a long point.
    float body = mix(0.36, 0.44, smoothstep(0.0, 0.22, down)) * (1.0 - pow(down, 1.7));
    float inside = 1.0 - abs(across) / max(body, 0.001);
    float heat = clamp(inside, 0.0, 1.0) * (1.0 - down * 0.55) + (gas - 0.5) * 0.5 * smoothstep(0.05, 0.6, down);
    vec3 color = mix(vec3(0.75, 0.07, 0.01), vec3(1.0, 0.34, 0.04), smoothstep(0.05, 0.32, heat));
    color = mix(color, vec3(1.0, 0.76, 0.3), smoothstep(0.28, 0.55, heat));
    color = mix(color, vec3(1.0, 0.96, 0.86) * 1.25, smoothstep(0.5, 0.82, heat));
    // Blue where the gas leaves the engine.
    color = mix(color, vec3(0.3, 0.55, 1.0), (1.0 - smoothstep(0.02, 0.2, down)) * (1.0 - smoothstep(0.25, 0.7, inside)) * 0.75);
    float alpha = smoothstep(0.0, 0.34, heat) * smoothstep(0.0, 0.16, inside) * (1.0 - smoothstep(0.62, 1.0, down + (gas - 0.5) * 0.35));
    gl_FragColor = vec4(color, alpha * 0.96);
    #include <colorspace_fragment>
  }
`;
const warmth = /* glsl */ `
  uniform float clock;
  varying vec2 vUv;
  void main() {
    float away = length(vUv - 0.5) * 2.0;
    float light = pow(max(0.0, 1.0 - away), 2.2) * (0.62 + 0.05 * sin(clock * 5.0));
    gl_FragColor = vec4(vec3(1.0, 0.42, 0.12) * light, light);
    #include <colorspace_fragment>
  }
`;

export function buildRocket() {
  const white = new MeshPhysicalMaterial({ color: '#eef1f6', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
  const red = new MeshPhysicalMaterial({ color: '#d42a20', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
  const chrome = new MeshStandardMaterial({ color: '#d5dce4', roughness: 0.18, metalness: 0.95 });
  const gold = new MeshStandardMaterial({ color: '#f2b632', roughness: 0.25, metalness: 0.85 });
  const iron = new MeshStandardMaterial({ color: '#3a414d', roughness: 0.38, metalness: 0.9, side: 2 });
  const group = new Group();

  group.add(mesh(turned(0.29, 1.62), white), mesh(join([turned(1.6, 2.2, 0.002), turned(0.4, 0.56, 0.004)]), red));

  // Rings where the sections meet, and a row of rivets under each.
  const rivets = [0.64, 1.52].flatMap((y) => Array.from({ length: 24 }, (_, index) => {
    const angle = (index / 24) * Math.PI * 2;
    return new SphereGeometry(0.0125, 8, 6).translate(Math.cos(angle) * wide(y), y, Math.sin(angle) * wide(y));
  }));
  group.add(
    mesh(join([hoop(1.61, 0.022), hoop(0.31, 0.03), new CylinderGeometry(0.008, 0.02, 0.22, 10).translate(0, 2.22, 0), new SphereGeometry(0.03, 14, 10).translate(0, 2.34, 0), ...rivets]), chrome),
    mesh(join([hoop(0.57, 0.018), hoop(0.39, 0.018)]), gold),
  );

  // The frame of the screen: chrome outside, set into the body.
  group.add(mesh(box(0.74, 0.5, 0.26, 0.11), chrome, 0, 1.05, 0.44));

  // Swept fins, thick at the body and round at the edge.
  const side = new Shape();
  side.moveTo(0.4, 0.98);
  side.bezierCurveTo(0.62, 0.88, 0.86, 0.66, 0.92, 0.3);
  side.lineTo(0.95, 0.04);
  side.bezierCurveTo(0.88, 0.02, 0.84, 0.05, 0.8, 0.14);
  side.bezierCurveTo(0.7, 0.32, 0.52, 0.36, 0.3, 0.36);
  side.closePath();
  const fin = new ExtrudeGeometry(side, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 5, curveSegments: 20 }).translate(0, 0, -0.0175);
  for (const turn of [0, 1, 2]) {
    const piece = mesh(fin, red);
    piece.rotation.y = Math.PI / 2 + (turn * Math.PI * 2) / 3;
    group.add(piece);
  }

  // The engine bell.
  const bell = [[0.14, 0.32], [0.13, 0.24], [0.17, 0.16], [0.225, 0.07], [0.25, 0.02], [0.235, 0.02], [0.2, 0.08]].map(([x, y]) => new Vector2(x, y));
  group.add(mesh(new LatheGeometry(bell, 40), iron), mesh(new TorusGeometry(0.245, 0.012, 8, 40).rotateX(Math.PI / 2).translate(0, 0.02, 0), chrome));

  // The fire is drawn by the graphics card: hot gas that streams down, whirls and thins out. It always faces the camera.
  const clock = { value: 0 };
  const fire = new Mesh(new PlaneGeometry(0.95, 1).translate(0, -0.5, 0), new ShaderMaterial({ uniforms: { clock }, vertexShader: facing, fragmentShader: burning, transparent: true, depthWrite: false }));
  fire.position.y = 0.1;
  fire.scale.y = 0.72;
  fire.frustumCulled = false;
  fire.raycast = () => {};
  fire.renderOrder = 4;
  // Its light on the pad and inside the bell.
  const shine = new Mesh(new CircleGeometry(0.62, 40).rotateX(-Math.PI / 2), new ShaderMaterial({ uniforms: { clock }, vertexShader: flat, fragmentShader: warmth, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  shine.position.y = -0.41;
  shine.raycast = () => {};
  shine.renderOrder = 3;
  const throat = new Mesh(new CircleGeometry(0.17, 28).rotateX(Math.PI / 2).translate(0, 0.1, 0), new MeshBasicMaterial({ color: '#ffd9a0' }));
  group.add(fire, shine, throat);

  return {
    group,
    burn(time: number) {
      clock.value = time % 600;
    },
  };
}
