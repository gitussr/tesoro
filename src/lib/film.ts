/** The film look of the garage: a soft glow on real light sources, film contrast, cool shadows, warm highlights, a lens vignette and fine grain. */
import { HalfFloatType, Vector2, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const grade = {
  uniforms: { tDiffuse: { value: null }, exposure: { value: 0.98 }, alarm: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float exposure;
    uniform float alarm;
    varying vec2 vUv;

    // The ACES film curve, the same one that three.js uses.
    vec3 film(vec3 color) {
      const mat3 into = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
      const mat3 back = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      color = into * (color * exposure / 0.6);
      color = (color * (color + 0.0245786) - 0.000090537) / (color * (0.983729 * color + 0.4329510) + 0.238081);
      return clamp(back * color, 0.0, 1.0);
    }
    float noise(vec2 at) {
      return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 off = vUv - 0.5;
      float edge = dot(off, off);
      // The colours part a little at the edge of the lens.
      vec2 split = off * edge * 0.0025;
      vec3 color = vec3(texture2D(tDiffuse, vUv + split).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - split).b);
      color = film(max(color, 0.0));
      color = mix(color * 12.92, 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, color));

      // The green of the board leans towards teal.
      float green = max(0.0, color.g - max(color.r, color.b));
      color += vec3(0.0, -0.2, 0.3) * green;
      // Cool shadows and warm highlights.
      float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color += vec3(-0.018, 0.004, 0.03) * (1.0 - smoothstep(0.0, 0.5, light));
      color *= mix(vec3(1.0), vec3(1.045, 1.0, 0.93), smoothstep(0.45, 0.95, light));
      // Richer colours, and deeper contrast around the middle.
      color = clamp(mix(vec3(light), color, 1.22), 0.0, 1.0);
      color = mix(color, color * color * (3.0 - 2.0 * color), 0.32);
      // A mistake turns the room red for a moment.
      color = mix(color, color * vec3(1.18, 0.78, 0.76), alarm * smoothstep(0.02, 0.3, edge));

      color *= 1.0 - smoothstep(0.12, 0.62, edge) * 0.62;
      // Grain that stands still: it hides bands in the shadows, and never flickers.
      color += (noise(vUv * 917.0) - 0.5) * 0.016;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

export interface Film {
  size(width: number, height: number, ratio: number): void;
  /** `alarm` is 0 to 1. */
  shoot(alarm: number): void;
  /** For slow machines: without the glow. */
  lighten(): void;
}

export function createFilm(renderer: WebGLRenderer, scene: Scene, camera: Camera): Film {
  const composer = new EffectComposer(renderer, new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 }));
  // Only what is brighter than white paper glows.
  const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.09, 0.45, 1.5);
  // A quarter of the pixels is enough for something this soft.
  const full = bloom.setSize.bind(bloom);
  bloom.setSize = (width, height) => full(Math.ceil(width / 2), Math.ceil(height / 2));
  // A lamp mirrored in metal is hundreds of times brighter than paper. Without a limit, one such spot flares and flickers.
  const sieve = bloom.materialHighPassFilter;
  sieve.fragmentShader = sieve.fragmentShader.replace('texture2D( tDiffuse, vUv )', 'min(texture2D( tDiffuse, vUv ), vec4(2.2))');
  const look = new ShaderPass(grade);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(look);
  return {
    size(width, height, ratio) {
      composer.setPixelRatio(ratio);
      composer.setSize(width, height);
    },
    shoot(alarm) {
      look.uniforms.alarm!.value = alarm;
      composer.render();
    },
    lighten() {
      bloom.enabled = false;
    },
  };
}
