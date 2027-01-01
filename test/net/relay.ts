import type { PageMessage, PublicProfile, RelayMessage, Socket } from '../../src/net/types.ts';

export interface Line extends Omit<
  Socket,
  'readyState' | 'bufferedAmount' | 'send' | 'close' | 'onopen' | 'onmessage' | 'onclose'
> {
  readyState: number;
  bufferedAmount: number;
  name: string;
  world: string;
  id: string;
  profile: PublicProfile;
  state: number[];
  dirty?: boolean;
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  send(text: string): void;
  close(): void;
  cut(): void;
}
interface Gathering {
  members: Set<Line>;
  id: number;
}
type Post = [at: number, deliver: () => void];

export class Relay {
  declare tick: number;
  declare most: number;
  declare stateMax: number;
  declare eventBytes: number;
  declare time: number;
  declare rooms: Map<string, Gathering>;
  declare mail: Post[];
  declare next: number;
  declare bytes: number;
  declare refused: string[];
  declare delay: () => number;
  constructor({ tick = 0.1, most = 12, stateMax = 240, eventBytes = 512 } = {}) {
    Object.assign(this, { tick, most, stateMax, eventBytes });
    this.time = 0;
    this.rooms = new Map();
    this.mail = [];
    this.next = tick;
    this.bytes = 0;
    this.refused = [];
    this.delay = () => 0.03;
  }
  socket(name: string): Line {
    const s = { readyState: 0, bufferedAmount: 0, name } as Line;
    this.post(() => {
      s.readyState = 1;
      s.onopen?.();
    });
    s.send = (text) => {
      this.post(() => this.read(s, JSON.parse(text) as PageMessage, text.length));
    };
    s.close = () => {
      if (s.readyState === 3) return;
      s.readyState = 3;
      this.gone(s);
    };
    s.cut = () => {
      s.readyState = 3;
      this.gone(s);
      s.onclose?.({ code: 1006 });
    };
    return s;
  }
  post(f: () => void): void {
    this.mail.push([this.time + this.delay(), f]);
  }
  tellTo(s: Line, m: RelayMessage): void {
    const text = JSON.stringify(m);
    this.bytes += text.length;
    this.post(() => {
      if (s.readyState === 1) s.onmessage?.({ data: text });
    });
  }
  others(s: Line): Line[] {
    return [...(this.rooms.get(s.world)?.members ?? [])].filter((o) => o !== s);
  }
  read(s: Line, m: PageMessage, size: number): void {
    if (s.readyState !== 1) return;
    if (size > 4096) {
      this.refused.push('frame ' + size);
      return;
    }
    if (m.t === 'hello') {
      let r = this.rooms.get(m.world);
      if (!r) this.rooms.set(m.world, (r = { members: new Set(), id: 1 }));
      s.world = m.world;
      s.id = (r.id++).toString(36);
      s.profile = m.profile;
      s.state = [];
      this.tellTo(s, {
        t: 'welcome',
        id: s.id,
        room: 'alien-valley/' + m.world,
        tickMs: this.tick * 1000,
        players: this.others(s).map((o) => ({ id: o.id, name: o.name, profile: o.profile, state: o.state })),
      });
      r.members.add(s);
      for (const o of this.others(s))
        this.tellTo(o, { t: 'join', player: { id: s.id, name: s.name, profile: s.profile, state: [] } });
    } else if (m.t === 'state') {
      if (!Array.isArray(m.s) || m.s.length > this.stateMax || !m.s.every(Number.isFinite)) {
        this.refused.push('state ' + m.s?.length);
        return;
      }
      if (JSON.stringify(s.state) === JSON.stringify(m.s)) return;
      s.state = m.s;
      s.dirty = true;
    } else if (m.t === 'event') {
      if (JSON.stringify(m.e).length > this.eventBytes) {
        this.refused.push('event');
        return;
      }
      for (const o of this.others(s)) this.tellTo(o, { t: 'event', from: s.id, e: m.e });
    } else if (m.t === 'profile') {
      s.profile = m.profile;
      for (const o of this.others(s)) this.tellTo(o, { t: 'profile', id: s.id, profile: m.profile });
    }
  }
  gone(s: Line): void {
    const r = this.rooms.get(s.world);
    if (!r?.members.delete(s)) return;
    for (const o of r.members) this.tellTo(o, { t: 'leave', id: s.id });
    if (!r.members.size) this.rooms.delete(s.world);
  }
  step(dt: number): void {
    this.time += dt;
    const now = this.mail.filter((m) => m[0] <= this.time);
    this.mail = this.mail.filter((m) => m[0] > this.time);
    for (const m of now) m[1]();
    while (this.time >= this.next) {
      this.next += this.tick;
      for (const r of this.rooms.values()) {
        const players = [...r.members]
          .filter((s) => s.dirty)
          .map((s): [string, ...number[]] => {
            s.dirty = false;
            return [s.id, ...s.state];
          });
        if (players.length)
          for (const s of r.members)
            this.tellTo(s, { t: 'snap', tick: 0, time: Math.round((this.time + 5000) * 1000), players });
      }
    }
  }
}
