import * as T from 'three';
import type { BeamSource } from './beam.ts';
import { BOUNDING_RADIUS } from './body-model.ts';
import type { BodyModel } from './body-model.ts';
import type { BodyLook, BodyPaint } from './body-paint.ts';
import { BodyRig } from './body-rig.ts';
import { approach, smoothstep } from './math.ts';
import type { Warden } from './warden.ts';

const NEAR = 13;
const MID = 36;
const SHADOW_WITHIN = 90;

export interface WarmBody {
  object: T.Mesh;
  heat: number;
}

export interface DroneParts {
  scene: T.Scene;
  model: BodyModel;
  paint: BodyPaint;
  unseen: T.Material;
  motor: T.BufferGeometry;
  nozzle: T.BufferGeometry;
}

export class Drone implements BeamSource {
  readonly group = new T.Group();
  declare readonly body: T.SkinnedMesh;
  readonly eye = new T.Vector3();
  readonly look = new T.Vector3(0, 0, 1);
  declare readonly warmBodies: readonly WarmBody[];
  declare warden: Warden;
  declare private readonly parts: DroneParts;
  declare private readonly rig: BodyRig;
  declare private readonly shadow: T.SkinnedMesh;
  declare private readonly material: T.MeshStandardMaterial;
  declare private readonly surface: BodyLook;
  private irisOpen = 0.3;

  constructor(parts: DroneParts, warden: Warden, wear: number) {
    this.parts = parts;
    this.warden = warden;
    this.rig = new BodyRig(parts.model.plan);
    const { material, look } = parts.paint.material(wear);
    this.material = material;
    this.surface = look;
    this.group.name = 'warden';
    this.body = this.skinned('warden body', parts.model.mid, material);
    this.body.receiveShadow = true;
    this.hideBodyFromContactPass();
    this.shadow = this.skinned('warden shadow', parts.model.far, parts.unseen);
    this.shadow.castShadow = true;
    this.shadow.onBeforeRender = (_r, _s, _c, g, m) => g.setDrawRange(0, m.name === 'valley contact' ? Infinity : 0);
    this.shadow.onAfterRender = (_r, _s, _c, g) => g.setDrawRange(0, Infinity);
    this.shadow.onBeforeShadow = (_r, _o, _c, _sc, g) => g.setDrawRange(0, Infinity);
    this.warmBodies = [
      this.warm(parts.motor, new T.Vector3(), 0.55),
      ...this.rig.podPivots.map((pivot) => this.warm(parts.nozzle, pivot, 0.85)),
    ];
  }

  enter(warden: Warden): void {
    this.warden = warden;
    this.parts.scene.add(this.group);
    this.show(0, this.group.position);
  }

  leave(): void {
    this.parts.scene.remove(this.group);
  }

  show(dt: number, viewer: T.Vector3): void {
    const { warden, group, rig } = this;
    const { position, drift } = warden;
    group.position.set(position.x + drift.x, position.y + drift.y, position.z + drift.z);
    rig.pose(warden, dt);
    group.updateMatrixWorld(true);
    this.eye.copy(rig.eye).add(group.position);
    this.look.copy(rig.look);
    this.chooseDetail(group.position.distanceTo(viewer));
    this.light(dt);
  }

  dispose(): void {
    this.leave();
    this.rig.dispose();
    this.material.dispose();
  }

  private skinned(name: string, geometry: T.BufferGeometry, material: T.Material): T.SkinnedMesh {
    const mesh = new T.SkinnedMesh(geometry, material);
    mesh.name = name;
    mesh.bindMode = T.DetachedBindMode;
    mesh.bind(this.rig.skeleton, new T.Matrix4());
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), BOUNDING_RADIUS);
    mesh.computeBoundingSphere = () => undefined;
    this.group.add(mesh);
    return mesh;
  }

  private warm(geometry: T.BufferGeometry, place: T.Vector3, heat: number): WarmBody {
    const object = new T.Mesh(geometry, this.parts.unseen);
    object.name = 'warden heat';
    object.position.copy(place);
    object.visible = false;
    this.group.add(object);
    return { object, heat };
  }

  private hideBodyFromContactPass(): void {
    const { scene } = this.parts;
    let shown = true;
    Object.defineProperty(this.body, 'visible', {
      get: () => shown && scene.overrideMaterial?.name !== 'valley contact',
      set: (value: boolean) => {
        shown = value;
      },
    });
  }

  private chooseDetail(distance: number): void {
    const { near, mid, far } = this.parts.model;
    const current = this.body.geometry;
    const nearLimit = NEAR + (current === near ? 1.5 : 0);
    const midLimit = MID + (current === mid ? 4 : 0);
    const wanted = distance < nearLimit ? near : distance < midLimit ? mid : far;
    if (current !== wanted) this.body.geometry = wanted;
    this.shadow.visible = distance < SHADOW_WITHIN;
  }

  private light(dt: number): void {
    const { warden, surface } = this;
    const wanted = 0.22 + 0.45 * warden.beam + 0.33 * warden.alarm + 0.05 * Math.sin(warden.age * 1.3);
    this.irisOpen = approach(this.irisOpen, wanted, 7, dt);
    const alarmBlink = smoothstep(0, 0.25, Math.sin(warden.age * 13));
    const calmBlink = smoothstep(0.93, 0.99, Math.sin(warden.age * 1.9 + warden.phase));
    const blink = warden.alarm > 0.5 ? alarmBlink : calmBlink;
    surface.uEye.value.set(warden.beam * warden.flicker, warden.alarm, this.irisOpen, blink);
    const speed = Math.hypot(warden.velocity.x, warden.velocity.z);
    surface.uGive.value = 0.3 + 0.1 * Math.min(4, speed) + 0.04 * Math.sin(warden.age * 31 + warden.phase);
  }
}
