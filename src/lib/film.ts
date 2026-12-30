/** The film look of the garage: a soft glow on real light sources, film contrast, cool shadows, warm highlights, a lens vignette and fine grain. */
import { HalfFloatType, ShaderMaterial, Vector2, WebGLRenderTarget, type Camera, type Scene, type Texture, type WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const grade = {
  uniforms: { tDiffuse: { value: null as Texture | null }, glow: { value: null as Texture | null }, glowing: { value: 1 }, exposure: { value: 0.98 }, alarm: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D glow;
    uniform float glowing;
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
      color = film(max(color + texture2D(glow, vUv).rgb * glowing, 0.0));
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
  /** For slow machines: 0 is everything, 1 has softer edges, 2 is also without the glow. */
  lighten(level: 0 | 1 | 2): void;
}

/** The passes are drawn by hand: only the scene itself needs smooth edges, and those are what costs time. */
export function createFilm(renderer: WebGLRenderer, scene: Scene, camera: Camera): Film {
  const shot = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
  // The glow is so soft that it is made from a quarter of the pixels.
  const small = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
  // A lamp mirrored in metal is hundreds of times brighter than paper. Without a limit, one such spot flares and flickers.
  const shrink = new FullScreenQuad(new ShaderMaterial({
    uniforms: { tDiffuse: { value: shot.texture } },
    vertexShader: grade.vertexShader,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      varying vec2 vUv;
      void main() {
        gl_FragColor = min(texture2D(tDiffuse, vUv), vec4(2.2));
      }
    `,
    depthTest: false,
    depthWrite: false,
  }));
  // Only what is brighter than white paper glows.
  const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.09, 0.45, 1.5);
  const look = new ShaderMaterial({ ...grade, depthTest: false, depthWrite: false });
  look.uniforms.tDiffuse!.value = shot.texture;
  look.uniforms.glow!.value = bloom.renderTargetsHorizontal[0]!.texture;
  const print = new FullScreenQuad(look);
  let glowing = true;
  return {
    size(width, height, ratio) {
      const [w, h] = [Math.floor(width * ratio), Math.floor(height * ratio)];
      shot.setSize(w, h);
      small.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      bloom.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    },
    shoot(alarm) {
      look.uniforms.alarm!.value = alarm;
      renderer.setRenderTarget(shot);
      renderer.render(scene, camera);
      if (glowing) {
        renderer.setRenderTarget(small);
        shrink.render(renderer);
        bloom.render(renderer, small, small, 0, false);
      }
      renderer.setRenderTarget(null);
      print.render(renderer);
    },
    lighten(level) {
      glowing = level < 2;
      look.uniforms.glowing!.value = glowing ? 1 : 0;
      const samples = level ? 2 : 4;
      if (shot.samples !== samples) {
        shot.samples = samples;
        shot.dispose();
      }
    },
  };
}
