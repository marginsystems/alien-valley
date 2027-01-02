import * as T from 'three';
import { thrift } from '../../animal/thrift.ts';
import { DOOR } from '../plan.ts';
import { Controls, shoulder } from './controls.ts';
import { glassMaterial, labelMaterial, sharedUniforms, surfaceMaterial, type SharedUniforms } from './material.ts';
import { readCabin, unzip, type CabinData } from './mesh.ts';
import { LightMix } from './mix.ts';
import { Motes, Sparks } from './particles.ts';
import { Pass } from './pass.ts';
import { Reflections } from './reflections.ts';
import { Screens, type ScreenState } from './screens.ts';
import { SunShade } from './shade.ts';
import { Charm, Flap, Pen } from './swing.ts';
import { closePicture, layers, loadPicture, loadSheet, loadSurfaces, type Fetch } from './textures.ts';

export type { ScreenState, Warning } from './screens.ts';

export interface CabinMood {
  day: number;
  eyes: number;
  emergency: number;
  alarm: number;
  alarmTurn: number;
  screens: number;
  doorLamp: number;
  sky: T.Color;
  outdoors: T.Color;
  sun: T.Color;
  sunWay: T.Vector3;
  air: number;
  open: number;
  weight: T.Vector3;
  haze: T.Color;
  hazeDensity: number;
  screen: ScreenState;
}

export interface CabinKnocks {
  panel: number;
  pen: number;
}

export interface Cabin {
  group: T.Group;
  update(dt: number, camera: T.PerspectiveCamera, height: number, mood: CabinMood): CabinKnocks;
  release(): void;
  spark(count: number): void;
  dispose(): void;
}

export interface CabinOptions {
  renderer: T.WebGLRenderer;
  quality: number;
  small: boolean;
  shines?: boolean;
  base?: string;
  onProgress?: (done: number) => void;
}

const SCANS = [0, 1, 2];
const CLOTHS = [0, 1, 2, 3, 4];
const STEPS = SCANS.length + CLOTHS.length + 4;
const CHARM_AT = new T.Vector3(0.3, 1.905, 1.93);
const PEN_AT = new T.Vector3(-0.22, 1.12, 0.95);
const PANE_GAIN = 2;
const RAMP_SWING = T.MathUtils.degToRad(104);
const WARM = new T.Color(1, 0.91, 0.78);
const STRIP = new T.Color(1, 0.82, 0.6);
const FLOOR_STRIP = new T.Color(1, 0.72, 0.42);
const PHOSPHOR = new T.Color(0.42, 0.52, 0.42);
const BEACON = new T.Color(1, 0.075, 0.032);

const UPRIGHT = `
  uniform sampler2D uFirst;
  out vec4 colour;
  void main() {
    colour = texture(uFirst, vec2(vUv.x, 1. - vUv.y));
  }`;

const LID = { wide: 3.8, deep: 5.9, at: new T.Vector3(0, 2.3, -0.05) };
const INSIDE = new T.Box3(new T.Vector3(-1.75, -1, -3), new T.Vector3(1.75, LID.at.y, 2.9));
const HATCH_SKIN = new T.Plane(new T.Vector3(0.697, 0.447, 0.5595), -2.5);
const PLUG = { wide: 0.45, tall: 0.45, at: new T.Vector3(1.53, 0.375, 1.7) };

type Part = T.Mesh<T.BufferGeometry, T.ShaderMaterial>;

function darkness(): T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] {
  const black = new T.MeshBasicMaterial({ name: 'cabin darkness', color: 0 });
  const lid = new T.Mesh(new T.PlaneGeometry(LID.wide, LID.deep), black);
  lid.rotation.x = Math.PI / 2;
  lid.position.copy(LID.at);
  const plug = new T.Mesh(new T.PlaneGeometry(PLUG.wide, PLUG.tall), black);
  plug.rotation.y = Math.PI;
  plug.position.copy(PLUG.at);
  return [lid, plug];
}

export async function createCabin(options: CabinOptions): Promise<Cabin> {
  const { renderer, small, onProgress } = options;
  const base = options.base ?? 'opening/cabin/';
  const fetchFile: Fetch = (name) => fetch(base + name);
  let steps = 0;
  const step = (): void => onProgress?.(Math.min(1, ++steps / STEPS));
  const most = Math.min(small ? 4 : 16, renderer.capabilities.getMaxAnisotropy());
  const fits = (size: number): number => Math.min(small ? size / 4 : size, renderer.capabilities.maxTextureSize);
  const folder = small ? 'small/' : '';
  const named = (name: string, list: number[]): string[] => list.map((i) => `${folder}${name}${i}`);

  const [data, reflections, label] = await Promise.all([
    fetchFile('cabin.bin').then(unzip).then(readCabin),
    Reflections.load(fetchFile),
    loadLabel(fetchFile, most),
  ]);
  step();
  const light = await loadLight(renderer, fetchFile, named('light', [0, 1, 2]));
  step();
  const scan = await loadSurfaces(renderer, fetchFile, named('scan', SCANS), fits(4096), most, step);
  const cloth = await loadSurfaces(renderer, fetchFile, named('cloth', CLOTHS), fits(2048), most, step);
  const propColour = await loadSheet(renderer, fetchFile, `${folder}propa.avif`, small ? 512 : 1024, most);
  step();
  const propRelief = await loadSheet(renderer, fetchFile, `${folder}propb.avif`, small ? 512 : 1024, most);
  step();

  const screens = new Screens(most);
  const mix = new LightMix(data.probes, data.top);
  const controls = new Controls(data.joints);
  const shade = new SunShade(small ? 1024 : 2048, 3.8, new T.Vector3(0.6, 0.9, 0), controls.matrices);
  const textures = {
    scan: scan.texture,
    cloth: cloth.texture,
    propColour: propColour.texture,
    propRelief: propRelief.texture,
    light: light.texture,
    label,
    screen: screens.texture,
    round: reflections.target.texture,
  };
  const shared = sharedUniforms(textures, mix, data.probes, shade);
  shared.uShines.value = options.shines ? 1 : 0;
  const room = new Room(data, shared, small ? 6 : 12, controls.matrices);
  const targets = [scan, cloth, propColour, propRelief, light];
  return assemble(room, { renderer, reflections, screens, mix, shade, shared, targets, label, controls });
}

async function loadLabel(fetchFile: Fetch, anisotropy: number): Promise<T.Texture> {
  const label = await loadPicture(fetchFile, 'label.webp');
  label.generateMipmaps = true;
  label.minFilter = T.LinearMipmapLinearFilter;
  label.anisotropy = anisotropy;
  if (thrift.on) {
    label.onUpdate = () => {
      const image = label.image as { close?: () => void } | null;
      image?.close?.();
      label.onUpdate = null;
    };
  }
  return label;
}

async function loadLight(
  renderer: T.WebGLRenderer,
  fetchFile: Fetch,
  names: string[],
): Promise<T.WebGLArrayRenderTarget> {
  const sheets = await Promise.all(names.map((name) => loadPicture(fetchFile, `${name}.avif`)));
  const { width } = sheets[0].image as ImageBitmap;
  const target = layers(width, 3, 1);
  target.texture.minFilter = T.LinearFilter;
  target.texture.wrapS = T.ClampToEdgeWrapping;
  target.texture.wrapT = T.ClampToEdgeWrapping;
  const uniforms = { uFirst: { value: sheets[0] } };
  const pass = new Pass(UPRIGHT, uniforms);
  sheets.forEach((sheet, layer) => {
    uniforms.uFirst.value = sheet;
    pass.render(renderer, target, layer);
    closePicture(sheet);
  });
  pass.dispose();
  return target;
}

class Room {
  readonly group = new T.Group();
  readonly casters: T.Object3D[] = [];
  declare readonly charm: Part;
  declare readonly pen: Part;
  declare readonly panel: Part;
  declare readonly ramp: Part[];
  declare readonly hinge: CabinData['hinge'];
  private readonly parts: Part[] = [];
  private readonly darkness = darkness();

  constructor(data: CabinData, shared: SharedUniforms, airSteps: number, joints: T.Matrix4[]) {
    const geometry = (name: string): T.BufferGeometry => {
      const found = data.geometry.get(name);
      if (!found) throw new Error(`The cabin has no part called ${name}`);
      return found;
    };
    const mapped = surfaceMaterial(shared, 'map', airSteps);
    const byPoint = surfaceMaterial(shared, 'points', airSteps);
    const alone = surfaceMaterial(shared, 'probes', airSteps);
    const moving = surfaceMaterial(shared, 'probes', airSteps);
    moving.defines.JOINT_COUNT = joints.length;
    moving.uniforms.uJoints = { value: joints };
    const glass = glassMaterial(shared);
    this.hinge = data.hinge;
    this.group.name = 'cabin';
    const cabin = this.part(geometry('cabin'), mapped);
    const ramp = this.part(geometry('ramp'), surfaceMaterial(shared, 'map', airSteps));
    this.panel = this.part(geometry('panel'), surfaceMaterial(shared, 'map', airSteps));
    this.part(geometry('fine'), byPoint);
    this.part(geometry('decals'), labelMaterial(shared), 3);
    this.charm = this.part(geometry('charm'), alone);
    this.pen = this.part(geometry('pen'), surfaceMaterial(shared, 'probes', airSteps));
    this.part(geometry('glass'), glass, 5);
    this.part(geometry('glass small'), glass, 5);
    this.ramp = [ramp, this.part(geometry('ramp glass'), glassMaterial(shared), 5)];
    const controls = this.part(geometry('linkage'), moving);
    controls.frustumCulled = false;
    this.casters.push(cabin, ramp, this.panel, controls);
    this.group.add(...this.darkness);
  }

  seenFrom(eye: T.Vector3): void {
    const inside = INSIDE.containsPoint(eye) && HATCH_SKIN.distanceToPoint(eye) < 0;
    for (const mesh of this.darkness) mesh.visible = inside;
  }

  place(part: Part, matrix: T.Matrix4, home = 1): void {
    part.matrix.copy(matrix);
    part.matrixWorldNeedsUpdate = true;
    const { uPlace, uHome } = part.material.uniforms;
    (uPlace.value as T.Matrix4).copy(matrix);
    uHome.value = home;
  }

  dispose(): void {
    for (const { geometry, material } of this.parts) {
      geometry.dispose();
      material.dispose();
    }
    for (const { geometry, material } of this.darkness) {
      geometry.dispose();
      material.dispose();
    }
    this.group.removeFromParent();
  }

  private part(geometry: T.BufferGeometry, material: T.ShaderMaterial, order = 0): Part {
    const mesh: Part = new T.Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.matrixAutoUpdate = false;
    this.parts.push(mesh);
    this.group.add(mesh);
    return mesh;
  }
}

interface Works {
  controls: Controls;
  renderer: T.WebGLRenderer;
  reflections: Reflections;
  screens: Screens;
  mix: LightMix;
  shade: SunShade;
  shared: SharedUniforms;
  targets: T.WebGLArrayRenderTarget[];
  label: T.Texture;
}

function beaconLevel(turn: number): number {
  return 0.1 + 1.5 * Math.max(0, Math.cos(turn)) ** 4;
}

function mixMood(mix: LightMix, mood: CabinMood): void {
  const { colours } = mix;
  const { eyes } = mood;
  const front = mood.alarm * beaconLevel(mood.alarmTurn);
  const rear = mood.alarm * beaconLevel(mood.alarmTurn + Math.PI);
  colours.main.copy(WARM).multiplyScalar(17 * mood.day);
  colours.accent.copy(STRIP).multiplyScalar(22 * mood.day);
  colours.screens.copy(PHOSPHOR).multiplyScalar(1.6 * eyes * mood.screens);
  colours.front.copy(BEACON).multiplyScalar(80 * front);
  colours.rear.copy(BEACON).multiplyScalar(80 * rear);
  colours.floor.copy(FLOOR_STRIP).multiplyScalar(2.6 * eyes * mood.emergency);
  colours.window.copy(mood.sky).multiplyScalar(PANE_GAIN * eyes);
  colours.hatch.copy(mood.outdoors).multiplyScalar(mood.open * eyes);
  colours.sun.copy(mood.sun).multiplyScalar(mood.open);
  mix.lamp('main').setScalar(9 * mood.day);
  mix.lamp('accent').setScalar(14 * mood.day);
  mix.lamp('bench').setScalar(18 * mood.day);
  mix.lamp('screens').setScalar(2.4 * mood.screens);
  mix.lamp('alarm front').setScalar(0.03 + 26 * front);
  mix.lamp('alarm rear').setScalar(0.03 + 26 * rear);
  mix.lamp('floor').setScalar(2.6 * mood.emergency);
  mix.lamp('led amber').setScalar(1.8 * mood.screens);
  mix.lamp('led green').setScalar(1.8 * mood.screens);
  mix.lamp('led red').setScalar(1.8 * mood.screens);
  mix.lamp('door lamp').setScalar(0.05 + 5 * mood.doorLamp);
  mix.apply();
}

function assemble(room: Room, works: Works): Cabin {
  const { renderer, reflections, screens, mix, shade, shared } = works;
  const { hinge } = room;
  const out = new T.Vector3().crossVectors(hinge.along, hinge.up);
  const flap = new Flap(hinge.up, out, 0.31);
  const charm = new Charm(0.2);
  const pen = new Pen(PEN_AT, 0.07);
  const motes = new Motes(shared);
  const sparks = new Sparks();
  const inverse = new T.Matrix4();
  const turn = new T.Quaternion();
  const matrix = new T.Matrix4();
  const shift = new T.Matrix4();
  const tilt = new T.Euler();
  const one = new T.Vector3(1, 1, 1);
  const pivot = new T.Vector3(DOOR.hinge.x, -0.02, DOOR.z);
  const forward = new T.Vector3(0, 0, 1);
  const sight = new T.Vector3();
  const { controls } = works;
  room.group.add(motes.points, sparks.lines);

  const around = (centre: T.Vector3, rotation: T.Quaternion): T.Matrix4 =>
    matrix.compose(centre, rotation, one).multiply(shift.makeTranslation(-centre.x, -centre.y, -centre.z));

  const move = (dt: number, mood: CabinMood): CabinKnocks => {
    const knocks = { panel: flap.update(dt, mood.weight), pen: pen.update(dt, mood.weight) };
    charm.update(dt, mood.weight);
    controls.update(dt, mood.screen, mood.weight);
    const { spark } = controls;
    shared.uArc.value.set(spark.x, spark.y, spark.z, Math.max(0, shared.uArc.value.w - dt * 2.8));
    turn.setFromAxisAngle(forward, -RAMP_SWING * mood.open);
    for (const part of room.ramp) room.place(part, around(pivot, turn), 1 - Math.min(1, mood.open * 1.6));
    turn.setFromAxisAngle(hinge.along, -flap.angle);
    room.place(room.panel, around(hinge.at, turn));
    turn.setFromEuler(tilt.set(-charm.tilt.y, 0, charm.tilt.x));
    room.place(room.charm, matrix.compose(CHARM_AT, turn, one));
    room.place(room.pen, matrix.compose(pen.at, pen.turn, one));
    return knocks;
  };

  return {
    group: room.group,
    update(dt, camera, height, mood) {
      const knocks = move(dt, mood);
      room.group.updateWorldMatrix(true, true);
      inverse.copy(room.group.matrixWorld).invert();
      const eye = shared.uEye.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
      camera.getWorldDirection(sight).transformDirection(inverse);
      const x = shoulder(eye, sight, mood.screen);
      if (x !== eye.x) {
        eye.x = x;
        camera.position.copy(eye).applyMatrix4(room.group.matrixWorld);
        camera.parent?.worldToLocal(camera.position);
        camera.updateMatrixWorld();
      }
      room.seenFrom(eye);
      shared.uSun.value.copy(mood.sun);
      shared.uSunWay.value.copy(mood.sunWay);
      shared.uOutside.value.copy(mood.sky);
      shared.uAir.value = mood.air;
      shared.uHaze.value.copy(mood.haze);
      shared.uHazeDensity.value = mood.hazeDensity;
      shared.uSeed.value = (shared.uSeed.value + 1) % 64;
      mixMood(mix, mood);
      reflections.mix(renderer, mix);
      if (mood.sun.r > 0 || !shade.ready) shade.draw(renderer, room.group, room.casters, mood.sunWay);
      screens.update(dt, mood.screen);
      motes.update(dt, height, mood.sun.r > 0 ? mood.air * 40 : 0);
      sparks.update(dt, mood.weight);
      return knocks;
    },
    release() {
      flap.free = true;
    },
    spark(count) {
      controls.trip();
      shared.uArc.value.w = count > 40 ? 0.56 : 0.43;
      sparks.burst(controls.spark, out, count);
    },
    dispose() {
      room.dispose();
      motes.dispose();
      sparks.dispose();
      screens.dispose();
      mix.dispose();
      shade.dispose();
      reflections.dispose();
      closePicture(works.label);
      for (const target of works.targets) target.dispose();
    },
  };
}
