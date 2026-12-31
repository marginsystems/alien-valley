// The dust storm. The interface is in GAME.md, how to use and look at it in README.md next to this file.
import * as THREE from 'three';
import { createAir } from './air.js';
import { CLEARING, REDDEN, clamp, columns, glow, plan, smooth, stateAt, thickAt, windAt } from './front.js';
import { createGrains } from './grains.js';
import { createSound } from './sound.js';

const GRAINS = [500, 1500, 2600];

export async function createStorm({ renderer, scene, camera, world, quality = 1 }) {
  quality = clamp(Math.round(quality), 0, 2);
  const { weather, light } = world, toSun = light.sunDirection.value, full = weather.full;
  const air = createAir({ renderer, scene, world, quality }), grains = createGrains({ light, count: GRAINS[quality] });
  scene.add(grains.mesh); air.helpers.push(grains.mesh);

  let now = null, time = 0, age = 0, state = null, steps = 0, eta = Infinity, shelter = 0, filled = false, sounds = null, thick = 0;
  const wind = new THREE.Vector3(), blow = new THREE.Vector3(), gone = new THREE.Vector3(), eye = new THREE.Vector3();
  const sun = new THREE.Color(1, 1, 1), shine = new THREE.Color(0, 0, 0), haze = new THREE.Color(1, 1, 1), warm = new THREE.Color(), pair = [0, 0], up = [0, 0];
  // All light that comes down on the valley: what the dust has to hand on.
  const falling = ['r', 'g', 'b'].map(c => (full.sun[c] / Math.PI * toSun.y + full.sky[c]) * .95);
  air.uniforms.uGlow.value.setRGB(...falling);
  const COLOURS = ['r', 'g', 'b'];

  function calm(at) {
    windAt(null, null, age, 0, wind); blow.copy(wind); wind.multiplyScalar(1 - .97 * shelter);
    eta = Infinity; thick = 0;
  }

  const storm = {
    get phase() { return now ? state.phase : 'calm'; },
    get eta() { return eta; },
    get shelter() { return shelter; }, set shelter(v) { shelter = clamp(+v || 0); },
    get time() { return time; }, get end() { return now ? now.end : 0; },
    wind, air,

    start(wish = {}) {
      if (now) storm.clear();
      now = plan(wish); time = 0; steps = 0; filled = false; gone.set(0, 0, 0);
      state = stateAt(now, 0); up[0] = toSun.x * now.x + toSun.z * now.z; up[1] = toSun.y;
      eta = now.warn;
    },

    at(x, z) { return now ? thickAt(state, x * now.x + z * now.z - state.front) : 0; },

    update(dt, at) {
      age += dt;
      if (at) eye.copy(at); else eye.setFromMatrixPosition(camera.matrixWorld);
      if (!now) { calm(); sounds?.update(storm, blow, 0); return; }
      time += dt; steps++;
      state = stateAt(now, time);
      if (state.phase === 'calm') { storm.clear(); calm(); sounds?.update(storm, blow, 0); return; }
      const s = eye.x * now.x + eye.z * now.z - state.front, h = Math.max(0, eye.y - air.low(eye.x, eye.z));
      eta = s >= 0 ? 0 : -s / now.speed; thick = thickAt(state, s);
      windAt(now, state, age, s, blow, time); wind.copy(blow).multiplyScalar(1 - .97 * shelter);
      gone.addScaledVector(blow, dt * .62);

      // Light at the eye: the sun through the dust, the sky above it, and what the dust itself hands on.
      columns(state, s, h, up, pair);
      const a = pair[0] * state.thick, b = pair[1] * state.thick, open = Math.exp(-b * .35);
      COLOURS.forEach((c, i) => { sun[c] = Math.exp(-a * REDDEN[i]); shine[c] = falling[i] * glow(b, i); haze[c] = Math.max(.02, .25 * open + .75 * sun[c] ** .3 * open); });
      const here = lum(open, b);
      // Prints fill while sand streams over them, and are wiped once none can be seen.
      const keep = filled ? 1 : 1 - smooth(now.warn - 1, now.warn + Math.min(9, now.hold * .6 + 3), time);
      if (!filled && keep <= 0) { filled = true; weather.fill(); }
      weather.set({
        sun, open, glow: shine, air: haze, wind: blow, keep, front: { x: now.x, z: now.z, distance: state.front },
        under(i, out) {
          columns(state, i * 100 - 1150, 2, up, pair);
          const p = pair[0] * state.thick, q = pair[1] * state.thick;
          out.set(p, clamp(lum(Math.exp(-q * .35), q) / here, .02, 12));
        },
      });
      const stream = smooth(-520, -20, s) * smooth(0, .5, state.left) * Math.min(1, now.strength);
      air.set({ plan: now, state, time, sun: up, shelter, stream, gone, steps });
      const g = grains.uniforms;
      g.uGone.value.copy(gone).multiplyScalar(1 / .62); g.uBlow.value.copy(blow); g.uTime.value = time; g.uShelter.value = shelter;
      g.uMuch.value = smooth(-90, 30, s) * smooth(0, .75, state.left);
      g.uPixel.value = 2 / camera.projectionMatrix.elements[5] / Math.max(1, renderer.domElement.height);
      g.uLit.value.copy(shine).multiplyScalar(1.25).add(warm.copy(full.sky).multiplyScalar(open * .5));
      sounds?.update(storm, blow, thick);
    },

    sound(ctx, out) { sounds?.dispose(); sounds = createSound(ctx, out); return sounds; },

    clear() {
      if (!now) return;
      if (!filled) weather.fill();
      now = state = null; eta = Infinity; thick = 0; weather.still(); air.rest();
    },
    dispose() { storm.clear(); scene.remove(grains.mesh); grains.dispose(); air.dispose(); sounds?.dispose(); },
  };
  // How bright the sky over a place is, dust and all, against the open sky.
  const skyLum = full.sky.g, lum = (open, b) => open + falling[1] * glow(b, 1) / skyLum;
  windAt(null, null, 0, 0, wind); blow.copy(wind);

  await air.warm(grains.mesh, camera);
  return storm;
}
export { CLEARING };
