import * as T from 'three';
import { createCabin, type Cabin, type CabinMood, type Warning } from '../../../src/opening/cabin/index.ts';
import { SHIP } from '../../../src/opening/plan.ts';

interface View {
  at: [number, number, number];
  to: [number, number, number];
  fov: number;
}

const VIEWS: Record<string, View> = {
  up: { at: [0, 1.25, 0.1], to: [0, 2.04, 0.56], fov: 78 },
  down: { at: [0, 1.25, 0.1], to: [0, 0.65, 0.63], fov: 72 },
  shoulder: { at: [0.11, 1.25, -0.03], to: [1.68, 1.13, -1.87], fov: 75 },
  port: { at: [0.052, 1.24, -0.013], to: [1.31, 1.02, -1.56], fov: 72 },
  starboard: { at: [-0.052, 1.24, -0.013], to: [-1.31, 1.02, -1.56], fov: 72 },
  aft: { at: [0.1, 1.58, -0.63], to: [0, 1.1, -2.7], fov: 76 },
  seat: { at: [0, 1.25, 0.1], to: [0, 1.06, 2.2], fov: 72 },
  left: { at: [0, 1.25, 0.1], to: [1.6, 1.05, 0.75], fov: 72 },
  right: { at: [0, 1.25, 0.1], to: [-1.5, 1.1, 0.85], fov: 72 },
  back: { at: [0, 1.25, 0.12], to: [0.12, 1.05, -2.4], fov: 78 },
  stand: { at: [-0.3, 1.7, -1.9], to: [0.1, 1, 1.6], fov: 74 },
  rear: { at: [0.45, 1.66, 0.95], to: [-0.35, 1, -2], fov: 74 },
  bench: { at: [-0.62, 1.4, 0.55], to: [-1.5, 1, 0.9], fov: 62 },
  rack: { at: [0.55, 1.45, -1.25], to: [1.55, 1.05, -1.3], fov: 62 },
  dash: { at: [0.1, 1.3, 0.85], to: [-0.1, 0.78, 1.75], fov: 60 },
  door: { at: [-0.55, 1.68, 0.25], to: [1.6, 1, 0.85], fov: 72 },
  sill: { at: [1.2, 0.5, 0.75], to: [1.5, 0, 0.45], fov: 50 },
  tread: { at: [1.1, 0.75, 0.75], to: [1.45, 0, 0.75], fov: 60 },
  panel: { at: [0.75, 1.1, 0.1], to: [1.6, 0.85, -0.15], fov: 50 },
  floor: { at: [0.3, 1.5, -0.9], to: [-0.4, 0.1, -0.4], fov: 62 },
  corner: { at: [0.2, 1.6, 0.9], to: [1.3, 2, 0.1], fov: 62 },
  arch: { at: [0.2, 1.6, 0.2], to: [1.3, 2, 1.3], fov: 62 },
  roof: { at: [0, 1.2, 0.2], to: [0.1, 2.2, -0.9], fov: 84 },
};

const alarms: ReadonlySet<Warning> = new Set<Warning>(['heat', 'engine', 'power', 'attitude']);

function sunInShip(): T.Vector3 {
  const way = new T.Vector3(0.76, 0.33, 0.56).normalize();
  const lie = new T.Matrix4().makeRotationFromEuler(new T.Euler(SHIP.pitch, SHIP.heading, SHIP.roll, 'YXZ'));
  return way.transformDirection(lie.invert());
}

function mood(state: string): CabinMood {
  const base: CabinMood = {
    eyes: 1,
    day: 0,
    emergency: 0,
    alarm: 0,
    alarmTurn: 0.4,
    screens: 0,
    doorLamp: 0,
    sky: new T.Color(0),
    outdoors: new T.Color(0),
    sun: new T.Color(0),
    sunWay: sunInShip(),
    air: 0,
    open: 0,
    weight: new T.Vector3(0, -9.81, 0),
    haze: new T.Color(0),
    hazeDensity: 0,
    screen: {
      high: 84,
      speed: 6100,
      heading: 1.2,
      pitch: -0.06,
      roll: 0.09,
      heat: 0.3,
      time: 3,
      noise: 0,
      power: 1,
      warnings: new Set<Warning>(),
      blink: true,
      podWay: 0.6,
      podFar: Infinity,
      hatch: 'shut',
    },
  };
  if (state === 'day')
    return { ...base, day: 1, emergency: 1, screens: 1, sky: new T.Color(0.62, 0.7, 0.86).multiplyScalar(2) };
  if (state === 'dark')
    return { ...base, emergency: 0.8, screens: 0.2, sky: new T.Color(0.5, 0.42, 0.34).multiplyScalar(0.7) };
  if (state === 'alarm') {
    const sky = new T.Color(0.5, 0.42, 0.34).multiplyScalar(0.7);
    return {
      ...base,
      alarm: 1,
      emergency: 0.6,
      screens: 1,
      sky,
      screen: { ...base.screen, warnings: alarms, noise: 0.3, heat: 0.9 },
    };
  }
  const sun = new T.Color(1, 0.8, 0.58).multiplyScalar(2.86);
  const sky = new T.Color(0.56, 0.6, 0.66).multiplyScalar(2.2);
  return {
    ...base,
    emergency: 0.35,
    open: 1,
    sun,
    sky,
    outdoors: sky,
    air: 0.035,
    screen: { ...base.screen, podFar: 71 },
  };
}

const LEAKS = new URLSearchParams(location.search).has('leaks');
const SMALL = new URLSearchParams(location.search).has('small');
const renderer = new T.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
renderer.setSize(960, 600);
document.body.append(renderer.domElement);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(72, 1.6, 0.03, 4000);
const errors: string[] = [];
renderer.debug.onShaderError = (gl, _program, vertex, fragment) => {
  errors.push(`${gl.getShaderInfoLog(vertex) ?? ''}\n${gl.getShaderInfoLog(fragment) ?? ''}`);
};

async function start(): Promise<Cabin> {
  const cabin = await createCabin({ renderer, quality: 1, small: SMALL });
  scene.add(cabin.group);
  return cabin;
}

const started = start();

const lab = {
  errors,
  async shot(state: string, name: string, frames = 2): Promise<string> {
    const cabin = await started;
    const view = VIEWS[name];
    camera.fov = view.fov;
    camera.position.fromArray(view.at);
    camera.lookAt(...view.to);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const now = mood(state);
    scene.background = LEAKS ? new T.Color(0, 40, 0) : now.sky.clone();
    for (let i = 0; i < frames; i++) cabin.update(0.1, camera, 600, now);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/jpeg', 0.9);
  },
  info: () => ({ ...renderer.info.render, textures: renderer.info.memory.textures }),
};

declare global {
  interface Window {
    lab: typeof lab;
  }
}

window.lab = lab;
started.then(
  () => {
    window.ready = true;
  },
  (error: unknown) => {
    errors.push(String(error));
    window.ready = true;
  },
);
