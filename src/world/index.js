// The valley: ground, rocks, sky, light, haze, dust and footprints. The interface is in CONTRACT.md.
import * as THREE from 'three';
import { openGround } from './ground.js';
import { bytes, json } from './load.js';
import { createDome, environment, loadSky } from './sky.js';
import { createShade, createTerrain, loadLand } from './terrain.js';
import { loadRocks } from './rocks.js';
import { createPrints } from './prints.js';
import { createDust } from './dust.js';

export { openGround };

// Air: share of light lost per metre at the valley floor.
const HAZE_DENSITY = .00042;
// What the sun leaves of a mean patch of soil, linear.
const SOIL = [.30, .172, .092];

export async function createWorld({ renderer, scene, camera, onProgress = () => {}, assets = `${import.meta.env?.BASE_URL ?? '/'}world/`, shadowSize = 2048 }) {
  const parts = 5;
  let done = 0;
  const step = p => p.then(v => { onProgress(++done / parts); return v; });
  const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());

  const [sky, ground] = await Promise.all([
    step(loadSky(assets)),
    step(Promise.all([bytes(`${assets}top.bin`), json(`${assets}top.json`)]).then(([top, info]) => openGround({ top, info }))),
  ]);

  // Light, all measured in the photo.
  const sunLight = sky.info.sun.irradiance, skyLight = sky.info.skyIrradiance;
  const soil = new THREE.Color(...SOIL);
  const bounced = new THREE.Color(...SOIL.map((a, i) => a / Math.PI * (sunLight[i] * sky.direction.y * .92 + skyLight[i])));
  const light = {
    sunDirection: { value: sky.direction.clone() },
    sunColor: { value: new THREE.Color(...sunLight) },
    skyColor: { value: new THREE.Color(...skyLight.map(v => v / Math.PI)) },
    groundColor: { value: bounced },
    hazeColor: { value: new THREE.Color(...sky.info.horizon) },
    hazeDensity: { value: HAZE_DENSITY },
  };
  const strongest = Math.max(...sunLight);
  const lamp = new THREE.DirectionalLight(new THREE.Color(...sunLight.map(v => v / strongest)), strongest);
  lamp.name = 'sun';
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(shadowSize, shadowSize);
  scene.add(lamp, lamp.target);

  const target = environment(renderer, sky, bounced);
  const before = scene.environment;
  scene.environment = target.texture;

  const prints = createPrints(ground);
  const uniforms = {
    uSkyBase: { value: sky.smooth }, uSunDirection: light.sunDirection, uHaze: light.hazeDensity,
    uBounce: light.groundColor, uSoil: { value: soil }, uNow: { value: 0 }, uPrints: { value: prints.texture },
  };
  const [land, rocks] = await Promise.all([step(loadLand(assets, ground, anisotropy)), step(loadRocks(assets, uniforms, anisotropy))]);
  Object.assign(uniforms, land);

  const terrain = createTerrain(ground, uniforms);
  const dome = createDome(sky, uniforms);
  // The disc keeps the sun's light but not its full glare: nothing on screen gains from more.
  dome.material.uniforms.uDisc.value.setRGB(...sunLight.map(v => v / strongest * 90));
  const shade = createShade(ground);
  const dust = createDust(uniforms, light);
  const all = [terrain.mesh, rocks.group, shade, dome, dust.mesh];
  scene.add(...all);
  onProgress(1);

  let now = 0;
  const right = new THREE.Vector3(0, 1, 0).cross(sky.direction).normalize(), up = sky.direction.clone().cross(right);
  const middle = new THREE.Vector3();

  function fitShadow(focus, radius) {
    // Sizes in steps, so the shadow's grain does not crawl while the animal breathes.
    const r = 1.18 ** Math.ceil(Math.log(Math.max(radius, .4) * 1.12) / Math.log(1.18)), s = lamp.shadow, grain = 2 * r / shadowSize;
    const a = Math.round(focus.dot(right) / grain) * grain, b = Math.round(focus.dot(up) / grain) * grain, c = focus.dot(sky.direction);
    middle.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(sky.direction, c);
    lamp.target.position.copy(middle);
    lamp.position.copy(middle).addScaledVector(sky.direction, 90);
    lamp.updateMatrixWorld(); lamp.target.updateMatrixWorld();
    const cam = s.camera;
    if (cam.right !== r) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1; cam.far = 90 + r * 3 + 20; cam.updateProjectionMatrix(); }
    s.bias = -(.004 + grain * 1.2) / (cam.far - cam.near);
    s.normalBias = grain * 1.4;
    s.radius = Math.min(5, Math.max(1.2, .011 / grain));
    return r;
  }

  const eye = new THREE.Vector3();
  return {
    ground, light,
    sun: { direction: light.sunDirection.value, color: lamp.color, intensity: lamp.intensity, light: lamp },

    update(dt, view = camera, focus, radius = 3) {
      now += dt;
      uniforms.uNow.value = now;
      if (!focus) { focus = eye.setFromMatrixPosition(view.matrixWorld); focus.y = ground.height(focus.x, focus.z); }
      view.updateMatrixWorld();
      const r = fitShadow(focus, radius);
      terrain.update(view, focus);
      rocks.update(renderer, view, focus, r, sky.direction);
      dust.update(now);
    },

    step({ x, y, z, heading = 0, radius = .05, force = 1 }) {
      if (!(Math.abs(x) < 64 && Math.abs(z) < 64)) return;
      const f = Math.min(1, Math.max(0, force)), r = Math.min(1.2, Math.max(.01, radius));
      const onRock = Math.min(1, ground.stone(x, z) / .03);
      if (onRock < 1) prints.add(x, z, heading, r, f, now);
      dust.add(x, y ?? ground.height(x, z), z, heading, r, f, 1 - onRock * .8, now);
    },

    dispose() {
      scene.remove(...all, lamp, lamp.target);
      if (scene.environment === target.texture) scene.environment = before;
      target.dispose(); lamp.dispose(); terrain.dispose(); rocks.dispose(); prints.dispose(); dust.dispose();
      dome.geometry.dispose(); dome.material.dispose(); shade.geometry.dispose(); shade.material.dispose();
      sky.smooth.dispose(); sky.fine.dispose();
      for (const u of Object.values(land)) u.value.dispose();
    },
  };
}
