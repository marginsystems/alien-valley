import { clamp } from '../animal/random.ts';
import { mph } from './valley.ts';
import { clearPod } from './tremor.ts';
import type { Ride } from '../ride/types.ts';
import type { ToolRoom } from '../tool/types.ts';
import type { Finds } from './finds.ts';
import type { Kind } from './types.ts';
const $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E>(s)!;

export interface Aim {
  name: string;
  line: string;
  share: number;
  close: boolean;
  quiet?: boolean;
  key?: string;
}
export interface Tag {
  id: string;
  name: string;
  line: string;
  x: number;
  y: number;
  on: boolean;
  arrow?: boolean;
  avoidPod?: boolean;
  faint?: number;
}
interface TagShown {
  el: HTMLElement;
  s: HTMLElement;
  b: HTMLElement;
  a: number;
  line: string;
  seen?: boolean;
  on?: boolean;
  faint?: number;
  x?: number;
  y?: number;
  opacity?: string;
  transform?: string;
}
export interface Page {
  page: HTMLCanvasElement | null;
  at?: number;
}
export interface ShowOptions {
  y?: number;
  x?: number;
  k?: number;
  on?: boolean;
}
interface PadRoom extends ToolRoom {
  w: number;
  h: number;
}

function leaf(page: HTMLCanvasElement | null, thing: HTMLCanvasElement | null | undefined) {
  const c = document.createElement('canvas'),
    { width: W, height: H } = (page ?? thing)!,
    g = c.getContext('2d', { willReadFrequently: true })!;
  c.width = W;
  c.height = H;
  g.drawImage((page ?? thing)!, 0, 0);
  if (!page || !thing) return c;
  const w = Math.round(W * 0.26),
    h = Math.round(H * 0.26),
    t = document.createElement('canvas');
  t.width = w;
  t.height = h;
  const q = t.getContext('2d', { willReadFrequently: true })!;
  q.imageSmoothingQuality = 'high';
  q.drawImage(thing, W * 0.06, H * 0.05, W * 0.88, H * 0.88, 0, 0, w, h);
  const cut = q.getImageData(0, 0, w, h),
    d = cut.data,
    [r0, g0, b0] = d,
    solid: number[] = [];
  for (let k = 0; k < d.length; k += 4) {
    const off = Math.abs(d[k] - r0) + Math.abs(d[k + 1] - g0) + Math.abs(d[k + 2] - b0);
    d[k + 3] = Math.min(255, off * 9);
    if (off > 40) solid.push(k);
  }
  q.putImageData(cut, 0, 0);
  let best: { n: number; x: number; y: number } | null = null;
  for (const y of [0.03, 0.1])
    for (const x of [0.02, 0.1, 0.37, 0.64, 0.72]) {
      const under = g.getImageData(Math.round(W * x), Math.round(H * y), w, h).data;
      let n = (y > 0.05 ? 6 : 0) + (x > 0.3 && x < 0.5 ? 12 : 0);
      for (const k of solid) if (Math.abs(under[k] - r0) + Math.abs(under[k + 2] - b0) > 24) n++;
      if (!best || n < best.n) best = { n, x: Math.round(W * x), y: Math.round(H * y) };
    }
  g.drawImage(t, best!.x, best!.y);
  return c;
}

export class Show {
  declare el: HTMLElement;
  declare y: number;
  declare dx: number;
  declare k: number;
  declare on: boolean;
  declare v: number;
  declare a: number;
  declare last: number;
  declare html?: string;
  declare wait: number;
  constructor(el: HTMLElement, { y = 10, x = 0, k = 150, on = false }: ShowOptions = {}) {
    this.el = el;
    this.y = y;
    this.dx = x;
    this.k = k;
    this.on = on;
    this.v = 0;
    this.a = on ? 1 : 0;
    this.last = -1;
    this.set(on);
    this.paint();
  }
  set(on: unknown): this {
    this.on = !!on;
    const p = on ? '' : 'none';
    if (this.el.style.pointerEvents !== p) this.el.style.pointerEvents = p;
    return this;
  }
  update(dt: number): void {
    const n = Math.max(1, Math.ceil(dt * 120)),
      h = dt / n,
      c = 1.75 * Math.sqrt(this.k);
    for (let i = 0; i < n; i++) {
      this.v += (this.k * ((this.on ? 1 : 0) - this.a) - c * this.v) * h;
      this.a += this.v * h;
    }
    if (!this.on && this.a < 0.002 && Math.abs(this.v) < 0.02) this.a = this.v = 0;
    this.paint();
  }
  paint(): void {
    if (Math.abs(this.a - this.last) < 5e-4 && this.a !== 0) return;
    if (this.a === this.last) return;
    this.last = this.a;
    const s = this.el.style;
    s.opacity = clamp(this.a, 0, 1).toFixed(3);
    s.transform = `translate(${((1 - this.a) * this.dx).toFixed(2)}px, ${((1 - this.a) * this.y).toFixed(2)}px)`;
    s.visibility = this.a > 0.002 ? 'visible' : 'hidden';
  }
}
export class Words {
  declare el: HTMLElement;
  declare options?: ShowOptions;
  declare key: string;
  declare list: Show[];
  constructor(el: HTMLElement, options?: ShowOptions) {
    this.el = el;
    this.options = options;
    this.key = '';
    this.list = [];
  }
  say(html: string, key = html): void {
    if (key === this.key) {
      const top = this.list.at(-1);
      if (top && html && top.html !== html) {
        top.html = html;
        top.el.innerHTML = html;
      }
      return;
    }
    this.key = key;
    for (const s of this.list) s.set(false);
    if (!html) return;
    const d = document.createElement('div');
    d.innerHTML = html;
    this.el.append(d);
    const s = new Show(d, this.options);
    s.html = html;
    s.wait = this.list.length ? 0.13 : 0;
    s.set(true);
    this.list.push(s);
  }
  update(dt: number): void {
    for (const s of this.list)
      if (s.wait > 0) s.wait -= dt;
      else s.update(dt);
    const gone = this.list.filter((s) => !s.on && s.a === 0);
    for (const s of gone) s.el.remove();
    if (gone.length) this.list = this.list.filter((s) => s.on || s.a !== 0);
  }
}

const key = (k: string) => `<kbd>${k}</kbd>`;
export class Hud {
  declare touch: boolean;
  declare root: HTMLElement;
  declare all: Show;
  declare tag: Words;
  declare hint: Words;
  declare news: Words;
  declare count: Words;
  declare dot: HTMLElement;
  declare ring: number;
  declare vRing: number;
  declare line: Show;
  declare bar: SVGCircleElement;
  declare percent: HTMLElement;
  declare pod: Show;
  declare podText: HTMLElement;
  podPin: { x: number; y: number } | null = null;
  declare podArrow: HTMLElement;
  declare found: Show;
  declare guide: Show;
  declare title: Show;
  declare end: Show;
  declare pause: Show;
  declare pads: Show;
  declare self: Show;
  declare tags: Map<string, TagShown>;
  declare nameBox: HTMLElement;
  declare dark: HTMLElement;
  declare black: HTMLElement;
  declare driveEl: HTMLElement;
  declare padDoorEl: HTMLElement;
  declare padViewEl: HTMLElement;
  declare padLowEl: HTMLElement;
  declare padLampEl: HTMLElement;
  declare roadSpeedEl: HTMLElement;
  declare rangeEl: HTMLElement;
  declare cameraModeEl: HTMLElement;
  declare shows: Show[];
  declare words: Words[];
  declare cell: { el: HTMLElement; state: string }[];
  declare foundFor: number;
  declare newsFor: number;
  declare aboard?: string;
  declare room?: PadRoom | null;
  declare wantRing?: number;
  declare lastCompact?: boolean;
  declare lastLamps?: boolean;
  declare lastDash?: string;
  declare lastMarkerLeft?: string;
  declare lastMarkerTop?: string;
  declare lastMarkerArrow?: string;
  declare lastDotSize?: string;
  declare lastDotBg?: string;
  declare lastDotBorder?: string;
  declare lastDark?: string;
  declare lastBlack?: string;
  constructor(touch: boolean) {
    this.touch = touch;
    this.root = $('#hud');
    this.all = new Show(this.root, { y: 0 });
    this.tag = new Words($('#tag'), { y: 6 });
    this.hint = new Words($('#hint'), { y: 10 });
    this.news = new Words($('#news'), { y: -10 });
    this.count = new Words($('#count'), { y: 8 });
    this.dot = $('#dot');
    this.ring = 0;
    this.vRing = 0;
    this.line = new Show($('#line'), { y: 0 });
    this.bar = $<SVGCircleElement>('#line circle:last-child');
    this.percent = $('#line span');
    this.pod = new Show($('#pod'), { y: 0 });
    this.podText = $('#pod span');
    this.podArrow = $('#pod i');
    this.found = new Show($('#found'), { y: 0, x: 40, k: 110 });
    this.guide = new Show($('#guide'), { y: 18 });
    this.title = new Show($('#title'), { y: 16 });
    this.end = new Show($('#end'), { y: 18 });
    this.pause = new Show($('#pause'), { y: 10 });
    this.pads = new Show($('#pads'), { y: 12 });
    this.self = new Show($('#self'), { y: 18 });
    this.tags = new Map();
    this.nameBox = $('#names');
    this.dark = $('#dark');
    this.black = $('#black');
    this.driveEl = $('#drive');
    this.padDoorEl = $('#padDoor');
    this.padViewEl = $('#padView');
    this.padLowEl = $('#padLow');
    this.padLampEl = $('#padLamp');
    this.roadSpeedEl = $('#roadSpeed');
    this.rangeEl = $('#range');
    this.cameraModeEl = $('#cameraMode');
    this.shows = [
      this.all,
      this.line,
      this.pod,
      this.found,
      this.guide,
      this.title,
      this.end,
      this.pause,
      this.pads,
      this.self,
    ];
    this.words = [this.tag, this.hint, this.news, this.count];
    this.cell = [];
    this.foundFor = 0;
    this.newsFor = 0;
  }
  key(name: string, touch?: string): string {
    return this.touch ? `<b>${touch}</b>` : key(name);
  }
  crawler(
    ride: Pick<Ride, 'speed'> | null,
    seat: number | undefined,
    chase: boolean,
    gear: number | undefined,
    lamps: boolean,
    expanded: boolean,
  ): void {
    const state = !ride ? '' : seat ? 'passenger' : 'driver';
    if (state !== this.aboard) {
      this.aboard = state;
      this.driveEl.hidden = !ride;
      this.driveEl.classList.toggle('riding', seat! > 0);
      this.pads.el.classList.toggle('driving', state === 'driver');
      this.padDoorEl.textContent = ride ? 'Exit' : 'Use';
      if (!ride) this.padViewEl.textContent = 'View';
      this.padLowEl.textContent = ride ? 'Brake' : 'Crouch';
      this.padLowEl.hidden = seat! > 0;
      this.room = null;
    }
    if (!ride) return;
    const compact = !expanded;
    if (compact !== this.lastCompact) {
      this.lastCompact = compact;
      this.driveEl.classList.toggle('compact', compact);
    }
    const write = (el: HTMLElement, value: string) => {
      if (el.textContent !== value) el.textContent = value;
    };
    write(this.roadSpeedEl, mph(ride.speed));
    write(this.rangeEl, seat ? 'Passenger' : ride.speed < -0.18 ? 'Reverse' : gear ? 'Gear ' + gear : 'Auto');
    write(this.cameraModeEl, chase ? 'Cabin' : 'Chase');
    if (this.touch) {
      write(this.padViewEl, chase ? 'Cabin' : 'Chase');
      const on = !!lamps;
      if (on !== this.lastLamps) {
        this.lastLamps = on;
        this.padLampEl.setAttribute('aria-pressed', String(on));
      }
    }
  }
  padRoom(): PadRoom | undefined {
    if (!this.touch) return;
    const w = innerWidth,
      h = innerHeight,
      pad = this.pads.el;
    if (this.room?.w !== w || this.room.h !== h) {
      const below = pad.offsetLeft < w / 2;
      this.room = {
        w,
        h,
        right: below ? 1 : (2 * pad.offsetLeft) / w - 1,
        bottom: below ? (2 * pad.offsetTop) / h - 1 : 1,
      };
    }
    return this.room;
  }
  aim(aim: Aim | null): void {
    const words = aim && !aim.quiet;
    this.tag.say(words ? `<b>${aim.name}</b><p>${aim.line}</p>` : '', words ? aim.key : '');
    this.wantRing = aim ? (aim.close ? 1 : 0.55) : 0;
    const share = aim?.share ?? 0;
    this.line.set(share > 0);
    if (share > 0) {
      const dash = (100 - share * 100).toFixed(2);
      if (dash !== this.lastDash) this.bar.style.strokeDashoffset = this.lastDash = dash;
    }
    const count = share > 0 && aim!.quiet ? Math.floor(share * 100) + '%' : '';
    if (this.percent.textContent !== count) this.percent.textContent = count;
  }
  tell(html: string, secs = 5): void {
    this.news.say(html);
    this.newsFor = secs;
  }
  marker(show: false): void;
  marker(show: boolean, x: number, y: number, text: string, angle: number): void;
  marker(show: boolean, x?: number, y?: number, text?: string, angle?: number): void {
    this.pod.set(show);
    this.podPin = show ? { x: x!, y: y! } : null;
    if (!show) return;
    const s = this.pod.el.style;
    const left = `clamp(100px, ${(x! * 100).toFixed(2)}%, calc(100% - 100px))`;
    if (left !== this.lastMarkerLeft) s.left = this.lastMarkerLeft = left;
    const top = (y! * 100).toFixed(2) + '%';
    if (top !== this.lastMarkerTop) s.top = this.lastMarkerTop = top;
    if (this.podText.textContent !== text) this.podText.textContent = text!;
    const arrow = `rotate(${angle!.toFixed(3)}rad)`;
    if (arrow !== this.lastMarkerArrow) this.podArrow.style.transform = this.lastMarkerArrow = arrow;
  }
  card(kind: Pick<Kind, 'name' | 'mood'>, page: HTMLElement, facts: string): void {
    const f = $('#found');
    f.replaceChildren(
      page,
      Object.assign(document.createElement('div'), {
        innerHTML: `<h2>${kind.name}</h2><p>${facts}</p><p class="mood">${kind.mood}</p>`,
      }),
    );
    this.found.a = 0;
    this.found.v = 0;
    this.found.last = -1;
    this.foundFor = 8;
  }
  book(species: Kind[], found: Map<Kind, Page>, stored: Set<Kind>, words: (kind: Kind) => string, finds: Finds): void {
    const box = $('#pages');
    if (!this.cell.length)
      for (const _s of species) {
        const c = document.createElement('article');
        c.append(document.createElement('figure'), document.createElement('div'));
        box.append(c);
        this.cell.push({ el: c, state: '' });
      }
    species.forEach((s, i) => {
      const c = this.cell[i],
        state = found.has(s) ? (stored.has(s) ? 'stored' : 'carried') : 'missing',
        thing = finds?.of(s),
        own = finds?.has(s),
        all = state + (own ? '+' : '');
      if (c.state === all) return;
      c.state = all;
      const line =
        own && state === 'missing'
          ? `<p class="mood">${thing!.name} found, so the scanner reads it twice as fast.</p>`
          : '';
      c.el.className = state;
      const [fig, text] = c.el.children;
      if (state === 'missing') {
        fig.replaceChildren(...(own && thing!.page ? [leaf(null, thing!.page)] : []));
        text.innerHTML = `<h3>Not met yet</h3><p>${['Feeds near the pod', 'Comes after the first storm', 'Only seen when a storm drives it here'][s.wave]}</p>${line}`;
      } else {
        const page = found.get(s)!.page;
        if (page) fig.replaceChildren(leaf(page, own ? thing!.page : null));
        text.innerHTML = `<h3>${s.name}</h3><p>${words(s)}</p><p class="mood">${state === 'stored' ? s.mood : 'Bring it to the pod to keep it.'}</p>${line}`;
      }
    });
    $('#pagesof').textContent =
      `${found.size} of ${species.length} kinds, ${stored.size} stored in the pod${finds?.carried + finds?.kept ? `, ${finds.carried + finds.kept} thing${finds.carried + finds.kept > 1 ? 's' : ''} from the sand` : ''}`;
  }
  names(list: Tag[], dt: number): void {
    for (const n of list) {
      if (n.avoidPod) clearPod(n, this.podPin, innerWidth, innerHeight);
      let t = this.tags.get(n.id);
      if (!t) {
        const el = document.createElement('div'),
          b = document.createElement('span'),
          s = document.createElement('small'),
          i = document.createElement('i');
        b.textContent = n.name;
        el.append(b, s);
        if (n.arrow) el.append(i);
        this.nameBox.append(el);
        t = { el, s, b, a: 0, line: '' };
        this.tags.set(n.id, t);
      }
      t.seen = true;
      t.on = n.on;
      t.faint = n.faint ?? 1;
      if (n.on) {
        t.x = n.x;
        t.y = n.y;
      }
      if (t.line !== n.line) t.s.textContent = t.line = n.line;
      if (t.b.textContent !== n.name) t.b.textContent = n.name;
    }
    for (const [id, t] of this.tags) {
      const goal = t.seen && t.on ? t.faint! : 0;
      t.a += (goal - t.a) * (1 - Math.exp(-dt * 7));
      if (!t.seen && t.a < 0.01) {
        t.el.remove();
        this.tags.delete(id);
        continue;
      }
      t.seen = false;
      const s = t.el.style;
      const opacity = t.a < 0.01 ? '0' : t.a.toFixed(2);
      if (opacity !== t.opacity) s.opacity = t.opacity = opacity;
      if (t.x !== undefined) {
        const transform = `translate(${(t.x * innerWidth).toFixed(1)}px, ${(t.y! * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
        if (transform !== t.transform) s.transform = t.transform = transform;
      }
    }
  }
  forget(): void {
    this.cell = [];
    $('#pages').replaceChildren();
  }
  update(dt: number): void {
    if (this.foundFor > 0) {
      this.foundFor -= dt;
      this.found.set(this.foundFor > 0);
    }
    if (this.newsFor > 0) {
      this.newsFor -= dt;
      if (this.newsFor <= 0) this.news.say('');
    }
    this.vRing += (260 * ((this.wantRing ?? 0) - this.ring) - 26 * this.vRing) * dt;
    this.ring += this.vRing * dt;
    const r = 5 + this.ring * 25;
    const dotSize = r.toFixed(1) + 'px';
    if (dotSize !== this.lastDotSize) this.dot.style.width = this.dot.style.height = this.lastDotSize = dotSize;
    const dotBg = `rgba(255, 246, 232, ${(0.85 * clamp(1 - this.ring * 1.6, 0, 1)).toFixed(3)})`;
    if (dotBg !== this.lastDotBg) this.dot.style.backgroundColor = this.lastDotBg = dotBg;
    const dotBorder = `rgba(255, 246, 232, ${clamp(this.ring * 1.2, 0, 0.96).toFixed(3)})`;
    if (dotBorder !== this.lastDotBorder) this.dot.style.borderColor = this.lastDotBorder = dotBorder;
    for (const s of this.shows) s.update(dt);
    for (const w of this.words) w.update(dt);
  }
  shade(faint: number, black: number): void {
    const dark = clamp(faint, 0, 1).toFixed(3);
    if (dark !== this.lastDark) this.dark.style.opacity = this.lastDark = dark;
    const dim = clamp(black, 0, 1).toFixed(3);
    if (dim !== this.lastBlack) this.black.style.opacity = this.lastBlack = dim;
  }
}
