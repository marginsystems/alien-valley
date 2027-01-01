import { Quaternion as Q, Vector3 as V } from 'three';
import type { Point3 } from '../world/types.ts';
import { Body, J, limb, reach, spots } from './body.ts';
import { Steer, wrap } from './steer.ts';
import { HAND, WRIST_AT } from './hold.ts';
import { Far, type Cycles } from './cycles.ts';
import type { Chair, Engine, ExplorerState, Floor, Footstep, StepSound, Stride } from './types.ts';
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  lerp = (a: number, b: number, t: number) => a + (b - a) * t,
  smooth = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  _Z = new V(0, 0, 1),
  G = 9.81;
const DIP = 0.37,
  SNEAK = 0.15,
  LEAN = 0.6,
  STAND = 0.022;
const LOOK: [joint: string, side: number, up: number][] = [
  ['spine_01', 0.14, 0.05],
  ['spine_02', 0.32, 0.12],
  ['spine_03', 0.52, 0.22],
  ['neck_01', 0.76, 0.5],
];
const q1 = new Q(),
  q2 = new Q(),
  q3 = new Q(),
  v1 = new V(),
  v2 = new V(),
  v3 = new V(),
  v4 = new V();

export class Motion {
  declare ground: Floor;
  declare tick: number;
  declare stride: Stride;
  declare steer: Steer;
  declare prev: Body;
  declare curr: Body;
  declare body: Body;
  declare air: Body;
  declare sit: Body;
  declare spots: V[];
  declare eye: V;
  declare steps: StepSound[];
  declare ahead: number;
  declare set: Point3 | null;
  declare dip: number;
  declare vDip: number;
  declare crouch: number;
  declare vCrouch: number;
  declare high: number;
  declare flying: number;
  declare wasAir: boolean;
  declare vy: number;
  declare hold: number;
  declare scan: number;
  declare seat: number;
  declare tempo: number;
  declare run: number;
  declare out: number;
  declare wake: number;
  declare stands: boolean[];
  declare lead: number;
  declare still: number;
  declare base: number;
  declare table?: Cycles;
  declare far?: Far;
  declare chair?: Chair;
  constructor(engine: Engine, ground: Floor) {
    this.ground = ground;
    this.tick = engine.tick;
    this.stride = engine.join(ground);
    this.steer = new Steer();
    this.prev = new Body();
    this.curr = new Body();
    this.body = new Body();
    this.air = new Body();
    this.sit = new Body();
    this.spots = spots();
    this.eye = new V();
    this.steps = [];
    this.ahead = 0;
    this.set = null;
    this.zero();
  }
  zero(): void {
    this.dip = this.vDip = this.crouch = this.vCrouch = 0;
    this.high = 0;
    this.flying = 0;
    this.wasAir = false;
    this.vy = 0;
    this.hold = this.scan = this.seat = 0;
    this.tempo = 1;
    this.run = 0;
    this.out = 0;
    this.wake = 0;
    this.stands = [true, true];
    this.lead = 1;
    this.still = 1;
  }
  place(i: ExplorerState): void {
    this.zero();
    this.set = { x: i.x, y: i.y, z: i.z };
    this.steer.reset(i.yaw);
    this.level(i);
    this.stride.place({
      x: i.x,
      y: i.air ? undefined : i.y,
      z: i.z,
      yaw: i.yaw,
      vx: i.seat ? 0 : i.vx,
      vz: i.seat ? 0 : i.vz,
    });
    this.stride.read(this.curr);
    this.prev.copy(this.curr);
    this.ahead = 0;
    this.crouch = i.crouch;
    this.seat = i.seat ? 1 : 0;
    this.hold = 1;
  }
  level(i: ExplorerState): void {
    const h = this.ground.height(i.x, i.z);
    this.stride.flat = !i.air && Math.abs(i.y - h) > 0.24 ? i.y : i.air ? this.stride.flat : null;
    this.base = this.stride.flat ?? h;
  }

  update(
    dt: number,
    i: ExplorerState,
    { cycles = null, calm = false }: { cycles?: Cycles | null; calm?: boolean } = {},
  ): Body {
    this.steps.length = 0;
    if (!this.set || Math.hypot(i.x - this.set.x, i.z - this.set.z) > 1.2 + 12 * dt || Math.abs(i.y - this.set.y) > 4)
      this.place(i);
    this.set!.x = i.x;
    this.set!.z = i.z;
    const vy = dt > 0 ? (i.y - this.set!.y) / dt : 0;
    this.set!.y = i.y;
    dt = Math.min(dt, 0.1);
    const speed = Math.hypot(i.vx, i.vz),
      st = this.steer.update(dt, i);
    this.level(i);
    const n = Math.max(1, Math.ceil(dt * 120)),
      h = dt / n;
    if (this.wasAir && !i.air) {
      this.vDip += clamp(-this.vy, 0, 6) * 0.85;
      this.steps.push({ kind: 'land', force: clamp(-this.vy / 5, 0.3, 1) });
    }
    for (let k = 0; k < n; k++) {
      this.vCrouch += (120 * (i.crouch - this.crouch) - 21 * this.vCrouch) * h;
      this.crouch += this.vCrouch * h;
      this.vDip += (-150 * this.dip - 19 * this.vDip) * h;
      this.dip += this.vDip * h;
    }
    if (i.air) this.vy = lerp(vy, this.wasAir ? this.vy : vy, 0.5);
    if (i.air && !this.wasAir) this.lead = this.stride.contacts?.[0] ? -1 : 1;
    this.wasAir = i.air;
    const ease = (from: number, to: number, k: number) => from + (to - from) * (1 - Math.exp(-dt * k));
    this.scan = ease(this.scan, i.scan ? 1 : 0, 9);
    this.run = ease(this.run, smooth(2.7, 4.2, speed), 5);
    this.still = ease(this.still, speed < 0.2 ? 1 : 0, 6);
    this.tempo = ease(this.tempo, st.back ? clamp(speed / 1.2, 1, 1.45) : 1, 8);
    this.ahead -= dt * this.tempo;
    if (cycles) {
      this.table = cycles;
      this.wake = 0;
      this.out = 1;
    } else if (this.out) {
      if (!this.wake) {
        const { x, y, z, yaw: _yaw, vx: _vx, vz: _vz } = i;
        this.stride.place({ x, y: i.air ? undefined : y, z, yaw: st.face });
        this.stride.read(this.curr);
        this.prev.copy(this.curr);
        this.ahead = 0;
      }
      this.wake += dt;
      this.out = 1 - smooth(0.55, 0.85, this.wake);
    }
    if (this.out === 1 && cycles) this.ahead = 0;
    else
      while (this.ahead < 0) {
        this.ahead += this.tick;
        const t = this.ahead / this.tempo,
          s = this.prev;
        this.prev = this.curr;
        this.curr = s;
        this.stride.step(
          {
            x: i.x + i.vx * t,
            y: i.air ? undefined : i.y,
            z: i.z + i.vz * t,
            vx: i.vx,
            vz: i.vz,
            face: st.face,
            strafe: st.strafe,
            dip:
              Math.max(0, this.crouch * lerp(SNEAK, DIP, this.still) + this.dip) -
              STAND * this.still * (1 - this.crouch),
          },
          this.tempo,
        );
        this.stride.read(this.curr);
        const c = this.stride.contacts;
        if (c && !i.air)
          for (const k of [0, 1]) {
            if (c[k] && !this.stands[k] && speed > 0.25)
              this.steps.push({ kind: 'step', side: k ? -1 : 1 } as Footstep);
            this.stands[k] = c[k];
          }
      }
    if (calm) return this.body;
    const { body, spots: P } = this;
    body.mix(this.prev, this.curr, 1 - this.ahead / this.tick);
    if (this.out) {
      const f = (this.far ??= new Far()).update(dt, this.table!, { ...i, y: this.base }, st.face);
      this.out < 1 ? body.mix(body, f, this.out) : body.copy(f);
    }
    body.place(P);
    this.fly(dt, i);
    this.bow();
    this.gaze(i);
    this.arms(dt, i, speed);
    this.ride(dt, i);
    body.place(P);
    this.eye.set(0, 0.085, 0.1).applyQuaternion(body.q[J.Head]).add(P[J.Head]);
    for (const s of this.steps)
      if (s.kind === 'step') {
        const a = P[J[s.side > 0 ? 'foot_l' : 'foot_r']],
          b = P[J[s.side > 0 ? 'ball_l' : 'ball_r']];
        s.x = (a.x + b.x) / 2;
        s.z = (a.z + b.z) / 2;
        s.heading = Math.atan2(b.x - a.x, b.z - a.z);
        s.force = clamp(0.3 + speed * 0.09, 0.3, 0.8);
      }
    return body;
  }
  get heading(): number {
    return this.out === 1 ? this.steer.face : this.stride.yaw;
  }
  fly(dt: number, i: ExplorerState): void {
    const { body, spots: P } = this,
      up = i.air ? Math.max(0, i.y - this.base) : 0;
    this.high = i.air ? up : this.high * Math.exp(-dt * 30);
    if (!i.air && this.flying < 0.004) {
      this.flying = 0;
      return;
    }
    const vy = this.vy,
      soon = i.air ? (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * up))) / G : 0,
      goal = i.air ? smooth(0.0, 0.16, soon) : 0;
    this.flying += (goal - this.flying) * (1 - Math.exp(-dt * (i.air ? 22 : 26)));
    body.p.y += this.high;
    body.place(P);
    const k = this.flying;
    if (k < 0.002) return;
    const a = this.air.copy(body),
      face = this.heading,
      f = v1.set(Math.sin(face), 0, Math.cos(face)).clone(),
      l = v2.set(f.z, 0, -f.x).clone(),
      rise = clamp(vy / 3.7, -1, 1),
      tuck = 1 - rise * rise,
      fast = smooth(0.4, 3, Math.hypot(i.vx, i.vz));
    a.place(P);
    for (const [s, sign] of [
      ['l', 1],
      ['r', -1],
    ] as const) {
      const g = limb('leg_' + s),
        first = sign === this.lead ? 1 : -1,
        long = (g.A + g.B) * lerp(0.965, first > 0 ? 0.76 : 0.88, tuck),
        ahead = lerp(0.02, 0.14, tuck) + first * fast * lerp(0.24, 0.22, tuck) - Math.max(0, rise) * 0.1,
        to = v3
          .copy(P[g.a])
          .addScaledVector(l, sign * 0.035)
          .addScaledVector(f, ahead)
          .addScaledVector(Y, -Math.sqrt(Math.max(0.05, long * long - ahead * ahead)));
      reach(a, P, 'leg_' + s, to, v4.copy(f).addScaledVector(l, sign * 0.12), 1);
      const toes = rise > 0 ? lerp(0.3, 0.75, rise) : lerp(0.3, -0.05, -rise);
      q1.setFromAxisAngle(Y, face + sign * 0.1).multiply(q2.setFromAxisAngle(X, toes + (first < 0 ? 0.25 * fast : 0)));
      a.q[g.c].copy(q1);
      a.q[g.c + 1].copy(q1);
      const e = limb('arm_' + s),
        hand = v3
          .copy(P[e.a])
          .addScaledVector(l, sign * lerp(0.24, 0.32, tuck))
          .addScaledVector(f, 0.22 - first * fast * 0.12)
          .addScaledVector(Y, lerp(-0.3, -0.2, tuck));
      reach(
        a,
        P,
        'arm_' + s,
        hand,
        v4
          .copy(f)
          .multiplyScalar(-0.6)
          .addScaledVector(l, sign * 0.7)
          .addScaledVector(Y, -0.5),
        0.8,
      );
    }
    body.mix(body, a, k);
    body.place(P);
  }
  bow(): void {
    const lean = Math.max(0, this.crouch) * LEAN + clamp(this.dip, 0, 0.3) * 1.3;
    if (lean < 0.003) return;
    const a = this.heading,
      axis = v1.set(Math.cos(a), 0, -Math.sin(a));
    this.body.turn(J.spine_01, q1.setFromAxisAngle(axis, lean * 0.5));
    this.body.turn(J.spine_03, q1.setFromAxisAngle(axis, lean * 0.5));
  }
  gaze(i: ExplorerState): void {
    const { body } = this,
      face = this.heading,
      side = clamp(wrap(i.yaw - face), -1.4, 1.4),
      nod = clamp(i.pitch, -1.2, 1.2);
    let was = 0,
      wasN = 0;
    const axis = v1.set(Math.cos(face + side), 0, -Math.sin(face + side)),
      low = nod < 0 ? 1 : 0.8;
    const m = this.crouch * 0.4;
    for (const [name, s, n] of LOOK) {
      const a = side * (s - was),
        b = -nod * low * (n - wasN);
      was = s;
      wasN = n;
      body.turn(J[name], q1.setFromAxisAngle(Y, a).premultiply(q2.setFromAxisAngle(axis, b)));
    }
    q3.setFromAxisAngle(Y, face + side).multiply(q2.setFromAxisAngle(X, -nod));
    body.q[J.Head].slerp(q3, 0.88);
    if (m) body.q[J.neck_01].slerp(q3, m);
    body.place(this.spots);
  }
  arms(dt: number, i: ExplorerState, _speed: number): void {
    const { body, spots: P } = this,
      face = this.heading,
      side = clamp(wrap(i.yaw - face), -1.4, 1.4),
      turn = face + side * 0.6,
      up = this.scan * this.scan * (3 - 2 * this.scan),
      much = Math.max(up, this.hold * lerp(0.8, 0.3, this.run) * (1 - 0.6 * this.flying));
    if (much < 0.002) return;
    const a = v1
        .set(-0.135, 0.015 - 0.05 * this.crouch, 0.345)
        .applyAxisAngle(Y, turn)
        .add(P[J.spine_03]),
      eye = v2.set(0, 0.085, 0.1).applyQuaternion(body.q[J.Head]).add(P[J.Head]),
      look = q1.setFromAxisAngle(Y, i.yaw).multiply(q2.setFromAxisAngle(X, -i.pitch)),
      b = v3.set(-0.075, -0.185, 0.4).applyQuaternion(look).add(eye),
      at = a.lerp(b, up);
    const low = q3.setFromAxisAngle(Y, turn + Math.PI - 0.22).multiply(q2.setFromAxisAngle(X, -0.62)),
      high = q1.multiply(q2.setFromAxisAngle(Y, Math.PI)).multiply(q2.setFromAxisAngle(X, -0.1)),
      tool = low.slerp(high, up);
    const hand = q2.copy(tool).multiply(HAND),
      wrist = v2.copy(WRIST_AT).applyQuaternion(tool).add(at),
      pole = v4.set(-0.75, -1, -0.35).applyAxisAngle(Y, turn);
    reach(body, P, 'arm_r', wrist, pole, much, 0.02);
    body.q[J.hand_r].slerp(hand, much);
  }
  ride(dt: number, i: Pick<ExplorerState, 'yaw' | 'pitch' | 'seat'>): void {
    this.seat = clamp(this.seat + (i.seat ? dt : -dt) * 2.6);
    if (i.seat) {
      (this.chair ??= { eye: new V(), turn: new Q() }).eye.copy(i.seat.eye);
      this.chair.turn.copy(i.seat.turn);
      this.chair.hands = i.seat.hands;
    }
    if (!this.seat || !this.chair) return;
    const { body, spots: P, sit: s } = this,
      { eye, turn } = this.chair,
      k = this.seat * this.seat * (3 - 2 * this.seat),
      to = (x: number, y: number, z: number, out: V) => out.set(x, y, z).applyQuaternion(turn).add(eye);
    to(0, -0.729, -0.078, s.p);
    s.q[0].copy(turn).multiply(q1.setFromAxisAngle(X, -0.16));
    for (const [n, a] of [
      ['spine_01', -0.1],
      ['spine_02', -0.03],
      ['spine_03', 0.02],
      ['neck_01', 0.05],
    ] as const)
      s.q[J[n]].copy(turn).multiply(q1.setFromAxisAngle(X, a));
    for (const n of ['clavicle_l', 'clavicle_r']) s.q[J[n]].copy(s.q[J.spine_03]);
    q3.setFromAxisAngle(Y, i.yaw).multiply(q2.setFromAxisAngle(X, -i.pitch));
    s.q[J.Head].copy(q3);
    s.place(P);
    for (const [n, sign] of [
      ['l', 1],
      ['r', -1],
    ] as const) {
      const g = limb('leg_' + n),
        e = limb('arm_' + n);
      s.q[g.a].copy(turn);
      reach(s, P, 'leg_' + n, to(sign * 0.15, -0.953, 0.594, v1), v2.set(sign * 0.12, 0.8, 1).applyQuaternion(turn), 1);
      q1.copy(turn).multiply(q2.setFromAxisAngle(X, -0.18));
      s.q[g.c].copy(q1);
      s.q[g.c + 1].copy(q1);
      const wrist = this.chair.hands?.[sign > 0 ? 0 : 1]?.wrist;
      const target = wrist ? to(wrist.x, wrist.y, wrist.z, v1) : to(sign * 0.17, -0.583, 0.236, v1);
      reach(s, P, 'arm_' + n, target, v2.set(sign * 0.8, -1, -0.2).applyQuaternion(turn), 1);
      s.q[e.c].copy(s.q[e.b]).premultiply(q2.setFromAxisAngle(X, 0.1));
    }
    body.mix(body, s, k);
    body.place(P);
  }
}
