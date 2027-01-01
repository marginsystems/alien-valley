import * as THREE from 'three';
import { openGround } from './ground.ts';
import { begin, bytes, json, noiseMap } from './load.ts';
import { createDays, lightOf, type Hour } from './days.ts';
import { createDome, createEnvironment, loadSky } from './sky.ts';
import { createShade, createTerrain, LAND_MAPS, loadLand } from './terrain.ts';
import { loadRocks } from './rocks.ts';
import { createPrints } from './prints.ts';
import { createDust } from './dust.ts';
import { createLitter } from './litter.ts';
import { createFine } from './fine.ts';
import { loadPlaces } from './places.ts';
import { contactDefines, createContact } from './contact.ts';
import { createSun } from './sun.ts';
import { createWeather } from './weather.ts';
import { createPicture } from './picture.ts';
import { createRiver } from './river.ts';
import { createStand } from './stand.ts';
import { createLife } from './life.ts';
import { thrift } from '../animal/thrift.ts';
import type { GroundInfo } from './ground.ts';
import type { LandMaps, Look, Rgb, Uniforms, World, WorldOptions, WorldUniforms } from './types.ts';

export { openGround };

type Pictures = Record<string, THREE.IUniform<THREE.Texture>>;

const HAZE_DENSITY = 0.0006;
const SOIL: Rgb = [0.3, 0.172, 0.092];

const QUALITY: Omit<Look, 'quality' | 'defines'>[] = [
  {
    shadow: 1024,
    contact: 128,
    reach: [7.2, 7.2, 7.2],
    slide: 0.84,
    side: 16,
    shade: 64,
    error: 2.6,
    litter: 0,
    texture: 1024,
    fine: 2,
  },
  {
    shadow: 2048,
    contact: 256,
    reach: [7.2, 7.6, 8],
    slide: 0.84,
    side: 32,
    shade: 128,
    error: 1.8,
    litter: 9,
    texture: 2048,
    fine: 4,
  },
  {
    shadow: 4096,
    contact: 256,
    reach: [9, 10, 10.5],
    slide: 0.76,
    side: 32,
    shade: 256,
    error: 1.3,
    litter: 11,
    texture: 2048,
    fine: 16,
  },
];

export async function createWorld({
  renderer,
  scene,
  camera,
  onProgress = () => {},
  onLight = () => {},
  shape = null,
  assets = `${import.meta.env?.BASE_URL ?? '/'}world/`,
  quality,
}: WorldOptions): Promise<World> {
  quality = +(
    quality ??
    new URLSearchParams(globalThis.location?.search).get('quality') ??
    (globalThis.matchMedia?.('(pointer: coarse)').matches ? 0 : 1)
  );
  quality = Math.min(2, Math.max(0, Math.round(quality) || 0));
  const look: Look = { ...QUALITY[quality], quality, defines: { QUALITY: quality, ...contactDefines(quality) } },
    shadowSize = look.shadow;
  thrift.renderer = renderer;
  begin(assets, (share) => onProgress(share * 0.9));
  if (renderer.toneMapping === THREE.NoToneMapping) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
  }
  look.fine = Math.min(look.fine, renderer.capabilities.getMaxAnisotropy());

  const environment = createEnvironment(renderer);
  const [sky, ground] = await Promise.all([
    loadSky(assets),
    Promise.all([bytes(`${assets}top.bin`), json<GroundInfo>(`${assets}top.json`)]).then(([top, info]) => {
      if (shape) {
        info.solids = [...info.solids, ...shape.solids];
        info.bare = shape.bare;
      }
      const ground = openGround({ top, info });
      shape?.ground(ground, info);
      return ground;
    }),
  ]);

  const mark = (part: string) => performance.mark?.(`valley ${part}`);
  mark('sky and heights open');

  const soil = new THREE.Color(...SOIL),
    morning = lightOf(sky.info, SOIL, HAZE_DENSITY);
  const light = {
    sunDirection: { value: sky.direction.clone() },
    sunColor: { value: morning.sun.clone() },
    skyColor: { value: morning.sky.clone() },
    groundColor: { value: morning.ground.clone() },
    hazeColor: { value: morning.haze.clone() },
    hazeDensity: { value: morning.density },
  };
  const sun = createSun(shadowSize, sky.direction, morning.lamp, morning.strength),
    lamp = sun.lamp;
  scene.add(lamp);

  const target = environment.make(sky.smooth, sky.direction, morning.ground);
  const before = scene.environment;

  mark('light ready');
  const prints = createPrints(ground),
    contact = createContact(look.contact);
  const uniforms = {
    uSkyBase: { value: sky.smooth },
    uFilm: { value: morning.film.clone() },
    uGrains: { value: morning.grains },
    uSunDirection: light.sunDirection,
    uHaze: light.hazeDensity,
    uBounce: light.groundColor,
    uSoil: { value: soil },
    uNow: { value: 0 },
    uNoise: { value: noiseMap() },
    uLandTable: { value: prints.texture },
    uBodies: { value: contact.texture },
    uBodiesAt: { value: contact.where },
  } as WorldUniforms;
  const fine = createFine({ renderer, assets, quality, anisotropy: look.fine });
  Object.assign(uniforms, {
    uLandFine: { value: fine.texture },
    uFineIn: fine.share,
    uFineAt: { value: 0.5 / fine.texture.image.width },
    uReliefAt: { value: quality ? 0.5 / 2048 : 0.5 / 1024 },
  });
  const weather = createWeather({ renderer, scene, light, lamp, target, soil, uniforms, prints });
  scene.environment = weather.texture;
  for (const k of LAND_MAPS) (uniforms as Uniforms)[k] = { value: null };
  const stand = createStand({ renderer, uniforms, quality });
  const dome = createDome(sky, uniforms),
    picture = createPicture({ renderer, scene, uniforms, on: quality > 0 }),
    river = createRiver({ ground, uniforms, light, look, picture, dome });
  const life = createLife({
    planted: ground.planted,
    uniforms,
    look,
    stand,
    sun: light.sunColor,
    tight: sun.tight,
  });
  life.turn(sky.direction);
  const terrain = createTerrain(ground, uniforms, look);
  const world = {
    ground,
    light,
    weather,
    uniforms,
    sun: {
      direction: light.sunDirection.value,
      color: lamp.color,
      get intensity() {
        return lamp.intensity;
      },
      light: lamp as THREE.Light,
    },
  } as World;
  world.touch = (focus) => {
    camera.updateMatrixWorld();
    sun.fit(camera, focus, focus, 3);
    contact.draw(renderer, scene, focus, 3, []);
    renderer.render(scene, camera);
  };
  onLight(world);
  renderer.compile(terrain.mesh, camera, scene);
  mark('ground asked for');
  const [{ sunNear, sunFar, pieces, ...open }, rocks, places] = await Promise.all([
      loadLand(assets, ground, river.water, look, renderer),
      loadRocks(assets, uniforms, look, ground, sun.tight),
      loadPlaces(assets, terrain.make, look),
    ]),
    land = {} as LandMaps & Pictures;
  for (const k of LAND_MAPS) {
    (land as Pictures)[k] = uniforms[k];
    (land as Pictures)[k].value = open[k].value;
  }
  prints.lay(pieces);
  mark('ground and rocks open');

  const litter = look.litter ? createLitter(rocks, uniforms, look.litter) : null;
  dome.material.uniforms.uDisc.value.copy(morning.lamp).multiplyScalar(90);
  const shade = createShade(ground, look.shade);
  const dust = createDust(uniforms, light);
  const all = [
    terrain.mesh,
    rocks.group,
    places.group,
    shade,
    dome,
    river.mesh,
    life.group,
    dust.mesh,
    ...(litter ? [litter.group] : []),
  ];
  scene.add(...all);
  mark('built');
  renderer.compile(scene, camera);
  void picture.ready();
  mark('shaders asked for');
  onProgress(1);
  fine.show(0);
  places.more().catch((e: unknown) => console.warn('The places stay coarse', e));

  const days = createDays({
    renderer,
    assets,
    soil: SOIL,
    density: HAZE_DENSITY,
    land,
    rocks,
    skyDetail: sky.fine,
    environment: environment.make,
    first: {
      ...morning,
      info: sky.info,
      direction: sky.direction,
      smooth: sky.smooth,
      target,
      detail: sky.fine.image.data as Hour['detail'],
      near: sunNear,
      far: sunFar,
      stones: rocks.stones,
    },
    turn(hour, step, atOnce) {
      fine.show(step, atOnce);
      places.turn(step);
      const u = dome.material.uniforms;
      light.sunDirection.value.copy(hour.direction);
      light.hazeDensity.value = hour.density;
      sun.turn(hour.direction);
      weather.day(hour);
      life.turn(hour.direction);
      uniforms.uSkyBase.value = hour.smooth;
      uniforms.uFilm.value.copy(hour.film);
      uniforms.uGrains.value = hour.grains;
      u.uDetail.value = hour.info.detail;
      u.uDisc.value.copy(hour.lamp).multiplyScalar(90);
      u.uHalo.value.copy(hour.lamp);
    },
  });

  let now = 0,
    soon = 0;
  const eye = new THREE.Vector3(),
    foot = new THREE.Vector3();
  return Object.defineProperties(
    world,
    Object.getOwnPropertyDescriptors({
      update(dt, view = camera, focus, radius = 3, exact = 0) {
        now += dt;
        picture.hook();
        uniforms.uNow.value = now;
        days.update();
        fine.update(dt);
        if (soon && !weather.calm) {
          void fine.prepare(soon);
          days.prepare(soon).catch(() => {});
          soon = 0;
        }
        if (!focus) {
          focus = eye.setFromMatrixPosition(view.matrixWorld);
          focus.y = ground.height(focus.x, focus.z);
        }
        view.updateMatrixWorld();
        foot.setFromMatrixPosition(view.matrixWorld);
        foot.y = ground.base(foot.x, foot.z);
        const r = sun.fit(view, foot, focus, radius);
        terrain.update(view, focus, radius, exact);
        rocks.update(renderer, view, focus, r, light.sunDirection.value, sun.windows);
        places.update(renderer, view);
        litter?.update(view, ground, sun.tight);
        life.update(view);
        shade.follow(foot.x, foot.z);
        contact.draw(renderer, scene, focus, radius, all);
        dust.update(now);
      },

      step({ x, y, z, heading = 0, radius = 0.05, force = 1, leg = 0, side = leg % 2 ? -1 : 1, toes, toe, mass }) {
        if (!(Math.abs(x) < 250 && Math.abs(z) < 250)) return;
        const f = Math.min(1, Math.max(0, force)),
          r = Math.min(1.2, Math.max(0.01, radius));
        const water = ground.deep(x, z);
        if (water > 0.02) {
          river.ring(x, z, now, Math.min(0.5, 0.1 + r * 0.7) * (0.4 + 0.6 * f));
          dust.splash(x, ground.base(x, z) + water, z, heading, r, f, now);
          return;
        }
        const onRock = Math.min(1, ground.stone(x, z) / 0.03);
        if (onRock < 1) prints.add(x, z, heading, r, f, now, { toes, toe, side, mass });
        dust.add(x, y ?? ground.height(x, z), z, heading, r, f, 1 - onRock * 0.8, now);
      },

      get today() {
        return days.today;
      },
      get settled() {
        return fine.settled;
      },
      prepareDay: (step) => {
        if (thrift.on) {
          soon = step;
          return Promise.resolve();
        }
        void fine.prepare(step);
        return days.prepare(step).then(() => {});
      },
      day: (step) => days.set(step, weather.calm),

      clear(keepHour) {
        if (weather.calm && !keepHour) days.set(0, true);
        prints.clear();
        dust.clear();
        weather.drift(0);
      },

      dispose() {
        scene.remove(...all, lamp);
        if (scene.environment === weather.texture) scene.environment = before;
        days.dispose();
        fine.dispose();
        environment.dispose();
        weather.dispose();
        target.dispose();
        lamp.dispose();
        terrain.dispose();
        rocks.dispose();
        places.dispose();
        litter?.dispose();
        river.dispose();
        life.dispose();
        stand.dispose();
        picture.dispose();
        contact.dispose();
        prints.dispose();
        dust.dispose();
        dome.geometry.dispose();
        dome.material.dispose();
        shade.geometry.dispose();
        shade.material.dispose();
        sky.smooth.dispose();
        sky.fine.dispose();
        uniforms.uNoise.value.dispose();
        for (const u of Object.values(land)) u.value.dispose();
      },
    } satisfies Omit<World, 'ground' | 'light' | 'weather' | 'uniforms' | 'sun' | 'touch'>),
  );
}
