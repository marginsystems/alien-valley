import type { Creature } from '../animal/creature.ts';
import { Mind, type Herd } from '../game/herd.ts';
import type { Threat, You } from '../game/types.ts';
import { clear } from '../animal/pilot.ts';
import { clamp, lerp, smooth } from '../animal/random.ts';

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const NEAR = 12,
  FAR = 25;
const SEES = 75;
const LOOKS = 0.5,
  LEAVES = 0.64;

export class Stalker extends Mind {
  declare ring: number;
  declare way: number;
  declare seen: number;
  declare unseen: number;
  declare watched: boolean;
  declare react: number;
  declare hold: number;
  declare quiet: number;
  declare shy: number;
  declare stay: number;
  declare still: number;
  declare pace: number;
  declare away: number;
  declare stare: number;
  declare gone?: number;
  declare turns?: boolean;
  constructor(a: Creature, herd: Herd, seed: number, place = 0, young = false) {
    super(a, herd, seed, place, young);
    const { r } = this;
    this.do = 'drift';
    this.ring = r.range(15, 20);
    this.way = r.chance(0.5) ? 1 : -1;
    this.seen = 0;
    this.unseen = 9;
    this.watched = false;
    this.react = r.range(0.14, 0.32);
    this.hold = 1;
    this.quiet = 0;
    this.shy = r.range(7, 15);
    this.stay = 0;
    this.still = 0;
    this.tired = 0;
    const p = a.plan;
    this.pace = lerp(p.walk, p.trot, 0.5);
  }
  looked(you: You, d: number): boolean {
    const { w } = this,
      yaw = you.yaw ?? (Math.hypot(you.vx ?? 0, you.vz ?? 0) > 0.4 ? Math.atan2(you.vx, you.vz) : null);
    if (yaw === null || d > 60) return false;
    return (
      Math.abs(wrap(Math.atan2(w.x - you.x, w.z - you.z) - yaw)) <
      (this.watched ? LEAVES : LOOKS) + Math.atan2(this.a.size * 0.5, d)
    );
  }
  update(dt: number, you: You | null, sky: Threat | null, others: Mind[] = []): void {
    const { w, r: _r } = this,
      { want } = w;
    this.left -= dt;
    this.shy = Math.max(0, this.shy - dt);
    want.call = want.low = 0;
    w.free = false;
    const dx = you ? w.x - you.x : 0,
      dz = you ? w.z - you.z : 0,
      d = you ? Math.hypot(dx, dz) : 1e3,
      storm = sky?.stay ? 1 : 0;
    if (!you || (d > SEES && this.do === 'drift') || d > SEES * 1.3) {
      this.knows = this.fear = 0;
      this.watched = false;
      this.drift();
    } else this.stalk(dt, you, d, Math.atan2(dx, dz), storm, sky, others);
    this.apart(others);
  }
  stalk(dt: number, you: You, d: number, out: number, storm: number, sky: Threat | null, others: Mind[]): void {
    const { w, a, r, gaze } = this,
      { want } = w,
      p = w.plan,
      speed = you.speed ?? 0;
    gaze.x = you.x;
    gaze.y = you.y;
    gaze.z = you.z;
    want.gaze = gaze;
    this.knows = 1;
    this.spot.x = you.x;
    this.spot.z = you.z;
    if (this.looked(you, d)) {
      this.seen += dt;
      this.unseen = 0;
      if (this.seen > this.react) this.watched = true;
    } else {
      this.unseen += dt;
      this.seen = 0;
      if (this.unseen > this.hold) this.watched = false;
    }
    this.quiet = speed < 0.25 && you.heat && !you.hidden ? this.quiet + dt : Math.max(0, this.quiet - dt * 3);
    this.fear = Math.max(0, this.fear - dt * 0.15);

    const coming = d > 0.1 ? (you.vx ?? 0) * Math.sin(out) + (you.vz ?? 0) * Math.cos(out) : 0,
      close = a.size * 0.5 + (this.do === 'visit' ? 1 : 3.4);
    if (this.do !== 'slip' && !you.hidden && ((coming > 2.6 && d < 30) || (coming > 1.1 && d < 10) || d < close)) {
      this.do = 'slip';
      this.left = r.range(2, 3.6);
      this.fear = 1;
      this.away = (r.chance(0.5) ? 1 : -1) * r.range(0.35, 0.8);
      this.shy = Math.max(this.shy, r.range(12, 24));
    }
    if (this.do === 'slip') {
      if ((this.left < 0 && d > NEAR * 1.25) || d > FAR * 1.2) {
        this.do = 'circle';
        this.tired = r.range(1, 3);
      }
      this.go(out + this.away, lerp(p.trot, p.top, smooth(18, 6, d) * 0.8 + 0.1), true);
      return;
    }

    if (this.do !== 'visit')
      for (const o of others) if (o !== this && o.do === 'visit') this.shy = Math.max(this.shy, 14);
    if (this.do !== 'visit' && this.quiet > 3.4 && this.shy <= 0 && d < FAR * 1.4 && !sky) {
      this.do = 'visit';
      this.stay = r.range(4, 6.5);
    }
    if (this.do === 'visit') {
      const to = 2.3 + a.size * 0.55;
      if (speed > 0.9 || !you.heat || this.stay < 0) {
        this.do = 'circle';
        this.shy = r.range(40, 75);
        this.gone = r.range(4, 7);
      } else if (d > to + 0.3 && !(this.still > 0 && d < to + 0.9)) {
        this.still = 0;
        this.go(out + Math.PI + this.way * 0.5 * smooth(4, 14, d), lerp(p.walk, this.pace, smooth(4, 9, d)));
      } else {
        this.still = 1;
        this.stay -= dt;
        this.stand(out, 1.1);
      }
      return;
    }
    this.gone = Math.max(0, (this.gone ?? 0) - dt);

    if (this.watched && d > 6 && !storm && !this.gone && d < 45) {
      if (this.do !== 'freeze') {
        this.do = 'freeze';
        this.hold = r.range(0.6, 2);
        this.stare = r.range(9, 16);
      }
      this.stare -= dt;
      if (this.stare < -2.6) this.stare = r.range(8, 14);
      if (this.stare > 0) {
        this.stand(out, 2);
        return;
      }
    } else this.do = d > FAR * 1.1 ? 'come' : 'circle';

    const ring = storm ? 9 : this.gone ? FAR * 0.95 : this.ring + 2.5 * Math.sin(w.time * 0.13 + this.angle),
      back = you.yaw === undefined ? null : wrap(out - you.yaw - Math.PI),
      off = d - ring;
    if (back !== null && Math.abs(back) > 0.6) this.way = back > 0 ? -1 : 1;
    this.still =
      back !== null && Math.abs(back) < (this.still ? 0.55 : 0.28) && Math.abs(off) < (this.still ? 3.2 : 1.6) ? 1 : 0;
    if (this.still) {
      this.stand(out, 1.1);
      return;
    }
    this.go(
      out + this.way * (Math.PI / 2 + clamp(off / 5, -1.2, 1.35)),
      this.pace * lerp(1, d > 45 ? 1.9 : 1.35, smooth(2, 10, Math.abs(off))),
    );
  }
  drift(): void {
    const { w, r, herd } = this;
    this.do = 'drift';
    w.want.gaze = null;
    const far = Math.hypot(this.spot.x - w.x, this.spot.z - w.z);
    if (this.left < 0) {
      this.left = r.range(5, 14);
      this.still = r.chance(0.45) ? 1 : 0;
      this.pickSpot(9 + Math.hypot(herd.x - w.x, herd.z - w.z) * 0.1);
    }
    if (this.still || far < 1.5) this.stand(null);
    else this.go(Math.atan2(this.spot.x - w.x, this.spot.z - w.z), w.plan.walk * 1.2);
  }
  stand(out: number | null, most = 9): void {
    const { w } = this,
      off = out === null ? 0 : wrap(out + Math.PI - w.yaw);
    w.want.speed = 0;
    this.turns = Math.abs(off) > (this.turns ? 0.5 : most);
    w.want.turn = this.turns ? clamp(off, -1, 1) * 0.45 : 0;
  }
  go(angle: number, speed: number, haste = false): void {
    const { w } = this,
      off = wrap(angle - w.yaw);
    this.turns = false;
    w.want.turn = clear(w, this.herd.ground, clamp(off * 1.7, -1, 1));
    w.want.speed = speed * (haste ? 1 : Math.abs(off) > 1.2 ? 0.6 : 1);
  }
}
