import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  NoBlending,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type { Camera, Data3DTexture, Texture, WebGLRenderer } from 'three';
import { clamp, lerp, smooth } from '../../animal/random.ts';
import { flicker, lens, lightOf, plainLight, SUNLIGHT } from './light.ts';
import { MAP, VERTEX } from './shaders/common.ts';
import { HEAPS } from './shaders/heaps.ts';
import { OUTSIDE } from './shaders/outside.ts';
import { STARS_FRAGMENT, STARS_VERTEX } from './shaders/stars.ts';
import { starGeometry } from './stars.ts';
import { billowsTexture, loadImage, mapTexture } from './textures.ts';
import type { Fall, FallLight, FallOptions, FallState } from './types.ts';

export type { Fall, FallLight, FallOptions, FallState } from './types.ts';

interface Look {
  heapSteps: number;
  airSteps: number;
  map: number;
  heapShare: number;
  anisotropy: number;
  stars: number;
}

const LOOKS: Look[] = [
  { heapSteps: 22, airSteps: 7, map: 1280, heapShare: 0.34, anisotropy: 4, stars: 2600 },
  { heapSteps: 44, airSteps: 8, map: 2560, heapShare: 0.45, anisotropy: 8, stars: 5200 },
  { heapSteps: 60, airSteps: 10, map: 2560, heapShare: 0.7, anisotropy: 8, stars: 5200 },
];

const START_BEHIND = 60;
const FASTEST = 5.2;
const SLOWEST = 0.35;
const LOOP_SECONDS = 4096;
const ALL_WHITE = 0.999;

const DEFAULT_ASSETS = `${(import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}opening/fall/`;

interface Pictures {
  ground: Texture;
  clouds: Texture;
  billows: Data3DTexture;
}

async function loadPictures(assets: string, look: Look, anisotropy: number): Promise<Pictures> {
  const [ground, clouds, billows] = await Promise.all([
    loadImage(`${assets}ground.webp`, look.map),
    loadImage(`${assets}clouds.webp`, look.map),
    loadImage(`${assets}billows.webp`),
  ]);
  return {
    ground: mapTexture(ground, 'colour', anisotropy),
    clouds: mapTexture(clouds, 'grey', anisotropy),
    billows: billowsTexture(billows),
  };
}

function createUniforms(pictures: Pictures, heaps: Texture) {
  return {
    uRight: { value: new Vector3() },
    uUp: { value: new Vector3() },
    uAhead: { value: new Vector3() },
    uSun: { value: new Vector3(0, 1, 0) },
    uSunLight: { value: new Vector3(...SUNLIGHT) },
    uFlow: { value: new Vector3(0, -1, 0) },
    uTurn: { value: new Vector2(1, 0) },
    uAt: { value: new Vector2() },
    uShip: { value: new Matrix3() },
    uHigh: { value: 120 },
    uLens: { value: 1 },
    uHeat: { value: 0 },
    uCloud: { value: 0 },
    uCover: { value: 0 },
    uNear: { value: 0 },
    uTime: { value: 0 },
    uFlicker: { value: 1 },
    uDot: { value: 0.001 },
    uGrain: { value: 1 / 255 },
    uStars: { value: 0 },
    uScale: { value: 1 },
    uPane: { value: new Vector2(1, 1) },
    uGround: { value: pictures.ground },
    uClouds: { value: pictures.clouds },
    uBillows: { value: pictures.billows },
    uHeaps: { value: heaps },
  };
}

type Uniforms = ReturnType<typeof createUniforms>;

function createStage(uniforms: Uniforms, look: Look) {
  const shared = {
    uniforms,
    defines: { HEAP_STEPS: look.heapSteps, STEPS: look.airSteps },
    vertexShader: VERTEX,
    depthTest: false,
    depthWrite: false,
  };
  const outside = new ShaderMaterial({ ...shared, name: 'outside the ship', fragmentShader: OUTSIDE });
  const heaps = new ShaderMaterial({
    ...shared,
    name: 'clouds we fall into',
    fragmentShader: HEAPS,
    blending: NoBlending,
  });
  const stars = new ShaderMaterial({
    ...shared,
    name: 'stars',
    vertexShader: STARS_VERTEX,
    fragmentShader: STARS_FRAGMENT,
    blending: AdditiveBlending,
    transparent: true,
  });

  const cover = new BufferGeometry();
  cover.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const everything = new Mesh(cover, outside);
  const cloudsOnly = new Mesh(cover, heaps);
  const points = new Points(starGeometry(look.stars), stars);
  points.renderOrder = 1;

  const scene = new Scene();
  const heapScene = new Scene();
  scene.add(everything, points);
  heapScene.add(cloudsOnly);
  for (const object of [everything, cloudsOnly, points]) object.frustumCulled = false;

  return {
    scene,
    heapScene,
    points,
    dispose() {
      cover.dispose();
      points.geometry.dispose();
      for (const material of [outside, heaps, stars]) material.dispose();
    },
  };
}

function aimRays(uniforms: Uniforms, camera: Camera): void {
  const e = camera.matrixWorld.elements;
  const p = camera.projectionMatrix.elements;
  const right = uniforms.uRight.value.set(e[0], e[1], e[2]).multiplyScalar(1 / p[0]);
  const up = uniforms.uUp.value.set(e[4], e[5], e[6]).multiplyScalar(1 / p[5]);
  uniforms.uAhead.value.set(-e[8], -e[9], -e[10]).addScaledVector(right, p[8]).addScaledVector(up, p[9]);
}

function copyView(from: Camera, to: PerspectiveCamera): void {
  to.matrixWorld.copy(from.matrixWorld);
  to.matrixWorldInverse.copy(from.matrixWorldInverse);
  to.projectionMatrix.copy(from.projectionMatrix);
  to.projectionMatrixInverse.copy(from.projectionMatrixInverse);
}

export async function createFall({ renderer, quality = 1, assets = DEFAULT_ASSETS }: FallOptions): Promise<Fall> {
  const look = LOOKS[clamp(Math.round(quality), 0, LOOKS.length - 1)];
  const pictures = await loadPictures(
    assets,
    look,
    Math.min(look.anisotropy, renderer.capabilities.getMaxAnisotropy()),
  );
  const heapTarget = new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    depthBuffer: false,
    magFilter: LinearFilter,
    minFilter: LinearFilter,
  });
  const uniforms = createUniforms(pictures, heapTarget.texture);
  const stage = createStage(uniforms, look);

  const eye = new PerspectiveCamera();
  eye.matrixAutoUpdate = false;
  eye.matrixWorldAutoUpdate = false;
  const ship = new Matrix4();
  const attitude = new Euler(0, 0, 0, 'YXZ');
  const size = new Vector2();
  const now = { high: 120, heat: 0, cloud: 0, sun: uniforms.uSun.value };
  const plain = plainLight();
  let time = 0;
  let flick = 1;
  let placed = false;

  function travel(dt: number, heading: number): void {
    const sun = uniforms.uSun.value;
    const angle = Math.atan2(MAP.sun.south, MAP.sun.east) - Math.atan2(sun.z, sun.x);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    uniforms.uTurn.value.set(cos, sin);
    const x = Math.sin(heading);
    const z = Math.cos(heading);
    const east = cos * x - sin * z;
    const south = sin * x + cos * z;
    const at = uniforms.uAt.value;
    if (!placed) {
      placed = true;
      at.set(-east * START_BEHIND, -south * START_BEHIND);
    }
    const speed = lerp(SLOWEST, FASTEST, smooth(8, 85, now.high));
    at.x += east * speed * dt;
    at.y += south * speed * dt;
    uniforms.uFlow.value.set(x * 0.5, -0.86, z * 0.5);
  }

  function update(dt: number, state: FallState): void {
    time += dt;
    flick = flicker(time);
    now.high = clamp(state.high, 5.5, 200);
    now.heat = clamp(state.heat, 0, 1);
    now.cloud = clamp(state.cloud, 0, 1);
    uniforms.uSun.value.copy(state.sun).normalize();
    travel(dt, state.heading);
    uniforms.uHigh.value = now.high;
    uniforms.uLens.value = lens(now.sun.y);
    uniforms.uHeat.value = now.heat;
    uniforms.uCloud.value = now.cloud;
    uniforms.uTime.value = time % LOOP_SECONDS;
    uniforms.uFlicker.value = flick;
    uniforms.uCover.value = smooth(72, 40, now.high);
    uniforms.uNear.value = smooth(66, 34, now.high);
    uniforms.uStars.value = smooth(58, 96, now.high) * (1 - 0.85 * now.heat);
    ship.makeRotationFromEuler(attitude.set(state.pitch, state.heading, state.roll));
    uniforms.uShip.value.setFromMatrix4(ship).transpose();
  }

  function renderHeaps(target: WebGLRenderer, back: ReturnType<WebGLRenderer['getRenderTarget']>): void {
    const dot = uniforms.uDot.value;
    const width = Math.max(2, Math.round(size.x * look.heapShare));
    const height = Math.max(2, Math.round(size.y * look.heapShare));
    heapTarget.setSize(width, height);
    uniforms.uDot.value = dot / look.heapShare;
    target.setRenderTarget(heapTarget);
    target.render(stage.heapScene, eye);
    target.setRenderTarget(back);
    uniforms.uDot.value = dot;
  }

  function render(camera: Camera): void {
    const target = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    if (target) size.set(target.width, target.height);
    else renderer.getDrawingBufferSize(size);
    aimRays(uniforms, camera);
    copyView(camera, eye);
    uniforms.uDot.value = 2 / camera.projectionMatrix.elements[5] / size.y;
    uniforms.uGrain.value = target ? 0 : 1 / 255;
    uniforms.uScale.value = Math.max(1, size.y / 1080);
    uniforms.uPane.value.set(1 / size.x, 1 / size.y);
    stage.points.visible = uniforms.uStars.value > 0.002;

    renderer.autoClear = false;
    if (uniforms.uNear.value > 0 && uniforms.uCloud.value < ALL_WHITE) renderHeaps(renderer, target);
    renderer.render(stage.scene, eye);
    renderer.autoClear = autoClear;
  }

  function light(out: Partial<FallLight> = {}): FallLight {
    lightOf(now, flick, plain);
    const sky = (out.sky ?? new Color()).setRGB(...plain.sky);
    const sun = (out.sun ?? new Color()).setRGB(...plain.sun);
    const glow = (out.glow ?? new Color()).setRGB(...plain.glow);
    return Object.assign(out, { sky, sun, glow, flicker: plain.flicker });
  }

  function warm(): void {
    const driven = [uniforms.uHeat, uniforms.uCloud, uniforms.uNear, uniforms.uStars];
    const before = driven.map((uniform) => uniform.value);
    const scissorTest = renderer.getScissorTest();
    const scissor = renderer.getScissor(new Vector4());
    const camera = new PerspectiveCamera(60, 1, 0.1, 10);
    camera.updateMatrixWorld();
    for (const uniform of driven) uniform.value = 0.5;
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, 2, 2);
    render(camera);
    renderer.setScissor(scissor);
    renderer.setScissorTest(scissorTest);
    driven.forEach((uniform, i) => (uniform.value = before[i]));
  }

  function dispose(): void {
    for (const texture of [pictures.ground, pictures.clouds, pictures.billows]) texture.dispose();
    heapTarget.dispose();
    stage.dispose();
  }

  return { update, render, light, warm, dispose };
}
