import * as THREE from 'three';
import type { Kind, PlantKind } from './types.ts';

type Colour = number[];
type Random = () => number;
interface Skin {
  colour: Colour;
  thin?: number;
  sway?: number;
  glow?: number;
  rough?: number;
  open?: number;
}
interface TubeOptions {
  lumps?: (t: number, a: number) => number;
  cap?: boolean;
}

export const dice = (seed: number): Random => {
  let s = (seed * 7919) % 2147483647 || 1;
  for (let i = 0; i < 5; i++) s = (s * 16807) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  UP = V(0, 1, 0);
const mixed = (a: Colour, b: Colour, t: number): Colour => a.map((v, i) => v + (b[i] - v) * t);

export class Shape {
  declare p: number[];
  declare n: number[];
  declare tint: number[];
  declare more: number[];
  declare i: number[];
  constructor() {
    this.p = [];
    this.n = [];
    this.tint = [];
    this.more = [];
    this.i = [];
  }
  get count(): number {
    return this.p.length / 3;
  }
  point(
    p: THREE.Vector3,
    n: THREE.Vector3,
    { colour, thin = 0, sway = 0, glow = 0, rough = 0.85, open = 1 }: Skin,
  ): number {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    const b = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
    this.tint.push(b(colour[0]), b(colour[1]), b(colour[2]), b(thin));
    this.more.push(b(sway), b(glow), b(rough), b(open));
    return this.count - 1;
  }
  tube(
    points: THREE.Vector3[],
    radius: (t: number) => number,
    sides: number,
    look: (t: number, a: number) => Skin,
    { lumps, cap = true }: TubeOptions = {},
  ): number[][] {
    const n = points.length,
      side = V(),
      other = V(),
      way = V(),
      q = V(),
      m = V(),
      rows: number[][] = [],
      old = V(1, 0, 0);
    for (let k = 0; k < n; k++) {
      way.subVectors(points[Math.min(n - 1, k + 1)], points[Math.max(0, k - 1)]).normalize();
      side.copy(old).addScaledVector(way, -old.dot(way));
      if (side.lengthSq() < 1e-4) side.set(0, 0, 1).addScaledVector(way, -way.z);
      side.normalize();
      old.copy(side);
      other.crossVectors(way, side);
      const t = k / (n - 1),
        row: number[] = [];
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2,
          r = radius(t) * (lumps ? lumps(t, a) : 1);
        m.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
        q.copy(points[k]).addScaledVector(m, r);
        row.push(this.point(q, m, look(t, a)));
      }
      rows.push(row);
    }
    for (let k = 0; k + 1 < n; k++)
      for (let s = 0; s < sides; s++) {
        const a = rows[k][s],
          b = rows[k][s + 1],
          c = rows[k + 1][s],
          d = rows[k + 1][s + 1];
        this.i.push(a, b, c, b, d, c);
      }
    if (cap) {
      const end = this.point(points[n - 1].clone().addScaledVector(way, radius(1) * 0.6), way, look(1, 0));
      for (let s = 0; s < sides; s++) this.i.push(rows[n - 1][s], rows[n - 1][s + 1], end);
    }
    return rows;
  }
  blade(
    from: THREE.Vector3,
    way: THREE.Vector3,
    long: number,
    wide: number,
    bend: number,
    parts: number,
    look: (t: number) => Skin,
    twist = 0,
  ): void {
    const side = V().crossVectors(way, UP);
    if (side.lengthSq() < 1e-3) side.set(1, 0, 0);
    side.normalize();
    if (twist) side.applyAxisAngle(way, twist);
    const p = from.clone(),
      d = way.clone(),
      n = V(),
      q = V();
    let l = -1,
      r = -1;
    for (let k = 0; k <= parts; k++) {
      const t = k / parts,
        w = wide * (k === parts ? 0 : Math.min(1, 0.55 + t * 1.6) * (1 - t ** 2.2));
      n.crossVectors(side, d).normalize();
      const o = look(t);
      if (k === parts) {
        const e = this.point(p, n, o);
        this.i.push(l, r, e);
      } else {
        const a = this.point(q.copy(p).addScaledVector(side, -w), n, o),
          b = this.point(q.copy(p).addScaledVector(side, w), n, o);
        if (k) this.i.push(l, r, a, r, b, a);
        l = a;
        r = b;
      }
      p.addScaledVector(d, long / parts);
      d.y -= bend / parts;
      d.normalize();
    }
  }
  smooth(from: number): void {
    const { p, n, i } = this,
      sum = new Map<string, THREE.Vector3>(),
      key = (k: number) =>
        `${Math.round(p[k * 3] * 2e4)},${Math.round(p[k * 3 + 1] * 2e4)},${Math.round(p[k * 3 + 2] * 2e4)}`,
      a = V(),
      b = V(),
      c = V();
    for (let t = 0; t < i.length; t += 3) {
      if (i[t] < from) continue;
      a.fromArray(p, i[t] * 3);
      b.fromArray(p, i[t + 1] * 3).sub(a);
      c.fromArray(p, i[t + 2] * 3).sub(a);
      b.cross(c);
      for (let q = 0; q < 3; q++) {
        const k = key(i[t + q]),
          v = sum.get(k);
        if (v) v.add(b);
        else sum.set(k, b.clone());
      }
    }
    for (let k = from; k < this.count; k++) {
      const v = sum.get(key(k));
      if (!v || v.lengthSq() < 1e-20) continue;
      a.copy(v).normalize();
      const flip = a.x * n[k * 3] + a.y * n[k * 3 + 1] + a.z * n[k * 3 + 2] < 0 ? -1 : 1;
      n[k * 3] = a.x * flip;
      n[k * 3 + 1] = a.y * flip;
      n[k * 3 + 2] = a.z * flip;
    }
  }
  done(): THREE.InstancedBufferGeometry {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute(
      'normal',
      new THREE.BufferAttribute(
        Int8Array.from(this.n.flatMap((v, i) => (i % 3 === 2 ? [v * 127, 0] : [v * 127]))),
        4,
        true,
      ),
    );
    g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(this.tint), 4, true));
    g.setAttribute('more', new THREE.BufferAttribute(new Uint8Array(this.more), 4, true));
    g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1));
    return g;
  }
}

const TEAL = [0.42, 1, 0.86];

function tree(seed: number, level: number): THREE.InstancedBufferGeometry {
  const r = dice(seed),
    s = new Shape(),
    tips: [THREE.Vector3, THREE.Vector3][] = [],
    forks = level ? 5 : 6,
    sides = level ? 5 : 9,
    bark = [0.43, 0.33, 0.27],
    old = [0.6, 0.5, 0.42];
  (function grow(from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, k: number) {
    const bend = V(r() - 0.5, 0, r() - 0.5).multiplyScalar(0.35),
      points: THREE.Vector3[] = [],
      n = k === 0 ? 7 : level ? 2 : 3,
      p = from.clone(),
      d = way.clone();
    for (let i = 0; i <= n; i++) {
      points.push(p.clone());
      d.addScaledVector(bend, 1 / n).normalize();
      p.addScaledVector(d, long / n);
    }
    const end = thick * (k === 0 ? 0.72 : 0.8),
      turn = r() * 9,
      before = s.count;
    s.tube(
      points,
      (t) =>
        (thick + (end - thick) * t) *
        (k === 0 ? 1 + 0.9 * Math.exp(-t * 9) + 0.22 * Math.sin(Math.min(1, t * 1.3) * Math.PI) : 1),
      k < 2 ? sides * 2 + 2 : k > 4 ? 4 : sides,
      (t, a) => ({
        colour: mixed(bark, old, 0.5 + 0.5 * Math.sin(a * 3 + turn + t * 5) * 0.6),
        rough: 0.95,
        sway: Math.min(1, (k + t) * 0.045),
        open: k > 3 ? 0.45 : 0.8,
      }),
      {
        cap: false,
        lumps: (t, a) => 1 + (k < 2 ? 0.1 * Math.sin(a * 4 + turn + t * 1.5) + 0.055 * Math.sin(a * 7 + t * 9) : 0),
      },
    );
    if (k < 2) s.smooth(before);
    const top = points[n];
    if (k === forks) {
      tips.push([top, d.clone()]);
      return;
    }
    const arms = r() < (k === 0 ? 0.8 : 0.2) ? 3 : 2,
      plane = r() * Math.PI * 2,
      side = V();
    for (let a = 0; a < arms; a++) {
      const around = plane + (a / arms) * Math.PI * 2 + (r() - 0.5) * 0.5;
      side.set(Math.cos(around), 0, Math.sin(around));
      const out = d.clone().addScaledVector(side, 0.5 + r() * 0.28);
      const away = V(top.x, 0, top.z);
      if (away.lengthSq() > 1e-5) out.addScaledVector(away.normalize(), (0.16 * k) / forks);
      out.y += 0.06;
      out.normalize();
      const room = Math.max(0.04, 0.93 - 0.3 * Math.hypot(top.x, top.z) - top.y),
        left = forks - k;
      grow(
        top.clone(),
        out,
        Math.min(long * (k === 0 ? 0.42 : 0.84), (room / left / Math.max(0.45, out.y)) * 1.06) * (0.85 + r() * 0.3),
        end * 0.74,
        k + 1,
      );
    }
  })(V(), V((r() - 0.5) * 0.16, 1, (r() - 0.5) * 0.16).normalize(), 0.36 + r() * 0.06, 0.044 + r() * 0.008, 0);
  const leaf = level ? 10 : 16,
    dark = [0.27, 0.29, 0.17],
    warm = [0.42, 0.33, 0.19];
  for (const [p, d] of tips) {
    const shade = r(),
      c = mixed(dark, warm, shade * 0.8);
    for (let i = 0; i < leaf; i++) {
      const a = ((i + r()) / leaf) * Math.PI * 2,
        up = 0.15 + r() * 1.1,
        w = V(Math.cos(a), up, Math.sin(a)).addScaledVector(d, 0.4).normalize();
      s.blade(
        p,
        w,
        0.072 + r() * 0.045,
        level ? 0.0088 : 0.0044,
        0.5 + r() * 0.4,
        level ? 1 : 2,
        (t) => ({
          colour: mixed(c, [0.55, 0.44, 0.25], t * 0.5),
          thin: 0.75,
          sway: 0.34 + 0.16 * t,
          rough: 0.55,
          open: 0.55 + 0.45 * Math.min(1, up),
        }),
        r() * 2,
      );
    }
    if (r() < (level ? 0.12 : 0.16)) {
      const q = p.clone().add(V((r() - 0.5) * 0.02, -0.012 - r() * 0.03, (r() - 0.5) * 0.02));
      s.tube(
        [p, q],
        () => 0.0012,
        3,
        () => ({ colour: bark, sway: 0.34 }),
        { cap: false },
      );
      s.tube(
        [q, q.clone().add(V(0, -0.006, 0)), q.clone().add(V(0, -0.013, 0)), q.clone().add(V(0, -0.017, 0))],
        (t) => [0.002, 0.0062, 0.0058, 0.001][Math.round(t * 3)],
        6,
        () => ({ colour: TEAL, glow: 1, thin: 1, sway: 0.34, rough: 0.3 }),
      );
    }
  }
  return s.done();
}

function fan(seed: number, level: number): THREE.InstancedBufferGeometry {
  const r = dice(seed),
    s = new Shape(),
    flesh = [0.34, 0.13, 0.15],
    tip = [0.5, 0.2, 0.19],
    twist = seed % 2 ? 1.1 : -1.1,
    cupped = (q: THREE.Vector3) => {
      const turn = twist * (q.y - 0.3),
        z = q.z + 0.8 * q.x * q.x;
      return V(q.x * Math.cos(turn) - z * Math.sin(turn), q.y, q.x * Math.sin(turn) + z * Math.cos(turn));
    };
  let many = 0;
  const twigs: [THREE.Vector3, number, number, number][] = [[V(0, -0.03, 0), 1.57, 0.026, 0]];
  for (const a of [1.05, 2.1]) twigs.push([V((r() - 0.5) * 0.04, -0.03, 0), a + (r() - 0.5) * 0.2, 0.018, 0]);
  for (let twig = twigs.shift(); twig && many++ < (level ? 90 : 210); twig = twigs.shift()) {
    const [from, angle, thick, along] = twig,
      points = [from.clone()],
      step = level ? 0.075 : 0.055,
      n = level ? 2 : 3;
    let a = angle,
      p = from.clone(),
      out = false;
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * 0.28 + (1.57 - a) * 0.035;
      p = p.clone().add(V(Math.cos(a) * step, Math.sin(a) * step, (r() - 0.5) * 0.014));
      points.push(p);
      out ||= (p.x / 0.5) ** 2 + ((p.y - 0.46) / 0.52) ** 2 > 1;
    }
    const next = Math.max(0.0028, thick * 0.84),
      last = out || (next <= 0.003 && r() < 0.25);
    s.tube(
      points.map(cupped),
      (t) => thick + (next - thick) * t,
      level ? 3 : 4,
      (t) => ({
        colour: mixed(flesh, tip, Math.min(1, along + t * 0.1)),
        thin: 0.08 + 0.26 * along,
        sway: Math.min(1, p.y * 0.55),
        rough: 0.8,
        open: 0.85,
      }),
      { cap: false },
    );
    if (last) {
      if (r() < 0.34) {
        const e = cupped(p);
        s.tube(
          [e, e.clone().add(V(0, 0.006, 0)), e.clone().add(V(0, 0.013, 0))],
          (t) => [0.004, 0.0075, 0.002][Math.round(t * 2)],
          level ? 3 : 5,
          () => ({ colour: TEAL, glow: 1, thin: 1, sway: Math.min(1, p.y * 0.55), rough: 0.3 }),
        );
      }
      continue;
    }
    const wide = 0.3 + r() * 0.22;
    twigs.push([p, a + wide * (r() < 0.5 ? 0.4 : 1), next, Math.min(1, along + 0.13)]);
    if (r() < 0.86) twigs.push([p, a - wide * (r() < 0.5 ? 1 : 0.6), next * 0.92, Math.min(1, along + 0.13)]);
  }
  return s.done();
}

function pipes(seed: number, level: number): THREE.InstancedBufferGeometry {
  const r = dice(seed),
    s = new Shape(),
    n = 11 + Math.floor(r() * 4),
    sides = level ? 12 : 44,
    parts = level ? 6 : 16,
    foot = [0.34, 0.17, 0.13],
    body = [0.62, 0.33, 0.23],
    lip = [0.9, 0.7, 0.52];
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + r() * 0.7,
      far = k ? 0.075 + 0.062 * Math.sqrt(k) * (0.85 + r() * 0.4) : 0,
      tall = k === 0 ? 0.97 : k < 4 ? 0.48 + 0.3 * r() : 0.14 + 0.26 * r() * (1.2 - k / n),
      thick = 0.024 + tall * 0.036 + 0.012 * r(),
      lean = far * 0.55,
      x = Math.cos(a) * far,
      z = Math.sin(a) * far,
      turn = r() * 9,
      ribs = 11,
      shade = r(),
      points: THREE.Vector3[] = [];
    for (let i = 0; i <= parts; i++) {
      const t = i / parts;
      points.push(
        V(
          x + Math.cos(a) * lean * t * t + 0.012 * tall * Math.sin(t * 5 + turn),
          -0.05 + (tall + 0.05) * t,
          z + Math.sin(a) * lean * t * t + 0.012 * tall * Math.cos(t * 4 + turn),
        ),
      );
    }
    const wide = (t: number) =>
      thick *
      (0.52 +
        0.7 * Math.sin(Math.min(1, t * 1.05) * 1.75) ** 1.3 +
        0.5 * Math.exp(-t * 14) +
        0.75 * Math.max(0, (t - 0.72) / 0.28) ** 2.4);
    const rib = (b: number) => 0.5 + 0.5 * Math.sin(b * ribs),
      lumps = (t: number, b: number) =>
        0.96 +
        0.075 * rib(b + 0.12 * Math.sin(t * 6 + turn)) +
        0.05 * Math.sin(b * 2 + turn + t * 3) +
        (level ? 0 : 0.014 * Math.sin(t * 58 + 1.5 * Math.sin(b * 3 + turn))),
      before = s.count;
    const rows = s.tube(
      points,
      wide,
      sides,
      (t, b) => ({
        colour: mixed(
          mixed(mixed(foot, body, Math.min(1, t * 1.6)), [0.44, 0.24, 0.24], shade * 0.7),
          lip,
          Math.min(1, 0.85 * t ** 5 + 0.2 * rib(b) * t),
        ),
        thin: 0.1 + 0.85 * t ** 3,
        sway: 0.05 * t * t,
        rough: 0.82,
        open: (0.4 + 0.6 * t) * (0.7 + 0.3 * rib(b)),
      }),
      { cap: false, lumps },
    );
    const deep = Math.min(0.2, tall * 0.55) / (tall + 0.05),
      on = (d: number) => {
        const f = (1 - d * deep) * parts,
          i = Math.min(parts - 1, Math.floor(f));
        return points[i].clone().lerp(points[i + 1], f - i);
      };
    const steps = level ? [0, 0.3, 1] : [0, 0.08, 0.22, 0.45, 0.72, 1],
      base = s.count,
      at = (t: number) => steps[Math.round(t * (steps.length - 1))];
    const down = s.tube(
        steps.map(on),
        (t) => wide(1 - at(t) * deep) * (0.95 - 0.12 * Math.min(1, at(t) * 3)),
        sides,
        (t) => ({
          colour: mixed(lip, [0.2, 0.44, 0.38], Math.min(1, at(t) * 1.3)),
          thin: 0.6,
          sway: 0.05,
          glow: Math.max(0, at(t) * 1.2 - 0.22) * 0.8,
          rough: 0.55,
          open: 1 - 0.85 * at(t),
        }),
        { cap: true, lumps: (t, b) => lumps(1 - at(t) * deep, -b) },
      ),
      twin = (q: number) => down[0][sides - q];
    for (let i = base; i < s.count; i++) for (let c = 0; c < 3; c++) s.n[i * 3 + c] *= -1;
    const w = points[parts]
      .clone()
      .sub(points[parts - 1])
      .normalize();
    for (let q = 0; q <= sides; q++) {
      const b = (q / sides) * 6.2832,
        up = wide(1) * (0.1 * Math.sin(b * 3 + turn) + 0.07 * Math.sin(b * 5 - turn) + 0.05 * rib(b));
      for (const id of [rows[parts][q], twin(q)]) {
        s.p[id * 3] += w.x * up;
        s.p[id * 3 + 1] += w.y * up;
        s.p[id * 3 + 2] += w.z * up;
      }
    }
    for (let q = 0; q < sides; q++)
      s.i.push(rows[parts][q], rows[parts][q + 1], twin(q), rows[parts][q + 1], twin(q + 1), twin(q));
    s.smooth(before);
  }
  return s.done();
}

function reeds(seed: number, level: number): THREE.InstancedBufferGeometry {
  const r = dice(seed),
    s = new Shape(),
    n = level ? 7 : 17,
    low = [0.17, 0.13, 0.11],
    high = [0.4, 0.3, 0.17];
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28,
      d = Math.sqrt(r()) * 0.17,
      tall = 0.45 + 0.55 * r(),
      way = V(Math.cos(a) * (0.05 + 0.22 * r()), 1, Math.sin(a) * (0.05 + 0.22 * r())).normalize(),
      from = V(Math.cos(a) * d, -0.12, Math.sin(a) * d),
      c = r();
    s.blade(
      from,
      way,
      tall + 0.1,
      level ? 0.015 : 0.0085,
      0.1 + r() * 0.35,
      level ? 2 : 5,
      (t) => ({
        colour: mixed(low, mixed(high, [0.3, 0.15, 0.14], c), t),
        thin: 0.7 * t,
        sway: t * t * tall * 0.9 + 0.02,
        rough: 0.5,
        open: 0.35 + 0.65 * t,
      }),
      r() * 3,
    );
    if (r() < (level ? 0.2 : 0.26)) {
      const h = tall * (0.75 + r() * 0.4),
        e = [0, 0.5, 1].map((t) =>
          V(from.x + way.x * h * t * 1.1, -0.12 + (h + 0.12) * t, from.z + way.z * h * t * 1.1),
        ),
        sway = (t: number) => t * t * h * 0.8;
      s.tube(
        e,
        () => (level ? 0.004 : 0.0026),
        3,
        (t) => ({ colour: mixed(low, high, t), sway: sway(t), rough: 0.6, open: 0.4 + 0.6 * t }),
        { cap: false },
      );
      const b = e[2],
        at = level ? [0, 0.3, 0.7, 1] : [0, 0.1, 0.26, 0.46, 0.66, 0.84, 0.95, 1],
        bud = (t: number) => 0.0011 + 0.0062 * Math.sin(Math.PI * at[Math.round(t * (at.length - 1))] ** 0.8) ** 0.8,
        from_ = s.count;
      s.tube(
        at.map((y) => V(b.x + way.x * y * 0.07, b.y + y * 0.07, b.z + way.z * y * 0.07)),
        bud,
        level ? 4 : 9,
        (t) => ({
          colour: mixed([0.24, 0.42, 0.33], TEAL, at[Math.round(t * (at.length - 1))]),
          glow: 0.12 + 0.88 * at[Math.round(t * (at.length - 1))] ** 1.6,
          thin: 1,
          sway: sway(1),
          rough: 0.42,
        }),
      );
      if (!level) s.smooth(from_);
    }
  }
  return s.done();
}

function cushion(seed: number, level: number): THREE.InstancedBufferGeometry {
  const r = dice(seed),
    s = new Shape(),
    n = level ? 5 : 11,
    tones = [
      [0.33, 0.16, 0.15],
      [0.4, 0.24, 0.15],
      [0.26, 0.22, 0.14],
      [0.46, 0.29, 0.18],
    ],
    one = Math.floor(r() * 4);
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + r(),
      d = k ? 0.16 + 0.1 * Math.sqrt(k) : 0,
      w = k ? 0.16 + 0.16 * r() : 0.36,
      h = w * (0.75 + 0.7 * r()),
      x = Math.cos(a) * d * 1.5,
      z = Math.sin(a) * d * 1.5,
      rows = level ? 3 : 6,
      sides = level ? 6 : 12,
      c = tones[(one + (r() < 0.25 ? 1 : 0)) % 4],
      turn = r() * 9,
      list: number[][] = [];
    for (let j = 0; j <= rows; j++) {
      const b = (j / rows) * 1.75,
        row: number[] = [];
      for (let i = 0; i <= sides; i++) {
        const u = (i / sides) * 6.2832,
          k2 = 1 + 0.07 * Math.sin(u * 5 + turn) * Math.sin(b * 4) + 0.05 * Math.sin(u * 3 - turn),
          q = V(Math.sin(b) * Math.cos(u), Math.cos(b), Math.sin(b) * Math.sin(u));
        row.push(
          s.point(V(x + q.x * w * k2, q.y * h * k2, z + q.z * w * k2), V(q.x * h, q.y * w, q.z * h).normalize(), {
            colour: mixed(c, [0.6, 0.42, 0.27], 0.35 * (1 - j / rows)),
            thin: 0.25,
            sway: 0.04 * Math.max(0, q.y),
            rough: 0.45,
            open: 0.35 + 0.65 * Math.max(0, q.y),
          }),
        );
      }
      list.push(row);
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < sides; i++)
        s.i.push(list[j][i], list[j][i + 1], list[j + 1][i], list[j][i + 1], list[j + 1][i + 1], list[j + 1][i]);
    if (!level && r() < 0.55)
      for (let m = 0; m < 5; m++) {
        const b = 0.25 + r() * 0.75,
          u = r() * 6.28,
          q = V(Math.sin(b) * Math.cos(u), Math.cos(b), Math.sin(b) * Math.sin(u)),
          p = V(x + q.x * w, q.y * h, z + q.z * w);
        s.tube(
          [0, 0.02, 0.045].map((t) => p.clone().addScaledVector(q, t)),
          (t) => [0.02, 0.024, 0.008][Math.round(t * 2)],
          6,
          () => ({ colour: TEAL, glow: 0.9, thin: 1, rough: 0.3 }),
        );
      }
  }
  return s.done();
}

function tuft(seed: number, level: number): THREE.InstancedBufferGeometry {
  const r = dice(seed),
    s = new Shape(),
    n = level ? 9 : 26,
    low = [0.36, 0.24, 0.15],
    high = [0.8, 0.62, 0.38];
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28,
      d = r() * 0.1,
      out = 0.25 + r() * 0.9,
      c = r() * 0.5;
    s.blade(
      V(Math.cos(a) * d, -0.04, Math.sin(a) * d),
      V(Math.cos(a) * out, 1, Math.sin(a) * out).normalize(),
      0.55 + r() * 0.55,
      level ? 0.02 : 0.0085,
      0.3 + r() * 0.9,
      level ? 2 : 4,
      (t) => ({
        colour: mixed(low, mixed(high, [0.62, 0.36, 0.22], c), t),
        thin: 0.8,
        sway: t * t * 0.75,
        rough: 0.6,
        open: 0.4 + 0.6 * t,
      }),
      r() * 3,
    );
  }
  return s.done();
}

function crystals(seed: number, level: number): THREE.InstancedBufferGeometry {
  const r = dice(seed),
    s = new Shape(),
    n = level ? 13 : 34,
    tallest = level ? 4 : 6,
    glass = [0.1, 0.25, 0.23],
    pale = [0.4, 0.62, 0.55];
  {
    const rows = level ? 4 : 9,
      sides = level ? 9 : 26,
      turn = r() * 9,
      list = [],
      bump = (u: number, b: number) =>
        0.5 * Math.sin(u * 3 + turn) +
        0.3 * Math.sin(u * 5 - turn + b * 5) +
        0.25 * Math.sin(u * 9 + b * 11) +
        0.2 * Math.sin(u * 14 - b * 9 + turn);
    for (let j = 0; j <= rows; j++) {
      const b = j / rows,
        row: number[] = [];
      for (let i = 0; i <= sides; i++) {
        const u = (i / sides) * 6.2832,
          k = 1 + 0.16 * bump(u, b) * b,
          d = 0.46 * b * k,
          h = 0.13 * (1 - b ** 2.2) * (1 + 0.5 * bump(u, b * 2) * b) - 0.05 * b - 0.2 * b ** 9;
        row.push(
          s.point(V(Math.cos(u) * d, h, Math.sin(u) * d), UP, {
            colour: mixed([0.42, 0.34, 0.28], [0.6, 0.49, 0.39], 0.5 + 0.4 * bump(u * 1.5, b * 3)),
            rough: 0.95,
            open: 0.5 + 0.4 * b,
          }),
        );
      }
      list.push(row);
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < sides; i++)
        s.i.push(list[j][i], list[j][i + 1], list[j + 1][i], list[j][i + 1], list[j + 1][i + 1], list[j + 1][i]);
    s.smooth(0);
  }
  for (let k = 0; k < n; k++) {
    const large = k < tallest,
      a = k * 2.4 + r() * 0.8,
      far = large ? 0.055 * Math.sqrt(k) : 0.09 + 0.23 * Math.sqrt((k - tallest + 1) / n) * (0.7 + 0.6 * r()),
      out = far * (large ? 2.6 : 3.4) + (r() - 0.5) * 0.22,
      tall = k ? (large ? 0.38 + 0.42 * r() : (0.09 + 0.2 * r() * r()) * (1.25 - far * 1.7)) : 1;
    const w = tall * (large ? 0.085 + 0.045 * r() : 0.16 + 0.1 * r()),
      way = V(Math.cos(a) * out, 1, Math.sin(a) * out).normalize(),
      side = V(1, 0, 0).addScaledVector(way, -way.x).normalize(),
      other = V().crossVectors(way, side),
      from = V(Math.cos(a) * far, 0.08 * (1 - (far / 0.46) ** 2) - 0.02 - 0.04 * tall, Math.sin(a) * far),
      turn = r() * 6,
      long = 0.72 + 0.16 * r(),
      milk = r();
    const widths = Array.from({ length: 6 }, () => 0.78 + 0.34 * r()),
      ring = (h: number, f: number) =>
        widths.map((v, i) => {
          const u = (i / 6) * 6.2832 + turn,
            q = w * f * v;
          return from
            .clone()
            .addScaledVector(way, h)
            .addScaledVector(side, Math.cos(u) * q)
            .addScaledVector(other, Math.sin(u) * q);
        });
    const foot = ring(0, 0.94),
      neck = ring((tall + 0.08) * long, 1),
      tip = from
        .clone()
        .addScaledVector(way, tall + 0.08)
        .addScaledVector(side, w * (r() - 0.5) * 0.9)
        .addScaledVector(other, w * (r() - 0.5) * 0.9);
    for (const q of neck) q.addScaledVector(way, (r() - 0.5) * w * 0.9);
    const mat = (t: number, f: number) => ({
      colour: mixed(
        mixed([0.22, 0.2, 0.16], glass, Math.min(1, t * 4 + 0.25)),
        pale,
        Math.min(1, t * t * (0.5 + 0.5 * milk) + f),
      ),
      thin: 0.8,
      glow: (large ? 0.46 : 0.3) * (1 - t) ** 1.6 * Math.min(1, t * 5 + 0.5),
      rough: 0.08 + 0.1 * milk,
      open: 0.3 + 0.7 * t,
    });
    const face = (points: THREE.Vector3[], ts: number[], f: number) => {
      const m = V()
          .crossVectors(V().subVectors(points[1], points[0]), V().subVectors(points[2], points[0]))
          .normalize(),
        ids = points.map((p, i) => s.point(p, m, mat(ts[i], f)));
      for (let i = 2; i < ids.length; i++) s.i.push(ids[0], ids[i - 1], ids[i]);
    };
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6,
        f = r() * 0.16;
      face([foot[j], foot[i], neck[i], neck[j]], [0, 0, 0.8, 0.8], f);
      face([neck[j], neck[i], tip], [0.8, 0.8, 1], f + 0.1);
    }
  }
  return s.done();
}

export const KINDS: Record<Kind, PlantKind> = {
  tree: { make: tree, shapes: 3, near: 34, far: 1e9 },
  fan: { make: fan, shapes: 3, near: 16, far: 120 },
  pipes: { make: pipes, shapes: 2, near: 26, far: 1e9 },
  reeds: { make: reeds, shapes: 3, near: 13, far: 85 },
  cushion: { make: cushion, shapes: 3, near: 9, far: 46 },
  tuft: { make: tuft, shapes: 2, near: 10, far: 62 },
  crystals: { make: crystals, shapes: 3, near: 20, far: 150 },
};
