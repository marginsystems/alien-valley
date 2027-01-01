import * as T from 'three';
import { createDrones } from '../../src/drone/index.ts';
import type { Drone } from '../../src/drone/drone.ts';
import type { Drones, DroneOptions } from '../../src/drone/index.ts';
import { patrolsOf } from '../../src/drone/patrol.ts';
import type { Stop } from '../../src/drone/patrol.ts';
import type { Visit, World } from '../../src/drone/visit.ts';
import { createWorld } from '../../src/world/index.ts';

type Spot = [aside: number, ahead: number];

interface Around {
  angle: number;
  distance: number;
  height: number;
}

interface Standing {
  at: Spot;
  facing: 'drone' | 'spot';
  raise?: number;
}

export interface Still {
  at?: Spot;
  height: number;
  yaw: number;
  look: [yaw: number, pitch: number];
  beam?: number;
  alarm?: number;
  dust?: number;
  reach?: number;
  sheet?: number;
  person?: Spot;
  fov?: number;
  around?: Around;
  standing?: Standing;
}

export interface Film {
  drone: number;
  stop: number;
  from: Spot;
  to: Spot;
  pace: number;
  seconds: number;
  picturesPerSecond: number;
  camera: Spot | 'own' | 'close';
  distance?: number;
  side?: number;
  startAfter?: number;
  skip?: number;
  cloakAfter?: number;
  dust?: number;
}

interface ValleyWorld extends World {
  update(dt: number, camera: T.Camera, focus: T.Vector3, radius: number): void;
}

type FilmVisit = Omit<Visit, 'player'> & {
  player: { pos: T.Vector3; eye: T.Vector3 } & Omit<Visit['player'], 'pos' | 'eye'>;
};

const FRAME = 1 / 60;
const EYE_HEIGHT = 1.7;
const SHEET_COLUMNS = 4;
const SHEET_ROWS = 6;
const HOME = { x: 3, z: 32, heading: 1.15 };
const LIMBS = [
  { radius: 0.17, length: 0.5, x: 0, y: 1.17 },
  { radius: 0.085, length: 0.72, x: 0.1, y: 0.45 },
  { radius: 0.085, length: 0.72, x: -0.1, y: 0.45 },
  { radius: 0.06, length: 0.5, x: 0.26, y: 1.12 },
  { radius: 0.06, length: 0.5, x: -0.26, y: 1.12 },
];

function standIn(): T.Group {
  const person = new T.Group();
  const cloth = new T.MeshStandardMaterial({ color: 0x9a8f7c, roughness: 0.8 });
  const head = new T.Mesh(new T.SphereGeometry(0.14, 20, 14), cloth);
  head.position.y = 1.66;
  person.add(head);
  for (const { radius, length, x, y } of LIMBS) {
    const limb = new T.Mesh(new T.CapsuleGeometry(radius, length, 6, 14), cloth);
    limb.position.set(x, y, 0);
    person.add(limb);
  }
  person.traverse((part) => {
    part.castShadow = part.receiveShadow = true;
  });
  person.visible = false;
  return person;
}

class Viewer {
  declare readonly summary: string;
  declare private readonly renderer: T.WebGLRenderer;
  declare private readonly scene: T.Scene;
  declare private readonly camera: T.PerspectiveCamera;
  declare private readonly world: ValleyWorld;
  declare private readonly drones: Drones;
  private readonly person = standIn();
  declare private readonly visit: FilmVisit;
  private readonly focus = new T.Vector3();
  private readonly followed = new T.Vector3(1e6, 0, 0);
  private dust = 0;
  private turn = 0;

  constructor(
    stage: Required<Pick<DroneOptions, 'renderer' | 'scene'>> & { camera: T.PerspectiveCamera; world: ValleyWorld },
    drones: Drones,
  ) {
    this.renderer = stage.renderer;
    this.scene = stage.scene;
    this.camera = stage.camera;
    this.world = stage.world;
    this.drones = drones;
    this.scene.add(this.person);
    this.visit = this.emptyVisit();
    drones.settle(this.visit);
    const faces = (['near', 'mid', 'far'] as const).map((detail) => String(drones.model[detail].userData.faces));
    this.summary = `${drones.list.length} wardens, faces ${faces.join(', ')}`;
  }

  still(shot: Still, width: number, height: number) {
    this.resize(width, height);
    const drone = this.pose(shot);
    this.frameStill(shot, drone);
    for (let i = 0; i < 70; i++) this.drones.draw(1 / 30, this.camera, this.visit);
    drone.warden.sheet = shot.sheet ?? 0.3;
    this.drones.draw(FRAME, this.camera, this.visit);
    this.renderWorld(drone.group.position, 9);
    const { calls, triangles } = this.renderer.info.render;
    return { picture: this.renderer.domElement.toDataURL('image/jpeg', 0.92), calls, triangles };
  }

  film(shot: Film, width: number, height: number, part = 0, parts = 1) {
    this.resize(width, height);
    const { ground } = this.world;
    const patrol = patrolsOf(ground, this.visit.valley.number, [HOME], !quality)[shot.drone]!;
    const stop = patrol.stops[shot.stop]!;
    const origin = patrol.at(stop.travelled, { x: 0, y: 0, z: 0 });
    const place = (spot: Spot) => this.beside(origin, stop.yaw, spot);
    const from = place(shot.from);
    const to = place(shot.to);
    const length = from.distanceTo(to);
    const events: string[] = [];
    const pictures: HTMLCanvasElement[] = [];
    const perPart = Math.ceil((shot.seconds * shot.picturesPerSecond) / parts);
    const first = part * perPart;
    let taken = 0;
    this.dust = shot.dust ?? 0;
    this.beginAt(patrol.startOf(stop) + (shot.skip ?? 0));
    const drone = this.drones.list[shot.drone]!;
    for (let frame = 0; frame < shot.seconds / FRAME; frame++) {
      const time = frame * FRAME;
      const walked = Math.min(length, Math.max(0, time - (shot.startAfter ?? 0)) * shot.pace);
      const moving = walked > 0 && walked < length;
      this.walk(from, to, walked / length, moving ? shot.pace : 0);
      const cloaks = shot.cloakAfter !== undefined && Math.abs(time - shot.cloakAfter) < FRAME / 2;
      this.drones.update(FRAME, this.visit, { hits: cloaks ? ['KeyR'] : [] });
      for (const { id, events: said } of this.drones.wardens) {
        events.push(...said.map((event) => `${time.toFixed(1)} s: ${id} ${event}`));
      }
      this.frameFilm(shot, drone, origin, stop);
      const due = Math.floor(time * shot.picturesPerSecond + 1e-6);
      if (due > first - 2 * shot.picturesPerSecond) this.drones.draw(FRAME, this.camera, this.visit);
      if (due < taken) continue;
      taken++;
      if (due < first || due >= first + perPart) continue;
      this.renderWorld(drone.group.position, 14);
      pictures.push(this.copyPicture(width, height));
    }
    return { sheets: this.contactSheets(pictures, width, height), events };
  }

  private emptyVisit(): FilmVisit {
    return {
      state: 'play',
      time: 0,
      home: HOME,
      inside: 0,
      black: 0,
      seat: null,
      valley: { number: 1 },
      rides: [],
      minds: [],
      passers: [],
      found: new Map(),
      stored: new Set(),
      known: new Set(),
      scanner: { shares: new Map() },
      storm: { at: () => this.dust, wind: { x: 6, y: 0, z: 3 } },
      player: { pos: new T.Vector3(), eye: new T.Vector3(), yaw: 0, speed: 0, crouch: 0, shake: 0 },
      net: null,
      wall: () => false,
      say: () => undefined,
    };
  }

  private resize(width: number, height: number): void {
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private beside(origin: { x: number; z: number }, yaw: number, [aside, ahead]: Spot): T.Vector3 {
    const x = origin.x + Math.sin(yaw) * ahead + Math.cos(yaw) * aside;
    const z = origin.z + Math.cos(yaw) * ahead - Math.sin(yaw) * aside;
    return new T.Vector3(x, this.world.ground.height(x, z), z);
  }

  private pose(shot: Still): Drone {
    const drone = this.drones.list[0]!;
    const { warden } = drone;
    const [x, z] = shot.at ?? [0, 0];
    for (const other of this.drones.list) other.group.visible = other === drone;
    this.dust = shot.dust ?? 0;
    Object.assign(warden.position, { x, y: this.world.ground.height(x, z) + shot.height, z });
    warden.yaw = shot.yaw;
    warden.eyeYaw = shot.yaw + shot.look[0];
    warden.eyePitch = shot.look[1];
    warden.look.x = Math.sin(warden.eyeYaw) * Math.cos(warden.eyePitch);
    warden.look.y = Math.sin(warden.eyePitch);
    warden.look.z = Math.cos(warden.eyeYaw) * Math.cos(warden.eyePitch);
    warden.beam = shot.beam ?? 0;
    warden.alarm = shot.alarm ?? 0;
    warden.reach = shot.reach ?? 27;
    drone.show(4, this.camera.position);
    return drone;
  }

  private frameStill(shot: Still, drone: Drone): void {
    const { warden, group } = drone;
    const { position, look } = warden;
    this.camera.fov = shot.fov ?? 64;
    this.camera.updateProjectionMatrix();
    if (shot.around) {
      const { angle, distance, height } = shot.around;
      const yaw = warden.yaw + angle;
      this.camera.position.copy(group.position);
      this.camera.position.add(new T.Vector3(Math.sin(yaw) * distance, height, Math.cos(yaw) * distance));
      this.camera.lookAt(group.position);
    } else if (shot.standing) {
      const { at, facing, raise = 0 } = shot.standing;
      const drop = (this.world.ground.height(position.x, position.z) - position.y) / Math.min(-0.05, look.y);
      const target = group.position.clone();
      if (facing === 'spot') target.addScaledVector(new T.Vector3(look.x, look.y, look.z), Math.min(20, drop));
      this.camera.position.copy(this.beside(position, warden.yaw, at));
      this.camera.position.y += EYE_HEIGHT;
      this.camera.lookAt(target.x, target.y + raise, target.z);
    }
    this.camera.updateMatrixWorld();
    this.person.visible = !!shot.person;
    if (shot.person) this.person.position.copy(this.beside(position, warden.yaw, shot.person));
    drone.show(0, this.camera.position);
  }

  private beginAt(clock: number): void {
    this.visit.net = { leads: true, room: { live: true, clock, turn: ++this.turn } };
    this.drones.settle(this.visit);
    for (const drone of this.drones.list) drone.group.visible = true;
  }

  private walk(from: T.Vector3, to: T.Vector3, share: number, speed: number): void {
    const { player } = this.visit;
    player.pos.lerpVectors(from, to, share);
    player.pos.y = this.world.ground.height(player.pos.x, player.pos.z);
    player.eye.copy(player.pos).y += EYE_HEIGHT;
    player.speed = speed;
    this.visit.time += FRAME;
    this.person.position.copy(player.pos);
  }

  private frameFilm(shot: Film, drone: Drone, origin: { x: number; z: number }, stop: Stop): void {
    const { player } = this.visit;
    const target = drone.group.position;
    this.person.visible = shot.camera !== 'own';
    if (shot.camera === 'close') {
      this.followClosely(target, stop.yaw + (shot.side ?? 0.9), shot.distance ?? 3.2);
      return;
    }
    if (shot.camera === 'own') {
      this.camera.position.copy(player.eye);
      player.yaw = Math.atan2(target.x - player.eye.x, target.z - player.eye.z);
      this.camera.lookAt(target.x, Math.min(target.y, player.eye.y + 9), target.z);
    } else {
      this.camera.position.copy(this.beside(origin, stop.yaw, shot.camera));
      this.camera.position.y += 2.2;
      this.camera.lookAt((origin.x + player.pos.x) / 2, player.pos.y + 2, (origin.z + player.pos.z) / 2);
    }
    this.camera.fov = 64;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private followClosely(target: T.Vector3, side: number, distance: number): void {
    const jumped = this.followed.distanceTo(target) > 12;
    this.followed.lerp(target, jumped ? 1 : 0.06);
    this.camera.position.set(Math.sin(side), 0.12, Math.cos(side)).multiplyScalar(distance).add(this.followed);
    this.camera.lookAt(this.followed);
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private renderWorld(around: T.Vector3, radius: number): void {
    this.focus.set(around.x, this.world.ground.height(around.x, around.z), around.z);
    this.world.update(FRAME, this.camera, this.focus, radius);
    this.renderer.render(this.scene, this.camera);
  }

  private copyPicture(width: number, height: number): HTMLCanvasElement {
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    copy.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0);
    return copy;
  }

  private contactSheets(pictures: HTMLCanvasElement[], width: number, height: number): string[] {
    const perSheet = SHEET_COLUMNS * SHEET_ROWS;
    return Array.from({ length: Math.ceil(pictures.length / perSheet) }, (_, sheet) => {
      const some = pictures.slice(sheet * perSheet, (sheet + 1) * perSheet);
      const canvas = document.createElement('canvas');
      canvas.width = width * SHEET_COLUMNS;
      canvas.height = height * Math.ceil(some.length / SHEET_COLUMNS);
      const context = canvas.getContext('2d')!;
      some.forEach((picture, i) =>
        context.drawImage(picture, (i % SHEET_COLUMNS) * width, Math.floor(i / SHEET_COLUMNS) * height),
      );
      return canvas.toDataURL('image/jpeg', 0.88);
    });
  }
}

declare global {
  interface Window {
    viewer: Viewer;
  }
}

const quality = Number(new URLSearchParams(location.search).get('quality') ?? 1);
const renderer = new T.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
document.body.append(renderer.domElement);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(64, 1, 0.05, 12000);
const world = (await createWorld({ renderer, scene, camera, quality })) as unknown as ValleyWorld;
const drones = await createDrones({ renderer, scene, world, quality, at: '/drone/' });
window.viewer = new Viewer({ renderer, scene, camera, world }, drones);
