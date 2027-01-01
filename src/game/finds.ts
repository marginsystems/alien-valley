import * as T from 'three';
import { clamp, lerp, seeded, smooth } from '../animal/random.ts';
import { relic, relicOf, surface } from './relics.ts';
import { onPaper, type Studio } from './plate.ts';
import type { Random } from '../animal/types.ts';
import type { Point3 } from '../world/types.ts';
import type { Game } from './game.ts';
import type { RelicType } from './relics.ts';
import type { Kind } from './types.ts';
export const REACH = 2.7,
  NOTICE = 15;
const UP = new T.Vector3(0, 1, 0),
  LEDGE = { y: 1.782, z: -1.262, side: 0.82 };

export interface Shelf {
  p: T.Vector3;
  q: T.Quaternion;
  t: number;
  wait?: number;
  from?: T.Vector3;
  turn?: T.Quaternion;
}
export interface Find {
  kind: Kind;
  type: RelicType;
  name: string;
  mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  state: 'none' | 'lying' | 'carried' | 'kept';
  at: T.Vector3;
  middle: T.Vector3;
  turn: T.Quaternion;
  slot: number;
  t: number;
  clean?: T.TypedArray;
  from?: T.Vector3;
  goal?: Shelf | null;
  page?: HTMLCanvasElement | null;
}
export interface Search {
  eye: T.Vector3;
  dir: T.Vector3;
  take: boolean;
  on: boolean;
  quiet: boolean;
}

const TRIES = 160;

export class Finds {
  declare g: Game;
  declare r: Random;
  declare skin: T.MeshStandardMaterial;
  declare list: Find[];
  declare near: Find | null;
  declare seen: Find | null;
  declare beat: number;
  declare closest: number;
  declare v?: T.Vector3;
  declare w?: T.Vector3;
  declare q?: T.Quaternion;
  declare e?: T.Euler;
  constructor(game: Game) {
    this.g = game;
    const _r = (this.r = seeded(game.valley.number * 733 + 9)),
      used = new Map<RelicType, number>();
    this.skin = surface();
    this.list = [];
    this.near = null;
    this.seen = null;
    this.beat = 0;
    game.valley.species.forEach((kind, i) => {
      const type = relicOf(kind.plan, used);
      used.set(type, (used.get(type) ?? 0) + 1);
      const made = relic(kind.plan, type, kind.plan.seed + i * 31),
        mesh = new T.Mesh(made.geometry, this.skin);
      mesh.name = made.name;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      game.scene.add(mesh);
      this.list.push({
        kind,
        type,
        name: made.name,
        mesh,
        state: 'none',
        at: new T.Vector3(),
        turn: new T.Quaternion(),
        slot: i,
        t: 0,
      } as Find);
    });
  }
  of(kind: Kind): Find | undefined {
    return this.list.find((f) => f.kind === kind);
  }
  get carried(): number {
    return this.list.filter((f) => f.state === 'carried').length;
  }
  get kept(): number {
    return this.list.filter((f) => f.state === 'kept').length;
  }
  has(kind: Kind): boolean {
    const f = this.of(kind);
    return f?.state === 'carried' || f?.state === 'kept';
  }

  lay(wave: number): number {
    const { g, r } = this,
      G = g.solid,
      { x, z, heading } = g.home;
    let fresh = 0;
    for (const f of this.list)
      if (f.state === 'none' && f.kind.wave === wave) {
        let best: { cost: number; x: number; z: number } | null = null;
        const p = { x: 0, z: 0 },
          first = wave === 0 && !fresh;
        for (let i = 0; i % TRIES > 0 || (!best && i < TRIES * 20); i++) {
          if (first) {
            const wider = Math.floor(i / TRIES),
              a = heading + r.range(-0.5, 0.5) * (1 + wider),
              d = r.range(9.5, 15 + wider * 2);
            p.x = x + Math.sin(a) * d;
            p.z = z + Math.cos(a) * d;
          } else {
            G.path ? G.path(r.next(), p) : ((p.x = x + r.range(-30, 30)), (p.z = z + r.range(-30, 30)));
            p.x += r.range(-3, 3);
            p.z += r.range(-3, 3);
          }
          if (G.deep && G.deep(p.x, p.z) > 0) continue;
          const d = Math.hypot(p.x - x, p.z - z);
          let cost = first ? 0 : Math.max(0, 11 - d) * 3 + Math.max(0, d - 31) * 0.6;
          if (Math.max(Math.abs(p.x), Math.abs(p.z)) > G.half - 8) cost += 40;
          const h = G.height(p.x, p.z);
          let lift = 0;
          for (let k = 0; k < 8; k++) {
            const u = p.x + Math.sin(k * 0.785) * 0.3,
              v = p.z + Math.cos(k * 0.785) * 0.3;
            lift = Math.max(lift, Math.abs(G.height(u, v) - h));
            cost += G.stone(u, v) > 0.004 ? 1.5 : 0;
          }
          cost += (G.stone(p.x, p.z) > 0.004 ? 8 : 0) + lift * 24 + (G.room?.(p.x, p.z) < 1.2 ? 60 : 0);
          for (const o of this.list)
            if (o !== f && o.state === 'lying') cost += Math.max(0, 11 - Math.hypot(o.at.x - p.x, o.at.z - p.z)) * 2;
          if (!best || cost < best.cost) best = { cost, x: p.x, z: p.z };
        }
        if (!best) continue;
        this.put(f, best.x, best.z, r.range(0, 6.28));
        fresh++;
      }
    return fresh;
  }
  put(f: Find, x: number, z: number, yaw: number): void {
    const G = this.g.solid,
      n = new T.Vector3(
        G.height(x - 0.12, z) - G.height(x + 0.12, z),
        0.24,
        G.height(x, z - 0.12) - G.height(x, z + 0.12),
      ).normalize(),
      round = f.type === 'shell' || f.type === 'scale',
      way = new T.Quaternion().setFromUnitVectors(UP, n).multiply(new T.Quaternion().setFromAxisAngle(UP, yaw));
    if (f.type === 'egg') way.multiply(new T.Quaternion().setFromEuler(new T.Euler(0.42, 0, 0.2)));
    else if (!round)
      way
        .multiply(new T.Quaternion().setFromEuler(new T.Euler(0, 0, 1.36)))
        .multiply(new T.Quaternion().setFromAxisAngle(UP, f.type === 'plate' ? 1.57 : 1.25));
    f.mesh.quaternion.copy(way);
    f.turn.copy(way);
    const v = (this.v ??= new T.Vector3()),
      P = f.mesh.geometry.attributes.position;
    let low = 1e9,
      high = -1e9;
    for (let i = 0; i < P.count; i += 3) {
      const d = v.fromBufferAttribute(P, i).applyQuaternion(way).dot(n);
      low = Math.min(low, d);
      high = Math.max(high, d);
    }
    v.fromBufferAttribute(P, 0);
    f.at
      .set(x, G.height(x, z), z)
      .addScaledVector(n, -low - (high - low) * (f.type === 'egg' ? 0.3 : round ? 0.24 : 0.36));
    f.mesh.position.copy(f.at);
    f.mesh.visible = true;
    f.state = 'lying';
    this.dirt(f);
    f.mesh.geometry.computeBoundingSphere();
    f.middle = f.mesh.geometry.boundingSphere!.center.clone().applyQuaternion(way).add(f.at);
  }

  dirt(f: Find): void {
    const G = f.mesh.geometry,
      P = G.attributes.position,
      C = G.attributes.color,
      v = this.v!;
    const clean = (f.clean ??= C.array.slice()),
      r = seeded(f.slot * 77 + 5),
      wave = [r.range(20, 40), r.range(20, 40), r.range(0, 6)];
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyQuaternion(f.turn).add(f.at);
      const up = v.y - this.g.solid.height(v.x, v.z),
        k = 1 - smooth(-0.004, 0.02 + 0.01 * Math.sin(v.x * wave[0] + v.z * wave[1] + wave[2]), up),
        dark = 1 - 0.45 * (1 - smooth(-0.002, 0.012, up));
      for (const [n, soil] of [
        [0, 0.255],
        [1, 0.125],
        [2, 0.058],
      ])
        C.array[i * 3 + n] = lerp(clean[i * 3 + n], soil, k * 0.82) * dark;
    }
    C.needsUpdate = true;
  }

  update(dt: number, { eye, dir, take, on, quiet }: Search): Find | null {
    for (const f of this.list) if (f.state === 'carried') f.t += dt;
    this.near = this.seen = null;
    if (!on) return null;
    let best = 1e9,
      close = 1e9;
    const v = (this.v ??= new T.Vector3());
    for (const f of this.list)
      if (f.state === 'lying') {
        const d = v.copy(f.middle).sub(eye).length(),
          off = Math.acos(clamp(v.dot(dir) / d, -1, 1)),
          flat = Math.hypot(f.middle.x - eye.x, f.middle.z - eye.z);
        close = Math.min(close, flat);
        if (flat < REACH && off < 0.5) {
          if (off < best) {
            best = off;
            this.near = f;
          }
        } else if (d < NOTICE && off < 0.13 && off + 1 < best && this.free(eye, f.middle)) {
          best = off + 1;
          this.seen = f;
        }
      }
    this.closest = close;
    if (!quiet && close < 13) {
      this.beat -= dt;
      if (this.beat <= 0) {
        this.beat = lerp(0.16, 1.5, smooth(1.5, 13, close));
        this.g.tool.tick?.(0.15 + 0.5 * (1 - close / 13));
      }
    }
    if (this.near) this.seen = null;
    if (!(take && this.near)) return null;
    const f = this.near;
    this.near = null;
    f.state = 'carried';
    f.t = 0;
    f.from = f.mesh.position.clone();
    f.mesh.castShadow = false;
    return f;
  }
  free(a: Point3, b: Point3): boolean {
    for (let i = 1; i < 12; i++) {
      const q = i / 12;
      if (this.g.solid.height(lerp(a.x, b.x, q), lerp(a.z, b.z, q)) > lerp(a.y, b.y + 0.06, q)) return false;
    }
    return true;
  }

  keep(): Find[] {
    const list = this.list.filter((f) => f.state === 'carried' && f.t > 1.7);
    for (const f of list) this.set(f);
    return list;
  }
  set(f: Find): void {
    const { x, z, heading } = this.g.home,
      y = this.g.home.y ?? this.g.pod.group?.position.y ?? this.g.solid.height(x, z),
      s = Math.sin(heading),
      c = Math.cos(heading),
      px = lerp(-LEDGE.side, LEDGE.side, (f.slot + 0.5) / this.list.length),
      q = new T.Quaternion().setFromAxisAngle(UP, heading),
      round = f.type === 'shell' || f.type === 'scale';
    q.multiply(
      new T.Quaternion().setFromEuler(
        round
          ? new T.Euler(1.22, 0, 0)
          : f.type === 'egg'
            ? new T.Euler(0, f.slot, 0)
            : new T.Euler(-0.1, 0, (f.slot % 2 ? 1 : -1) * 0.1),
      ),
    );
    if (!round && f.type !== 'egg') q.multiply(new T.Quaternion().setFromAxisAngle(UP, f.slot % 2 ? 1.57 : -1.57));
    const v = (this.v ??= new T.Vector3()),
      P = f.mesh.geometry.attributes.position;
    let low = 1e9;
    for (let i = 0; i < P.count; i += 3) low = Math.min(low, v.fromBufferAttribute(P, i).applyQuaternion(q).y);
    f.goal = { p: new T.Vector3(x + s * LEDGE.z + c * px, y + LEDGE.y - low, z + c * LEDGE.z - s * px), q, t: 0 };
    f.state = 'kept';
    f.mesh.visible = false;
  }
  lose(): void {
    for (const f of this.list)
      if (f.state === 'carried') {
        f.state = 'lying';
        f.mesh.position.copy(f.at);
        f.mesh.quaternion.copy(f.turn);
        f.mesh.visible = true;
        f.mesh.castShadow = true;
      }
  }

  draw(dt: number, camera: T.PerspectiveCamera): void {
    let busy = false;
    const at = (this.w ??= new T.Vector3());
    for (const f of this.list)
      if (f.goal && !busy) {
        const o = f.goal,
          far = at.copy(o.p).sub(camera.position).length(),
          ahead = at.dot(camera.getWorldDirection((this.v ??= new T.Vector3()))) / far;
        o.wait = (o.wait ?? 0) + dt;
        if (!o.t && ahead < 0.25 && o.wait > 0.5) o.t = 9;
        else if (!o.t && far > 1.75) continue;
        if (!o.t) {
          o.from = new T.Vector3(-0.26, -0.5, -0.3).applyMatrix4(camera.matrixWorld);
          o.turn = camera.quaternion.clone();
        }
        o.t += dt;
        const a = smooth(0, 0.75, o.t);
        f.mesh.visible = f.mesh.castShadow = true;
        if (a < 1) {
          f.mesh.position.lerpVectors(o.from!, o.p, a);
          f.mesh.position.y += Math.sin(a * Math.PI) * 0.09;
          f.mesh.quaternion.copy(o.turn!).slerp(o.q, a);
          busy = o.t < 0.4;
        } else {
          f.mesh.position.copy(o.p);
          f.mesh.quaternion.copy(o.q);
          f.goal = null;
        }
      }
    for (const f of this.list)
      if (f.state === 'carried' && f.mesh.visible) {
        const t = f.t,
          a = smooth(0, 0.55, t),
          b = smooth(1.05, 1.6, t),
          v = (this.v ??= new T.Vector3()),
          q = (this.q ??= new T.Quaternion());
        v.set(lerp(-0.13, -0.3, b), lerp(-0.07, -0.62, b), lerp(-0.52, -0.34, b)).applyMatrix4(camera.matrixWorld);
        f.mesh.position.lerpVectors(f.from!, v, a);
        f.mesh.position.y += Math.sin(a * Math.PI) * 0.1;
        q.setFromEuler((this.e ??= new T.Euler()));
        this.e.set(0.35, 0.9 + t * 1.5, 0.5);
        q.setFromEuler(this.e).premultiply(camera.quaternion);
        f.mesh.quaternion.copy(f.turn).slerp(q, a);
        if (t > 1.6) f.mesh.visible = false;
      }
  }
  page(f: Find, { renderer, scene, sun, draw }: Studio): HTMLCanvasElement {
    const m = f.mesh,
      was = { p: m.position.clone(), q: m.quaternion.clone(), v: m.visible },
      _G = m.geometry;
    m.visible = true;
    m.position.set(0, 60, 0);
    m.quaternion.setFromEuler(
      f.type === 'shell' || f.type === 'scale'
        ? new T.Euler(0.75, 0.5, 0)
        : new T.Euler(0, 0.6, f.type === 'egg' ? 0.12 : 0.75),
    );
    m.updateMatrixWorld();
    const box = new T.Box3().setFromObject(m),
      mid = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3()),
      W = 720,
      H = 450,
      fov = 14,
      need = Math.max((size.x * 0.62) / (W / H), size.y * 0.66),
      far = need / Math.tan((fov * Math.PI) / 360),
      way = new T.Vector3(sun.x, 0, sun.z).normalize().applyAxisAngle(UP, 0.6);
    m.rotateOnWorldAxis(UP, Math.atan2(way.x, way.z));
    m.updateMatrixWorld();
    const camera = new T.PerspectiveCamera(fov, W / H, 0.05, far * 3);
    camera.position.copy(mid).addScaledVector(way, far);
    camera.position.y += far * 0.12;
    camera.lookAt(mid);
    camera.updateMatrixWorld();
    const page = onPaper({
      renderer,
      scene,
      only: m,
      camera,
      draw,
      W,
      H,
      foot: 0.5 + (size.y * 0.5) / (2 * need),
      wide: 0.2 + (size.x / ((2 * need * W) / H)) * 0.35,
    });
    m.position.copy(was.p);
    m.quaternion.copy(was.q);
    m.visible = was.v;
    m.updateMatrixWorld();
    return page;
  }
  dispose(): void {
    for (const f of this.list) {
      f.mesh.removeFromParent();
      f.mesh.geometry.dispose();
    }
    this.skin.dispose();
    this.list = [];
  }
}
