import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Drone } from '../../src/drone/drone.ts';
import type { BodyModel } from '../../src/drone/body-model.ts';
import type { BodyPaint } from '../../src/drone/body-paint.ts';
import { Warden } from '../../src/drone/warden.ts';
import { flatGround, hoverPose } from './valley.ts';

test('warden shadow skips main pass and restores shared far geometry drawRange immediately after render', () => {
  const scene = new THREE.Scene();
  const near = new THREE.BoxGeometry();
  const mid = new THREE.BoxGeometry();
  const far = new THREE.BoxGeometry();
  const model: BodyModel = {
    near,
    mid,
    far,
    plan: {
      unit: 1,
      pivots: {
        pod: [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ],
        fan: [0, 0, 0],
        eye: [0, 0, 0.2],
      },
      limits: { tilt: [-0.5, 0.5], swing: 0.5 },
    },
    dispose() {
      near.dispose();
      mid.dispose();
      far.dispose();
    },
  };
  const paint = {
    material: () => ({
      material: new THREE.MeshStandardMaterial(),
      look: { uEye: { value: new THREE.Vector4() }, uGive: { value: 0 } },
    }),
  } as unknown as BodyPaint;
  const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const motor = new THREE.SphereGeometry(0.1);
  const nozzle = new THREE.SphereGeometry(0.05);
  const warden = new Warden({ id: 0, patrol: { poseAt: () => ({ ...hoverPose }) }, ground: flatGround });
  const drone = new Drone({ scene, model, paint, unseen, motor, nozzle }, warden, 0);
  const shadow = drone.group.getObjectByName('warden shadow') as THREE.SkinnedMesh;
  const renderer = {} as THREE.WebGLRenderer;
  const camera = new THREE.PerspectiveCamera();

  shadow.onBeforeRender(renderer, scene, camera, far, unseen, null!);
  assert.equal(far.drawRange.count, 0);
  shadow.onAfterRender(renderer, scene, camera, far, unseen, null!);
  assert.equal(far.drawRange.count, Infinity);

  const contact = new THREE.MeshBasicMaterial({ name: 'valley contact' });
  shadow.onBeforeRender(renderer, scene, camera, far, contact, null!);
  assert.equal(far.drawRange.count, Infinity);
  shadow.onAfterRender(renderer, scene, camera, far, contact, null!);
  assert.equal(far.drawRange.count, Infinity);

  contact.dispose();
  drone.dispose();
  model.dispose();
  unseen.dispose();
  motor.dispose();
  nozzle.dispose();
});
