import * as THREE from 'three';
import type { Uniforms, WeatherUniforms } from './types.ts';

interface PictureOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  uniforms: Uniforms & Pick<WeatherUniforms, 'uAir'>;
  on: boolean;
}
type Target = THREE.WebGLRenderTarget;
type SceneHook = THREE.Scene['onBeforeRender'];
interface Buffers {
  __webglFramebuffer?: WebGLFramebuffer;
  __webglMultisampledFramebuffer?: WebGLFramebuffer;
}

const FULL = `varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const LINEAR = `vec3 light(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }`;
const LEVELS = 5;

export interface Picture {
  share: Uniforms;
  grab(): void;
  hook(): void;
  ready(): Promise<void>;
  readonly on: boolean;
  dispose(): void;
}

export function createPicture({ renderer, scene, uniforms, on }: PictureOptions): Picture {
  const gl = renderer.getContext() as WebGL2RenderingContext,
    size = new THREE.Vector2(),
    flat = new THREE.Camera();
  const samples = Math.min(4, renderer.capabilities.maxSamples);
  let page: Target | null = null,
    copy: Target | null = null,
    behind: THREE.DepthTexture | null = null,
    small: Target[] = [],
    used: Target | null = null,
    held = false,
    before: SceneHook | null = null,
    after: SceneHook | null = null;
  const share = {
    uScreen: { value: null as THREE.Texture | null },
    uScreenDepth: { value: null as THREE.Texture | null },
    uScreenSize: { value: new THREE.Vector3(1, 1, 0) },
  };

  const quad = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    ),
  );
  quad.frustumCulled = false;
  const plain = {
    vertexShader: FULL,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.NoBlending,
  };
  const pick = new THREE.ShaderMaterial({
    name: 'glow pick',
    ...plain,
    uniforms: { uMap: { value: null }, uDot: { value: new THREE.Vector2() } },
    fragmentShader: `
    varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uDot; ${LINEAR}
    void main() {
      vec4 sum = vec4(0.);
      for (int j = -1; j <= 1; j += 2) for (int i = -1; i <= 1; i += 2) {
        vec4 c = texture(uMap, vUv + vec2(float(i), float(j)) * uDot); vec3 l = light(c.rgb) * (1. - c.a);
        float w = 1. / (1. + max(l.r, max(l.g, l.b))); sum += vec4(l * w, w);
      }
      gl_FragColor = vec4(sum.rgb / sum.a, 1.);
    }`,
  });
  const down = new THREE.ShaderMaterial({
    name: 'glow down',
    ...plain,
    uniforms: { uMap: { value: null }, uDot: { value: new THREE.Vector2() } },
    fragmentShader: `
    varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uDot;
    void main() {
      vec3 c = texture(uMap, vUv).rgb * 4.;
      for (int j = -1; j <= 1; j += 2) for (int i = -1; i <= 1; i += 2) c += texture(uMap, vUv + vec2(float(i), float(j)) * uDot).rgb;
      gl_FragColor = vec4(c / 8., 1.);
    }`,
  });
  const up = new THREE.ShaderMaterial({
    name: 'glow up',
    ...plain,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    transparent: true,
    uniforms: { uMap: { value: null }, uDot: { value: new THREE.Vector2() }, uMuch: { value: 1 } },
    fragmentShader: `
    varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uDot; uniform float uMuch;
    void main() {
      vec3 c = vec3(0.);
      for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708; vec2 d = vec2(cos(a), sin(a)); c += texture(uMap, vUv + d * uDot * 2.).rgb + 2. * texture(uMap, vUv + vec2(d.x - d.y, d.x + d.y) * uDot).rgb; }
      gl_FragColor = vec4(c / 12. * uMuch, 1.);
    }`,
  });
  const END = `
    varying vec2 vUv; uniform sampler2D uMap, uGlow; uniform float uMuch;
    float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main() {
      vec3 g = texture(uGlow, vUv).rgb * uMuch; g = pow(1. - exp(-g), vec3(1. / 2.2)); g += (grain(gl_FragCoord.xy) - .5) / 255. * step(.002, g);
      #ifdef ALONE
      gl_FragColor = vec4(max(g, 0.), 1.);
      #else
      vec3 c = texture(uMap, vUv).rgb; gl_FragColor = vec4(1. - (1. - c) * (1. - clamp(g, 0., 1.)), 1.);
      #endif
    }`;
  const end = new THREE.ShaderMaterial({
    name: 'picture',
    ...plain,
    uniforms: { uMap: { value: null }, uGlow: { value: null }, uMuch: { value: 0.9 } },
    fragmentShader: END,
  });
  const over = new THREE.ShaderMaterial({
    name: 'glow over dust',
    ...plain,
    defines: { ALONE: 1 },
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneMinusDstColorFactor,
    blendDst: THREE.OneFactor,
    uniforms: end.uniforms,
    fragmentShader: END,
  });

  function pass(material: THREE.ShaderMaterial, target: Target | null, map: Target | null, dot?: number) {
    const u = material.uniforms;
    if (map) u.uMap.value = map.texture;
    if (map && dot && u.uDot) (u.uDot.value as THREE.Vector2).set(dot / map.width, dot / map.height);
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quad, flat);
  }
  const make = (w: number, h: number) =>
    new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
  function sheet(w: number, h: number, more: THREE.RenderTargetOptions) {
    const t = new THREE.WebGLRenderTarget(w, h, {
      colorSpace: renderer.outputColorSpace as THREE.ColorSpace,
      generateMipmaps: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      ...more,
    });
    t.texture.internalFormat = 'RGBA8';
    return Object.assign(t, { isXRRenderTarget: true });
  }
  function fit() {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, size.x),
      h = Math.max(1, size.y);
    if (page && page.width === w && page.height === h) return;
    drop();
    page = sheet(w, h, { samples, resolveDepthBuffer: false, storeMultisampledDepthBuffer: false });
    page.texture.name = 'the picture';
    for (let i = 0, a = w, b = h; i < LEVELS; i++) {
      a = Math.max(2, a >> 1);
      b = Math.max(2, b >> 1);
      small.push(make(a, b));
    }
  }
  function drop() {
    page?.dispose();
    behind?.dispose();
    copy?.dispose();
    for (const s of small) s.dispose();
    page = copy = behind = null;
    small = [];
    share.uScreen.value = share.uScreenDepth.value = null;
  }

  const buffers = (target: Target) => renderer.properties.get(target) as Buffers;

  function grab() {
    const from = renderer.getRenderTarget(),
      many = from && buffers(from).__webglMultisampledFramebuffer;
    share.uScreenSize.value.z = 0;
    if (!from || !many || from.texture.internalFormat !== 'RGBA8') return false;
    const w = from.width,
      h = from.height;
    if (!copy || copy.width !== w || copy.height !== h) {
      behind?.dispose();
      copy?.dispose();
      behind = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      copy = sheet(w, h, { depthTexture: behind });
      copy.texture.colorSpace = THREE.NoColorSpace;
      copy.texture.name = 'behind the water';
      renderer.initRenderTarget(copy);
      renderer.setRenderTarget(from);
      share.uScreen.value = copy.texture;
      share.uScreenDepth.value = behind;
    }
    const to = buffers(copy).__webglFramebuffer ?? null;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, many);
    share.uScreenSize.value.set(w, h, 1);
    return true;
  }

  function glow(from: Target) {
    const tidy = renderer.autoClear,
      reset = renderer.info.autoReset,
      auto = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    renderer.shadowMap.autoUpdate = false;
    pass(pick, small[0], from, 1);
    for (let i = 1; i < LEVELS; i++) pass(down, small[i], small[i - 1], 1);
    for (let i = LEVELS - 1; i > 0; i--) {
      up.uniforms.uMuch.value = i === LEVELS - 1 ? 0.9 : 1;
      pass(up, small[i - 1], small[i], 0.5);
    }
    end.uniforms.uGlow.value = small[0].texture;
    renderer.autoClear = tidy;
    renderer.info.autoReset = reset;
    renderer.shadowMap.autoUpdate = auto;
  }
  function lay(material: THREE.ShaderMaterial, from: Target | null) {
    const tidy = renderer.autoClear,
      reset = renderer.info.autoReset,
      auto = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    renderer.shadowMap.autoUpdate = false;
    pass(material, null, from);
    renderer.autoClear = tidy;
    renderer.info.autoReset = reset;
    renderer.shadowMap.autoUpdate = auto;
  }

  function hook() {
    if (!on || before) return;
    const first: SceneHook = scene.onBeforeRender,
      last: SceneHook = scene.onAfterRender;
    before = first;
    after = last;
    scene.onBeforeRender = function (...given: Parameters<SceneHook>) {
      const [r, , camera, target] = given;
      first.apply(this, given);
      used = null;
      held = false;
      if (target || !(camera instanceof THREE.PerspectiveCamera)) return;
      fit();
      held = true;
      used = r.getRenderTarget();
      if (!used) r.setRenderTarget((used = page));
    };
    scene.onAfterRender = function (...given: Parameters<SceneHook>) {
      const [r] = given,
        mine = held && used === page,
        from = used,
        storm = held && used !== page;
      held = false;
      last.apply(this, given);
      if (mine && page) {
        r.setRenderTarget(null);
        glow(page);
        end.uniforms.uMuch.value = 0.9;
        lay(end, page);
        r.setRenderTarget(null);
      } else if (storm && from?.texture) {
        glow(from);
        end.uniforms.uMuch.value = 0.9 * uniforms.uAir.value.g;
        lay(over, null);
        r.setRenderTarget(null);
      }
    };
  }
  async function ready(): Promise<void> {
    if (!on) return;
    await Promise.all([pick, down, up].map((m) => ask(m, make(2, 2))).concat([end, over].map((m) => ask(m, null))));
  }
  function ask(material: THREE.ShaderMaterial, target: Target | null) {
    const q = new THREE.Mesh(quad.geometry, material),
      t = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const p = renderer.compileAsync(q, flat).catch(() => {});
    renderer.setRenderTarget(t);
    return p.then(() => target?.dispose());
  }

  return {
    share,
    grab,
    hook,
    ready,
    get on() {
      return on;
    },
    dispose() {
      if (before && after) {
        scene.onBeforeRender = before;
        scene.onAfterRender = after;
      }
      drop();
      quad.geometry.dispose();
      for (const m of [pick, down, up, end, over]) m.dispose();
    },
  };
}
