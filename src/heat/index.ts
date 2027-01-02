import * as T from 'three';
import type { IUniform } from 'three';
import { FULL, DUST, between, fireMap, humMap, type Blend } from './glsl.ts';
import { createBodies } from './body.ts';
import { createCold, type Who } from './cold.ts';
import { createTrail } from './trail.ts';
import { createVeil } from './veil.ts';
import { createPresence, type Presence } from './sound.ts';
import { clamp } from '../animal/random.ts';
import type { WeatherUniforms } from '../world/types.ts';
import type { Dressed, Heat, HeatOptions, HeatUniforms, HeatView } from './types.ts';

export { Stalker } from './stalker.ts';
export { VEILED } from './kinds.ts';
export const SWITCH = 0.34;

const SHOW = `
#include <common>
uniform sampler2D uPlain, uHeat, uGlow, uFire; uniform vec4 uMix, uSet; uniform vec2 uDots; uniform float uSeed, uPlainSide; uniform vec4 uCut;
float hash(vec2 p) { uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y ^ uint(uSeed)) * 1597334673u; n ^= n >> 15; return float(n * 2246822519u) / 4294967295.; }
// Out of focus: many looks on a spiral, each dot turned by its own angle so that no pattern shows.
vec3 soft(sampler2D map, vec2 at, float wide, float turn) {
  vec3 c = texture(map, at).rgb; if (wide < .4) return c; float all = 1.;
  for (int i = 1; i < 22; i++) { float r = sqrt(float(i) / 21.) * wide, a = float(i) * 2.399963 + turn; vec2 q = clamp(at + vec2(cos(a), sin(a)) * r / uDots, vec2(.001), vec2(.999)); c += texture(map, q).rgb; all += 1.; }
  return c / all;
}
void main() {
  vec2 dot_ = gl_FragCoord.xy - uCut.xy, at = dot_ / uDots, mid = at - .5; float turn = hash(dot_ + 7.) * 6.2832, n = hash(dot_) + hash(dot_ + 911.) - 1.;
  vec3 c = vec3(0.);
  if (uMix.y > 0.) {
    vec3 h = soft(uHeat, .5 + mid * (1. - uSet.z), uMix.w, turn);
    // Every column of a sensor is a little off, every dot trembles, most where there is least to see.
    float cold = h.r * uSet.y * (1. + .018 * (hash(vec2(floor(dot_.x), 3.)) - .5)) + n * .0085 * (1. - .6 * h.g), hot = clamp(h.g * uSet.x + n * .010 * step(.02, h.g), 0., 1.);
    c = vec3(1.02, 1., .965) * cold * (1. - .85 * smoothstep(.0, .42, hot)) + texture(uFire, vec2(hot * .99609 + .00195, .5)).rgb;
    vec3 glow = texture(uGlow, .5 + mid * (1. - uSet.z)).rgb * uSet.x; c += (1. - clamp(c, 0., 1.)) * (vec3(.92, .30, .055) * glow.r + vec3(1., .62, .30) * glow.g);
    c *= 1. - .34 * smoothstep(.30, .78, length(mid * vec2(1., .82)));
    c *= uMix.y;
  }
  if (uMix.x > 0.) { vec3 p = soft(uPlain, .5 + mid * (1. - uSet.z * .6), uMix.z, turn); c += mix(vec3(dot(p, vec3(.2126, .7152, .0722))), p, uMix.x * uMix.x) * uMix.x; }
  gl_FragColor = vec4(c, 1.);
}`;
const PICK =
  'uniform sampler2D uMap; uniform vec2 uStep; void main() { vec2 at = gl_FragCoord.xy * uStep * 4.; vec2 g = vec2(0.); for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec3 h = texture(uMap, at + (vec2(i, j) * 2. - 1.) * uStep).rgb; g += vec2(1.7 * h.g * max(0., h.b - .24) / .76, smoothstep(.66, 1., h.g) * .5 * step(.01, h.b)); } gl_FragColor = vec4(g * .25, 0., 1.); }';
const SPREAD =
  'uniform sampler2D uMap; uniform vec2 uStep, uWay; void main() { vec2 at = gl_FragCoord.xy * uStep, c = texture(uMap, at).rg * vec2(.20, .20); for (int i = 1; i < 7; i++) { float k = float(i) - .5 + .5 * step(float(i), 1.); vec2 o = uWay * uStep * float(i); vec2 w = vec2(.20 * exp(-float(i * i) * .10), .20 * exp(-float(i * i) * .10)); c += (texture(uMap, at + o).rg + texture(uMap, at - o).rg) * w; } gl_FragColor = vec4(c, 0., 1.); }';

type Shader<U extends Record<string, IUniform>> = T.ShaderMaterial & { uniforms: U };
type Show = Shader<{
  uPlain: IUniform<T.Texture | null>;
  uHeat: IUniform<T.Texture | null>;
  uGlow: IUniform<T.Texture | null>;
  uFire: IUniform<T.Texture>;
  uMix: IUniform<T.Vector4>;
  uSet: IUniform<T.Vector4>;
  uDots: IUniform<T.Vector2>;
  uCut: IUniform<T.Vector4>;
  uSeed: IUniform<number>;
}>;
type Few = Shader<{ uMap: IUniform<T.Texture | null>; uStep: IUniform<T.Vector2> }>;
type Spread = Shader<{
  uMap: IUniform<T.Texture | null>;
  uStep: IUniform<T.Vector2>;
  uWay: IUniform<T.Vector2>;
}>;
interface Pictures {
  map: T.WebGLRenderTarget;
  small: T.WebGLRenderTarget[];
  w: number;
  h: number;
  dispose(): void;
}

export function createHeat({ renderer, scene, camera, world, quality = 1 }: HeatOptions): Heat {
  const gl = renderer.getContext(),
    light = world.light,
    U: Partial<Pick<WeatherUniforms, 'uFront'>> = world.uniforms ?? {},
    hum = humMap(),
    fire = fireMap();
  const uniforms: HeatUniforms = {
    uHum: { value: hum },
    uCam: { value: new T.Matrix4() },
    uStorm: { value: new T.Vector4(0, 1, 0, 0) },
    uTick: { value: 0 },
    uPixel: { value: 0.001 },
    uSun: light.sunDirection,
    uWarmAt: { value: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 1)) },
    uWarmth: { value: [0, 0, 0, 0] },
  };
  const trail = createTrail({ renderer, quality }),
    bodies = createBodies({ uniforms }),
    cold = createCold({ uniforms, renderer, trail: trail.uniforms }),
    veil = createVeil({ renderer, scene, camera, world, uniforms, quality });
  const own = new WeakMap<T.Object3D, Who>(),
    somebody: Who = { key: 'somebody', own: { uWarm: { value: 0.5 } } },
    size = new T.Vector2(),
    corner = new T.Vector2(),
    port = new T.Vector4(),
    eye = new T.Vector3(),
    way = new T.Vector3(),
    swapped: (Dressed | Dressed['material'])[] = [],
    none: HeatView = { animals: [], people: [], warm: [], storm: 0 };
  let on = false,
    amount = 0,
    zoom = 1,
    wish = 1,
    time = 0,
    thick = 0,
    full = false,
    last = none,
    presence: Presence | null = null;
  let heat: Pictures | null = null,
    plain: T.FramebufferTexture | null = null,
    held = false,
    idle = 0;

  const quad = new T.Mesh(
      new T.BufferGeometry().setAttribute(
        'position',
        new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
      ),
    ),
    flat = new T.Camera(),
    page = { depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending, vertexShader: FULL };
  quad.frustumCulled = false;
  const show = new T.ShaderMaterial({
    name: 'heat show',
    ...page,
    fragmentShader: SHOW,
    uniforms: {
      uPlain: { value: null },
      uHeat: { value: null },
      uGlow: { value: null },
      uFire: { value: fire },
      uMix: { value: new T.Vector4() },
      uSet: { value: new T.Vector4(1, 1, 0, 0) },
      uDots: { value: new T.Vector2() },
      uCut: { value: new T.Vector4() },
      uSeed: { value: 1 },
    },
  }) as Show;
  const pick = new T.ShaderMaterial({
      name: 'heat glow',
      ...page,
      fragmentShader: PICK,
      uniforms: { uMap: { value: null }, uStep: { value: new T.Vector2() } },
    }) as Few,
    spread = new T.ShaderMaterial({
      name: 'heat spread',
      ...page,
      fragmentShader: SPREAD,
      uniforms: { uMap: { value: null }, uStep: { value: new T.Vector2() }, uWay: { value: new T.Vector2() } },
    }) as Spread;
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(null);
  const samples = Math.min(4, gl.getParameter(gl.SAMPLES) as number);
  renderer.setRenderTarget(before);
  const make = (w: number, h: number): Pictures => {
    const map = new T.WebGLRenderTarget(w, h, {
        samples,
        resolveDepthBuffer: false,
        storeMultisampledDepthBuffer: false,
        generateMipmaps: false,
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
      }),
      small = [0, 1].map(
        () =>
          new T.WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), {
            type: T.HalfFloatType,
            format: T.RGFormat,
            depthBuffer: false,
            generateMipmaps: false,
          }),
      );
    map.texture.name = 'heat';
    return {
      map,
      small,
      w,
      h,
      dispose() {
        map.dispose();
        for (const s of small) s.dispose();
      },
    };
  };
  function fit() {
    renderer.getViewport(port).multiplyScalar(renderer.getPixelRatio()).floor();
    size.set(Math.max(1, port.z), Math.max(1, port.w));
    corner.set(port.x, port.y);
    show.uniforms.uCut.value.set(port.x, port.y, 0, 0);
    if (heat && heat.w === size.x && heat.h === size.y) return;
    heat?.dispose();
    plain?.dispose();
    plain = null;
    held = false;
    heat = make(size.x, size.y);
  }
  function pass(material: T.Material, target: T.WebGLRenderTarget | null) {
    const tidy = renderer.autoClear,
      reset = renderer.info.autoReset,
      auto = renderer.shadowMap.autoUpdate;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    renderer.shadowMap.autoUpdate = false;
    quad.material = material;
    try {
      renderer.setRenderTarget(target);
      renderer.render(quad, flat);
    } finally {
      renderer.autoClear = tidy;
      renderer.info.autoReset = reset;
      renderer.shadowMap.autoUpdate = auto;
    }
  }

  const put = (o: Dressed, m: Dressed['material']) => {
    swapped.push(o, o.material);
    o.material = m;
  };
  function wear({ animals = [], people = [], warm = [] }: HeatView, all = false) {
    const mine = new Set<T.Object3D>(),
      who = new Map<T.Object3D, Who>();
    let spots = 0;
    for (const a of animals) {
      const w = bodies.wear(a);
      if (all || a.mesh.visible) put(a.mesh, w.skin);
      if (a.shade) {
        put(a.shade, cold.nothing);
        mine.add(a.shade);
      }
      for (const e of a.eyes ?? []) {
        mine.add(e);
        if (all || e.visible) put(e, w.ball);
      }
      mine.add(a.mesh);
    }
    for (const p of people) who.set((p as { group?: T.Object3D }).group ?? (p as T.Object3D), somebody);
    for (const { object, heat: k = 0.4, at, radius = 0.3 } of warm) {
      if (at) {
        if (spots < 4) {
          uniforms.uWarmAt.value[spots].set(at.x, at.y, at.z, Math.max(radius, 0.01));
          uniforms.uWarmth.value[spots++] = k;
        }
        continue;
      }
      let w = own.get(object!);
      if (!w) own.set(object!, (w = { key: object!.uuid, own: { uWarm: { value: 0 } } }));
      w.own.uWarm.value = k;
      who.set(object!, w);
    }
    while (spots < 4) uniforms.uWarmth.value[spots++] = 0;
    const walk = (o: T.Object3D, w: Who | null) => {
      if (!o.visible && !all) return;
      w = who.get(o) ?? w;
      if ((o as Dressed).material && !mine.has(o))
        put(
          o as Dressed,
          Array.isArray((o as Dressed).material)
            ? ((o as Dressed).material as T.Material[]).map((m) => cold.of(m, w))
            : cold.of((o as Dressed).material as T.Material, w),
        );
      for (const c of o.children) walk(c, w);
    };
    walk(scene, null);
  }
  function bare() {
    for (let i = swapped.length - 2; i >= 0; i -= 2)
      (swapped[i] as Dressed).material = swapped[i + 1] as Dressed['material'];
    swapped.length = 0;
  }

  function draw(c: T.Camera, to: Pictures, lists: HeatView) {
    const auto = renderer.shadowMap.autoUpdate,
      back = scene.background,
      target = renderer.getRenderTarget(),
      tidy = renderer.autoClear,
      colour = renderer.getClearColor(new T.Color()),
      alpha = renderer.getClearAlpha(),
      lines = to.h;
    uniforms.uCam.value.copy(c.matrixWorld);
    uniforms.uPixel.value = 2 / c.projectionMatrix.elements[5] / lines;
    eye.setFromMatrixPosition(c.matrixWorld);
    bodies.update(lists.animals ?? [], c, lines);
    try {
      wear(lists);
      scene.background = null;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(to.map);
      renderer.setClearColor(0x0a0000, 1);
      renderer.autoClear = true;
      renderer.render(scene, c);
    } finally {
      bare();
      scene.background = back;
      renderer.shadowMap.autoUpdate = auto;
      renderer.autoClear = tidy;
      renderer.setClearColor(colour, alpha);
      renderer.setRenderTarget(target);
    }
    try {
      pick.uniforms.uMap.value = to.map.texture;
      pick.uniforms.uStep.value.set(1 / to.w, 1 / to.h);
      pass(pick, to.small[0]);
      const wide = lines / 1080,
        _step = spread.uniforms.uStep.value.set(1 / to.small[0].width, 1 / to.small[0].height);
      spread.uniforms.uMap.value = to.small[0].texture;
      spread.uniforms.uWay.value.set(Math.max(0.7, wide), 0);
      pass(spread, to.small[1]);
      spread.uniforms.uMap.value = to.small[1].texture;
      spread.uniforms.uWay.value.set(0, Math.max(0.7, wide));
      pass(spread, to.small[0]);
    } finally {
      renderer.setRenderTarget(target);
    }
  }
  function lay(from: Pictures, k: Blend, plainMap: T.Texture | null) {
    const u = show.uniforms,
      focus = from.h / 1080;
    u.uHeat.value = from.map.texture;
    u.uGlow.value = from.small[0].texture;
    u.uPlain.value = plainMap ?? from.map.texture;
    u.uDots.value.set(from.w, from.h);
    u.uMix.value.set(plainMap ? k.plain : 0, k.warm, k.blurPlain * 20 * focus, k.blurWarm * 26 * focus);
    u.uSet.value.set(k.gain, k.cold, k.drift, 0);
    u.uSeed.value = ((Math.floor(time * 60) * 7919) % 1000003) + 1;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    try {
      pass(show, null);
    } finally {
      renderer.shadowMap.autoUpdate = auto;
    }
  }

  function weather(dt: number, storm: number) {
    const f = U.uFront?.value,
      s = uniforms.uStorm.value;
    if (!f || f.w <= 0) {
      thick = 0;
      full = false;
      s.w = 0;
      return;
    }
    if (storm > 0.9) full = true;
    const goal = full ? DUST * storm : DUST;
    thick += (goal - thick) * (dt > 0 ? 1 - Math.exp(-dt / 0.8) : 1);
    s.set(f.x, f.y, f.z, thick);
  }

  const api: Heat = {
    get on() {
      return on;
    },
    set on(v) {
      on = !!v;
    },
    get amount() {
      return amount;
    },
    get zoom() {
      return zoom;
    },
    set zoom(v) {
      wish = clamp(+v || 1, 1, 6);
    },
    fov(base) {
      return zoom <= 1 ? base : (2 * Math.atan(Math.tan((base * Math.PI) / 360) / zoom) * 180) / Math.PI;
    },
    advance(dt) {
      time += dt;
      uniforms.uTick.value = time;
      amount = clamp(amount + (on ? dt : -dt) / SWITCH, 0, 1);
      if (!on && amount <= 0) held = false;
      const goal = on ? wish : 1;
      zoom *= Math.pow(goal / zoom, 1 - Math.exp(-dt * 9));
      if (Math.abs(zoom - goal) < 0.002) zoom = goal;
    },
    render(dt, lists = none) {
      if (!camera.parent) camera.updateMatrixWorld();
      last = lists;
      eye.copy(lists.eye ?? way.setFromMatrixPosition(camera.matrixWorld));
      api.advance(dt);
      weather(dt, lists.storm ?? 0);
      veil.update(dt, lists.storm ?? 0, eye);
      presence?.update(dt, lists.animals ?? [], camera);
      if (amount <= 0) {
        if (heat && (idle += dt) > 8) {
          heat.dispose();
          plain?.dispose();
          heat = plain = null;
          held = false;
        }
        renderer.render(scene, camera);
        return;
      }
      idle = 0;
      fit();
      const k = between(amount, on);
      if (k.live === 'plain') {
        renderer.render(scene, camera);
        if (!plain) {
          plain = new T.FramebufferTexture(size.x, size.y);
          plain.minFilter = plain.magFilter = T.LinearFilter;
          plain.generateMipmaps = false;
          plain.name = 'the plain picture';
        }
        renderer.copyFramebufferToTexture(plain, corner);
        if (k.warm > 0 && !held) api.look();
        lay(heat!, held ? k : { ...k, warm: 0 }, plain);
      } else {
        api.look();
        lay(heat!, k, k.plain > 0 && plain ? plain : null);
      }
    },
    look() {
      const e = camera.matrixWorld.elements;
      trail.draw(time, eye.setFromMatrixPosition(camera.matrixWorld), Math.atan2(-e[8], -e[10]), zoom);
      draw(camera, heat!, last);
      held = true;
    },
    draw(c, animals) {
      const v = renderer.getCurrentViewport(new T.Vector4()),
        to = make(Math.max(1, Math.round(v.z)), Math.max(1, Math.round(v.w))),
        storm = uniforms.uStorm.value.w,
        cut = show.uniforms.uCut.value;
      uniforms.uStorm.value.w = 0;
      cut.set(v.x, v.y, 0, 0);
      try {
        draw(c, to, { animals });
        lay(to, between(1, true), null);
      } finally {
        cut.set(port.x, port.y, 0, 0);
        uniforms.uStorm.value.w = storm;
        to.dispose();
      }
    },
    veil: (a) => veil.wear(a),
    step(e) {
      trail.step(e, time);
    },
    sound(ctx, out) {
      presence?.dispose();
      return (presence = createPresence(ctx, out));
    },
    async warm(lists = none) {
      const t = renderer.getRenderTarget(),
        small = make(16, 9);
      let ready: Promise<unknown> | undefined;
      try {
        uniforms.uCam.value.copy(camera.matrixWorld);
        bodies.update(lists.animals ?? [], camera, small.h);
        try {
          wear(lists, true);
          renderer.setRenderTarget(small.map);
          ready = renderer.compileAsync(scene, camera);
        } finally {
          bare();
          renderer.setRenderTarget(t);
        }
        await ready;
        trail.draw(time, eye.setFromMatrixPosition(camera.matrixWorld), 0, 1, true);
        draw(camera, small, lists);
      } finally {
        small.dispose();
      }
      quad.material = show;
      renderer.setRenderTarget(null);
      try {
        ready = renderer.compileAsync(quad, flat);
      } finally {
        renderer.setRenderTarget(t);
      }
      await ready;
    },
    dispose() {
      heat?.dispose();
      plain?.dispose();
      trail.dispose();
      bodies.dispose();
      cold.dispose();
      veil.dispose();
      presence?.dispose();
      hum.dispose();
      fire.dispose();
      quad.geometry.dispose();
      show.dispose();
      pick.dispose();
      spread.dispose();
    },
    clear() {
      trail.clear();
    },
    parts: { uniforms, bodies, cold, trail, veil },
  };
  return api;
}
