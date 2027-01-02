import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createContact } from '../../src/world/contact.ts';

test('contact AO render target uses RG16F without a depth buffer', () => {
  const contact = createContact(128);
  assert.equal(contact.texture.format, THREE.RGFormat);
  assert.equal(contact.texture.type, THREE.HalfFloatType);
  contact.dispose();
});
