import { Vector3 } from 'three';
import { lerp, smooth, clamp } from '../animal/random.ts';
import { towards, clear } from '../animal/pilot.ts';
import { heard } from '../sound.ts';
import { list as shots } from './shots.ts';
import type { Act, Actor, Beat, Film, Heard, Pace, Range, Shot, Vec } from './types.ts';

const STEP = 1 / 60;

export interface Opened {
  secs: number;
  cast: string[];
}

export class Reel {
  declare film: Film;
  declare at: Vector3;
  declare names: string[];
  declare eye: boolean;
  declare shot: Shot;
  declare t: number;
  declare cast: Actor[];
  declare heard: Heard[];
  declare up?: number;
  declare low?: number;
  declare goal?: Vector3;
  declare look: Vector3;
  declare vel: Vector3;
  declare miss?: Vector3;
  constructor(film: Film, clamp?: unknown);
  constructor(film: Film) {
    this.film = film;
    this.at = new Vector3();
    this.names = Object.keys(shots);
  }
  async open(name: string | Shot): Promise<Opened> {
    const { film } = this;
    this.eye = false;
    const shot = (this.shot = typeof name === 'string' ? shots[name] : name);
    film.clear();
    film.world.clear?.();
    this.t = 0;
    this.cast = [];
    this.heard = [];
    for (const c of shot.cast) {
      const g = await film.nursery.grow(c.seed, c.form ? { form: c.form, ...c.wish } : {}),
        plan = g.plan,
        warm = c.warm ?? (plan.giant ? 6 : 4),
        pace = (p: Pace) => (typeof p === 'number' ? p : (plan[p] ?? 0));
      const act = (c.act ?? ([[0, c.pace ?? 'walk']] as Act[])).map(([t, p, turn]): Beat => [t, pace(p), turn]),
        v0 = act[0][1],
        way = c.heading ?? 0;
      const x = c.x - Math.sin(way) * v0 * warm * (c.back ?? 0.92),
        z = c.z - Math.cos(way) * v0 * warm * (c.back ?? 0.92),
        a = film.put(g, { x, z, heading: way }) as Actor;
      a.act = act;
      a.way = way;
      a.line = c;
      this.cast.push(a);
      a.onStep = (a, e) => {
        if (this.eye) this.heard.push({ t: this.t, ...heard(a, e, film.camera, film.camera.position) });
      };
      for (let t = 0; t < warm; t += STEP) this.drive(a, -warm + t, STEP);
    }
    film.focusOn(this.cast[shot.star ?? 0]);
    this.up = this.low = undefined;
    this.move(0);
    this.eye = true;
    return { secs: shot.secs, cast: this.cast.map((a) => a.plan.name) };
  }
  drive(a: Actor, t: number, dt: number): void {
    const w = a.walker,
      { act } = a;
    let k = 0;
    while (k < act.length - 1 && t >= act[k + 1][0]) k++;
    const [, speed, turn] = act[k];
    w.want.speed = speed;
    if (turn === undefined) {
      const c = a.line,
        s = (w.x - c.x) * Math.sin(a.way) + (w.z - c.z) * Math.cos(a.way) + Math.max(3 * a.plan.height, w.v * 1.4);
      w.want.turn = speed
        ? clear(w, this.film.ground, towards(w, c.x + Math.sin(a.way) * s, c.z + Math.cos(a.way) * s))
        : 0;
    } else w.want.turn = turn;
    a.update(dt, this.film.world);
  }
  move(dt: number): void {
    const { film, shot, cast } = this,
      a = cast[shot.star ?? 0],
      c = shot.camera,
      k = smooth(0, 1, clamp(this.t / shot.secs, 0, 1)),
      lin = clamp(this.t / shot.secs, 0, 1),
      of = (v: Range) => (Array.isArray(v) ? lerp(v[0], v[1], c.even ? lin : k) : v);
    const s = a.size,
      w = a.walker,
      H = a.plan.height,
      L = a.plan.head.length,
      g = film.ground,
      goal = (this.goal ??= new Vector3());
    if (c.on === 'head') goal.copy(w.head.base).addScaledVector(w.head.dir, L * 0.42);
    else if (c.on === 'feet') {
      goal.copy(a.focus);
      goal.y = g.height(goal.x, goal.z) + H * 0.3;
    } else goal.copy(a.focus);
    if (c.lift) goal.y += of(c.lift) * s;
    if (c.lead) {
      goal.x += Math.sin(w.yaw) * s * of(c.lead);
      goal.z += Math.cos(w.yaw) * s * of(c.lead);
    }
    if (!dt) {
      this.look = goal.clone();
      this.vel = new Vector3(Math.sin(w.yaw) * w.v, 0, Math.cos(w.yaw) * w.v);
    } else {
      const q = (c.hold ?? (c.on === 'head' ? 6 : 3)) / Math.max(0.7, Math.sqrt(H));
      this.look.addScaledVector(this.vel, dt);
      const r = (this.miss ??= new Vector3());
      r.subVectors(goal, this.look);
      this.look.addScaledVector(r, 1 - Math.exp(-2 * q * dt));
      this.vel.addScaledVector(r, q * q * dt);
    }
    const at = this.at.copy(this.look),
      unit = c.on === 'head' ? L : s,
      fov = of(c.fov ?? 28),
      far = of(c.far) * unit;
    let eye: Vec;
    if (c.stand) {
      const p = c.stand;
      eye = [p.x, g.height(p.x, p.z) + of(p.y ?? 0.5), p.z];
    } else {
      const yaw = (c.world ? 0 : a.way) + of(c.side),
        y = of(c.up ?? 0.2) * unit;
      eye = [at.x + Math.sin(yaw) * far, at.y + y, at.z + Math.cos(yaw) * far];
      const floor = g.height(eye[0], eye[2]) + Math.max(0.08, 0.05 * s);
      if (eye[1] < floor) eye[1] = floor;
      const seen = () => {
        let need = 0;
        for (let i = 1; i < 14; i++) {
          const q = i / 16,
            x = lerp(eye[0], at.x, q),
            z = lerp(eye[2], at.z, q),
            y = lerp(eye[1], (w.girdles[0].base + at.y) / 2, q);
          need = Math.max(need, (g.height(x, z) + s * 0.04 - y) / (1 - q));
        }
        return need;
      };
      const lift = Math.min(seen(), far * 0.8);
      this.up = dt ? Math.max(this.up! + (lift - this.up!) * (1 - Math.exp(-dt * 2)), lift * 0.75) : lift;
      eye[1] += Math.max(0, this.up);
      this.low = lerp(this.low ?? eye[1], eye[1], dt ? 1 - Math.exp(-dt * 4) : 1);
      eye[1] = Math.max(this.low, floor);
    }
    const t = this.t,
      sway = (c.sway ?? 0.0022) * Math.hypot(eye[0] - at.x, eye[1] - at.y, eye[2] - at.z);
    film.look(
      eye,
      [
        at.x + sway * (Math.sin(t * 1.7) + 0.5 * Math.sin(t * 3.1 + 1)),
        at.y + sway * (Math.sin(t * 1.3 + 2) + 0.5 * Math.sin(t * 2.7)),
        at.z + sway * Math.sin(t * 1.1 + 4),
      ],
      fov,
    );
  }
  advance(dt: number): void {
    const n = Math.max(1, Math.round(dt / STEP));
    for (let i = 0; i < n; i++) {
      for (const a of this.cast) this.drive(a, this.t, dt / n);
      this.t += dt / n;
      this.move(dt / n);
    }
  }
}
