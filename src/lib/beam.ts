/** The beam that carries a finished job away: blue energy that streams upwards, thousands of tiny sparks in a spiral, and a wave over the board. */
import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, Group, Mesh, PlaneGeometry, Points, ShaderMaterial } from 'three';

const HIGH = 13;
const WIDE = 1.75;

const noise = /* glsl */ `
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
`;

export interface Beam {
  group: Group;
  /** `age` runs from 0 to 1 over the whole launch; outside of it nothing is drawn. */
  play(age: number, time: number): void;
}

export function buildBeam(count = 2200): Beam {
  const group = new Group();
  group.visible = false;
  const age = { value: 0 };
  const clock = { value: 0 };
  const settings = { transparent: true, depthWrite: false, blending: AdditiveBlending };

  // Two walls of light. The inner one is thin and bright.
  const wall = (radius: number, strength: number, lines: number) => {
    const mesh = new Mesh(new CylinderGeometry(radius * 0.86, radius, HIGH, 56, 1, true).translate(0, HIGH / 2, 0), new ShaderMaterial({
      ...settings,
      side: 2,
      uniforms: { age, clock, strength: { value: strength }, lines: { value: lines } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vEye;
        void main() {
          vUv = uv;
          vec4 spot = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vEye = -spot.xyz;
          gl_Position = projectionMatrix * spot;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float age;
        uniform float clock;
        uniform float strength;
        uniform float lines;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vEye;
        ${noise}
        void main() {
          // It grows from the board to the top, and leaves the same way.
          float grown = smoothstep(vUv.y - 0.12, vUv.y + 0.02, age * 5.0) * (1.0 - smoothstep(vUv.y - 0.1, vUv.y + 0.15, (age - 0.8) * 7.0));
          float side = 1.0 - abs(dot(normalize(vN), normalize(vEye)));
          float turn = vUv.x + vUv.y * 0.22 - clock * 0.05;
          float around = abs(fract(turn) - 0.5) * 2.0;
          float streak = smoke(vec2(around * lines, vUv.y * 3.0 - clock * 3.2));
          float fine = smoke(vec2(around * lines * 3.1, vUv.y * 7.0 - clock * 6.0));
          float energy = pow(streak, 2.4) * 1.3 + pow(fine, 4.0) * 0.9 + pow(side, 2.5) * 0.5 + 0.06;
          energy *= mix(1.25, 0.3, vUv.y) * grown * strength;
          vec3 color = mix(vec3(0.01, 0.1, 1.0), vec3(0.04, 0.42, 1.0), clamp(energy * 1.3, 0.0, 1.0));
          color = mix(color, vec3(0.45, 0.8, 1.0), smoothstep(0.7, 1.3, energy) * 0.6);
          energy = min(energy, 0.95);
          gl_FragColor = vec4(color * energy, energy);
          #include <colorspace_fragment>
        }
      `,
    }));
    mesh.raycast = () => {};
    mesh.renderOrder = 5;
    return mesh;
  };

  // Tiny sparks: they are drawn in from the board, then race upwards around the beam.
  const seeds = new Float32Array(count * 4).map((_, index) => Math.abs(Math.sin(index * 127.1 + 3.7) * 43758.5453) % 1);
  const dust = new BufferGeometry();
  dust.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  dust.setAttribute('seed', new BufferAttribute(seeds, 4));
  const sparks = new Points(dust, new ShaderMaterial({
    ...settings,
    uniforms: { age, clock },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float age;
      uniform float clock;
      varying float vLight;
      varying float vHot;
      void main() {
        float life = fract(seed.x + clock * (0.32 + seed.y * 0.5));
        float inward = smoothstep(0.0, 0.3, life);
        float rise = pow(max(0.0, life - 0.2) / 0.8, 1.7);
        float radius = mix(2.6 + seed.z * 2.4, 0.35 + seed.z * 1.45, inward) * (1.0 - rise * 0.25);
        float angle = seed.w * 6.2832 + life * (3.0 + seed.y * 5.0);
        vec3 place = vec3(cos(angle) * radius, 0.12 + rise * ${HIGH.toFixed(1)}, sin(angle) * radius);
        vec4 spot = modelViewMatrix * vec4(place, 1.0);
        gl_Position = projectionMatrix * spot;
        gl_PointSize = clamp((2.0 + seed.y * seed.y * 5.0) * projectionMatrix[1][1] * 7.0 / -spot.z, 1.5, 12.0);
        vLight = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.72, 1.0, life)) * smoothstep(0.0, 0.14, age) * (1.0 - smoothstep(0.84, 1.0, age));
        vHot = seed.z;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLight;
      varying float vHot;
      void main() {
        float grain = 1.0 - smoothstep(0.1, 0.5, length(gl_PointCoord - 0.5));
        vec3 color = mix(vec3(0.12, 0.45, 1.0), vec3(0.75, 0.94, 1.0), vHot * vHot);
        gl_FragColor = vec4(color * 1.7, grain * vLight);
        #include <colorspace_fragment>
      }
    `,
  }));
  sparks.frustumCulled = false;
  sparks.raycast = () => {};
  sparks.renderOrder = 6;

  // The pad below: a rune-like ring that charges, and one wave when the car leaves.
  const pad = new Mesh(new PlaneGeometry(13, 13).rotateX(-Math.PI / 2).translate(0, 0.09, 0), new ShaderMaterial({
    ...settings,
    uniforms: { age, clock },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = (uv - 0.5) * 13.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float age;
      uniform float clock;
      varying vec2 vUv;
      float ring(float away, float at, float thick) {
        return exp(-pow((away - at) / thick, 2.0));
      }
      void main() {
        float away = length(vUv);
        float angle = atan(vUv.y, vUv.x);
        float on = smoothstep(0.0, 0.1, age) * (1.0 - smoothstep(0.86, 1.0, age));
        float dash = step(0.35, fract((angle + clock * 0.5) * 24.0 / 6.2832));
        float light = (ring(away, 2.15, 0.05) + ring(away, 2.42, 0.035) * dash * 0.8 + exp(-away * 0.9) * 0.7) * on;
        // The wave starts when the car takes off.
        float wave = clamp((age - 0.36) / 0.42, 0.0, 1.0);
        light += ring(away, 1.6 + wave * 4.6, 0.12 + wave * 0.3) * (1.0 - wave) * step(0.001, wave) * 1.1;
        vec3 color = mix(vec3(0.05, 0.3, 1.0), vec3(0.5, 0.86, 1.0), clamp(light, 0.0, 1.0));
        gl_FragColor = vec4(color * light, light);
        #include <colorspace_fragment>
      }
    `,
  }));
  pad.raycast = () => {};
  pad.renderOrder = 4;

  group.add(wall(WIDE, 0.72, 9), wall(WIDE * 0.62, 0.42, 6), sparks, pad);
  return {
    group,
    play(now, time) {
      group.visible = now > 0 && now < 1;
      age.value = now;
      clock.value = time % 600;
    },
  };
}
