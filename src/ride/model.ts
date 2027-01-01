import * as T from 'three';
import { once } from '../animal/thrift.ts';
import { cabin, film, ladders, needle, slider, wheel } from './cabin.ts';
import { UNITS, type Triple } from './plan.ts';

export const KIND = {
  paint: 0,
  machine: 1,
  metal: 2,
  rod: 3,
  tyre: 4,
  spring: 5,
  lens: 6,
  lamp: 7,
  roof: 8,
  tail: 9,
  screen: 10,
  solar: 11,
  rubber: 12,
  cleat: 13,
  bolt: 14,
  cloth: 15,
  soot: 16,
  plain: 17,
  inside: 18,
};
export type Behaviour = keyof typeof KIND;
export const LOOKS = {
  HullArmorLight: ['#c6bfae', 0.55, 0, 'paint'],
  HullArmorMid: ['#a19c8e', 0.56, 0, 'paint'],
  HullArmorSlate: ['#646966', 0.55, 0, 'paint'],
  HullTeal: ['#5b6660', 0.55, 0, 'paint'],
  HullSignalRed: ['#96371c', 0.52, 0, 'paint'],
  HullHazardYel: ['#9a7a2c', 0.55, 0, 'paint'],
  HullDarkSteel: ['#2f3235', 0.58, 0.1, 'machine'],
  HullGunmetal: ['#5d6266', 0.46, 0.35, 'machine'],
  HullTitanium: ['#8f908c', 0.42, 0.9, 'metal'],
  HullChrome: ['#b9b9b6', 0.3, 1, 'bolt'],
  HullArmoredGlass: ['#0b0e10', 0.08, 0, 'lens'],
  HullCabinGlow: ['#1c1a17', 0.5, 0, 'screen'],
  HullHeadlight: ['#d9d3c4', 0.3, 0, 'lamp'],
  HullTaillight: ['#5a120c', 0.35, 0, 'tail'],
  Graphite: ['#25282b', 0.6, 0.1, 'machine'],
  Steel: ['#5a6064', 0.48, 0.3, 'machine'],
  Ceramic: ['#a8a28f', 0.58, 0, 'paint'],
  Signal: ['#9a3b1c', 0.54, 0, 'paint'],
  Alloy: ['#8a8c89', 0.45, 0.8, 'metal'],
  Lens: ['#101a1f', 0.1, 0, 'lens'],
  Rubber: ['#1c1d1f', 0.86, 0, 'rubber'],
  Bright: ['#b3b4b1', 0.34, 1, 'bolt'],
  Brass: ['#8b6a3c', 0.42, 0.9, 'metal'],
  Beam: ['#efe6cf', 0.3, 0, 'lamp'],
  Harness: ['#6e2b1e', 0.9, 0, 'cloth'],
  Screen: ['#0a0f10', 0.3, 0, 'screen'],
  TireRubber: ['#2b2a28', 0.9, 0, 'tyre'],
  TireTreadDust: ['#3a352e', 0.95, 0, 'tyre'],
  RimTitanium: ['#7d807f', 0.46, 0.7, 'machine'],
  HubDarkSteel: ['#3b4043', 0.52, 0.2, 'machine'],
  BrakeRotor: ['#6d6a66', 0.4, 0.95, 'metal'],
  AccentRed: ['#96371c', 0.52, 0, 'paint'],
  BoltsChrome: ['#a9aaa7', 0.36, 1, 'bolt'],
  PortalGun: ['#5f6569', 0.46, 0.35, 'machine'],
  PortalDark: ['#303437', 0.56, 0.1, 'machine'],
  PortalRed: ['#96371c', 0.52, 0, 'paint'],
  PortalChrome: ['#b3b4b1', 0.3, 1, 'bolt'],
  BogieGun: ['#646a6d', 0.46, 0.4, 'machine'],
  BogieDark: ['#2f3336', 0.56, 0.15, 'machine'],
  BogieTi: ['#8a8b87', 0.42, 0.9, 'metal'],
  BogieBronze: ['#7c5f3c', 0.44, 0.9, 'metal'],
  BogieChrome: ['#b3b4b1', 0.3, 1, 'bolt'],
  BogieRed: ['#96371c', 0.52, 0, 'paint'],
  CleatSteel: ['#565451', 0.5, 0.85, 'cleat'],
  StrutDark: ['#2f3336', 0.5, 0.15, 'machine'],
  StrutRed: ['#96371c', 0.52, 0, 'paint'],
  StrutChrome: ['#c6c6c3', 0.16, 1, 'rod'],
  SolarBusGold: ['#8a7444', 0.4, 0.9, 'metal'],
  ResearchCyanGlow: ['#12181a', 0.3, 0, 'lens'],
  ArmBronze: ['#7c5f3c', 0.44, 0.9, 'metal'],
  SolarCellBlue: ['#10141d', 0.22, 0.2, 'solar'],
  RamDark: ['#2b2f32', 0.52, 0.15, 'machine'],
  RamSeal: ['#8f3d1e', 0.6, 0, 'paint'],
  RamGun: ['#5f666a', 0.44, 0.4, 'machine'],
  RamRod: ['#b9bab7', 0.2, 1, 'rod'],
  Spring: ['#6d3a1f', 0.5, 0, 'spring'],
  Soot: ['#17140f', 0.85, 0.3, 'soot'],
  Roof: ['#d9d3c4', 0.3, 0, 'roof'],
  Liner: ['#8d8b80', 0.66, 0, 'inside'],
  Pad: ['#33322f', 0.94, 0, 'cloth'],
  Seat: ['#6b5f49', 0.95, 0, 'cloth'],
  Quilt: ['#a3abad', 0.96, 0, 'cloth'],
  Ink: ['#0b0c0c', 0.55, 0, 'plain'],
  Paper: ['#d6cdb6', 0.9, 0, 'plain'],
} satisfies Record<string, [colour: string, rough: number, metal: number, kind: Behaviour]>;
export type LookName = keyof typeof LOOKS;
export type Made = [shape: T.BufferGeometry, look: LookName, at?: T.Matrix4 | null, open?: number];

type Indices = Uint32Array | Uint16Array;
interface Cut {
  used: number[];
  idx: Uint32Array;
}
interface Part {
  n: number;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  tag: Uint8Array;
  full: Indices;
  mid: Indices;
  low: Indices;
  end?: Float32Array;
  cut?: Record<string, Cut> | null;
}
type Parts = Record<string, Part>;
type Fineness = 'full' | 'mid' | 'low';
type Placed = [part: string, bone: number, at?: T.Matrix4 | null, second?: number | null, slot?: number];
interface Only {
  (id: number): boolean;
  key: string;
}

const names = Object.keys(LOOKS) as LookName[],
  idOf = (n: LookName) => {
    const i = names.indexOf(n);
    if (i < 0) throw new Error(`no look for ${n}`);
    return i;
  };

export const CLEATS = 30,
  SLEEVES = 8;
export const BONE = (() => {
  let n = 0;
  const take = (k: number) => {
    const a = n;
    n += k;
    return a;
  };
  const b = {
    hull: take(1),
    spinner: take(1),
    cups: take(1),
    fan: take(4),
    wheel: take(4),
    portal: take(4),
    swing: take(4),
    press: take(4),
    upper: take(8),
    lower: take(8),
    springTop: take(8),
    springLow: take(8),
    rodA: take(4),
    rodB: take(4),
    bogie: take(4),
    sprocket: take(8),
    roller: take(12),
    carrier: take(8),
    cleat: take(4 * CLEATS),
    sleeve: take(8 * SLEEVES),
    saddle: take(8),
    seatLow: take(8),
    seatTop: take(8),
    yoke: take(1),
    needle: take(2),
    slider: take(8),
  };
  (b as typeof b & { count: number }).count = n;
  return b as typeof b & { count: number };
})();

const m4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) =>
  new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
    new T.Vector3(s, s, s),
  );
function made(list: Made[]): Part {
  const pos: number[] = [],
    nor: number[] = [],
    tag: number[] = [],
    idx: number[] = [];
  for (const [g, look, m, open = 255] of list) {
    const h = m ? g.applyMatrix4(m) : g,
      p = h.attributes.position,
      q = h.attributes.normal,
      at = pos.length / 3,
      id = idOf(look);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(q.getX(i), q.getY(i), q.getZ(i));
      tag.push(id, open, 0);
    }
    const ix = h.index ? h.index.array : Uint32Array.from({ length: p.count }, (_, i) => i);
    for (const i of ix) idx.push(at + i);
  }
  const n = pos.length / 3;
  return {
    n,
    pos: Float32Array.from(pos),
    nor: Float32Array.from(nor),
    uv: new Float32Array(n * 2).fill(1 - 2 / 2048),
    tag: Uint8Array.from(tag),
    full: Uint32Array.from(idx),
    mid: Uint32Array.from(idx),
    low: Uint32Array.from(idx),
  };
}
export const tube = (r: number, h: number, seg = 20, open = false): T.CylinderGeometry =>
    new T.CylinderGeometry(r, r, h, seg, 1, open),
  turned = (list: [number, number][], seg = 24): T.LatheGeometry =>
    new T.LatheGeometry(
      list.map((p) => new T.Vector2(...p)),
      seg,
    );
export type Tube = typeof tube;
export type Turned = typeof turned;
export type Block = typeof block;
export function block(w: number, h: number, d: number, c = 0.012): T.ExtrudeGeometry {
  const s = new T.Shape(),
    a = w / 2 - c,
    b = h / 2 - c;
  s.moveTo(-a, -b - c);
  s.lineTo(a, -b - c);
  s.lineTo(a + c, -b);
  s.lineTo(a + c, b);
  s.lineTo(a, b + c);
  s.lineTo(-a, b + c);
  s.lineTo(-a - c, b);
  s.lineTo(-a - c, -b);
  s.closePath();
  return new T.ExtrudeGeometry(s, {
    depth: Math.max(0.001, d - 2 * c),
    bevelEnabled: true,
    bevelThickness: c,
    bevelSize: c * 0.7,
    bevelOffset: -c * 0.7,
    bevelSegments: 1,
    curveSegments: 1,
  }).translate(0, 0, -d / 2 + c);
}
const lamp = (r: number, look: LookName): Made[] => [
  [
    turned(
      [
        [0, -0.75 * r],
        [0.45 * r, -0.72 * r],
        [0.8 * r, -0.45 * r],
        [r, 0],
        [1.08 * r, 0.02 * r],
        [1.08 * r, 0.22 * r],
        [0.96 * r, 0.22 * r],
        [0.93 * r, 0.06 * r],
      ],
      22,
    ).rotateX(Math.PI / 2),
    'Graphite',
  ],
  [
    new T.SphereGeometry(r * 1.6, 18, 6, 0, Math.PI * 2, 0, 0.62)
      .rotateX(Math.PI / 2)
      .translate(0, 0, -1.6 * r * 0.814 + 0.02 * r),
    look,
  ],
];
const moved = (list: Made[], m: T.Matrix4) =>
  list.map(([g, look, n]): Made => [g, look, n ? m.clone().multiply(n) : m]);

function extras() {
  const list = ladders(tube, block);
  for (const s of [-1, 1])
    list.push(
      [
        turned(
          [
            [0.2, 0],
            [0.21, 0.05],
            [0.21, 0.62],
            [0.19, 0.66],
          ],
          24,
        ),
        'HullDarkSteel',
        m4(s * 0.68, 1.52, -7.22),
      ],
      [
        turned(
          [
            [0.165, 0.5],
            [0.165, 0.92],
            [0.18, 0.94],
            [0.18, 1.02],
            [0.15, 1.02],
            [0.145, 0.55],
          ],
          24,
        ),
        'Soot',
        m4(s * 0.68, 1.52, -7.22),
      ],
      ...Array.from({ length: 12 }, (_, i): Made => {
        const a = (i / 12) * Math.PI * 2;
        return [
          block(0.03, 0.5, 0.02, 0.004),
          'HullTitanium',
          m4(s * 0.68 + Math.sin(a) * 0.222, 1.84, -7.22 + Math.cos(a) * 0.222, 0, a),
        ];
      }),
    );
  const y = 2.52,
    z = 5.32;
  list.push([tube(0.045, 2.5, 16).rotateZ(Math.PI / 2), 'HullDarkSteel', m4(0, y - 0.16, z - 0.06)]);
  for (const x of [-1.05, 0, 1.05])
    list.push(
      [tube(0.035, 0.46, 12), 'HullDarkSteel', m4(x, y - 0.34, z - 0.06)],
      [block(0.16, 0.05, 0.16, 0.01), 'Steel', m4(x, 2.06, z - 0.06)],
    );
  for (const x of [-1.1, -0.72, -0.34, 0.34, 0.72, 1.1])
    list.push(...moved(lamp(0.145, 'Roof'), m4(x, y + 0.03, z, 0.1, x * 0.1)), [
      block(0.05, 0.16, 0.05, 0.006),
      'Steel',
      m4(x, y - 0.12, z - 0.05),
    ]);
  return made(list);
}
function arm() {
  const p = made([
    [tube(0.17, 0.22, 24).rotateZ(Math.PI / 2), 'HullGunmetal'],
    [tube(0.09, 0.27, 18).rotateZ(Math.PI / 2), 'BoltsChrome'],
    [block(0.13, 0.17, 1, 0.025), 'HullGunmetal', m4(0, 0, 0.5)],
    [block(0.15, 0.06, 0.8, 0.012), 'HullDarkSteel', m4(0, 0, 0.5)],
    [tube(0.15, 0.22, 24).rotateZ(Math.PI / 2), 'HullGunmetal', m4(0, 0, 1)],
    [tube(0.08, 0.27, 18).rotateZ(Math.PI / 2), 'BoltsChrome', m4(0, 0, 1)],
  ]);
  p.end = Float32Array.from({ length: p.n }, (_, i) => (p.pos[i * 3 + 2] > 0.5 ? 1 : 0));
  for (let i = 0; i < p.n; i++) if (p.end[i]) p.pos[i * 3 + 2] -= 1;
  return p;
}
function pole() {
  const p = made([[new T.CylinderGeometry(0.075, 0.095, 1, 8), 'StrutChrome']]);
  p.end = Float32Array.from({ length: p.n }, (_, i) => (p.pos[i * 3 + 1] > 0 ? 1 : 0));
  for (let i = 0; i < p.n; i++) p.pos[i * 3 + 1] = 0;
  return p;
}
function coil(turns: number, r: number, wire: number, around = 14, sides = 8): Part {
  const n = Math.round(turns * around),
    pos: number[] = [],
    nor: number[] = [],
    idx: number[] = [],
    end: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      a = t * turns * Math.PI * 2,
      c = Math.cos(a),
      s = Math.sin(a),
      e = Math.min(1, Math.max(0, (t * turns - 0.75) / (turns - 1.5)));
    for (let j = 0; j < sides; j++) {
      const b = (j / sides) * Math.PI * 2,
        u = Math.cos(b),
        v = Math.sin(b);
      pos.push(
        c * (r + wire * u),
        wire * v + (e <= 0 ? wire * (1 + 0.4 * (t * turns)) : e >= 1 ? -wire * (1 + 0.4 * (1 - t) * turns) : 0),
        -s * (r + wire * u),
      );
      nor.push(c * u, v, -s * u);
      end.push(e);
      if (i < n) {
        const p = i * sides + j,
          q = i * sides + ((j + 1) % sides);
        idx.push(p, q, p + sides, q, q + sides, p + sides);
      }
    }
  }
  const m = pos.length / 3,
    tag = new Uint8Array(m * 3);
  for (let i = 0; i < m; i++) tag.set([idOf('Spring'), 220, 0], i * 3);
  const few: number[] = [];
  for (let i = 0; i < n; i += 2)
    for (let j = 0; j < sides; j += 2) {
      const p = i * sides + j,
        q = i * sides + ((j + 2) % sides),
        o = Math.min(2, n - i) * sides;
      few.push(p, q, p + o, q, q + o, p + o);
    }
  return {
    n: m,
    pos: Float32Array.from(pos),
    nor: Float32Array.from(nor),
    uv: new Float32Array(m * 2).fill(1 - 2 / 2048),
    tag,
    full: Uint32Array.from(idx),
    mid: Uint32Array.from(few),
    low: Uint32Array.from(few),
    end: Float32Array.from(end),
  };
}

interface Stored {
  n: number;
  pos: number;
  nor: number;
  uv: number;
  tag: number;
  lo: Triple;
  s: number;
  wide?: boolean;
  full: [at: number, n: number];
  mid: [at: number, n: number];
  low: [at: number, n: number];
}
interface Drawing {
  mats: LookName[];
  parts: Record<string, Stored>;
}

async function open(at: string) {
  const [about, bin] = await Promise.all([
      fetch(`${at}crawler.json`).then((r): Promise<Drawing> => {
        if (!r.ok) throw new Error('crawler.json ' + r.status);
        return r.json();
      }),
      fetch(`${at}crawler.bin`).then((r) => {
        if (!r.ok) throw new Error('crawler.bin ' + r.status);
        return r.arrayBuffer();
      }),
    ]),
    map = about.mats.map(idOf),
    parts: Parts = {};
  for (const [name, p] of Object.entries(about.parts)) {
    const P = new Uint16Array(bin, p.pos, p.n * 3),
      N = new Int8Array(bin, p.nor, p.n * 3),
      U = new Uint16Array(bin, p.uv, p.n * 2),
      G = new Uint8Array(bin, p.tag, p.n * 3),
      pos = new Float32Array(p.n * 3),
      nor = new Float32Array(p.n * 3),
      uv = new Float32Array(p.n * 2),
      tag = new Uint8Array(G),
      Wide: new (from: ArrayBuffer, at: number, n: number) => Indices = p.wide ? Uint32Array : Uint16Array;
    for (let i = 0; i < p.n; i++) {
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = p.lo[k] + (P[i * 3 + k] / 65535) * p.s;
        nor[i * 3 + k] = N[i * 3 + k] / 127;
      }
      uv[i * 2] = U[i * 2] / 65535;
      uv[i * 2 + 1] = U[i * 2 + 1] / 65535;
      tag[i * 3] = map[tag[i * 3]];
    }
    parts[name] = {
      n: p.n,
      pos,
      nor,
      uv,
      tag,
      full: new Wide(bin, ...p.full),
      mid: new Wide(bin, ...p.mid),
      low: new Wide(bin, ...p.low),
    };
  }
  return parts;
}

function plan() {
  const list: Placed[] = [],
    hull = (p: string, m?: T.Matrix4) => list.push([p, BONE.hull, m]),
    H = 2.02;
  for (const p of ['hull', 'service', 'optics', 'beam', 'extras']) hull(p);
  for (const s of [-1, 1]) {
    hull('solarYoke', m4(s * 1.04, H, -4.65, 0, s * 0.1));
    hull('solar', m4(s * 1.04, H + 0.68, -4.65, -0.3, s * 0.1));
  }
  hull('dishYoke', m4(-0.82, H, 2.95, 0, 2.5));
  hull('dish', m4(-0.82, H + 0.72, 2.95, 0, 2.5).multiply(m4(0, 0, 0, -0.62)));
  hull('mast', m4(0.82, H, 4.55));
  for (let i = 0; i < 5; i++) hull('louver', m4(0, 2.08, -5.75 - i * 0.2, 0.34));
  list.push(['spinner', BONE.spinner], ['cups', BONE.cups]);
  for (let i = 0; i < 4; i++) list.push(['fan', BONE.fan + i]);
  const flip = m4(0, 0, 0, 0, Math.PI);
  let w = 0,
    b = 0;
  for (const u of UNITS) {
    if (u.wheel) {
      const f = u.side < 0 ? flip : null,
        i = w++;
      list.push(
        ['wheel', BONE.wheel + i, f, null, BONE.press + i],
        ['portal', BONE.portal + i, f],
        ['swing', BONE.swing + i, f],
        ['arm', BONE.rodA + i, null, BONE.rodB + i],
      );
      for (let k = 0; k < 2; k++) {
        const c = i * 2 + k;
        list.push(
          ['upper', BONE.upper + c],
          ['lower', BONE.lower + c],
          ['rod', BONE.lower + c],
          ['shock', BONE.springLow + c, null, BONE.springTop + c],
        );
      }
    } else {
      const i = b++,
        f = u.side < 0 ? flip : null;
      list.push(['bogie', BONE.bogie + i, f]);
      for (let k = 0; k < 2; k++)
        list.push(['sprocket', BONE.sprocket + i * 2 + k, f], ['carrier', BONE.carrier + i * 2 + k, f]);
      for (let k = 0; k < 3; k++) list.push(['roller', BONE.roller + i * 3 + k, f]);
      for (let k = 0; k < CLEATS; k++) list.push(['cleat', BONE.cleat + i * CLEATS + k]);
      for (let k = 0; k < 2; k++) {
        const c = i * 2 + k;
        for (let q = 0; q < SLEEVES; q++) list.push([`sleeve${q}`, BONE.sleeve + c * SLEEVES + q]);
        list.push(
          ['pole', BONE.seatLow + c, null, BONE.seatTop + c],
          ['saddle', BONE.saddle + c],
          ['ramSeat', BONE.seatLow + c],
          ['ramSeat', BONE.seatTop + c, m4(0, 0, 0, Math.PI)],
          ['ramCoil', BONE.seatLow + c, null, BONE.seatTop + c],
        );
      }
    }
  }
  return list;
}

type Job = [p: Part, cut: Cut, bone: number, at?: T.Matrix4 | null, second?: number | null, slot?: number];
function join(parts: Parts, list: Placed[], take: (name: string) => Fineness | null, only?: Only) {
  const jobs: Job[] = [];
  let points = 0,
    faces = 0;
  for (const [name, bone, matrix, second, slot] of list) {
    const p = parts[name],
      which = take(name);
    if (!which) continue;
    const key = `${which}${only ? only.key : ''}`,
      cut = ((p.cut ??= {})[key] ??= (() => {
        let idx: Indices | number[] = p[which];
        if (only) {
          const keep: number[] = [];
          for (let i = 0; i < idx.length; i += 3)
            if (only(p.tag[idx[i] * 3])) keep.push(idx[i], idx[i + 1], idx[i + 2]);
          idx = keep;
        }
        const map = new Int32Array(p.n).fill(-1),
          used: number[] = [];
        for (const i of idx)
          if (map[i] < 0) {
            map[i] = used.length;
            used.push(i);
          }
        return { used, idx: Uint32Array.from(idx, (i) => map[i]) };
      })());
    if (cut.idx.length) {
      jobs.push([p, cut, bone, matrix, second, slot]);
      points += cut.used.length;
      faces += cut.idx.length;
    }
  }
  const pos = new Float32Array(points * 3),
    nor = new Int8Array(points * 4),
    uv = new Uint16Array(points * 2),
    tint = new Uint8Array(points * 4),
    tag = new Uint8Array(points * 4),
    bone = new Uint16Array(points * 4),
    weight = new Uint8Array(points * 4),
    idx = new Uint32Array(faces),
    C = new T.Color(),
    v = new T.Vector3(),
    turn = new T.Matrix3();
  const looks = names.map((n) => {
    const [hex, rough, metal, kind] = LOOKS[n];
    C.set(hex);
    return [Math.sqrt(C.r) * 255, Math.sqrt(C.g) * 255, Math.sqrt(C.b) * 255, rough * 255, KIND[kind], metal * 255];
  });
  let at = 0,
    f = 0;
  for (const [p, cut, b, m, second, slot] of jobs) {
    if (m) turn.setFromMatrix4(m);
    const from = at;
    for (const i of cut.used) {
      v.fromArray(p.pos, i * 3);
      if (m) v.applyMatrix4(m);
      v.toArray(pos, at * 3);
      v.fromArray(p.nor, i * 3);
      if (m) v.applyMatrix3(turn).normalize();
      nor[at * 4] = v.x * 127;
      nor[at * 4 + 1] = v.y * 127;
      nor[at * 4 + 2] = v.z * 127;
      uv[at * 2] = p.uv[i * 2] * 65535;
      uv[at * 2 + 1] = p.uv[i * 2 + 1] * 65535;
      const l = looks[p.tag[i * 3]];
      tint.set([l[0], l[1], l[2], l[3]], at * 4);
      tag.set([l[4], p.tag[i * 3 + 1], p.tag[i * 3 + 2], l[5]], at * 4);
      const e = second != null ? Math.round(p.end![i] * 255) : 0;
      bone.set([b, second ?? b, slot ?? 0, slot ? 1 : 0], at * 4);
      weight.set([255 - e, e, 0, 0], at * 4);
      at++;
    }
    for (const i of cut.idx) idx[f++] = from + i;
  }
  const g = new T.BufferGeometry(),
    put = (n: string, a: T.TypedArray, k: number, norm?: boolean) =>
      g.setAttribute(n, once(new T.BufferAttribute(a, k, norm)));
  put('position', pos, 3);
  put('normal', nor, 4, true);
  put('shade', uv, 2, true);
  put('tint', tint, 4, true);
  put('tag', tag, 4);
  put('skinIndex', bone, 4);
  put('skinWeight', weight, 4, true);
  g.setIndex(once(new T.BufferAttribute(points > 65535 ? idx : Uint16Array.from(idx), 1)));
  g.boundingSphere = new T.Sphere(new T.Vector3(0, -0.6, 0), 7.4);
  g.userData = { points, faces: faces / 3 };
  return g;
}

const CABIN = { x: 2.7, low: 0.02, high: 9, from: 1.9, to: 8.4 };
function without(g: T.BufferGeometry) {
  const p = g.attributes.position,
    b = g.attributes.skinIndex,
    idx = g.index!.array,
    keep: number[] = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i],
      c = idx[i + 1],
      e = idx[i + 2];
    if (
      b.getX(a) === BONE.hull &&
      Math.min(p.getX(a), p.getX(c), p.getX(e)) < CABIN.x &&
      Math.max(p.getX(a), p.getX(c), p.getX(e)) > -CABIN.x &&
      Math.min(p.getY(a), p.getY(c), p.getY(e)) < CABIN.high &&
      Math.max(p.getY(a), p.getY(c), p.getY(e)) > CABIN.low &&
      Math.min(p.getZ(a), p.getZ(c), p.getZ(e)) < CABIN.to &&
      Math.max(p.getZ(a), p.getZ(c), p.getZ(e)) > CABIN.from
    )
      continue;
    keep.push(a, c, e);
  }
  const o = new T.BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) o.setAttribute(n, a);
  o.setIndex(once(new T.BufferAttribute((idx.constructor as Uint32ArrayConstructor).from(keep), 1)));
  o.boundingSphere = g.boundingSphere;
  o.userData = { faces: keep.length / 3 };
  return o;
}

const breath = () => new Promise<void>((r) => setTimeout(r));
export interface Model {
  near: T.BufferGeometry;
  far: T.BufferGeometry;
  shade: T.BufferGeometry;
  panes: T.BufferGeometry;
  room: T.BufferGeometry;
  inside: T.BufferGeometry;
  dusty: T.BufferGeometry;
  dispose(): void;
}
export async function loadModel({ at = './ride/', quality = 1 } = {}): Promise<Model> {
  const parts = await open(at);
  parts.extras = extras();
  parts.arm = arm();
  parts.shock = coil(6.5, 0.165, 0.026);
  parts.ramCoil = coil(9, 0.118, 0.0135, 12, 6);
  parts.pole = pole();
  parts.rod = made([[tube(0.105, 1.22, 24).translate(0, 0.95, 0), 'StrutChrome']]);
  const list = plan(),
    glass = (id: number) => names[id] === 'HullArmoredGlass';
  glass.key = 'glass';
  const solid = (id: number) => !glass(id);
  solid.key = 'solid';
  const tiny = new Set(['cleat', 'optics', 'beam', 'ramSeat', 'cups', 'spinner', 'mast', 'dishYoke', 'solarYoke']),
    inner = (n: string) => n.startsWith('sleeve');
  const near = join(
    parts,
    list,
    (n) => (n === 'pole' ? null : quality ? 'full' : tiny.has(n) || /^sleeve[2-7]/.test(n) ? 'low' : 'mid'),
    solid,
  );
  await breath();
  const far = join(
    parts,
    list,
    (n) => (n === 'cleat' ? 'low' : inner(n) || n === 'ramCoil' ? null : n === 'hull' || n === 'wheel' ? 'mid' : 'low'),
    solid,
  );
  await breath();
  const shade = join(
      parts,
      list,
      (n) => (inner(n) || n === 'ramCoil' || n === 'beam' || n === 'cups' ? null : 'low'),
      solid,
    ),
    panes = join(parts, [list[0]], () => 'full', glass);
  parts.cabin = made(cabin(block, tube, turned, quality > 0));
  parts.yoke = made(wheel(tube, block));
  parts.needle = made(needle(block));
  parts.slider = made(slider(block));
  await breath();
  const room = join(
      parts,
      [
        ['cabin', BONE.hull],
        ['yoke', BONE.yoke],
        ['needle', BONE.needle],
        ['needle', BONE.needle + 1],
        ...Array.from({ length: 8 }, (_, i): Placed => ['slider', BONE.slider + i]),
      ],
      () => 'full',
    ),
    inside = without(near);
  for (const p of Object.values(parts)) p.cut = null;
  const dusty = film();
  return {
    near,
    far,
    shade,
    panes,
    room,
    inside,
    dusty,
    dispose() {
      for (const g of [near, far, shade, panes, room, inside, dusty]) g.dispose();
    },
  };
}
