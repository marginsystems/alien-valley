import * as T from 'three';
import { onPaper } from './plate.ts';
import { far, PATCHES, SUITS, TRIMS, VISORS } from './profile.ts';
import { patches } from '../people/patches.ts';
import type { Together } from '../net/together.ts';
import type { Explorer as Figure, Look, People } from '../people/types.ts';
import type { Point, Point3, World } from '../world/types.ts';
import type { Game } from './game.ts';
import type { Profile } from './profile.ts';
import type { Hud } from './ui.ts';
const $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E>(s)!,
  W = 360,
  H = 520,
  CLOTH = [42, 38, 34],
  LIGHT = [216, 205, 184];
const NAMES = {
  suits: ['Sand', 'Clay', 'Ochre', 'Rust', 'Moss', 'Slate', 'Brick', 'Coal'],
  trims: ['Burnt orange', 'Brass', 'Dark red', 'Pine', 'Steel blue', 'Cream', 'Umber', 'Black'],
  visors: ['Gold', 'Copper', 'Silver', 'Smoke'],
  patches: ['Hills', 'Grazer', 'Compass', 'Spiral', 'Dunes', 'Leaf', 'Footprint', 'Two moons'],
};
type RowName = keyof typeof NAMES;
export interface ExplorerParts {
  profile: Profile;
  hud: Hud;
  people: People | null | undefined;
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  world: World;
  net: Together;
  kept: Record<string, number>;
  game: () => Game;
  valleys: () => number;
  open: (on: boolean) => void;
  changed: (look: Look) => void;
}
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

export class Explorer implements ExplorerParts {
  declare profile: Profile;
  declare hud: Hud;
  declare people: People | null | undefined;
  declare renderer: T.WebGLRenderer;
  declare scene: T.Scene;
  declare camera: T.PerspectiveCamera;
  declare world: World;
  declare net: Together;
  declare kept: Record<string, number>;
  declare game: () => Game;
  declare valleys: () => number;
  declare open: (on: boolean) => void;
  declare changed: (look: Look) => void;
  declare on: boolean;
  declare one: Figure | null;
  declare turn: number;
  declare canvas: CanvasRenderingContext2D;
  declare spot: Point | null;
  declare rows: HTMLButtonElement[][];
  declare back?: HTMLElement;
  declare last?: Game;
  declare storms: number;
  declare line?: string;
  declare hudUp?: boolean;
  declare view?: T.PerspectiveCamera;
  constructor(o: ExplorerParts) {
    Object.assign(this, o);
    this.on = false;
    this.one = null;
    this.turn = 0.5;
    this.canvas = $<HTMLCanvasElement>('#figure').getContext('2d')!;
    this.spot = null;
    const { look } = this.profile;
    this.rows = [
      this.row('suits', 'suit', SUITS),
      this.row('trims', 'trim', TRIMS),
      this.row('visors', 'visor', VISORS),
      this.row(
        'patches',
        'patch',
        Array.from({ length: PATCHES }, (_, i) => i),
      ),
    ];
    this.emblems(look.trim);
    $('#me').onclick = $('#me2').onclick = (e) => this.show(true, e.currentTarget as HTMLElement);
    $('#closeSelf').onclick = () => this.show(false);
    $('#self').addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.show(false);
      }
    });
    $('#signin').onclick = () => {
      this.profile.save();
      parent.postMessage({ owa: 'account', action: 'signin' }, '*');
    };
  }
  row<K extends keyof Look>(id: RowName, key: K, list: Look[K][]): HTMLButtonElement[] {
    const box = $('#' + id),
      { profile } = this;
    box.setAttribute('role', 'radiogroup');
    const all = list.map((v, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-label', NAMES[id][i]);
        if (typeof v === 'string') b.style.setProperty('--c', v);
        else b.append(Object.assign(document.createElement('canvas'), { width: 76, height: 76 }));
        b.onclick = () => pick(i);
        box.append(b);
        return b;
      }),
      mark = () =>
        all.forEach((b, i) => {
          const on = list[i] === profile.look[key];
          b.setAttribute('aria-checked', on as boolean | string as string);
          b.tabIndex = on ? 0 : -1;
        });
    const pick = (i: number) => {
      profile.look = { ...profile.look, [key]: list[i] };
      mark();
      all[i].focus();
      if (key === 'trim') this.emblems(list[i] as string);
      profile.save();
      this.one?.set({ look: profile.look });
      this.changed(profile.look);
    };
    box.addEventListener('keydown', (e) => {
      const d = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number | undefined>)[
        e.code
      ];
      if (!d) return;
      e.preventDefault();
      pick((list.indexOf(profile.look[key]) + d + list.length) % list.length);
    });
    mark();
    return all;
  }
  emblems(trim: string): void {
    const sheet = patches().image,
      s = sheet.width / 4,
      t = rgb(trim);
    this.rows[3].forEach((b, i) => {
      const c = b.firstChild as HTMLCanvasElement,
        g = c.getContext('2d', { willReadFrequently: true })!;
      g.clearRect(0, 0, 76, 76);
      g.drawImage(sheet, s * (i % 4), s * (i >> 2), s, s, 0, 0, 76, 76);
      const p = g.getImageData(0, 0, 76, 76),
        d = p.data;
      for (let k = 0; k < d.length; k += 4) {
        const [r, q, z] = [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255];
        for (let n = 0; n < 3; n++) d[k + n] = CLOTH[n] * (1 - Math.min(1, r + q)) + LIGHT[n] * r + t[n] * q;
        d[k + 3] = Math.max(r, q, z) * 255;
      }
      g.putImageData(p, 0, 0);
    });
  }
  who(arcade: boolean): void {
    const { name, guest } = this.profile,
      known = arcade && !!name;
    $('#whoName').textContent = name || 'Explorer';
    $('#whoLine').textContent = !known
      ? 'Kept on this device.'
      : guest
        ? 'You play as a guest. Sign in to keep your explorer and your guide on every device.'
        : 'Saved to your Open Web Arcade account.';
    $('#signin').style.display = known && guest ? '' : 'none';
  }
  tell(): void {
    const p = this.profile,
      kinds = Object.values(this.kept).reduce((a, b) => a + b, 0),
      valleys = this.valleys();
    $('#log').replaceChildren(
      ...[
        ['Kinds in the guide', kinds],
        ['Valleys', valleys],
        ['See-through kinds', p.veiled.length],
        ['Storms', p.storms],
        ['Walked', far(p.walked)],
        ['Driven', far(p.driven)],
      ].map(([t, v]) => {
        const d = document.createElement('div');
        d.innerHTML = `<dt>${t}</dt><dd>${v}</dd>`;
        return d;
      }),
    );
  }
  show(on: boolean, from?: HTMLElement): void {
    if (this.on === on) return;
    this.on = on;
    const { hud } = this,
      g = this.game();
    g.dressing = on;
    hud.self.set(on);
    if (on) {
      this.back = from;
      this.open(true);
      this.tell();
      hud.pause.set(false);
      setTimeout(() => $('#closeSelf').focus({ preventScroll: true }), 60);
    } else {
      this.profile.save();
      if (g.resting) hud.pause.set(true);
      setTimeout(() => this.back?.focus({ preventScroll: true }), 60);
    }
  }
  update(dt: number): void {
    const g = this.game(),
      p = this.profile,
      n = this.net.others.length;
    if (this.last !== g) {
      this.last = g;
      this.storms = g.storms;
    }
    if (g.storms > this.storms) {
      if (g.state !== 'title') p.storms += g.storms - this.storms;
      this.storms = g.storms;
    }
    const line = n ? `${n === 1 ? 'One other explorer is' : `${n} other explorers are`} in this valley now.` : '';
    if (this.line !== line) {
      this.line = line;
      $('#here').textContent = line;
    }
    if (this.on || this.hudUp) this.paint(dt);
    this.hudUp = this.hud.self.a > 0.01;
  }
  pose(dt = 1 / 60): Point3 | null {
    if (!this.people) return null;
    const { world } = this,
      g = this.game();
    this.spot ??= { x: g.home.x + Math.sin(g.home.heading) * 9, z: g.home.z + Math.cos(g.home.heading) * 9 };
    const { x, z } = this.spot,
      y = world.ground.height(x, z);
    this.turn += dt * 0.35;
    this.one ??= this.people.add({ name: '', look: this.profile.look, close: true });
    this.one.update(dt, {
      x,
      y,
      z,
      yaw: this.turn,
      pitch: 0,
      vx: 0,
      vz: 0,
      crouch: 0,
      air: false,
      scan: false,
      seat: null,
    });
    return { x, y, z };
  }
  paint(dt?: number): void {
    const at = this.pose(dt);
    if (!at) return;
    const { world, scene, renderer } = this,
      { x, y, z } = at,
      sun = world.sun.direction,
      a = Math.atan2(sun.x, sun.z) + 0.55,
      view = (this.view ??= new T.PerspectiveCamera(20, W / H, 0.1, 60));
    view.position.set(x + Math.sin(a) * 6.4, y + 1.35, z + Math.cos(a) * 6.4);
    view.lookAt(x, y + 0.98, z);
    view.updateMatrixWorld();
    this.one!.group.visible = true;
    const q = new T.Vector3(x, y, z).project(view);
    const page = onPaper({
      renderer,
      scene,
      only: this.one!.group,
      camera: view,
      draw: (c) => renderer.render(scene, c),
      W,
      H,
      foot: 0.5 - q.y / 2,
      wide: 0.42,
    });
    this.one!.group.visible = false;
    this.canvas.drawImage(page, 0, 0);
  }
}
