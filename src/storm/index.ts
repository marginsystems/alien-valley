import * as THREE from 'three';
import { askHeaps, createAir } from './air.ts';
import {
  CLEARING,
  LASTING,
  REDDEN,
  boltAt,
  boltsOf,
  clamp,
  closed,
  columns,
  depth,
  flicker,
  glow,
  lullAt,
  plan,
  reachOf,
  smooth,
  stateAt,
  thickAt,
  windAt,
  type Bolt,
  type StormPlan,
  type StormState,
} from './front.ts';
import { createGrains } from './grains.ts';
import { createSound } from './sound.ts';
import type { Rgb } from '../world/types.ts';
import type { Storm, StormOptions, StormSound } from './types.ts';

const GRAINS = [700, 2400, 4000];

interface Flash {
  x: number;
  y: number;
  z: number;
  strength: number;
  t: number;
  n: number;
  reach: number;
}

export async function createStorm({ renderer, scene, camera, world, quality = 1 }: StormOptions): Promise<Storm> {
  quality = clamp(Math.round(quality), 0, 2);
  const { weather, light } = world,
    full = weather.full;
  const air = createAir({ renderer, scene, world, quality }),
    grains = createGrains({
      light,
      count: GRAINS[quality],
      room: { uRoom: air.uniforms.uRoom, uRoomSize: air.uniforms.uRoomSize },
    });
  scene.add(grains.mesh);
  air.helpers.push(grains.mesh);

  let now: StormPlan | null = null,
    time = 0,
    age = 0,
    state: StormState | null = null,
    steps = 0,
    eta = Infinity,
    shelter = 0,
    filled = false,
    sown = 0,
    storms = 0,
    sand = 0,
    sounds: StormSound | null = null,
    thick = 0,
    lull = 0,
    eased = 0,
    easing = 0,
    run = 0,
    ahead: Bolt[] = [],
    struck = 0;
  const flashes: Flash[] = [],
    spot = new THREE.Vector3();
  const wind = new THREE.Vector3(),
    blow = new THREE.Vector3(),
    gone = new THREE.Vector3(),
    eye = new THREE.Vector3();
  const sun = new THREE.Color(1, 1, 1),
    shine = new THREE.Color(0, 0, 0),
    haze = new THREE.Color(1, 1, 1),
    warm = new THREE.Color(),
    lit = new THREE.Color(),
    pair = [0, 0],
    up = [0, 0];
  const COLOURS = ['r', 'g', 'b'] as const,
    toSun = light.sunDirection.value.clone(),
    falling: Rgb = [0, 0, 0],
    next = [0, 0, 0];
  const height = 0.3275,
    first = [0, 0, 0],
    given: Rgb = [0, 0, 0];
  let hour = -1,
    skyLum = 1,
    lean = 1;
  function turn(dt: number) {
    if (hour === full.hour && dt > 0 && toSun.equals(light.sunDirection.value)) return false;
    const k = dt > 0 ? 1 - Math.exp(-dt / 1.1) : 1,
      u = air.uniforms;
    hour = full.hour;
    toSun.lerp(light.sunDirection.value, k).normalize();
    if (toSun.distanceToSquared(light.sunDirection.value) < 1e-7) toSun.copy(light.sunDirection.value);
    const all = toSun.equals(light.sunDirection.value) ? 1 : k;
    COLOURS.forEach((c, i) => {
      next[i] = ((full.sun[c] / Math.PI) * light.sunDirection.value.y + full.sky[c]) * [1, 0.76, 0.48][i];
      falling[i] += (next[i] - falling[i]) * all;
    });
    skyLum += (full.sky.g - skyLum) * all;
    u.uLean.value = lean = Math.min(1, toSun.y / height);
    u.uSun.value.lerp(full.sun, all);
    u.uSky.value.lerp(full.sky, all);
    u.uGround.value.lerp(full.ground, all);
    u.uSunDirection.value.copy(toSun);
    if (now) {
      up[0] = toSun.x * now.x + toSun.z * now.z;
      up[1] = toSun.y;
    }
    air.turned();
    return true;
  }

  function calm(_at?: THREE.Vector3) {
    windAt(null, null, age, 0, wind);
    blow.copy(wind);
    wind.multiplyScalar(1 - 0.97 * shelter);
    eta = Infinity;
    thick = 0;
  }

  const over = () => {
    if (!filled) weather.fill();
    now = state = null;
    flashes.length = 0;
    air.uniforms.uFlash.value = 0;
    eta = Infinity;
    thick = 0;
    weather.still();
    air.rest();
  };
  const storm: Storm = {
    get surge() {
      return state?.surge ?? null;
    },
    get follow() {
      return air.uniforms.uFollow.value > 0;
    },
    set follow(chase) {
      air.uniforms.uFollow.value = chase ? 1 : 0;
    },
    get phase() {
      return now ? state!.phase : 'calm';
    },
    get eta() {
      return eta;
    },
    get shelter() {
      return shelter;
    },
    set shelter(v) {
      shelter = clamp(+v || 0);
    },
    get time() {
      return time;
    },
    get end() {
      return now ? now.end : 0;
    },
    wind,
    air,
    room: null,
    get lull() {
      return now ? lull : 1;
    },
    ease(seconds = 4) {
      easing = Math.max(easing, seconds + 1.5);
    },
    flash(strength = 1, x = eye.x, z = eye.z, y) {
      if (!now) return;
      const at = { x, y: 0, z, strength, t: 0, n: now.seed + ++struck, reach: 0 };
      at.reach = reachOf(Math.hypot(x - eye.x, z - eye.z));
      at.y = y ?? air.low(x, z) + (at.reach < 40 ? 13 : 60);
      flashes.push(at);
      if (flashes.length > 4) flashes.shift();
      sounds?.thunder(strength, Math.hypot(x - eye.x, at.y - eye.y, z - eye.z), at.n);
    },

    start(wish = {}) {
      if (now) over();
      now = plan(wish);
      ahead = boltsOf(now);
      flashes.length = struck = 0;
      eased = easing = run = 0;
      time = 0;
      steps = 0;
      filled = false;
      gone.set(0, 0, 0);
      state = stateAt(now, 0);
      turn(0);
      eta = now.warn;
    },

    at(x, z) {
      return now ? thickAt(state!, x * now.x + z * now.z - state!.front) : 0;
    },

    update(dt, at) {
      age += dt;
      if (at) eye.copy(at);
      else eye.setFromMatrixPosition(camera.matrixWorld);
      if (!now) {
        calm();
        sounds?.update(storm, blow, 0);
        return;
      }
      time += dt;
      steps++;
      turn(dt);
      state = stateAt(now, time);
      if (state.phase === 'calm') {
        over();
        calm();
        sounds?.update(storm, blow, 0);
        return;
      }
      const s = eye.x * now.x + eye.z * now.z - state.front,
        h = Math.max(0, eye.y - air.low(eye.x, eye.z));
      eta = s >= 0 ? 0 : -s / now.speed;
      thick = thickAt(state, s);
      windAt(now, state, age, s, blow, time);
      wind.copy(blow).multiplyScalar(1 - 0.97 * shelter);
      gone.addScaledVector(blow, dt * 0.62);
      run += dt * Math.hypot(blow.x, blow.z) * 0.9;

      easing = Math.max(0, easing - dt);
      eased += ((easing > 0 ? 1 : -1) * dt) / 1.5;
      eased = clamp(eased);
      const deepIn = smooth(20, 140, s) * smooth(0.5, 0.95, state.left),
        wish = smooth(0, 1, eased);
      lull = Math.max(lullAt(time), wish, state.surge?.opening ?? 0);
      const bright = 1 + deepIn * (1.05 + 0.85 * lull - 1);

      while (ahead.length && ahead[0].t <= time) {
        const b = ahead.shift()!,
          a = b.here ? eye.x * now.x + eye.z * now.z + b.ahead : state.front + b.ahead,
          c = (b.here ? eye.x * now.z - eye.z * now.x : 0) + b.across;
        const x = a * now.x + c * now.z,
          z = a * now.z - c * now.x;
        storm.flash(b.strength, x, z, air.low(x, z) + b.up);
      }
      let flash = 0,
        bolt = 0;
      air.uniforms.uBolts.value.forEach((v, i) => {
        const f = flashes[i];
        if (!f) {
          v.w = 0;
          return;
        }
        f.t += dt;
        const w = f.strength * flicker(f.t, f.n);
        v.set(f.x, f.y, f.z, w);
        flash += w;
        bolt += w * boltAt(spot.set(f.x, f.y, f.z).distanceTo(eye), f.reach);
        air.uniforms.uReach.value.setComponent(i, f.reach);
      });
      while (flashes.length && flashes[0].t >= LASTING) flashes.shift();
      air.uniforms.uFlash.value = flash;
      bolt *= thick;

      columns(state, s, h, up, pair);
      const a = pair[0] * state.thick,
        b = pair[1] * state.thick,
        open = Math.exp(-b * 0.35);
      COLOURS.forEach((c, i) => {
        sun[c] = Math.exp(-a * REDDEN[i]);
        given[i] = falling[i] + (first[i] - falling[i]) * thick;
        shine[c] = given[i] * glow(b, i, depth(a, b, lean)) * bright;
        haze[c] = Math.max(0.02, 0.25 * open + 0.75 * sun[c] ** 0.3 * open);
      });
      air.uniforms.uGlow.value.setRGB(...given).multiplyScalar(bright);
      shine.add(warm.setRGB(1, 0.8, 0.56).multiplyScalar(bolt * 0.16));
      const here = lum(open, b, depth(a, b, lean));
      const keep = filled ? 1 : 1 - smooth(now.warn - 1, now.warn + Math.min(9, now.hold * 0.6 + 3), time);
      if (!filled && keep <= 0) {
        filled = true;
        sown = time;
        const l = Math.hypot(blow.x, blow.z) || 1;
        weather.fill(now.seed * 7.7 + ++storms * 13.7, blow.x / l, blow.z / l);
      }
      if (filled)
        weather.drift((sand = Math.min(1, now.strength) * smooth(0, Math.min(10, now.hold * 0.4 + 2), time - sown)));
      else if (sand) weather.drift(sand * keep);
      weather.set({
        sun,
        open,
        glow: shine,
        air: haze,
        wind: blow,
        keep,
        front: {
          x: now.x,
          z: now.z,
          distance: state.front,
          high: state.high,
          deep: state.deep,
          thick: state.thick,
          lean,
          glow: air.uniforms.uGlow.value,
        },
        under(i, out) {
          columns(state!, i * 100 - 1150, 2, up, pair);
          const p = pair[0] * state!.thick,
            q = pair[1] * state!.thick;
          out.set(p, clamp(lum(Math.exp(-q * 0.35), q, depth(p, q, lean)) / here, 0.02, 12));
        },
      });
      const stream =
        smooth(-560, -61, s) * smooth(0.12, 0.88, state.left) * smooth(0, 4, time) * Math.min(1, now.strength);
      const g = grains.uniforms;
      g.uGone.value.copy(gone).multiplyScalar(1 / 0.62);
      g.uBlow.value.copy(blow);
      g.uTime.value = time;
      g.uShelter.value = shelter;
      const flying = smooth(-230, 30, s) * smooth(0, 0.75, state.left) * Math.min(1, now.strength);
      g.uMuch.value = flying;
      g.uPixel.value = 2 / camera.projectionMatrix.elements[5] / Math.max(1, renderer.domElement.height);
      g.uLit.value
        .copy(shine)
        .multiplyScalar(1.25)
        .add(warm.setRGB(full.sky.r * 0.62, full.sky.g * 0.4, full.sky.b * 0.2).multiplyScalar(open));
      air.set({
        plan: now,
        state,
        time,
        sun: up,
        shelter,
        room: storm.room,
        stream,
        sheets: smooth(-60, 60, s) * smooth(0, 0.75, state.left) * Math.min(1, now.strength),
        lit: lit.copy(g.uLit.value).add(warm.setRGB(1, 0.8, 0.56).multiplyScalar(bolt * 0.5)),
        gone,
        run,
        thick: 1 + deepIn * (closed(lull) * (1 - 0.45 * wish) - 1),
        steps,
      });
      sounds?.update(storm, blow, thick);
    },

    sound(ctx, out) {
      sounds?.dispose();
      sounds = createSound(ctx, out);
      return sounds;
    },

    clear() {
      if (now) over();
      if (sand) {
        sand = 0;
        weather.drift(0);
      }
    },
    dispose() {
      storm.clear();
      scene.remove(grains.mesh);
      grains.dispose();
      air.dispose();
      sounds?.dispose();
    },
  };
  const lum = (open: number, b: number, deep: number) => open + (given[1] * glow(b, 1, deep)) / skyLum;
  windAt(null, null, 0, 0, wind);
  blow.copy(wind);
  turn(0);
  falling.forEach((v, i) => {
    first[i] = given[i] = v;
  });
  air.uniforms.uGlow.value.setRGB(...falling);

  await air.warm(grains.mesh, camera);
  return storm;
}
createStorm.ahead = ({ renderer, quality = 1 }: Pick<StormOptions, 'renderer' | 'quality'>): void => {
  askHeaps(renderer, quality);
};
export { CLEARING };
