import * as THREE from 'three';
import { thrift } from '../../../src/animal/thrift.ts';
import { SHIP } from '../../../src/opening/plan.ts';
import { createWreck, shapeGround } from '../../../src/opening/wreck/index.ts';
import type { ValleyWorld, WreckState } from '../../../src/opening/wreck/index.ts';
import type { Ground } from '../../../src/opening/wreck/trench.ts';
import { createWorld } from '../../../src/world/index.ts';

export interface Shot {
  eye: number[];
  target: number[];
  fov?: number;
  seconds?: number;
  state?: Partial<WreckState>;
  alone?: boolean;
}

export interface Lab {
  shoot(shot: Shot): string;
  numbers(): Record<string, number>;
  time(shot: Shot, frames: number): Record<string, number>;
}

interface LiveWorld extends ValleyWorld {
  update(dt: number, camera: THREE.Camera, focus?: THREE.Vector3, radius?: number): void;
  ground: Ground & { height(x: number, z: number): number };
}

declare global {
  interface Window {
    wreckLab?: Lab;
    failed?: string;
  }
}

const ask = new URLSearchParams(location.search);
const quality = Number(ask.get('quality') ?? 1);
const canvas = document.querySelector<HTMLCanvasElement>('#view');

const corners = ({ index }: THREE.BufferGeometry): number => index?.count ?? 0;

async function start(view: HTMLCanvasElement): Promise<Lab> {
  thrift.on = quality === 0;
  const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setSize(innerWidth, innerHeight, false);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.03, 4000);
  const onLight = (part?: LiveWorld): void => {
    if (part) shapeGround(part.ground);
  };
  const world = (await createWorld({ renderer, scene, camera, quality, onLight })) as unknown as LiveWorld;
  const wreck = await createWreck({ renderer, scene, world, quality });
  wreck.group.position.set(SHIP.x, SHIP.y, SHIP.z);
  wreck.group.rotation.set(SHIP.pitch, SHIP.heading, SHIP.roll, 'YXZ');
  scene.add(wreck.group);
  const focus = new THREE.Vector3();
  const empty = new THREE.Scene();
  empty.background = new THREE.Color(0x0b0d12);
  const aim = ({ eye, target, fov = 64 }: Shot): void => {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.fromArray(eye);
    camera.lookAt(focus.fromArray(target));
    camera.updateMatrixWorld();
  };
  const finish = (): void => {
    const gl = renderer.getContext();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  };
  return {
    time(shot, frames) {
      aim(shot);
      const measure = (here: boolean): number => {
        const state: WreckState = { here, smoke: 1, sparks: 1, broken: true };
        wreck.group.visible = here;
        let begun = 0;
        for (let i = -20; i < frames; i++) {
          if (i === 0) begun = performance.now();
          world.update(1 / 60, camera, undefined);
          wreck.update(1 / 60, camera, state);
          renderer.render(scene, camera);
          finish();
        }
        return (performance.now() - begun) / frames;
      };
      const before = measure(false);
      const after = measure(true);
      return { without: before, with: after };
    },
    shoot(shot) {
      const { seconds = 0, state = {}, alone = false } = shot;
      aim(shot);
      const full: WreckState = { here: true, smoke: 1, sparks: 1, broken: true, ...state };
      for (let i = 0; i < 3; i++) world.update(1 / 60, camera, undefined);
      wreck.update(seconds, camera, full);
      const shown = alone ? empty : scene;
      shown.add(wreck.group);
      renderer.render(shown, camera);
      scene.add(wreck.group);
      return view.toDataURL('image/jpeg', 0.9);
    },
    numbers() {
      let triangles = 0;
      wreck.group.traverse((thing) => {
        if (thing instanceof THREE.Mesh && thing.visible)
          triangles += corners(thing.geometry as THREE.BufferGeometry) / 3;
      });
      const debris = scene.getObjectByName('wreck debris');
      const pieces = debris instanceof THREE.Mesh ? corners(debris.geometry as THREE.BufferGeometry) / 3 : 0;
      const { calls, triangles: drawn } = renderer.info.render;
      return { hull: triangles, pieces, calls, drawn, textures: renderer.info.memory.textures };
    },
  };
}

if (canvas) {
  start(canvas).then(
    (lab) => {
      window.wreckLab = lab;
    },
    (error: unknown) => {
      window.failed = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error);
    },
  );
}
