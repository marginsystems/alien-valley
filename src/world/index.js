// The valley: ground, rocks, sky, light, haze, dust and footprints. The interface is in CONTRACT.md.
import * as THREE from 'three';
import { openGround } from './ground.js';
import { begin, bytes, json, noiseMap, unpack } from './load.js';
import { createDome, environment, loadSky } from './sky.js';
import { createShade, createTerrain, loadLand } from './terrain.js';
import { loadRocks } from './rocks.js';
import { createPrints } from './prints.js';
import { createDust } from './dust.js';
import { createLitter } from './litter.js';
import { contactDefines, contactLoops, createContact } from './contact.js';
import { loops } from './glsl.js';

export { openGround };

// Air: share of light lost per metre at the valley floor.
const HAZE_DENSITY = .00042;
// What the sun leaves of a mean patch of soil, linear.
const SOIL = [.30, .172, .092];

// 0 for phones, 1 for everyday computers, 2 for film: everything at its best.
//   shadow, contact  size of the live shadow map and of the picture of the bodies from below
//   reach, slide     how far each ring of ground goes, in patches, and where it starts to change into the next
//   side             cells along a patch;  shade: cells of the land in the shadow map
//   error            how many pixels a stone may be off;  litter: metres to which pebbles lie
//   texture          widest side of a scan;  fine: how sharp scans stay at a flat angle
const QUALITY = [
  { shadow: 1024, contact: 128, reach: [7.2, 7.2, 7.2], slide: .84, side: 16, shade: 64, error: 2.6, litter: 0, texture: 1024, fine: 2 },
  { shadow: 2048, contact: 256, reach: [7.2, 7.6, 8], slide: .84, side: 32, shade: 128, error: 1.8, litter: 7, texture: 2048, fine: 4 },
  { shadow: 4096, contact: 256, reach: [9, 10, 10.5], slide: .76, side: 32, shade: 256, error: 1.3, litter: 11, texture: 2048, fine: 16 },
];

export async function createWorld({ renderer, scene, camera, onProgress = () => {}, assets = `${import.meta.env?.BASE_URL ?? '/'}world/`, quality }) {
  // Without a wish: what the address asks for (?quality=2), or what the device looks like.
  quality = +(quality ?? new URLSearchParams(globalThis.location?.search).get('quality') ?? (globalThis.matchMedia?.('(pointer: coarse)').matches ? 0 : 1));
  quality = Math.min(2, Math.max(0, Math.round(quality) || 0));
  const look = { ...QUALITY[quality], quality, defines: { QUALITY: quality, ...contactDefines(quality) } }, shadowSize = look.shadow;
  // Nine tenths of the wait are the bytes, the rest is unpacking and handing them to the graphics card.
  begin(assets, share => onProgress(share * .9));
  for (const name of ['ground_colour.avif', 'ground_relief.avif', 'rocks_colour.webp', 'rocks_relief.avif']) unpack(assets + name, look.texture);
  for (const name of ['light_near.webp', 'light_far.webp', 'cover.webp', 'sky_detail.webp']) unpack(assets + name, 0);
  // Without tone mapping everything towards the sun clips to white. A page that has chosen one keeps it.
  if (renderer.toneMapping === THREE.NoToneMapping) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .85; }
  look.fine = Math.min(look.fine, renderer.capabilities.getMaxAnisotropy());

  const [sky, ground] = await Promise.all([
    loadSky(assets),
    Promise.all([bytes(`${assets}top.bin`), json(`${assets}top.json`)]).then(([top, info]) => openGround({ top, info })),
  ]);

  const mark = part => performance.mark?.(`valley ${part}`);  // read by tools/world/load.mjs
  mark('sky and heights open');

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

  mark('light ready');
  const prints = createPrints(ground), contact = createContact(look.contact);
  const uniforms = {
    uSkyBase: { value: sky.smooth }, uSunDirection: light.sunDirection, uHaze: light.hazeDensity,
    uBounce: light.groundColor, uSoil: { value: soil }, uNow: { value: 0 }, uNoise: { value: noiseMap() }, uPrints: { value: prints.texture },
    uBodies: { value: contact.texture }, uBodiesAt: { value: contact.where },
    ...loops, ...contactLoops(quality), uFaces: { value: quality ? 9 : 6 },
  };
  const [land, rocks] = await Promise.all([loadLand(assets, ground, look), loadRocks(assets, uniforms, look)]);
  Object.assign(uniforms, land);
  mark('ground and rocks open');

  const terrain = createTerrain(ground, uniforms, look);
  const litter = look.litter ? createLitter(rocks, uniforms, look.litter) : null;
  const dome = createDome(sky, uniforms);
  // The disc keeps the sun's light but not its full glare: nothing on screen gains from more.
  dome.material.uniforms.uDisc.value.setRGB(...sunLight.map(v => v / strongest * 90));
  const shade = createShade(ground, look.shade);
  const dust = createDust(uniforms, light);
  const all = [terrain.mesh, rocks.group, shade, dome, dust.mesh, ...(litter ? [litter.group] : [])];
  scene.add(...all);
  mark('built');
  // The shaders start to be made here, side by side in the background, while the page still grows its first animal.
  renderer.compile(scene, camera);
  mark('shaders asked for');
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
      terrain.update(view, focus, radius);
      rocks.update(renderer, view, focus, r, sky.direction);
      litter?.update(view, ground, r < 5);
      contact.draw(renderer, scene, focus, radius, all);
      dust.update(now);
    },

    step({ x, y, z, heading = 0, radius = .05, force = 1, leg = 0, side = leg % 2 ? -1 : 1, toes, toe }) {
      if (!(Math.abs(x) < 64 && Math.abs(z) < 64)) return;
      const f = Math.min(1, Math.max(0, force)), r = Math.min(1.2, Math.max(.01, radius));
      const onRock = Math.min(1, ground.stone(x, z) / .03);
      if (onRock < 1) prints.add(x, z, heading, r, f, now, { toes, toe, side });
      dust.add(x, y ?? ground.height(x, z), z, heading, r, f, 1 - onRock * .8, now);
    },

    // Smooth ground and clean air again.
    clear() { prints.clear(); dust.clear(); },

    dispose() {
      scene.remove(...all, lamp, lamp.target);
      if (scene.environment === target.texture) scene.environment = before;
      target.dispose(); lamp.dispose(); terrain.dispose(); rocks.dispose(); litter?.dispose(); contact.dispose(); prints.dispose(); dust.dispose();
      dome.geometry.dispose(); dome.material.dispose(); shade.geometry.dispose(); shade.material.dispose();
      sky.smooth.dispose(); sky.fine.dispose(); uniforms.uNoise.value.dispose();
      for (const u of Object.values(land)) u.value.dispose();
    },
  };
}
