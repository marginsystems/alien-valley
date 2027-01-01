import { Track } from './track.ts';
import { pack, open, fitsAnimal } from './pack.ts';
import { steer, doing } from './steer.ts';
import type { Mind } from '../game/herd.ts';
import type { Game } from '../game/game.ts';
import type { Animal, Call, Passer, You } from '../game/types.ts';
import type { People } from '../people/types.ts';
import type { Room } from './room.ts';
import type { AnimalState, GameEvent, Keep, Mark, Other, PublicProfile, Sky } from './types.ts';

export const EVERY = 0.1,
  GONE = 2.6,
  UNSAID = 24,
  SILENT = 1.6,
  MANY = 60;
const CALLS: Call[] = ['talk', 'alarm', 'warn'],
  _wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export interface Follower {
  goal: AnimalState;
  at: number;
  said: number;
  mind: Animal | null;
  asked?: boolean;
  first?: number;
  lost?: boolean;
}
export type Hidden = (x: number, z: number, size: number) => boolean;

export class Together {
  declare room: Room;
  declare people: Pick<People, 'add'> | null | undefined;
  declare now: () => number;
  declare leads: boolean;
  declare flock: Map<number, Follower>;
  declare sent: number;
  declare beat: number;
  declare turn: number;
  declare lone: number;
  declare away: boolean;
  declare game: Game | null;
  declare marks: Mark[];
  declare rest: number[][];
  declare lately?: number;
  declare keeper?: Other | null;
  declare both?: number;
  declare sky?: Sky | null;
  declare skyAt: number;
  declare said: number;
  declare lentAt?: number;
  declare gave?: boolean;
  declare valley?: number | null;
  declare onCome?: (o: Other) => void;
  declare onGo?: (o: Other) => void;
  constructor(
    room: Room,
    { people = null, now = room.now }: { people?: Pick<People, 'add'> | null; now?: () => number } = {},
  ) {
    this.room = room;
    this.people = people;
    this.now = now;
    this.leads = true;
    this.flock = new Map();
    this.sent = 0;
    this.beat = 0;
    this.turn = 0;
    this.lone = 0;
    this.away = false;
    this.game = null;
    this.marks = [];
    this.rest = [];
    room.on = {
      welcome: () => {
        this.leads = !this.awake.length;
        this.lone = 0;
        this.lately = -9;
      },
      join: (o) => {
        o.track = new Track();
        o.heard = -9;
        o.look = o.profile?.look ?? null;
        this.onCome?.(o);
      },
      leave: (o) => {
        o.gone = true;
        this.undress(o);
        this.onGo?.(o);
      },
      profile: (o) => {
        o.look = o.profile?.look ?? null;
        o.one?.set({ name: o.name, look: o.look });
      },
      state: (o, s, at) => this.hear(o, s, at),
      event: (o, e) => this.event(o, e),
    };
  }
  get others(): Other[] {
    return [...this.room.others.values()];
  }
  get awake(): Other[] {
    return this.others.filter((o) => o.body?.awake);
  }
  get out(): Other[] {
    return this.others.filter((o) => o.body?.out);
  }
  get crowded(): boolean {
    return this.room.live && this.awake.length > 0;
  }
  get order(): number {
    return this.room.id ? parseInt(this.room.id, 36) : 0;
  }

  hear(o: Other, s: number[], at: number | null): void {
    const p = open(s);
    if (!p) return;
    const now = this.now();
    o.heard = now;
    o.body = p.body;
    o.drive = p.drive;
    o.keep = p.keep ?? null;
    if (p.keep) o.kept = now;
    if (at !== null) o.track.take(p.body, at, now);
    if (p.keep && o === this.keeper) this.learn(p.keep, now);
  }
  decide(dt: number): void {
    const { room } = this,
      now = this.now(),
      was = this.leads,
      up = this.awake,
      keepers = up.filter((o) => o.keep && now - o.kept! < SILENT).sort((a, b) => a.order - b.order),
      first = keepers[0] ?? null;
    if (!room.live || !up.length) {
      this.leads = !this.away || !room.live;
      this.keeper = null;
      this.lone = 0;
    } else if (this.away) {
      this.leads = false;
      this.keeper = first;
    } else if (this.leads) {
      this.both = first && first.order < this.order ? (this.both ?? 0) + dt : 0;
      if (this.both > 0.35) {
        this.leads = false;
        this.keeper = first;
        this.both = 0;
      }
    } else if (first) {
      this.lone = 0;
      if (this.keeper !== first) {
        this.keeper = first;
        this.learn(first.keep!, now);
      }
    } else {
      this.lone += dt;
      const rank = (out: boolean | undefined, order: number) => (out ? 0 : 1e6) + order,
        mine = rank(this.game?.state !== 'title', this.order);
      if (this.lone > 0.5 && up.every((o) => rank(o.body!.out, o.order) > mine)) {
        this.leads = true;
        this.keeper = null;
        this.lone = 0;
      }
    }
    if (was !== this.leads) this.leads ? this.takeOver() : this.handOver();
  }

  learn(keep: Keep, now: number): void {
    this.sky = keep.sky;
    this.skyAt = now;
    this.said = (this.said ?? 0) + 1;
    for (const r of keep.parked) this.rest[r.ride] = r.pack;
    for (const a of keep.animals) {
      const e = this.flock.get(a.id);
      if (e && e.goal.kind === a.kind && e.goal.young === a.young) {
        e.goal = a;
        e.at = now;
        e.said = this.said;
      } else {
        if (e) this.lose(e);
        this.flock.set(a.id, { goal: a, at: now, said: this.said, mind: null });
      }
    }
  }
  lose(e: Follower): void {
    e.lost = true;
    if (e.mind && !this.strays.includes(e.mind)) this.strays.push(e.mind);
  }
  strays: Animal[] = [];
  handOver(): void {
    const g = this.game;
    this.flock.clear();
    if (!g) return;
    const now = this.now();
    for (const m of [...g.minds, ...g.passers]) m.lent = true;
    this.lentAt = now;
  }
  takeOver(): void {
    const g = this.game;
    if (!g) return;
    for (const m of [...g.minds, ...g.passers]) {
      m.lent = false;
      m.w.want.gaze = null;
      if (g.minds.includes(m as Mind) && this.strays.includes(m) && this.flock.get(m.id)?.mind !== m)
        g.depart(m as Mind);
      else m.w.free = !!m.departing;
    }
    g.inherit(
      this.sky && this.now() - this.skyAt < 20
        ? { ...this.sky, since: this.sky.since + (this.now() - this.skyAt) }
        : null,
    );
    this.flock.clear();
    this.strays.length = 0;
    this.sky = null;
  }
  follow(dt: number, hidden: Hidden = () => true, atOnce = false): void {
    const g = this.game!,
      now = this.now(),
      live = this.keeper && now - this.keeper.kept! < SILENT,
      have = new Map<number, Animal>();
    for (const m of [...g.minds, ...g.passers]) have.set(m.id, m);
    for (const [id, e] of this.flock) {
      if (live && this.said - e.said > UNSAID) {
        this.flock.delete(id);
        this.lose(e);
        continue;
      }
      const { goal } = e,
        kind = g.valley.kinds[goal.kind];
      if (!kind) continue;
      if (!e.mind) {
        const m = have.get(id);
        if (m && m.kind === kind && !!m.young === goal.young && g.passers.includes(m as Passer) === goal.passer) {
          e.mind = m;
          m.lent = true;
        } else if (!e.asked && g.ready !== undefined) {
          const at = { x: goal.x, z: goal.z, heading: goal.yaw };
          if (atOnce || hidden(goal.x, goal.z, 6) || now - (e.first ??= now) > 4) {
            e.asked = true;
            g.arrive(kind, at, goal, (m) => {
              e.asked = false;
              if (!m) return;
              if (e.lost || this.leads) this.strays.push(m);
              else e.mind = m;
            });
          }
        }
        if (!e.mind) continue;
      }
      const { w, a } = e.mind,
        off = steer(w, goal, now - e.at, g.nearest(w, goal));
      a.said = goal.what;
      if (off > 7 && (atOnce || (off > 14 && hidden(w.x, w.z, a.size * 1.3) && hidden(goal.x, goal.z, a.size * 1.3))))
        w.place(goal.x, goal.z, goal.yaw);
    }
    if (live && now - (this.lentAt ?? 0) > GONE)
      for (const [id, m] of have) if (!this.flock.has(id) && !this.strays.includes(m)) this.strays.push(m);
    for (let i = this.strays.length - 1; i >= 0; i--) {
      const m = this.strays[i];
      if (this.flock.get(m.id)?.mind === m) {
        this.strays.splice(i, 1);
        continue;
      }
      if (atOnce || hidden(m.w.x, m.w.z, m.a.size * 1.3)) {
        g.lose(m);
        this.strays.splice(i, 1);
        continue;
      }
      m.w.want.speed = m.a.plan.walk;
      m.w.want.turn = 0;
      m.w.want.gaze = null;
    }
  }
  get known(): boolean | null | undefined {
    return this.sky && this.flock.size >= this.sky.count;
  }

  update(dt: number): void {
    const g = this.game,
      now = this.now();
    if (!g) return;
    this.decide(dt);
    for (const o of this.others) {
      const b = o.track.at(now);
      o.at = b;
      if (!b || !o.body?.out) {
        this.undress(o);
        continue;
      }
      if (!o.one && this.people) o.one = this.people.add({ name: o.name, look: o.look! });
      const ride = b.seat && g.rides?.[b.seat.ride],
        seat = ride ? ride.seat(b.seat!.place) : null;
      o.one?.update(dt, {
        x: b.x,
        y: b.y,
        z: b.z,
        yaw: b.yaw,
        pitch: b.pitch,
        vx: b.vx,
        vz: b.vz,
        crouch: b.crouch,
        air: b.air!,
        scan: b.scan!,
        seat,
      });
      const y = (o.you ??= {} as You);
      y.x = b.x;
      y.y = b.y + 1.6;
      y.z = b.z;
      y.vx = b.vx;
      y.vz = b.vz;
      y.speed = b.speed;
      y.crouch = b.crouch;
      y.yaw = b.yaw;
      y.heat = b.heat;
      y.hidden = b.shut || (!!b.seat && b.seat.place > 0);
      y.who = o;
      if (ride && b.seat!.place === 0) g.nose(y, ride);
    }
    for (const m of this.marks) m.left -= dt;
    if (this.marks.length) this.marks = this.marks.filter((m) => m.left > 0);
    if (now - this.sent >= (this.room.others.size ? EVERY : 1) - 0.008) {
      this.sent = now;
      this.say();
    }
  }
  undress(o: Other): void {
    o.one?.remove();
    o.one = null;
    o.you = null;
  }
  say(): void {
    const g = this.game;
    if (!this.room.live || !g) return;
    const me = g.pose(),
      drive =
        me.seat?.place === 0 && g.rides?.[me.seat.ride]
          ? { ride: me.seat.ride, pack: g.rides[me.seat.ride].pack() }
          : null;
    me.awake = !this.away;
    let keep: Keep | null = null;
    if (this.leads && !this.away) {
      const all = [...g.minds, ...g.passers].filter((m) => fitsAnimal(m.w)).slice(0, MANY);
      const each = Math.max(5, Math.ceil(all.length * 0.4)),
        list: AnimalState[] = [];
      if (this.turn >= all.length) this.turn = 0;
      for (let i = 0; i < Math.min(each, all.length); i++) {
        const m = all[(this.turn + i) % all.length],
          { w } = m;
        list.push({
          id: m.id,
          kind: m.kind.index,
          young: m.young,
          passer: g.passers.includes(m as Passer),
          x: w.x,
          z: w.z,
          yaw: w.yaw,
          speed: w.v,
          what: m.w.want ? doing(m) : 0,
        });
      }
      this.turn = (this.turn + each) % Math.max(1, all.length);
      const parked: Keep['parked'] = [];
      (g.rides ?? []).forEach((r, i) => {
        if (!g.driver(i) && (Math.abs(r.speed) > 0.05 || (this.beat + i * 5) % 10 === 0))
          parked.push({ ride: i, pack: r.pack() });
      });
      keep = { sky: { ...g.course(), count: all.length, beat: this.beat }, parked, animals: list };
    }
    this.beat++;
    this.room.send(pack(me, drive, keep));
  }
  leaveScreen(away: boolean): void {
    if (this.away === away) return;
    this.away = away;
    if (away) {
      this.say();
      if (this.crowded) {
        this.gave = this.leads;
        this.leads = false;
      }
    } else {
      this.sent = 0;
      const was = this.leads || this.gave;
      this.gave = false;
      if (this.awake.length) {
        this.leads = false;
        if (was) this.handOver();
      }
    }
  }
  get quiet(): boolean {
    return !this.keeper || this.now() - this.keeper.kept! > 1;
  }

  event(o: Other, e: GameEvent): void {
    const g = this.game;
    if (!g) return;
    if (Array.isArray(e.c) && o === this.keeper) this.flock.get(e.c[0])?.mind?.speak?.(CALLS[e.c[1]] ?? 'talk');
    if (e.h === this.room.id && Number.isFinite(e.y)) {
      const m = this.flock.get(e.i!)?.mind;
      g.struck(m ?? { w: { yaw: e.y! }, kind: null });
    }
    if (typeof e.d === 'boolean') g.doorFrom(e.d, o);
    if (Array.isArray(e.r)) g.drones?.told(e.r, o, g);
    if (Array.isArray(e.p) && e.p.length === 3 && e.p.every((v) => Math.abs(v) < 40000))
      this.marks = [
        ...this.marks.filter((m) => m.o !== o),
        { o, x: e.p[0] / 100, y: e.p[1] / 100, z: e.p[2] / 100, left: 12 },
      ];
  }
  cry(m: Mind, what: Call): void {
    if (this.crowded && this.leads) this.room.tell({ c: [m.id, Math.max(0, CALLS.indexOf(what))] });
  }
  hit(o: Other, m: Mind): void {
    this.room.tell({ h: o.id, y: Math.round(m.w.yaw * 1000) / 1000, i: m.id });
  }
  warden(id: number, found: boolean): void {
    if (this.crowded) this.room.tell({ r: [id, found ? 1 : 0] });
  }
  door(open: boolean): void {
    if (this.crowded) this.room.tell({ d: open });
  }
  mark(x: number, y: number, z: number): void {
    if (this.crowded) this.room.tell({ p: [x, y, z].map((v) => Math.round(v * 100)) });
  }

  join(number: number, profile: PublicProfile): Promise<void> {
    this.game = null;
    this.valley = number;
    this.flock.clear();
    this.strays.length = 0;
    this.sky = null;
    this.rest = [];
    this.leads = true;
    this.keeper = null;
    return this.room.join('valley-' + number, profile);
  }
  enter(game: Game, profile: PublicProfile): Promise<void> | null {
    const joined =
      this.valley === game.valley.number && this.room.wanted ? null : this.join(game.valley.number, profile);
    this.game = game;
    game.net = this;
    this.lentAt = -99;
    return joined;
  }
  leave(): void {
    for (const o of this.others) this.undress(o);
    this.room.leave();
    this.game = null;
    this.valley = null;
  }
}
