// The valley: ground, rocks, sky, light, haze, dust and footprints. The interface is in CONTRACT.md.
import * as THREE from 'three';
import { openGround } from './ground.js';
import { begin, bytes, json, noiseMap } from './load.js';
import { createDays, lightOf } from './days.js';
import { createDome, createEnvironment, loadSky } from './sky.js';
import { createShade, createTerrain, LAND_MAPS, loadLand } from './terrain.js';
import { loadRocks } from './rocks.js';
import { createPrints } from './prints.js';
import { createDust } from './dust.js';
import { createLitter } from './litter.js';
import { createFine } from './fine.js';
import { loadPlaces } from './places.js';
import { contactDefines, createContact } from './contact.js';
import { createSun } from './sun.js';
import { createWeather } from './weather.js';
import { thrift } from '../animal/thrift.js';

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
  { shadow: 2048, contact: 256, reach: [7.2, 7.6, 8], slide: .84, side: 32, shade: 128, error: 1.8, litter: 9, texture: 2048, fine: 4 },
  { shadow: 4096, contact: 256, reach: [9, 10, 10.5], slide: .76, side: 32, shade: 256, error: 1.3, litter: 11, texture: 2048, fine: 16 },
];

export async function createWorld({ renderer, scene, camera, onProgress = () => {}, onLight = () => {}, assets = `${import.meta.env?.BASE_URL ?? '/'}world/`, quality }) {
  // Without a wish: what the address asks for (?quality=2), or what the device looks like.
  quality = +(quality ?? new URLSearchParams(globalThis.location?.search).get('quality') ?? (globalThis.matchMedia?.('(pointer: coarse)').matches ? 0 : 1));
  quality = Math.min(2, Math.max(0, Math.round(quality) || 0));
  const look = { ...QUALITY[quality], quality, defines: { QUALITY: quality, ...contactDefines(quality) } }, shadowSize = look.shadow;
  // Nine tenths of the wait are the bytes, the rest is unpacking and handing them to the graphics card.
  thrift.renderer = renderer;
  begin(assets, share => onProgress(share * .9));
  // Without tone mapping everything towards the sun clips to white. A page that has chosen one keeps it.
  if (renderer.toneMapping === THREE.NoToneMapping) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .85; }
  look.fine = Math.min(look.fine, renderer.capabilities.getMaxAnisotropy());

  const environment = createEnvironment(renderer);   // makes its shaders now, while the files are on their way
  const [sky, ground] = await Promise.all([
    loadSky(assets),
    Promise.all([bytes(`${assets}top.bin`), json(`${assets}top.json`)]).then(([top, info]) => openGround({ top, info })),
  ]);

  const mark = part => performance.mark?.(`valley ${part}`);  // read by tools/world/load.mjs
  mark('sky and heights open');

  // Light, all measured in the photo.
  const soil = new THREE.Color(...SOIL), morning = lightOf(sky.info, SOIL, HAZE_DENSITY);
  const light = {
    sunDirection: { value: sky.direction.clone() },
    sunColor: { value: morning.sun.clone() },
    skyColor: { value: morning.sky.clone() },
    groundColor: { value: morning.ground.clone() },
    hazeColor: { value: morning.haze.clone() },
    hazeDensity: { value: morning.density },
  };
  const sun = createSun(shadowSize, sky.direction, morning.lamp, morning.strength), lamp = sun.lamp;
  scene.add(lamp);

  const target = environment.make(sky.smooth, sky.direction, morning.ground);
  const before = scene.environment;

  mark('light ready');
  const prints = createPrints(ground), contact = createContact(look.contact);
  const uniforms = {
    uSkyBase: { value: sky.smooth }, uFilm: { value: morning.film.clone() }, uGrains: { value: morning.grains }, uSunDirection: light.sunDirection, uHaze: light.hazeDensity,
    uBounce: light.groundColor, uSoil: { value: soil }, uNow: { value: 0 }, uNoise: { value: noiseMap() }, uPrints: { value: prints.texture },
    uBodies: { value: contact.texture }, uBodiesAt: { value: contact.where },
  };
  const fine = createFine({ renderer, assets, quality, anisotropy: look.fine });
  Object.assign(uniforms, { uLandFine: { value: fine.texture }, uFineIn: fine.share, uFineAt: { value: .5 / fine.texture.image.width }, uReliefAt: { value: quality ? .5 / 2048 : .5 / 1024 } });
  const weather = createWeather({ renderer, scene, light, lamp, target, soil, uniforms, prints });
  scene.environment = weather.texture;
  // The shader of the ground takes longest by far, so it is asked for before the pictures of the ground are open.
  for (const k of LAND_MAPS) uniforms[k] = { value: null };
  const terrain = createTerrain(ground, uniforms, look), dome = createDome(sky, uniforms);
  // What stands in this light can be built from here on. The rest of the world is added to the same object below.
  const world = { ground, light, weather, uniforms, sun: { direction: light.sunDirection.value, color: lamp.color, get intensity() { return lamp.intensity; }, light: lamp } };
  // Draws what stands in the scene so far once, with its shadow and the darkening of the ground.
  world.touch = focus => { camera.updateMatrixWorld(); sun.fit(camera, focus, focus, 3); contact.draw(renderer, scene, focus, 3, []); renderer.render(scene, camera); };
  onLight(world);
  renderer.compile(terrain.mesh, camera, scene);
  mark('ground asked for');
  const [{ sunNear, sunFar, ...open }, rocks, places] = await Promise.all([loadLand(assets, ground, look), loadRocks(assets, uniforms, look, ground, sun.tight), loadPlaces(assets, terrain.make, look)]), land = {};
  for (const k of LAND_MAPS) { land[k] = uniforms[k]; land[k].value = open[k].value; }
  mark('ground and rocks open');

  const litter = look.litter ? createLitter(rocks, uniforms, look.litter) : null;
  // The disc keeps the sun's light but not its full glare: nothing on screen gains from more.
  dome.material.uniforms.uDisc.value.copy(morning.lamp).multiplyScalar(90);
  const shade = createShade(ground, look.shade);
  const dust = createDust(uniforms, light);
  const all = [terrain.mesh, rocks.group, places.group, shade, dome, dust.mesh, ...(litter ? [litter.group] : [])];
  scene.add(...all);
  mark('built');
  // The shaders start to be made here, side by side in the background, while the page still grows its first animal.
  renderer.compile(scene, camera);
  mark('shaders asked for');
  onProgress(1);
  // From here on, beside everything else: the fine light of the wide land and the fine shapes of its places.
  fine.show(0); places.more().catch(e => console.warn('The places stay coarse', e));

  // The later hours. What has to change with the sun is changed here, in one place.
  const days = createDays({
    renderer, assets, soil: SOIL, density: HAZE_DENSITY, land, rocks, skyDetail: sky.fine, environment: environment.make,
    first: { ...morning, info: sky.info, direction: sky.direction, smooth: sky.smooth, target, detail: sky.fine.image.data, near: sunNear, far: sunFar, stones: rocks.stones },
    turn(hour, step, atOnce) {
      fine.show(step, atOnce); places.turn(step);
      const u = dome.material.uniforms;
      light.sunDirection.value.copy(hour.direction); light.hazeDensity.value = hour.density;
      sun.turn(hour.direction); weather.day(hour);
      uniforms.uSkyBase.value = hour.smooth; uniforms.uFilm.value.copy(hour.film); uniforms.uGrains.value = hour.grains;
      u.uDetail.value = hour.info.detail; u.uDisc.value.copy(hour.lamp).multiplyScalar(90); u.uHalo.value.copy(hour.lamp);
    },
  });

  let now = 0, soon = 0;
  const eye = new THREE.Vector3(), foot = new THREE.Vector3();
  return Object.defineProperties(world, Object.getOwnPropertyDescriptors({
    // exact: metres around `focus` where the ground is drawn as finely as right under the eye, for wheels seen from behind.
    update(dt, view = camera, focus, radius = 3, exact = 0) {
      now += dt;
      uniforms.uNow.value = now;
      days.update(); fine.update(dt);
      if (soon && !weather.calm) { fine.prepare(soon); days.prepare(soon).catch(() => {}); soon = 0; }
      if (!focus) { focus = eye.setFromMatrixPosition(view.matrixWorld); focus.y = ground.height(focus.x, focus.z); }
      view.updateMatrixWorld();
      foot.setFromMatrixPosition(view.matrixWorld); foot.y = ground.base(foot.x, foot.z);
      const r = sun.fit(view, foot, focus, radius);
      terrain.update(view, focus, radius, exact);
      rocks.update(renderer, view, focus, r, light.sunDirection.value, sun.windows);
      places.update(renderer, view);
      litter?.update(view, ground, sun.tight);
      shade.follow(foot.x, foot.z);
      contact.draw(renderer, scene, focus, radius, all);
      dust.update(now);
    },

    step({ x, y, z, heading = 0, radius = .05, force = 1, leg = 0, side = leg % 2 ? -1 : 1, toes, toe }) {
      if (!(Math.abs(x) < 250 && Math.abs(z) < 250)) return;
      const f = Math.min(1, Math.max(0, force)), r = Math.min(1.2, Math.max(.01, radius));
      const onRock = Math.min(1, ground.stone(x, z) / .03);
      if (onRock < 1) prints.add(x, z, heading, r, f, now, { toes, toe, side });
      dust.add(x, y ?? ground.height(x, z), z, heading, r, f, 1 - onRock * .8, now);
    },

    // The day moves on: 0 late morning, 1 a low afternoon sun, 2 the last golden light. prepareDay fetches an hour and unpacks it
    // beside the page. day(step) puts it in place and says true; false if it is not here yet, so ask again as long as the dust is
    // thick. In a storm it takes about half a second, a piece per frame, in calm air it is done when the call returns.
    get today() { return days.today; },
    // True once everything that loads after the first picture is in place: the fine light of the wide land.
    get settled() { return fine.settled; },
    // On a phone an hour is fetched when its storm is here and not before: it takes 60 MB.
    prepareDay: step => { if (thrift.on) { soon = step; return Promise.resolve(); } fine.prepare(step); return days.prepare(step).then(() => {}); },
    day: step => days.set(step, weather.calm),

    // Smooth ground, clean air and the late morning again. While a storm is here only the first two: the hour stays.
    clear(keepHour) { if (weather.calm && !keepHour) days.set(0, true); prints.clear(); dust.clear(); weather.drift(0); },

    dispose() {
      scene.remove(...all, lamp);
      if (scene.environment === weather.texture) scene.environment = before;
      days.dispose(); fine.dispose(); environment.dispose(); weather.dispose(); target.dispose(); lamp.dispose(); terrain.dispose(); rocks.dispose(); places.dispose(); litter?.dispose(); contact.dispose(); prints.dispose(); dust.dispose();
      dome.geometry.dispose(); dome.material.dispose(); shade.geometry.dispose(); shade.material.dispose();
      sky.smooth.dispose(); sky.fine.dispose(); uniforms.uNoise.value.dispose();
      for (const u of Object.values(land)) u.value.dispose();
    },
  }));
}
