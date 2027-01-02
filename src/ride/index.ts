// The crawler: CR-07 of our own game Caldera Run (MIT).
import * as T from 'three';
import { thrift } from '../animal/thrift.ts';
import { surface } from '../world/load.ts';
import { Drive, S } from './drive.ts';
import type { Circle, Place, Point, Point3 } from '../world/types.ts';
import { Follow, pack } from './follow.ts';
import { createLamps, lampsAhead } from './lamps.ts';
import { loadModel } from './model.ts';
import { createPaint, type Painted } from './paint.ts';
import { DOOR, HULL, K, LADDER, REST, SEATS, TYRE, UNITS, WHEEL } from './plan.ts';
import { Rig } from './rig.ts';
import { createRideSound, type RideSound } from './sound.ts';
import { createPuffs, createRuts, Trail } from './trail.ts';
import { cabinLight, type CabinLight } from './light.ts';
import { instruments, type Instruments } from './dials.ts';
import { atBrace, grips, atWheel, type Grip } from './hands.ts';
import type { Ride as Machine, RideLook, RideOptions, Rides, RideWant, Seat } from './types.ts';
import type { Warm } from '../heat/types.ts';
import { View } from './view.ts';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v),
  FAR = 75;
export async function createRides({
  renderer,
  scene,
  world,
  quality = 1,
  at = './ride/',
}: RideOptions): Promise<Rides> {
  const picture = async () => {
    const r = await fetch(`${at}${quality ? 'shade' : 'shade-low'}.webp`);
    if (!r.ok) throw new Error(`shade ${r.status}`);
    const bitmap = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
    const t = new T.Texture(bitmap);
    t.flipY = false;
    if (thrift.on)
      t.onUpdate = () => {
        bitmap.close();
        t.onUpdate = null;
      };
    return surface(t, { anisotropy: 4 });
  };
  const [model, shade, light] = await Promise.all([loadModel({ at, quality }), picture(), cabinLight(at)]),
    most = renderer.capabilities?.getMaxAnisotropy?.() ?? 1;
  const paint = createPaint({ world, shade, quality, anisotropy: Math.min(16, most) }),
    ruts = createRuts({ scene, world, quality }),
    puffs = createPuffs({ scene, world, quality }),
    lamps = createLamps({ renderer, scene, world, quality }),
    list: Ride[] = [],
    eye = new T.Vector3();
  const dark = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    stay = new T.Matrix4();
  const braces = SEATS.map((_, i) => (i ? atBrace(i) : null));
  let count = 0,
    gauges: Instruments | undefined;

  class Ride implements Machine {
    declare hands: Grip[];
    declare drive: Drive;
    declare line: Follow;
    declare rig: Rig;
    declare group: T.Group;
    declare gain: number;
    declare pace: number;
    declare pos: T.Vector3;
    declare shine: number;
    declare glow: number;
    declare lit: boolean;
    declare heat: number;
    declare tyres: number;
    declare camera: View;
    declare trail: Trail;
    declare inside: number | null;
    declare far: number;
    declare paint: Painted;
    declare body: T.SkinnedMesh;
    declare panes: T.SkinnedMesh;
    declare shadow: T.SkinnedMesh;
    declare light: CabinLight;
    declare room: Painted;
    declare cabin: T.SkinnedMesh;
    declare film: T.Mesh;
    declare warm: Warm[];
    declare solid: Circle[];
    declare voice?: RideSound | null;
    constructor({ x = 0, z = 0, heading = 0 } = {}) {
      this.hands = grips();
      this.drive = new Drive(world.ground, { x, z, heading });
      this.line = new Follow();
      this.rig = new Rig();
      this.group = new T.Group();
      this.gain = 0;
      this.pace = 0;
      this.group.name = 'ride';
      this.group.rotation.order = 'YXZ';
      this.pos = new T.Vector3();
      this.shine = 0;
      this.glow = 0;
      this.lit = false;
      this.heat = 0;
      this.tyres = 0;
      this.camera = new View(world.ground);
      this.trail = new Trail(ruts, puffs, world.ground, 71 + count++);
      this.inside = null;
      this.far = 0;
      const skinned = (g: T.BufferGeometry, m: T.Material) => {
        const o = new T.SkinnedMesh(g, m);
        o.bindMode = 'detached';
        o.bind(this.rig.skeleton, stay);
        o.frustumCulled = true;
        o.boundingSphere = g.boundingSphere!;
        o.computeBoundingSphere = () => {};
        this.group.add(o);
        return o;
      };
      this.paint = paint.body();
      this.body = skinned(model.near, this.paint);
      this.body.receiveShadow = true;
      this.body.name = 'ride body';
      this.body.onBeforeRender = (r, s, camera) => {
        if ((camera as T.PerspectiveCamera).isPerspectiveCamera) eye.setFromMatrixPosition(camera.matrixWorld);
      };
      this.panes = skinned(model.panes, paint.glass);
      this.panes.name = 'ride glass';
      this.panes.renderOrder = 3;
      this.shadow = skinned(model.shade, dark);
      this.shadow.castShadow = true;
      this.shadow.name = 'ride shadow';
      this.shadow.onBeforeRender = (_r, _s, _c, g, m) => g.setDrawRange(0, m.name === 'valley contact' ? Infinity : 0);
      this.shadow.onBeforeShadow = (_r, _o, _c, _sc, g) => g.setDrawRange(0, Infinity);
      this.light = light;
      this.room = light.dress(paint.body(true));
      this.cabin = skinned(model.room, this.room);
      this.cabin.name = 'ride cabin';
      this.cabin.receiveShadow = true;
      this.cabin.visible = false;
      this.film = new T.Mesh(model.dusty, paint.film);
      this.film.scale.setScalar(K);
      this.film.renderOrder = 960;
      this.film.name = 'ride film';
      this.film.visible = false;
      this.group.add(this.film);
      for (const o of [this.body, this.panes, this.cabin, this.film]) {
        let on = o.visible;
        Object.defineProperty(o, 'visible', {
          get: () => on && scene.overrideMaterial?.name !== 'valley contact',
          set: (v: boolean) => {
            on = v;
          },
        });
      }
      this.warm = this.hot();
      this.solid = Array.from({ length: 11 }, () => ({ x: 0, z: 0, r: 0 }));
      scene.add(this.group);
      this.show(0);
    }
    hot(): Warm[] {
      const add = (g: T.BufferGeometry, x: number, y: number, z: number, turn?: number) => {
        const m = new T.Mesh(g, dark);
        if (turn) m.rotation.z = turn;
        m.position.set(x * K, y * K, z * K);
        m.scale.setScalar(K);
        m.visible = false;
        m.name = 'ride heat';
        this.group.add(m);
        return { object: m, heat: 0 };
      };
      const out = [add(HOT.motor, 0, 0.9, -6.3), add(HOT.pipe, -0.68, 2.05, -7.22), add(HOT.pipe, 0.68, 2.05, -7.22)];
      for (const u of UNITS) if (u.wheel) out.push(add(HOT.tyre, u.x, u.rest, u.z, Math.PI / 2));
      out.push(add(HOT.cabin, 0, 1.2, 5));
      return out;
    }
    get yaw() {
      return this.drive.seen[S.yaw];
    }
    get speed() {
      return this.drive.seen[S.v];
    }
    update(dt: number, want: RideWant | null) {
      if (this.line.seen.length) this.line.reset();
      this.lit = !!want?.lamps;
      this.drive.update(dt, want);
      this.show(dt);
    }
    follow(packed: number[], dt: number) {
      const o = this.line.run(this.drive, packed, dt);
      this.lit = !!(o.flags & 1);
      this.show(dt);
    }
    pack() {
      return pack(this.drive, this.lit);
    }

    show(dt: number) {
      dt = clamp(dt || 0, 0, 0.1);
      const d = this.drive,
        s = d.seen,
        g = this.group;
      if (dt > 0) {
        this.gain += (clamp((s[S.v] - this.pace) / dt, -9, 6) - this.gain) * Math.min(1, dt * 12);
        this.pace = s[S.v];
      }
      g.position.set(s[S.x], s[S.y], s[S.z]);
      g.rotation.set(s[S.pitch], s[S.yaw], s[S.roll]);
      g.updateMatrixWorld(true);
      this.pos.set(s[S.x], s[S.y] - REST, s[S.z]);
      this.far = g.position.distanceTo(eye);
      const shape =
        this.far > (this.body.geometry === model.far ? FAR - 6 : FAR) && this.inside == null
          ? model.far
          : this.inside == null
            ? model.near
            : model.inside;
      if (this.body.geometry !== shape) this.body.geometry = shape;
      this.rig.pose(s, dt, d.feel.load);
      this.trail.update(d, dt, this.far);
      this.shine += ((this.lit ? 1 : 0) - this.shine) * (1 - Math.exp(-dt * 7));
      this.glow += ((d.feel.brake ? 1 : 0) - this.glow) * (1 - Math.exp(-dt * 14));
      this.paint.userData.lamps.set(this.shine, this.shine, this.glow, 0.35 + 0.65 * this.shine);
      this.room.userData.lamps.copy(this.paint.userData.lamps);
      this.heat +=
        ((d.feel.load > 0.15 ? 0.55 + 0.45 * d.feel.load : 0) - this.heat) *
        (1 - Math.exp(-dt / (d.feel.load > 0.15 ? 14 : 110)));
      this.tyres += (Math.min(1, Math.abs(s[S.v]) / 11) * 0.7 - this.tyres) * (1 - Math.exp(-dt / 40));
      this.warm.forEach((w, i) => {
        w.heat = i === 0 ? 0.15 + 0.8 * this.heat : i < 3 ? 0.1 + 0.9 * this.heat : i < 7 ? this.tyres : 0.25;
      });
      const c = Math.cos(s[S.yaw]),
        n = Math.sin(s[S.yaw]),
        put = (o: Circle, x: number, z: number, r: number) => {
          o.x = s[S.x] + (x * c + z * n) * K;
          o.z = s[S.z] + (-x * n + z * c) * K;
          o.r = r * K;
        };
      UNITS.forEach((u, i) => put(this.solid[i], u.x, u.z, u.wheel ? 1.62 : 1.45));
      put(this.solid[8], 0, 5.6, 2.5);
      put(this.solid[9], 0, 0, 2.2);
      put(this.solid[10], 0, -5.6, 2.5);
      this.voice?.update(dt, d, this.pos);
      tidy();
    }
    to(p: Point): [number, number] {
      const s = this.drive.seen,
        dx = p.x - s[S.x],
        dz = p.z - s[S.z],
        c = Math.cos(s[S.yaw]),
        n = Math.sin(s[S.yaw]);
      return [(dx * c - dz * n) / K, (dx * n + dz * c) / K];
    }
    from(x: number, z: number): [number, number] {
      const s = this.drive.seen,
        c = Math.cos(s[S.yaw]),
        n = Math.sin(s[S.yaw]);
      return [s[S.x] + (x * c + z * n) * K, s[S.z] + (-x * n + z * c) * K];
    }
    near(p: Point3, taken: number[] = []) {
      const [x, z] = this.to(p);
      if (Math.abs(p.y - this.pos.y) > 3.5 || Math.abs(x) > WHEEL.x + WHEEL.half + 2.6 || Math.abs(z) > 5.2)
        return null;
      for (let i = 0; i < 4; i++) if (!taken.includes(i)) return { seat: i };
      return null;
    }
    seat(i: number, prefer = 0): Seat {
      const [x, y, z] = SEATS[i] ?? SEATS[0],
        s = this.drive.seen,
        eye = new T.Vector3(x, y, z).multiplyScalar(K).applyMatrix4(this.group.matrixWorld),
        turn = this.group.quaternion.clone();
      let best: { bad: number; side: number; x: number; z: number; heading: number } | null = null;
      for (const side of [prefer || Math.sign(x), -(prefer || Math.sign(x))]) {
        const [a, b] = this.from(side * DOOR.x, DOOR.z),
          h = world.ground.height(a, b),
          bad = Math.abs(h - this.pos.y) + (world.ground.stone?.(a, b) ?? 0) * 3;
        if (!best || bad < best.bad - 1) best = { bad, side, x: a, z: b, heading: s[S.yaw] + (side * Math.PI) / 2 };
      }
      return {
        eye,
        turn,
        hands: i === 0 ? atWheel(this.hands, s[S.steer]) : braces[i],
        side: best!.side,
        out: { x: best!.x, z: best!.z, heading: best!.heading },
      };
    }
    view(camera: T.PerspectiveCamera, dt: number, { seat = 0, yaw = 0, pitch = 0, chase = false }: RideLook = {}) {
      if (this.camera.mode == null) this.voice?.door();
      light.show(chase ? null : this);
      if (chase) gauges?.mesh.removeFromParent();
      else {
        gauges ??= instruments(most, light);
        if (gauges) {
          if (gauges.mesh.parent !== this.group) this.group.add(gauges.mesh);
          gauges.mesh.material.emissiveIntensity = 0.41 + 0.56 * this.shine;
        }
      }
      this.inside = chase ? null : seat;
      this.panes.visible = chase;
      this.cabin.visible = this.film.visible = !chase;
      if ((this.body.geometry === model.inside) === chase) this.body.geometry = chase ? model.near : model.inside;
      if (chase) this.camera.chase(camera, dt, this, yaw, pitch);
      else this.camera.seat(camera, dt, this, seat, yaw, pitch);
    }
    leave() {
      if (this.inside != null) light.show(null);
      if (gauges?.mesh.parent === this.group) gauges.mesh.removeFromParent();
      if (this.camera.mode != null) this.voice?.door();
      this.inside = null;
      this.panes.visible = true;
      this.cabin.visible = this.film.visible = false;
      if (this.body.geometry === model.inside) this.body.geometry = model.near;
      this.camera.mode = null;
    }
    keep<P extends Point3>(p: P, radius = 0.35): P {
      const [x, z] = this.to(p),
        r = radius / K,
        s = this.drive.seen;
      let nx = x,
        nz = z;
      const box = (cx: number, cz: number, hx: number, hz: number, turn = 0) => {
        const c = Math.cos(turn),
          n = Math.sin(turn),
          ax = nx - cx,
          az = nz - cz,
          px = ax * c - az * n,
          pz = ax * n + az * c,
          qx = hx + r - Math.abs(px),
          qz = hz + r - Math.abs(pz);
        if (qx <= 0 || qz <= 0) return;
        let ox = px,
          oz = pz;
        if (qx < qz) ox = Math.sign(px || 1) * (hx + r);
        else oz = Math.sign(pz || 1) * (hz + r);
        nx = cx + ox * c + oz * n;
        nz = cz - ox * n + oz * c;
      };
      for (let k = 0; k < 2; k++) {
        for (const u of UNITS) {
          const top = s[S.hub + u.i] + (u.wheel ? TYRE : 0.8) * K;
          if (p.y > top) continue;
          if (u.wheel) box(u.x, u.z, WHEEL.half, 1.42, s[S.steer] * (u.end > 0 ? 0.5 : -0.3));
          else box(u.x, u.z, 0.62, 1.36);
        }
        box(0, WHEEL.z, 1.5, 0.5);
        box(0, -WHEEL.z, 1.5, 0.5);
        for (const side of [-1, 1]) {
          this.drive.world(side * LADDER.x * K, LADDER.high * K, 0);
          if (p.y <= this.drive.wy) box(side * LADDER.x, 0, 0.085, LADDER.half + 0.04);
        }
        this.drive.world(clamp(nx, -HULL.half, HULL.half) * K, HULL.floor * K, clamp(nz, HULL.back, HULL.front) * K);
        if (this.drive.wy < p.y + 1.85) box(0, 0, HULL.half, HULL.front);
      }
      if (nx !== x || nz !== z) [p.x, p.z] = this.from(nx, nz);
      return p;
    }
    sound(ctx: BaseAudioContext, out: AudioNode) {
      this.voice?.dispose();
      return (this.voice = createRideSound(ctx, out, { at, ride: this }));
    }
    remove() {
      const i = list.indexOf(this);
      if (i < 0) return;
      list.splice(i, 1);
      scene.remove(this.group);
      this.voice?.dispose();
      this.voice = null;
      this.rig.dispose();
      this.paint.dispose();
      this.room.dispose();
    }
  }
  const HOT = {
    motor: new T.BoxGeometry(2.4, 1.5, 2.6),
    pipe: new T.CylinderGeometry(0.2, 0.2, 1, 12),
    tyre: new T.TorusGeometry(1.25, 0.34, 8, 24).rotateX(Math.PI / 2),
    cabin: new T.BoxGeometry(2.6, 1.2, 2.6),
  };
  const tidy = () => {
    lamps.update(list, eye);
    ruts.flush();
    puffs.flush();
  };
  const rides = {
    list,
    model,
    paint,
    lamps,
    ruts,
    puffs,
    add(o?: Partial<Place>) {
      const r = new Ride(o);
      list.push(r);
      return r;
    },
    clear() {
      ruts.clear();
      puffs.clear();
      for (const r of list) r.trail.lift();
    },
    dispose() {
      for (const r of [...list]) r.remove();
      ruts.dispose();
      puffs.dispose();
      lamps.dispose();
      paint.dispose();
      model.dispose();
      light.dispose();
      gauges?.dispose();
      dark.dispose();
      (shade.image as { close?: () => void } | null)?.close?.();
      shade.dispose();
      for (const g of Object.values(HOT)) g.dispose();
    },
  };
  return rides;
}
createRides.ahead = lampsAhead;
export { REST, S };
