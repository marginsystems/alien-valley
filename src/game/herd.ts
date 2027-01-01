import { seeded, clamp, lerp } from '../animal/random.ts';
import { clear, towards } from '../animal/pilot.ts';
import type { Creature } from '../animal/creature.ts';
import type { Random, Want } from '../animal/types.ts';
import type { Walker } from '../animal/walker.ts';
import type { Ground, Point, Point3 } from '../world/types.ts';
import type { Call, Doing, HerdPlace, Kind, Resident, Round, Threat, You } from './types.ts';
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)),
  TAU = Math.PI * 2;

export class Herd {
  declare kind: Kind;
  declare ground: Ground;
  declare r: Random;
  declare members: Mind[];
  declare x: number;
  declare z: number;
  declare stay: number;
  declare k: number;
  declare round: Round | null;
  declare way: number;
  declare p: Point;
  constructor(kind: Kind, ground: Ground, at: HerdPlace, seed: number) {
    this.kind = kind;
    this.ground = ground;
    this.r = seeded(seed ^ 0x51f1);
    this.members = [];
    this.x = at.x;
    this.z = at.z;
    this.stay = this.r.range(14, 30);
    this.k = 0;
    this.round = at.round ?? null;
    if (this.round) this.k = Math.atan2(at.x - at.round!.x, at.z - at.round!.z) / TAU;
    else this.nearWay();
    this.way = this.r.chance(0.5) ? 1 : -1;
    this.p = { x: at.x, z: at.z };
    ground.free?.(this, 5);
  }
  add(creature: Creature, young = false): Mind {
    const m = new (this.kind.mind ?? Mind)(creature, this, this.r.int(1, 1e9), this.members.length, young);
    this.members.push(m);
    return m;
  }
  get size(): number {
    return this.members[0]?.a.size ?? 2;
  }
  adopt(): void {
    const l = this.members;
    if (!l.length) return;
    l.sort((a, b) => (a.young as unknown as number) - (b.young as unknown as number) || a.id - b.id);
    l.forEach((m, i) => {
      m.place = i;
      m.do = 'look';
      m.left = m.r.range(0.5, 3);
      m.anger = m.fear = 0;
      m.spot.x = m.w.x;
      m.spot.z = m.w.z;
    });
    const old = l.filter((m) => !m.young),
      n = old.length || 1;
    if (old.length) {
      this.x = old.reduce((s, m) => s + m.w.x, 0) / n;
      this.z = old.reduce((s, m) => s + m.w.z, 0) / n;
    }
    this.stay = this.r.range(14, 30);
    this.nearWay();
  }
  go(k: number, p: Point): Point {
    const o = this.round;
    if (!o) return this.ground.path(k, p);
    const a = k * TAU;
    p.x = o.x + Math.sin(a) * o.r;
    p.z = o.z + Math.cos(a) * o.r;
    return p;
  }
  nearWay(): void {
    const { ground } = this;
    this.round = null;
    if (!ground.path) return;
    let best = 1e9;
    const p = { x: 0, z: 0 };
    for (let i = 0; i < 256; i++) {
      ground.path(i / 256, p);
      const d = Math.hypot(p.x - this.x, p.z - this.z);
      if (d < best) {
        best = d;
        this.k = i / 256;
      }
    }
    if (best > 48) {
      this.round = { x: this.x, z: this.z, r: 26 };
      this.k = this.r.next();
    }
  }
  update(dt: number): void {
    this.stay -= dt;
    if (this.kind.file) {
      this.k += this.way * dt * 0.0021;
      this.go(this.k, this.p);
      this.x = this.p.x;
      this.z = this.p.z;
    } else if (this.stay < 0) {
      this.stay = this.r.range(24, 50);
      for (let i = 0; i < 12; i++) {
        this.k += this.way * this.r.range(0.03, 0.09);
        this.go(this.k, this.p);
        if (Math.max(Math.abs(this.p.x), Math.abs(this.p.z)) < this.ground.half - 14) break;
      }
      this.x = this.p.x + this.r.range(-5, 5);
      this.z = this.p.z + this.r.range(-5, 5);
    }
    this.ground.free?.(this, 5);
  }
}

type Coming = Mind & { go?: boolean };

export class Mind {
  declare a: Resident;
  declare w: Walker;
  declare herd: Herd;
  declare r: Random;
  declare id: number;
  declare place: number;
  declare young: boolean;
  declare do: Doing;
  declare left: number;
  declare fear: number;
  declare knows: number;
  declare spot: Point;
  declare gaze: Point3;
  declare anger: number;
  declare call: number;
  declare heads: number;
  declare tired: number;
  declare angle: number;
  declare own: number;
  declare late: number;
  declare said?: Call;
  declare long: number;
  declare trail?: boolean;
  declare hit?: boolean;
  declare patch?: Point;
  declare held?: Point;
  declare you?: You;
  declare departing?: boolean;
  declare lent?: boolean;
  declare onCall?: (mind: Mind, what: Call) => void;
  declare onHit?: (mind: Mind) => void;
  constructor(a: Creature, herd: Herd, seed: number, place: number, young: boolean) {
    this.a = a;
    this.w = a.walker;
    this.herd = herd;
    this.r = seeded(seed);
    this.place = place;
    this.young = young;
    this.do = 'feed';
    this.left = this.r.range(1, 6);
    this.fear = 0;
    this.knows = 0;
    this.spot = { x: this.w.x, z: this.w.z };
    this.gaze = { x: 0, y: 0, z: 0 };
    this.anger = 0;
    this.call = 0;
    this.heads = 0;
    this.tired = 0;
    const t = place * 2.4 + this.r.range(0, 1);
    this.angle = t;
    this.own = this.r.range(0.85, 1.1);
    this.late = this.r.range(0.1, 0.9);
  }
  get kind(): Kind {
    return this.herd.kind;
  }
  speak(what: Call): void {
    if (this.call > 0) return;
    this.said = what;
    this.call = what === 'alarm' ? 0.9 : what === 'warn' ? 1.2 : 0.7;
    this.long = this.call;
    this.onCall?.(this, what);
  }

  voice(dt: number): void {
    if (this.call > 0) {
      this.call -= dt;
      this.w.want.call = Math.sin(clamp(1 - this.call / this.long, 0, 1) * Math.PI);
    } else this.w.want.call = 0;
  }
  near(o: Point): number {
    return Math.hypot(o.x - this.w.x, o.z - this.w.z) - this.a.size * 0.55;
  }
  notice(you: You | null | undefined, dt: number): number {
    if (!you || you.hidden) {
      this.knows = Math.max(0, this.knows - dt * 0.4);
      this.fear = Math.max(0, this.fear - dt * 0.15);
      return 1e3;
    }
    const k = this.kind,
      d = this.near(you),
      low = you.crouch,
      still = you.speed < 0.4;
    const mind = still ? lerp(k.slow * 0.75, k.calm, low) : you.speed > 3.6 ? k.fast : lerp(k.slow, k.calm * 1.5, low),
      wide = this.young ? 1.4 : 1;
    const to =
      you.speed > 0.3
        ? ((this.w.x - you.x) * you.vx + (this.w.z - you.z) * you.vz) /
          Math.max(0.1, Math.hypot(this.w.x - you.x, this.w.z - you.z) * you.speed)
        : 0;
    const worry = mind ? clamp((mind * wide * (1 + 0.25 * to) - d) / Math.max(1.5, mind * 0.35), 0, 1.6) : 0;
    this.knows = clamp(
      this.knows + (d < Math.max(12, k.fast * 1.3, this.a.size * 2) ? dt * (low ? 0.5 : 1.4) : -dt * 0.35),
      0,
      1,
    );
    this.fear = clamp(this.fear + (worry > this.fear ? (worry - this.fear) * dt * 2.6 : -dt * 0.12), 0, 1.6);
    return d;
  }

  update(dt: number, you: You | null, sky: Threat | null, others: Mind[]): void {
    const { w, a, kind, herd, r } = this,
      p = a.plan,
      d = this.notice(you, dt),
      want = w.want;
    this.left -= dt;
    this.tired = Math.max(0, this.tired - dt);
    let speed = 0,
      tx = this.spot.x,
      tz = this.spot.z,
      gaze: Point3 | null = null,
      low = 0,
      hurry = 0;
    this.voice(dt);

    if (sky?.stay) {
      this.do = 'stay';
      low = 0.55;
      this.left = 1;
    } else if (sky) {
      this.heads += dt;
      const lift = this.late * 1.6,
        go = lift + 2.6 + this.late * 1.5;
      if (this.do !== 'storm') {
        this.do = 'storm';
        this.heads = 0;
        if (this.place === 0) this.speak('alarm');
      }
      if (this.heads > lift) {
        gaze = this.gaze;
        gaze.x = w.x + sky.x * 200;
        gaze.y = a.focus.y + 24;
        gaze.z = w.z + sky.z * 200;
      }
      if (this.heads > go) {
        gaze = null;
        const side = Math.sin(this.angle * 7) * 10,
          away = 60;
        tx = w.x - sky.x * away + sky.z * side;
        tz = w.z - sky.z * away - sky.x * side;
        if (you && !you.hidden) {
          const dx = you.x - w.x,
            dz = you.z - w.z,
            s = Math.sin(w.yaw),
            c = Math.cos(w.yaw),
            ahead = dx * s + dz * c,
            left = dx * c - dz * s;
          if (ahead > -1 && ahead < 14 && Math.abs(left) < 3.4 + p.width) {
            const way = left > 0 ? -1 : 1,
              k = 60 * (1 - Math.abs(left) / (3.4 + p.width)) * (1 - ahead / 20);
            tx += c * way * k;
            tz -= s * way * k;
          }
        }
        w.free = true;
        speed = p.giant
          ? p.trot
          : lerp(p.trot, p.top, clamp((this.heads - go) / 1.5, 0, 1)) * this.own * (this.young ? 1 : 0.9);
        hurry = 1;
        if (this.heads > go + 2 && r.chance(dt * 0.12)) this.speak('alarm');
      }
    } else if (kind.bold && this.anger > 0) this.charge(dt, you!, d, want);
    else if (this.fear > 0.55 && !p.giant) {
      if (kind.bold && this.tired <= 0 && this.place === 0) {
        this.anger = 1;
        this.do = 'warn';
        this.left = 2.2;
        this.speak('warn');
      } else {
        if (this.do !== 'flee') {
          this.do = 'flee';
          this.speak('alarm');
          for (const m of herd.members) if (m !== this && m.fear < 0.9) m.fear = Math.max(m.fear, m.fear + 0.35);
        }
        this.left = 2.5;
        const l = Math.max(0.5, Math.hypot(w.x - you!.x, w.z - you!.z));
        tx = w.x + ((w.x - you!.x) / l) * 18 + (herd.x - w.x) * 0.12;
        tz = w.z + ((w.z - you!.z) / l) * 18 + (herd.z - w.z) * 0.12;
        speed = lerp(p.trot, p.top, clamp(this.fear - 0.4, 0, 1)) * (you!.speed > 3 || this.fear > 0.9 ? 1 : 0.75);
        hurry = 1;
        this.spot.x = tx;
        this.spot.z = tz;
      }
    } else {
      if (this.do === 'flee' || this.do === 'storm' || this.do === 'stay') {
        this.do = 'look';
        this.left = r.range(1.5, 3.5);
      }
      if (
        you &&
        this.knows > 0.5 &&
        d < Math.max(14, kind.slow * 1.8) &&
        this.do !== 'come' &&
        (this.fear > 0.12 || Math.sin(w.time * 0.37 + this.angle * 5) > 0.1)
      ) {
        gaze = this.gaze;
        gaze.x = you.x;
        gaze.y = you.y;
        gaze.z = you.z;
      }
      if (
        kind.curious &&
        you &&
        !you.hidden &&
        d < 26 &&
        d > 2.6 &&
        you.speed < 1.2 &&
        this.tired <= 0 &&
        (this.place < 2 || d > 9)
      ) {
        if (this.do !== 'come') {
          this.do = 'come';
          this.left = r.range(1.2, 2.6);
          (this as Coming).go = true;
          if (this.place === 0) this.speak('talk');
        }
        if (this.left < 0) {
          (this as Coming).go = !(this as Coming).go;
          this.left = (this as Coming).go ? r.range(1.6, 3) : r.range(0.8, 2);
        }
        gaze = this.gaze;
        gaze.x = you.x;
        gaze.y = you.y;
        gaze.z = you.z;
        const e = this.angle * 1.7,
          reach = 2.2 + this.place * 1.5 + a.size * 0.5;
        tx = you.x + Math.sin(e) * reach * 0.6;
        tz = you.z + Math.cos(e) * reach * 0.6;
        speed = (this as Coming).go && d > reach ? p.walk * 1.1 : 0;
        this.tired = 0;
      } else {
        if (this.do === 'come') {
          this.do = 'look';
          this.left = 2;
          this.tired = r.range(4, 9);
        }
        const far = Math.hypot(this.spot.x - w.x, this.spot.z - w.z),
          home = Math.hypot(herd.x - w.x, herd.z - w.z),
          room = 3 + herd.members.length * 1.1 * herd.size * 0.5;
        if (kind.file) {
          this.do = 'move';
          const lead = herd.members[this.place - 1];
          if (lead) {
            const b = lead.w,
              back = a.size * 1.1 + lead.a.size * 0.8;
            const dx = b.x - w.x,
              dz = b.z - w.z,
              gap = Math.hypot(dx, dz) - back;
            tx = b.x;
            tz = b.z;
            speed = clamp(b.v + gap * 0.75, 0, p.trot);
            if (speed < p.walk * 0.1 && b.v < p.walk * 0.1) speed = 0;
          } else {
            tx = herd.x;
            tz = herd.z;
            speed = clamp((home - 1.2) * 0.65, 0, p.walk * 1.15);
          }
        } else {
          if (home > room * 1.8 && this.do !== 'move') {
            this.do = 'move';
            this.pickSpot(room);
            this.left = 30;
            if (r.chance(0.35)) this.speak('talk');
          } else if (this.left < 0 || ((this.do === 'move' || this.do === 'step') && far < 1.2)) {
            const resting = this.do === 'feed' || this.do === 'look';
            this.do = resting ? 'step' : r.chance(kind.lazy ? 0.85 : 0.65) ? 'feed' : 'look';
            this.left =
              this.do === 'feed'
                ? kind.lazy
                  ? r.range(5, 10)
                  : r.range(2.6, 6.7)
                : this.do === 'look'
                  ? r.range(1.5, 3.6)
                  : 12;
            if (this.do === 'step') this.pickSpot(room);
            if (r.chance(0.1)) this.speak('talk');
          }
          if (this.do === 'feed' && !p.giant && !gaze) {
            low = (kind.lazy ? 0.4 : 1) * clamp(this.left * 1.4, 0, 1);
          }
          tx = this.spot.x;
          tz = this.spot.z;
          if (this.do === 'move') speed = home > room * 3 ? p.trot : p.walk * 1.2;
          else if (this.do === 'step') speed = p.walk * 0.8;
        }
        if (this.young && herd.members[0] !== this) {
          const m = herd.members[0].w,
            side = you ? Math.sign((you.x - m.x) * Math.cos(m.yaw) - (you.z - m.z) * Math.sin(m.yaw)) || 1 : 1,
            off = herd.members[0].a.plan.width * 0.5 + p.width + 0.5;
          tx = m.x - Math.cos(m.yaw) * side * off - Math.sin(m.yaw) * 0.3;
          tz = m.z + Math.sin(m.yaw) * side * off - Math.cos(m.yaw) * 0.3;
          const gap = Math.hypot(tx - w.x, tz - w.z);
          this.trail = gap > (this.trail ? 0.5 : 1.6);
          speed = this.trail ? clamp(m.v + gap * 0.8, p.walk * 0.6, p.top) : 0;
          low = speed ? 0 : low;
        }
      }
    }
    if (p.giant && !sky) {
      const ahead = 14;
      for (let i = 0; i < 40; i++) {
        herd.go(herd.k, herd.p);
        if (Math.hypot(herd.p.x - w.x, herd.p.z - w.z) > ahead) break;
        herd.k += herd.way * 0.002;
      }
      tx = herd.p.x;
      tz = herd.p.z;
      speed = Math.sin(w.time * 0.14 + this.angle + 1) > -0.9 ? p.walk * 0.8 : 0;
      low = 0;
    }
    if ((this.do !== 'charge' && this.do !== 'warn') || !this.anger) {
      const off = wrap(Math.atan2(tx - w.x, tz - w.z) - w.yaw),
        turn = speed ? clamp(off * 1.7, -1, 1) : 0;
      const angle = Math.abs(off),
        closing = Math.hypot(tx - w.x, tz - w.z);
      const corner = angle > 1.15 ? clamp((2.35 - angle) * 0.66, 0.12, 0.8) : 1;
      want.speed = hurry ? speed : Math.min(speed * corner, closing * 0.9);
      want.turn = speed ? clear(w, herd.ground, turn) : 0;
      want.gaze = gaze;
      want.low = low;
    }
    if (want.speed > 0) this.apart(others);
    this.keepOut(dt);
  }

  pickSpot(room: number): void {
    const { r, herd, w, a, spot } = this,
      s = Math.sin(w.yaw),
      c = Math.cos(w.yaw);
    const at = (this.patch ??= { x: 0, z: 0 });
    let best = -Infinity;
    for (let i = 0; i < 6; i++) {
      const angle = r.range(0, TAU),
        reach = Math.sqrt(r.next()) * room;
      at.x = herd.x + Math.sin(angle) * reach;
      at.z = herd.z + Math.cos(angle) * reach;
      herd.ground.free?.(at, 1 + a.size * 0.5);
      const dx = at.x - w.x,
        dz = at.z - w.z,
        d = Math.hypot(dx, dz);
      let score = (dx * s + dz * c) / Math.max(d, 0.01) - Math.abs(d / room - 0.8) * 0.6;
      if (d < Math.max(2.5, a.size)) score -= 3;
      if (herd.ground.room?.(w.x + dx * 0.5, w.z + dz * 0.5) < a.plan.width * 0.6) score -= 2;
      for (const m of herd.members)
        if (m !== this && Math.hypot(m.w.x - at.x, m.w.z - at.z) < (m.a.size + a.size) * 0.65) score -= 2;
      if (score > best) {
        best = score;
        spot.x = at.x;
        spot.z = at.z;
      }
    }
  }

  charge(dt: number, you: You, d: number, want: Want): void {
    const { w, a } = this,
      p = a.plan,
      to = towards(w, you.x, you.z);
    want.gaze = this.gaze;
    this.gaze.x = you.x;
    this.gaze.y = you.y;
    this.gaze.z = you.z;
    if (this.do === 'warn') {
      want.speed = Math.abs(to) > 0.5 ? p.walk * 0.5 : 0;
      want.turn = to;
      want.low = 0.35;
      if (d > this.kind.slow * 1.5) {
        this.anger = 0;
        this.do = 'look';
        this.left = 3;
        this.fear = 0.2;
        this.tired = 6;
      } else if (this.left < 0) {
        this.do = 'charge';
        this.left = 5;
        this.speak('warn');
        this.hit = false;
      }
      return;
    }
    want.low = 0.2;
    want.speed = p.top * 0.85;
    want.turn = clear(w, this.herd.ground, to);
    if (d < a.size * 0.25 + 0.5 && !this.hit) {
      this.hit = true;
      this.onHit?.(this);
      this.left = Math.min(this.left, 0.4);
    }
    if (this.left < 0 || d > 24) {
      this.anger = 0;
      this.do = 'look';
      this.left = 3;
      this.fear = 0.1;
      this.tired = 9;
    }
  }

  keepOut(dt: number): void {
    const { w } = this,
      g = this.herd.ground;
    if (!g.room) return;
    const wide = w.plan.width * 0.5 + 0.2;
    if (g.room(w.x, w.z) > wide + Math.max(w.z1, -w.z0) + 0.5) return;
    const s = Math.sin(w.yaw),
      c = Math.cos(w.yaw),
      o = (this.held ??= { x: 0, z: 0 });
    let left = (Math.abs(w.v) + 1.5) * dt;
    for (const z of [w.z1, 0, w.z0]) {
      const x0 = w.x + s * z,
        z0 = w.z + c * z;
      if (g.room(x0, z0) >= wide) continue;
      o.x = x0;
      o.z = z0;
      g.push(o, wide);
      const dx = o.x - x0,
        dz = o.z - z0,
        d = Math.hypot(dx, dz),
        k = d > left ? left / d : 1;
      w.x += dx * k;
      w.z += dz * k;
      left -= d * k;
      w.yaw += clamp(((dx * c - dz * s) * k) / (z || 1e9), -0.8 * dt, 0.8 * dt);
    }
  }
  apart(others: Mind[]): void {
    const { w, a } = this,
      s = Math.sin(w.yaw),
      c = Math.cos(w.yaw);
    for (const m of others) {
      const o = m.a;
      if (o === a) continue;
      const dx = o.focus.x - a.focus.x,
        dz = o.focus.z - a.focus.z,
        d = Math.hypot(dx, dz),
        room = (a.size + o.size) * (m.herd === this.herd ? 0.5 : 0.75) + 0.6;
      if (d > room + w.v * 1.5) continue;
      const ahead = dx * s + dz * c,
        left = dx * c - dz * s;
      if (ahead < -room * 0.2) continue;
      const near = clamp(1.6 - d / room, 0, 1),
        side = Math.abs(left) < 0.2 ? (this.place % 2 ? 1 : -1) : -Math.sign(left);
      w.want.turn = clamp(w.want.turn + side * near * 1.5, -1, 1);
      if (o.size > a.size * 0.6 || near < 0.5) w.want.speed *= 1 - near * (m.herd === this.herd ? 0.3 : 0.45);
    }
  }
}
