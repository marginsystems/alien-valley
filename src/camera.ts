import * as T from 'three';
import { clamp } from './animal/random.ts';
import type { Point3 } from './world/types.ts';

export class Chase {
  declare camera: T.PerspectiveCamera;
  declare ground: { height(x: number, z: number): number };
  declare at: T.Vector3;
  declare v: T.Vector3;
  declare yaw: number;
  declare pitch: number;
  declare far: number;
  declare want: { yaw: number; pitch: number; zoom: number };
  declare side: number;
  declare back: number;
  declare way: number;
  declare vy: number;
  declare vp: number;
  declare vf: number;
  declare first: boolean;
  declare lead?: Point3;
  declare over?: number;
  constructor(camera: T.PerspectiveCamera, ground: { height(x: number, z: number): number }) {
    this.camera = camera;
    this.ground = ground;
    this.at = new T.Vector3();
    this.v = new T.Vector3();
    this.yaw = 0;
    this.pitch = 0.06;
    this.far = 1;
    this.want = { yaw: 0, pitch: 0.06, zoom: 1 };
    this.side = 1;
    this.back = 0;
    this.way = 0;
    this.vy = this.vp = this.vf = 0;
    this.first = true;
  }
  greet(way: number, sun: number, giant: boolean): void {
    const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)),
      cost = (side: number) =>
        Math.abs(Math.abs(wrap(way + side * 1.05 - sun)) - 1.35) +
        Math.abs(wrap(way + side * 1.05 - sun - 1.35)) * 0.15;
    this.side = cost(1) <= cost(-1) ? 1 : -1;
    this.want.yaw = 0;
    this.want.pitch = giant ? -0.02 : 0.06;
    this.want.zoom = 1;
    const to = way + this.side * 1.05;
    this.way = way;
    this.yaw += Math.PI * 2 * Math.round((to - this.yaw) / (Math.PI * 2));
  }
  drag(dx: number, dy: number): void {
    this.want.yaw -= dx * 0.006;
    this.want.pitch = clamp(this.want.pitch + dy * 0.004, -0.12, 1.1);
  }
  zoom(k: number): void {
    this.want.zoom = clamp(this.want.zoom * k, 0.22, 3.2);
  }
  update(dt: number, focus: T.Vector3, size: number, way = 0, led = false): void {
    const c = this.camera,
      narrow = clamp(1.25 / c.aspect, 1, 2.1),
      goal = ((size * 1.02) / Math.tan((c.fov * Math.PI) / 360)) * this.want.zoom * narrow;
    const spring = (x: number, v: number, to: number, w: number): [number, number] => {
      const n = Math.max(1, Math.ceil(dt * 90)),
        h = dt / n;
      for (let i = 0; i < n; i++) {
        v += (w * w * (to - x) - 2 * w * v) * h;
        x += v * h;
      }
      return [x, v];
    };
    this.back += ((led ? 1 : 0) - this.back) * (1 - Math.exp(-dt * (led ? 2.2 : 0.8)));
    this.way += (way - this.way) * (1 - Math.exp(-dt * (led ? 3 : 1.2)));
    const turn = this.way + this.side * (1.05 + this.back * 1.35) + this.want.yaw;
    if (this.first) {
      this.at.copy(focus);
      this.far = goal;
      this.yaw = turn;
      this.pitch = this.want.pitch;
      this.first = false;
    }
    for (const k of ['x', 'y', 'z'] as const)
      [this.at[k], this.v[k]] = spring(this.at[k], this.v[k], focus[k] + (this.lead?.[k] ?? 0), k === 'y' ? 3.2 : 6.5);
    [this.yaw, this.vy] = spring(this.yaw, this.vy, turn, 5);
    [this.pitch, this.vp] = spring(this.pitch, this.vp, this.want.pitch, 7);
    [this.far, this.vf] = spring(this.far, this.vf, goal, 3.2);
    const p = c.position.set(
      this.at.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.far,
      this.at.y + Math.sin(this.pitch) * this.far,
      this.at.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.far,
    );
    const foot = Math.min(this.at.y - size * 0.25, this.ground.height(this.at.x, this.at.z) + size * 0.09);
    let need = 0;
    for (let i = 0; i < 12; i++) {
      const q = i / 16,
        x = p.x + (this.at.x - p.x) * q,
        z = p.z + (this.at.z - p.z) * q;
      need = Math.max(need, (this.ground.height(x, z) + size * 0.03 - p.y - (foot - p.y) * q) / (1 - q));
    }
    this.over =
      (this.over ?? need) + (need - (this.over ?? need)) * (1 - Math.exp(-dt * (need > (this.over ?? 0) ? 6 : 1.5)));
    p.y += Math.min(this.over, this.far * 0.4);
    const floor = this.ground.height(p.x, p.z) + Math.max(0.1, size * 0.05);
    if (p.y < floor) p.y = floor;
    c.lookAt(this.at);
    c.near = Math.max(0.02, this.far * 0.03);
    c.far = 4000;
    c.updateProjectionMatrix();
  }
}
