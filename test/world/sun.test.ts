import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createSun } from '../../src/world/sun.ts';

test('sun shadow cameras include layer 0 and layer 1 while the main camera stays on layer 0', () => {
  const sun = createSun(1024, new THREE.Vector3(0.4, 0.7, 0.5).normalize(), new THREE.Color(1, 1, 1), 1);
  const main = new THREE.PerspectiveCamera();
  const layer0 = new THREE.Layers();
  const layer1 = new THREE.Layers();
  layer1.set(1);

  assert.equal(main.layers.test(layer1), false);
  assert.equal(sun.windows.camera.layers.test(layer0), true);
  assert.equal(sun.windows.camera.layers.test(layer1), true);
  assert.notEqual(sun.windows.camera.layers.mask & 0xfffffffe, 0);
  for (const cascade of sun.windows._cameras) {
    assert.equal(cascade.layers.test(layer0), true);
    assert.equal(cascade.layers.test(layer1), true);
  }
  sun.dispose();
});
