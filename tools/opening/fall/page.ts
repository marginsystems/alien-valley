import {
  ACESFilmicToneMapping,
  CylinderGeometry,
  DoubleSide,
  Euler,
  FloatType,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { createFall } from '../../../src/opening/fall/index.ts';
import type { FallState } from '../../../src/opening/fall/index.ts';
import { EYE, PANES } from '../../../src/opening/plan.ts';
import type { Vec3 } from '../../../src/opening/plan.ts';
import { stateAt } from './course.ts';
import type { Measured } from './window.ts';

const DEGREE = Math.PI / 180;
const FRAME = 1 / 60;
const LENGTH = 18.5;
const query = new URLSearchParams(location.search);
const number = (name: string, otherwise: number) => Number(query.get(name) ?? otherwise);

const renderer = new WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(number('ratio', 1));
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
document.body.append(renderer.domElement);

const elevation = number('sun', 19.1) * DEGREE;
const azimuth = 0.6297;
const sun = new Vector3(
  Math.cos(elevation) * Math.cos(azimuth),
  Math.sin(elevation),
  Math.cos(elevation) * Math.sin(azimuth),
);
const fall = await createFall({ renderer, quality: number('quality', 1), assets: './' });
const camera = new PerspectiveCamera(62, 1, 0.05, 50);
const scene = new Scene();
const ship = new Group();
ship.rotation.order = 'YXZ';
scene.add(ship);

function buildFrame(): void {
  const black = new MeshBasicMaterial({ color: 0x050505, side: DoubleSide });
  const bar = (from: Vec3, to: Vec3) => {
    const start = new Vector3(...from);
    const way = new Vector3(...to).sub(start);
    const mesh = new Mesh(new CylinderGeometry(0.045, 0.045, way.length() + 0.045, 10), black);
    mesh.position.copy(start).addScaledVector(way, 0.5);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way.normalize());
    ship.add(mesh);
  };
  for (const pane of [PANES.front, PANES.left, PANES.right]) {
    pane.forEach((corner, i) => bar(corner, pane[(i + 1) % pane.length]));
  }
  const dash = new Mesh(new PlaneGeometry(4, 1.6), black);
  dash.position.set(0, 0.06, 2.6);
  ship.add(dash);
}

function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}

function draw(state: FallState, yaw: number, tip: number, frame: boolean): void {
  ship.rotation.set(state.pitch, state.heading, state.roll);
  ship.updateMatrixWorld(true);
  camera.position.set(...EYE.seat).applyMatrix4(ship.matrixWorld);
  camera.quaternion.setFromEuler(new Euler(-tip * DEGREE, Math.PI + yaw * DEGREE, 0, 'YXZ'));
  camera.quaternion.premultiply(ship.quaternion);
  camera.updateMatrixWorld();
  fall.render(camera);
  if (!frame) return;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(scene, camera);
}

let at = 0;

function go(t: number): void {
  if (t < at) throw new Error('The fall only runs forwards');
  while (at < t - 1e-6) {
    const dt = Math.min(FRAME, t - at);
    at += dt;
    fall.update(dt, stateAt(at, sun));
  }
}

function meanOutside(state: FallState): number[] {
  const side = 96;
  const wide = new PerspectiveCamera(140, 1, 0.1, 10);
  wide.rotation.set(-state.pitch, state.heading + Math.PI, 0, 'YXZ');
  wide.updateMatrixWorld();
  const target = new WebGLRenderTarget(side, side, { type: FloatType });
  renderer.setRenderTarget(target);
  fall.render(wide);
  const dots = new Float32Array(side * side * 4);
  renderer.readRenderTargetPixels(target, 0, 0, side, side, dots);
  renderer.setRenderTarget(null);
  target.dispose();
  const reach = Math.tan(70 * DEGREE);
  const sum = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < side * side; i++) {
    const x = (((i % side) + 0.5) / side) * 2 - 1;
    const y = ((Math.floor(i / side) + 0.5) / side) * 2 - 1;
    const cos = 1 / Math.sqrt(1 + (x * x + y * y) * reach * reach);
    const share = cos ** 4;
    weight += share;
    for (let c = 0; c < 3; c++) sum[c] += Math.min(dots[i * 4 + c], 20) * share;
  }
  return sum.map((v) => v / weight);
}

function measure(t: number): Measured {
  go(t);
  const state = stateAt(at, sun);
  const light = fall.light();
  return {
    high: state.high,
    heat: state.heat,
    cloud: state.cloud,
    mean: meanOutside(state),
    sky: light.sky.toArray(),
    sun: light.sun.toArray(),
    glow: light.glow.toArray(),
    flicker: light.flicker,
  };
}

function play(): void {
  renderer.setAnimationLoop(() => {
    if (at + FRAME > LENGTH) {
      location.reload();
      return;
    }
    go(at + FRAME);
    draw(stateAt(at, sun), number('yaw', 0), number('tip', 0), true);
  });
}

buildFrame();
resize();
addEventListener('resize', resize);
fall.update(1e-4, stateAt(0, sun));
const before = performance.now();
fall.warm();
renderer.getContext().finish();

window.warmed = performance.now() - before;
window.bench = { renderer };
window.measure = measure;
window.show = (t, yaw, tip, frame) => {
  go(t);
  draw(stateAt(at, sun), yaw, tip, frame);
};
if (!query.has('still')) play();
window.ready = true;
