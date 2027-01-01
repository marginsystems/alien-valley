import * as THREE from 'three';
import { createOwnShadow } from '../../pod/own.ts';
import { createClods } from './clods.ts';
import { toWorld } from './frames.ts';
import { loadChannels, loadMarks, loadParts, loadSurfaces } from './load.ts';
import type { Part } from './load.ts';
import { debrisGeometry, partGeometry } from './meshes.ts';
import { createPaint } from './paint.ts';
import type { Paint } from './paint.ts';
import { createScorch } from './scorch.ts';
import { createSmoke } from './smoke.ts';
import { createSparks } from './sparks.ts';
import type { OwnShadow, ValleyWorld, WreckState } from './world.ts';

export { shapeGround } from './trench.ts';
export { solids } from './solids.ts';
export type { ValleyWorld, WreckState } from './world.ts';

export interface WreckOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  world: ValleyWorld;
  quality: number;
  onProgress?: (share: number) => void;
  assets?: string;
}

export interface Wreck {
  group: THREE.Group;
  update(dt: number, camera: THREE.Camera, state: WreckState): void;
  dispose(): void;
}

interface Hull {
  group: THREE.Group;
  whole: THREE.Object3D;
  wrecked: THREE.Object3D;
  detailed: { geometry: THREE.BufferGeometry; coarse: number }[];
  dispose(): void;
}

const DEFAULT_ASSETS = `${(import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}opening/wreck/`;
const TOTAL_BYTES = 7_960_000;
const SHADOW_REACH = 6.1;
const RIVETS_SEEN_TO = 16;
const SOIL_LEVEL = -0.95;
const SUN_MOVED = 0.004 ** 2;
const MIDDLE = new THREE.Vector3(0, 0.7, -1.75);

function buildHull(parts: Map<string, Part>, paint: Paint): Hull {
  const group = new THREE.Group();
  group.name = 'wreck';
  const detailed: Hull['detailed'] = [];
  const made = new Map<string, THREE.BufferGeometry>();
  const mesh = (name: string): THREE.Mesh => {
    const part = parts.get(name);
    if (!part) throw new Error(`No part ${name}`);
    const geometry = made.get(name) ?? partGeometry(part);
    if (!made.has(name)) detailed.push({ geometry, coarse: part.coarse });
    made.set(name, geometry);
    const thing = new THREE.Mesh(geometry, paint.hull);
    thing.name = `wreck ${name}`;
    thing.castShadow = thing.receiveShadow = true;
    thing.onBeforeRender = () => {
      paint.follow(thing);
    };
    return thing;
  };
  const whole = mesh('nacelle');
  whole.position.set(0, 1.48, 0);
  whole.rotation.z = Math.PI;
  const wrecked = mesh('broken');
  group.add(mesh('ship'), mesh('nacelle'), whole, wrecked);
  return {
    group,
    whole,
    wrecked,
    detailed,
    dispose: () => made.forEach((geometry) => geometry.dispose()),
  };
}

function shadowKeeper(own: OwnShadow, group: THREE.Group, world: ValleyWorld): (broken: boolean) => void {
  const sun = new THREE.Vector3();
  const drawnSun = new THREE.Vector3();
  const middle = new THREE.Vector3();
  const back = new THREE.Matrix4();
  const fromShip = new THREE.Matrix4();
  let drawnBroken: boolean | null = null;
  return (broken) => {
    group.updateWorldMatrix(true, true);
    back.copy(group.matrixWorld).invert();
    sun.copy(world.light.sunDirection.value).transformDirection(back);
    if (broken !== drawnBroken || sun.distanceToSquared(drawnSun) > SUN_MOVED) {
      own.draw(group, middle.copy(MIDDLE).applyMatrix4(group.matrixWorld));
      fromShip.multiplyMatrices(own.matrix.value, group.matrixWorld);
      drawnSun.copy(sun);
      drawnBroken = broken;
    }
    own.matrix.value.multiplyMatrices(fromShip, back);
  };
}

export async function createWreck(options: WreckOptions): Promise<Wreck> {
  const { renderer, scene, world, onProgress = () => {} } = options;
  const quality = Math.max(0, Math.min(2, Math.round(options.quality)));
  const assets = options.assets ?? DEFAULT_ASSETS;
  const sharp = Math.min(renderer.capabilities.getMaxAnisotropy(), [2, 8, 16][quality]);
  const phone = quality === 0;
  let got = 0;
  const tell = (bytes: number): void => onProgress(Math.min(0.95, (got += bytes) / TOTAL_BYTES));
  const [parts, marks, surfaces, sky, ink, open] = await Promise.all([
    loadParts(`${assets}parts.bin`, tell),
    loadMarks(`${assets}marks.json`, tell),
    loadSurfaces(`${assets}relief.avif`, `${assets}tone.avif`, phone ? 1024 : 2048, sharp, tell),
    loadChannels(`${assets}light.avif`, 2, phone ? 2048 : 4096, 1, tell),
    loadChannels(`${assets}marks.webp`, 1, phone ? 1024 : 2048, sharp, tell),
    loadChannels(`${assets}soil.webp`, 1, 2048, 4, tell),
  ]);
  const own = createOwnShadow({
    renderer,
    world,
    size: phone ? 1024 : 2048,
    reach: SHADOW_REACH,
  }) as unknown as OwnShadow;
  const paint = createPaint({
    light: world.light,
    surfaces,
    sky,
    ink,
    marks,
    own,
    anisotropy: sharp,
    soilLevel: SOIL_LEVEL,
  });
  const hull = buildHull(parts, paint);
  const debris = new THREE.Mesh(debrisGeometry(parts, world.ground, quality), paint.pieces);
  debris.name = 'wreck debris';
  debris.castShadow = debris.receiveShadow = true;
  const clods = createClods(world, quality);
  const scorch = createScorch({ world, scene, own, open });
  const smoke = createSmoke(world, scene, quality);
  const sparks = createSparks(scene);
  const around = [debris, clods.mesh, scorch.mesh, smoke.mesh, sparks.mesh];
  scene.add(...around);
  const keepShadow = shadowKeeper(own, hull.group, world);
  keepShadow(true);
  const eye = new THREE.Vector3();
  const middle = new THREE.Vector3().fromArray(toWorld(MIDDLE.x, MIDDLE.y, MIDDLE.z));
  let flicker = 0;
  onProgress(1);
  return {
    group: hull.group,
    update(dt, camera, state) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      hull.whole.visible = !state.broken;
      hull.wrecked.visible = state.broken;
      paint.broken.value = state.broken ? 1 : 0;
      const near = !state.here || eye.distanceTo(middle) < RIVETS_SEEN_TO;
      for (const { geometry, coarse } of hull.detailed) geometry.setDrawRange(0, near ? Infinity : coarse);
      const shown = state.here && state.broken;
      for (const thing of around) thing.visible = shown;
      smoke.mesh.visible = shown && state.smoke > 0.003;
      sparks.mesh.visible = shown && state.sparks > 0.003;
      if (smoke.mesh.visible) smoke.update(dt, eye, state.smoke);
      if (sparks.mesh.visible) sparks.update(dt, state.sparks);
      else sparks.flash = 0;
      flicker += dt;
      const glow = 0.75 + 0.25 * Math.sin(flicker * 7.1) * Math.sin(flicker * 3.3 + 1);
      paint.ember.value = state.sparks * (glow + 1.5 * sparks.flash);
      keepShadow(state.broken);
    },
    dispose() {
      scene.remove(...around);
      hull.dispose();
      debris.geometry.dispose();
      for (const part of [paint, clods, scorch, smoke, sparks, own, surfaces, sky, ink, open]) part.dispose();
    },
  };
}
