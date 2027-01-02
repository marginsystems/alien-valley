import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createOwnShadow } from '../../src/pod/own.ts';

test('own shadow depth-only render target uses single-channel R8 colour attachment', () => {
  const own = createOwnShadow({
    renderer: {} as THREE.WebGLRenderer,
    world: { light: { sunDirection: { value: new THREE.Vector3(0, 1, 0) } } },
    size: 256,
  });
  assert.equal(own.target.texture.format, THREE.RedFormat);
  assert.equal(own.target.texture.type, THREE.UnsignedByteType);
  assert.equal(own.target.texture.generateMipmaps, false);
  assert.ok(own.target.depthTexture);
  own.dispose();
});
