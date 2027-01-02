import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShade, createTerrain } from '../../src/world/terrain.ts';
import type { Ground, Look, WorldUniforms } from '../../src/world/types.ts';

test('shade of the land sits on layer 1 only', () => {
  const ground = { base: () => 0 } as unknown as Pick<Ground, 'base'>;
  const shade = createShade(ground, 16);
  const layer0 = new THREE.Layers();
  const layer1 = new THREE.Layers();
  layer1.set(1);

  assert.equal(shade.name, 'shade of the land');
  assert.equal(shade.layers.test(layer0), false);
  assert.equal(shade.layers.test(layer1), true);
  shade.geometry.dispose();
  shade.material.dispose();
});

test('terrain skips redundant node buffer uploads when camera and focus are stationary', () => {
  const ground = { base: () => 0, dip: [1, 0] as [number, number] };
  const look = { side: 4, reach: [4, 4, 4] as [number, number, number], slide: 0.8, defines: {} } as Pick<
    Look,
    'side' | 'reach' | 'slide' | 'defines'
  >;
  const terrain = createTerrain(ground, {} as WorldUniforms, look);
  const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 1000);
  camera.position.set(0, 2, 0);
  camera.lookAt(0, 2, 10);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  const node = terrain.mesh.geometry.getAttribute('node') as THREE.InstancedBufferAttribute;
  const focus = { x: 0, z: 10 };
  terrain.update(camera, focus, 24);
  const firstVersion = node.version;
  assert.ok(terrain.mesh.geometry.instanceCount > 0);

  terrain.update(camera, focus, 24);
  assert.equal(node.version, firstVersion);

  camera.position.x = 1;
  terrain.update(camera, focus, 24);
  assert.equal(node.version, firstVersion + 1);

  terrain.update(camera, { x: 2, z: 10 }, 24);
  assert.equal(node.version, firstVersion + 2);

  terrain.dispose();
});
