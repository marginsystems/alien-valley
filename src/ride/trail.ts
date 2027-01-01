import * as T from 'three';
import type { IUniform } from 'three';
import { grain } from '../pod/grain.ts';
import { seeded } from '../animal/random.ts';
import type { Random } from '../animal/types.ts';
import { HAZE, HEIGHT, SKY } from '../world/glsl.ts';
import type { Quality, World } from '../world/types.ts';
import { S, type Drive, type Land } from './drive.ts';
import { BELT, K, TYRE, UNITS, WHEEL, type Unit } from './plan.ts';

const ghost = <M extends T.Mesh>(mesh: M, scene: T.Scene): M => {
  let on = true;
  Object.defineProperty(mesh, 'visible', {
    get: () => on && !scene.overrideMaterial,
    set: (v: boolean) => {
      on = v;
    },
  });
  return mesh;
};
const PIECE = 1,
  LASTS = 150;

export interface TrailOptions {
  scene: T.Scene;
  world: Pick<World, 'light' | 'uniforms'>;
  quality: Quality;
}
export interface Ruts {
  mesh: T.Mesh;
  add(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    h0: number,
    h1: number,
    s: number,
    half: number,
    f0: number,
    f1: number,
    seed: number,
  ): void;
  flush(): void;
  clear(): void;
  dispose(): void;
}
export function createRuts({ scene, world, quality }: TrailOptions): Ruts {
  const most = [1200, 4000, 6000][quality] ?? 4000,
    a = new Float32Array(most * 4),
    b = new Float32Array(most * 4),
    c = new Float32Array(most * 4).fill(-1e4),
    g = new T.InstancedBufferGeometry();
  const across = quality ? 6 : 4,
    along = quality ? 5 : 4,
    pos: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      pos.push((i / across) * 2 - 1, j / along, 0);
      if (i < across && j < along) {
        const p = j * (across + 1) + i;
        idx.push(p, p + across + 1, p + 1, p + 1, p + across + 1, p + across + 2);
      }
    }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const parts = (
    [
      ['from', a],
      ['turn', b],
      ['made', c],
    ] as [string, Float32Array][]
  ).map(([n, v]) => {
    const q = new T.InstancedBufferAttribute(v, 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute(n, q);
    return q;
  });
  g.instanceCount = 0;
  const material = new T.ShaderMaterial({
    name: 'ride ruts',
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    blending: T.CustomBlending,
    blendSrc: T.DstColorFactor,
    blendDst: T.SrcColorFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    uniforms: {
      ...world.uniforms,
      uGrain: { value: grain() },
      uSun: world.light.sunColor,
      uSky: world.light.skyColor,
      uLasts: { value: LASTS },
      uGone: { value: new T.Vector2(-2e5, -1e5) },
    },
    vertexShader: `
      #include <common>
      ${HEIGHT}
      attribute vec4 from, turn, made; uniform float uNow, uLasts; uniform vec2 uGone; varying vec3 vAt; varying vec4 vLook; varying vec2 vWay; varying vec3 vWorld;
      void main() {
        float age = uNow - made.x, t = position.y; vAt = vec3(0.); vLook = vec4(0.); vWay = vec2(0., 1.); vWorld = vec3(0.); gl_Position = vec4(2., 2., 2., 1.);
        if (age >= 0. && age < uLasts && distance(from.zw, cameraPosition.xz) < 170.) {
          float h = mix(turn.x, turn.y, t); vec2 way = vec2(sin(h), cos(h)), p = mix(from.xy, from.zw, t) + vec2(way.y, -way.x) * position.x * abs(turn.w) * 1.35;
          vec3 at = vec3(p.x, landHeight(p), p.y), eye = cameraPosition - at; float far = length(eye); at += eye / far * min(.25, .012 + far * .004);
          vWorld = at; vAt = vec3(position.x * 1.35, turn.z + t * dot(from.zw - from.xy, vec2(sin(turn.x), cos(turn.x))), made.w); vWay = way; vLook = vec4(turn.w < 0. ? 1. : 0., mix(made.y, made.z, t) * (1. - smoothstep(.35, 1., age / uLasts)) * smoothstep(uGone.x, uGone.y, made.x) * smoothstep(168., 130., far), far, abs(turn.w)); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
        }
      }`,
    fragmentShader: `
      uniform sampler2D uGrain; uniform vec3 uSunDirection, uSun, uSky; uniform float uHaze; varying vec3 vAt; varying vec4 vLook; varying vec2 vWay; varying vec3 vWorld;
      // How high the pressed sand stands: a flat bed with the pattern of the tread, and what was pushed aside along it. In metres.
      float bed(vec2 q) {
        float e = abs(q.x), n = texture(uGrain, q * vec2(.9, .45) + vAt.z).r, f = texture(uGrain, q * vec2(3.1, 1.6) + vAt.z * 3.).g, torn = texture(uGrain, vec2(q.x * .3, q.y * 1.7) + vAt.z * 5.).r, rim = exp(-pow((e - 1.07 - .14 * (n - .5) - .10 * (torn - .5)) / .15, 2.)) * smoothstep(.15, .75, torn) * (.4 + .9 * n), floor_ = -smoothstep(1.03, .90, e), l;
        if (vLook.x < .5) { l = abs(fract((q.y + e * .22) / .285 + step(0., q.x) * .5) - .5); l = smoothstep(.17, .24, l) * smoothstep(.10, .18, e) * smoothstep(1., .9, e); } // lugs of a tyre
        else { l = abs(fract(q.y / .145) - .5); l = smoothstep(.28, .38, l); }                      // cleats of a belt
        l *= smoothstep(.12, .45, torn + .25 * f); return .017 * rim + .020 * floor_ + (vLook.x < .5 ? .020 : .012) * l * -floor_ + .006 * (f - .5) * (1. - .5 * -floor_);
      }
      void main() {
        float fade = vLook.y * smoothstep(1.35, 1.12, abs(vAt.x)), wide = vLook.w; if (fade < .01) discard; vec2 q = vAt.xy, d = vec2(.03 / wide, .02);
        float fine = 1. - smoothstep(.012, .07, length(fwidth(q))), h = bed(q), sx = (bed(q + vec2(d.x, 0.)) - bed(q - vec2(d.x, 0.))) / (2. * d.x * wide), sy = (bed(q + vec2(0., d.y)) - bed(q - vec2(0., d.y))) / (2. * d.y);
        vec2 left = vec2(vWay.y, -vWay.x), slope = left * sx + vWay * sy * mix(.25, 1., fine); vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
        float s = max(uSunDirection.y, .12), lit = max(dot(n, uSunDirection), 0.) / s, sun = dot(uSun, vec3(.33)) * s / 3.1416, sky = dot(uSky, vec3(.33)) * .6, part = sun / (sun + sky + 1e-4), deep = 1. - .30 * smoothstep(.004, -.02, h);
        float f = mix(deep, clamp(lit, .2, 1.55) * mix(1., deep, .5), part) * mix(1., .90, smoothstep(1.05, .9, abs(q.x))); fade *= exp(-uHaze * vLook.z * 1.4);
        gl_FragColor = vec4(vec3(.5 * mix(1., f, fade)), 1.);
      }`,
  }) as T.ShaderMaterial & { uniforms: { uGone: IUniform<T.Vector2> } };
  const mesh = ghost(new T.Mesh(g, material), scene);
  mesh.name = 'ride ruts';
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  let next = 0,
    dirty: [number, number] | null = null;
  return {
    mesh,
    add(
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      h0: number,
      h1: number,
      s: number,
      half: number,
      f0: number,
      f1: number,
      seed: number,
    ) {
      const i = next * 4;
      a.set([x0, z0, x1, z1], i);
      b.set([h0, h1, s, half], i);
      c.set([world.uniforms.uNow.value, f0, f1, seed], i);
      dirty = dirty ? [Math.min(dirty[0], next), Math.max(dirty[1], next)] : [next, next];
      next = (next + 1) % most;
      const soon = c[((next + (most >> 3)) % most) * 4],
        last = c[next * 4];
      if (last > 0) material.uniforms.uGone.value.set(last, Math.max(soon, last + 0.01));
      g.instanceCount = Math.min(most, Math.max(g.instanceCount, next || most));
    },
    flush() {
      if (!dirty) return;
      for (const p of parts) {
        if (p.updateRanges.length > 24) {
          p.clearUpdateRanges();
          p.addUpdateRange(0, most * 4);
        } else p.addUpdateRange(dirty[0] * 4, (dirty[1] - dirty[0] + 1) * 4);
        p.needsUpdate = true;
      }
      dirty = null;
    },
    clear() {
      c.fill(-1e4);
      parts[2].clearUpdateRanges();
      parts[2].addUpdateRange(0, most * 4);
      parts[2].needsUpdate = true;
      g.instanceCount = next = 0;
      material.uniforms.uGone.value.set(-2e5, -1e5);
    },
    dispose() {
      scene.remove(mesh);
      g.dispose();
      material.dispose();
    },
  };
}

export interface Puffs {
  mesh: T.Mesh;
  add(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    s0: number,
    s1: number,
    thick: number,
    seed: number,
  ): void;
  flush(): void;
  clear(): void;
  dispose(): void;
}
export function createPuffs({ scene, world, quality }: TrailOptions): Puffs {
  const most = [200, 700, 900][quality] ?? 700,
    a = new Float32Array(most * 4).fill(-1e4),
    b = new Float32Array(most * 4),
    c = new Float32Array(most * 4),
    g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const parts = (
    [
      ['born', a],
      ['move', b],
      ['look', c],
    ] as [string, Float32Array][]
  ).map(([n, v]) => {
    const q = new T.InstancedBufferAttribute(v, 4).setUsage(T.DynamicDrawUsage);
    g.setAttribute(n, q);
    return q;
  });
  g.instanceCount = most;
  const light = world.light,
    material = new T.ShaderMaterial({
      name: 'ride dust',
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: {
        ...world.uniforms,
        uGrain: { value: grain() },
        uSunLight: light.sunColor,
        uSkyLight: light.skyColor,
        uGroundLight: light.groundColor,
      },
      vertexShader: `
      #include <common>
      ${HEIGHT}
      attribute vec4 born, move, look; uniform float uNow; uniform vec3 uWind, uSunDirection, uSunLight, uSkyLight, uGroundLight; varying vec2 vAt; varying vec3 vWorld, vLit; varying vec4 vLook; varying float vAge, vHigh;
      void main() {
        float age = uNow - born.w, life = move.w; vAt = position.xy; vLook = look; vAge = age / life; vWorld = vLit = vec3(0.); vHigh = 1.; gl_Position = vec4(2., 2., 2., 1.);
        if (age >= 0. && age <= life) {
          float drag = 1.7, size = look.x + (look.y - look.x) * (1. - exp(-2.2 * vAge)); vec3 at = born.xyz + move.xyz * (1. - exp(-drag * age)) / drag + uWind * age * smoothstep(0., 2., age) + vec3(0., .10 * age, 0.);
          vec3 side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), top = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float turn = look.w * 40. + age * (fract(look.w * 7.) - .5) * .5; vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
          float ground = landHeight(at.xz); at.y = max(at.y, ground + size * .45); vHigh = size; vWorld = at + side * q.x * size + top * q.y * size * .8;
          vec3 soil = vec3(.42, .285, .185); vLit = soil * (uSunLight * RECIPROCAL_PI * (.35 + .5 * max(uSunDirection.y, 0.)) + mix(uGroundLight, uSkyLight, .6) * .95); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld + normalize(cameraPosition - vWorld) * size * .35, 1.);
        }
      }`,
      fragmentShader: `
      #include <common>
      ${SKY}${HAZE}${HEIGHT}
      uniform sampler2D uGrain; uniform vec3 uSunLight; varying vec2 vAt; varying vec3 vWorld, vLit; varying vec4 vLook; varying float vAge, vHigh;
      void main() {
        float r = length(vAt), n = texture(uGrain, vAt * .16 + vLook.w * vec2(3.1, 7.7) + vAge * .05).r * .75 + texture(uGrain, vAt * .33 + vLook.w * 9.).r * .35, body = 1. - smoothstep(.1, 1., r), torn = mix(.22, .55, vAge);
        float a = smoothstep(torn, torn + .55, n * .75 + body * .75 - .25) * smoothstep(0., .5, body) * smoothstep(0., .05, vAge) * (1. - vAge) * (1. - vAge * .4) * vLook.z;
        a *= smoothstep(0., .45, (vWorld.y - landHeight(vWorld.xz)) / vHigh) * smoothstep(.6, 3., distance(vWorld, cameraPosition)); if (a < .003) discard;
        float toSun = max(dot(normalize(vWorld - cameraPosition), uSunDirection), 0.); vec3 c = vLit * (.92 + .30 * vAt.y + .5 * (n - .5)) * (1. + .9 * pow(toSun, 6.));
        gl_FragColor = vec4(inHaze(c, vWorld), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a);
      }`,
    });
  const mesh = ghost(new T.Mesh(g, material), scene);
  mesh.name = 'ride dust';
  mesh.frustumCulled = false;
  mesh.renderOrder = 951;
  scene.add(mesh);
  let next = 0,
    dirty = false,
    last = -1e4;
  return {
    mesh,
    add(
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      life: number,
      s0: number,
      s1: number,
      thick: number,
      seed: number,
    ) {
      const i = next * 4;
      a.set([x, y, z, (last = world.uniforms.uNow.value)], i);
      b.set([vx, vy, vz, life], i);
      c.set([s0, s1, thick, seed], i);
      next = (next + 1) % most;
      dirty = true;
    },
    flush() {
      mesh.visible = world.uniforms.uNow.value - last < 8;
      if (dirty) for (const p of parts) p.needsUpdate = true;
      dirty = false;
    },
    clear() {
      a.fill(-1e4);
      parts[0].needsUpdate = true;
      last = -1e4;
    },
    dispose() {
      scene.remove(mesh);
      g.dispose();
      material.dispose();
    },
  };
}

export class Trail {
  declare ruts: Pick<Ruts, 'add'>;
  declare puffs: Pick<Puffs, 'add'>;
  declare ground: Pick<Land, 'stone'>;
  declare luck: Random;
  declare last: (number[] | null)[];
  declare look: number[];
  declare owed: Float64Array;
  declare way: number;
  constructor(ruts: Pick<Ruts, 'add'>, puffs: Pick<Puffs, 'add'>, ground: Pick<Land, 'stone'>, seed: number) {
    this.ruts = ruts;
    this.puffs = puffs;
    this.ground = ground;
    this.luck = seeded(seed);
    this.last = UNITS.map(() => null);
    this.look = UNITS.map(() => this.luck.next());
    this.owed = new Float64Array(UNITS.length);
    this.way = 0;
  }
  lift(): void {
    this.last.fill(null);
  }
  end(u: Unit, v: number, far: number): void {
    const l = this.last[u.i];
    this.last[u.i] = null;
    if (!l || l[4] < 0.05 || far > 160) return;
    const go = v < 0 ? -PIECE : PIECE;
    this.ruts.add(
      l[0],
      l[1],
      l[0] + Math.sin(l[2]) * go,
      l[1] + Math.cos(l[2]) * go,
      l[2],
      l[2],
      l[3],
      (u.wheel ? WHEEL.half : -BELT.half) * K,
      l[4],
      0,
      this.look[u.i],
    );
  }
  update(d: Drive, dt: number, far: number): void {
    const s = d.seen,
      v = s[S.v],
      fast = Math.abs(v),
      sy = Math.sin(s[S.yaw]),
      cy = Math.cos(s[S.yaw]),
      r = this.luck;
    this.way += v * dt;
    for (const u of UNITS) {
      const i = u.i,
        x = d.px[i],
        z = d.pz[i];
      if (!d.on[i]) {
        this.end(u, v, far);
        continue;
      }
      const bare = this.ground.stone ? Math.min(1, this.ground.stone(x, z) / 0.03) : 0;
      if (u.wheel || u.end < 0) {
        const l = this.last[i],
          h = s[S.yaw],
          deep = Math.min(1, 0.55 + 0.4 * d.load[i]) * Math.max(0, 1 - 1.5 * bare),
          here = [x, z, h, this.way, l ? deep : 0];
        if (!l) this.last[i] = here;
        else {
          const go = Math.hypot(x - l[0], z - l[1]);
          if (go > 4) this.last[i] = here;
          else if (go >= PIECE) {
            if (l[4] + deep > 0.05 && far < 160)
              this.ruts.add(
                l[0],
                l[1],
                x,
                z,
                l[2],
                h,
                l[3],
                (u.wheel ? WHEEL.half : -BELT.half) * K,
                l[4],
                deep,
                this.look[i],
              );
            this.last[i] = here;
          }
        }
      }
      if (far > 220) continue;
      this.owed[i] +=
        dt *
        (fast * (u.wheel ? 1.7 : 0.8) + d.feel.slip * 10 + (d.feel.brake && fast > 2 ? 6 : 0)) *
        (1 - bare * 0.8) *
        (far > 70 ? 0.5 : 1);
      while (this.owed[i] >= 1) {
        this.owed[i] -= 1;
        const back = -Math.sign(v || 1),
          side = u.side * (u.wheel ? 1 : 0.5),
          y = d.under[i] - (u.wheel ? TYRE : BELT.r) * K,
          q = Math.min(1, fast / 12),
          o = r.range(-0.3, 0.3),
          vx = sy * back * fast * 0.16 + cy * side * r.range(0.2, 1.3) * (0.4 + q),
          vz = cy * back * fast * 0.16 - sy * side * r.range(0.2, 1.3) * (0.4 + q);
        this.puffs.add(
          x + sy * back * 0.7 + cy * o,
          y + 0.15,
          z + cy * back * 0.7 - sy * o,
          vx,
          r.range(0.3, 1.1) * (0.5 + 1.1 * q),
          vz,
          r.range(2, 4.6) * (0.6 + 0.6 * q),
          r.range(0.25, 0.5),
          r.range(1.1, 2.3) * (0.6 + 0.9 * q),
          r.range(0.26, 0.58) * (0.35 + 0.75 * q),
          r.next(),
        );
      }
    }
  }
}
