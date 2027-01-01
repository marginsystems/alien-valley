import { Vector3 } from 'three';
import { clamp, lerp, smooth, seeded } from './random.ts';
import { sculpt } from './flesh.ts';
import { createRig } from './rig.ts';
import { mould } from './mould.ts';
import { display } from './morphology.ts';
import { lashes } from './lashes.ts';
import type { Body, Bytes, Eye, Floats, Indices, Plan, Triple } from './types.ts';
import type { Walker } from './walker.ts';

type Numbers = Floats | Bytes | Indices;

interface Store {
  readonly length: number;
  push(...numbers: number[]): unknown;
}

export interface Growth {
  position: Store;
  normal: Store;
  tone: Store;
  part: Store;
  grain: Store;
  bone: Store;
  weight: Store;
  index: Store;
  sheets?: number[];
}

export type Share = readonly [bone: number, weight: number];

export interface TubeOptions {
  bone?: number;
  weights?: (p: Vector3) => Share[];
  rings?: number;
  sides?: number;
  long?: number;
  flat?: number;
  side?: Vector3;
  horn?: number;
  thin?: number;
  wet?: (t: number) => number;
  foot?: boolean;
}

type Radius = (t: number) => number;

export interface Tubes {
  hard: (points: Vector3[], rad: Radius, o?: TubeOptions) => void;
  bothSides: (points: Vector3[], rad: Radius, o: TubeOptions, right?: TubeOptions) => void;
}

interface Nearby {
  c: Int32Array;
  n: number;
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z),
  SHADE = [0.018, 0.05, 0.12, 0.22],
  SHARE = [0.34, 0.32, 0.26, 0.2];

class Row<A extends Numbers> {
  declare all: A;
  declare length: number;

  constructor(Kind: new (length: number) => A, room: number) {
    this.all = new Kind(Math.ceil(room));
    this.length = 0;
  }
  push(a: number, b?: number, c?: number, d?: number, e?: number, f?: number) {
    const n = arguments.length,
      at = this.length;
    if (at + n > this.all.length) {
      const old = this.all;
      this.all = new (old.constructor as new (length: number) => A)(Math.ceil(old.length * 1.25) + n);
      this.all.set(old);
    }
    const { all }: { all: Numbers } = this;
    all[at] = a;
    if (n > 1) {
      all[at + 1] = b!;
      if (n > 2) {
        all[at + 2] = c!;
        if (n > 3) {
          all[at + 3] = d!;
          if (n > 4) {
            all[at + 4] = e!;
            all[at + 5] = f!;
          }
        }
      }
    }
    this.length = at + n;
  }
  done() {
    const all = this.all.slice(0, this.length) as A;
    this.all = null!;
    return all;
  }
}

export function assemble(plan: Plan, walker: Walker): Body {
  const rig = createRig(plan, walker),
    f = sculpt(plan, walker, rig),
    { pos, index, total, count, one, data } = f;
  const H = plan.height,
    D = plan.depth,
    L = plan.head.length,
    r = seeded(plan.seed ^ 0x1234),
    upright = plan.stance === 'upright' || plan.stance === 'column';
  const segs = rig.segments(walker),
    bones = rig.bones,
    nb = bones.length;
  const thick = bones.map((b) =>
    b.part === 'spine'
      ? D * 0.52
      : b.part === 'neck'
        ? f.neckR * lerp(1.05, 0.8, b.i / plan.neck.n)
        : b.part === 'head'
          ? L * 0.3
          : b.part === 'tail'
            ? Math.max(
                H * 0.01,
                plan.extras.club && b.i === plan.tail.n - 1 ? D * 0.2 : 0,
                f.tailR * (plan.tail.heavy ? 1 - (b.i / plan.tail.n) * 0.85 : lerp(1, 0.42, b.i / plan.tail.n)),
              )
            : b.part === 'leg'
              ? [
                  plan.girdles[b.k >> 1].thigh * 1.25,
                  plan.girdles[b.k >> 1].shank,
                  plan.girdles[b.k >> 1].bony,
                  Math.max(
                    plan.girdles[b.k >> 1].bony,
                    plan.girdles[b.k >> 1].toe * (plan.stance === 'column' || plan.stance === 'arch' ? 0 : 0.55),
                  ),
                ][b.seg]
              : 0,
  );
  const twin = bones.map((b, i) =>
    b.part === 'leg'
      ? rig.ids.legs[b.k ^ 1][b.seg]
      : b.part === 'lid' || b.part === 'ear'
        ? bones.findIndex((o) => o.part === b.part && o.e === b.e && o.side === -b.side)
        : i,
  );

  const dist = new Float32Array(count),
    around = (room: number, reach: number, far: number) => {
      const lists = new Map<number, Nearby>();
      return (x: number, y: number, z: number) => {
        const i = Math.floor(x / room),
          j = Math.floor(y / room),
          k = Math.floor(z / room),
          key = (i + 512) * 1048576 + (j + 512) * 1024 + k + 512;
        let l = lists.get(key);
        if (l) return l;
        const cx = Math.abs((i + 0.5) * room),
          cy = (j + 0.5) * room,
          cz = (k + 0.5) * room;
        let m = 1e9;
        for (let q = 0; q < count; q++) {
          dist[q] = one(q, cx, cy, cz);
          if (dist[q] < m) m = dist[q];
        }
        const c: number[] = [];
        for (let q = 0; q < count; q++) if (dist[q] < Math.max(m, 0) + reach + data[q * 14 + 9]) c.push(q);
        l = { c: f.listed(c, cx, cy, cz, room * 0.8661 + far), n: c.length };
        lists.set(key, l);
        return l;
      };
    };
  const near = around(H * 0.05, H * 0.125, H * 0.0501 + Math.max(H, L) * 0.0061),
    about = around(H * 0.16, H * 0.28, H * 0.2201);

  const normal = new Float32Array(total * 3),
    tone = new Float32Array(total * 4),
    part = new Float32Array(total * 4),
    grain = new Float32Array(total * 3);
  let weight = new Float32Array(total * nb);
  const joints: [Vector3, number, number][] = [];
  for (const l of walker.legs)
    if (l.side > 0)
      joints.push(
        [l.knee, l.g.shank * 1.5, l.g.knee],
        [l.ankle, l.g.bony * 1.6, -l.g.knee],
        [l.ball, l.g.bony * 1.3, 0],
        [
          v(
            l.hip.x * 0.7,
            l.hip.y - l.g.thigh * (upright ? 1.4 : 0.6),
            l.hip.z + l.g.thigh * (l.g.kind === 'fore' ? -1.2 : 1.4),
          ),
          l.g.thigh * 1.3,
          0,
        ],
      );
  const tails = rig.ids.tail.length;
  const h = [0, 0, 0],
    dirV = v(0, 0, 0),
    ab = v(0, 0, 0),
    ap = v(0, 0, 0);
  const some = bones.map((b, i) => i).filter((i) => thick[i]),
    nl = some.length,
    ln = new Float64Array(nl * 9);
  some.forEach((i, q) => {
    const { a, b } = segs[i],
      k = bones[i];
    ln.set(
      [
        i,
        a.x,
        a.y,
        a.z,
        b.x - a.x,
        b.y - a.y,
        b.z - a.z,
        thick[i],
        k.part === 'leg' ? (k.side > 0 ? 1 : 2) : k.part === 'spine' || k.part === 'neck' || k.part === 'head' ? -1 : 0,
      ],
      q * 9,
    );
  });
  for (let i = 0; i < total; i++) {
    const x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2],
      near1 = near(x, y, z),
      { c, n } = near1;
    f.inHead(x, y, z, h);
    const onHead = h[2] > -0.05 && Math.abs(h[1]) < 0.55 && Math.abs(h[0]) < 0.6,
      e = onHead ? L * 0.0035 : H * 0.0035;
    const n0 = f.full(x + e, y - e, z - e, c, n),
      n1 = f.full(x - e, y - e, z + e, c, n),
      n2 = f.full(x - e, y + e, z - e, c, n),
      n3 = f.full(x + e, y + e, z + e, c, n);
    let nx = n0 - n1 - n2 + n3,
      ny = n2 + n3 - n0 - n1,
      nz = n1 + n3 - n0 - n2;
    if (x === 0) nx = 0;
    const q = 1 / (Math.hypot(nx, ny, nz) || 1);
    nx *= q;
    ny *= q;
    nz *= q;
    normal[i * 3] = nx;
    normal[i * 3 + 1] = ny;
    normal[i * 3 + 2] = nz;
    let shut = 0;
    {
      const far = about(x, y, z);
      for (let k = 0; k < 4; k++) {
        const d = SHADE[k] * H,
          l = k > 1 ? far : near1;
        shut += SHARE[k] * clamp((d - f.field(x + nx * d, y + ny * d, z + nz * d, l.c, l.n)) / d, 0, 1);
      }
    }
    const dip = f.lines.at(Math.abs(x), y, z) / (onHead ? L * 0.012 : H * 0.014),
      open = Math.pow(clamp(1 - shut * 1.15, 0, 1), 1.25) * (1 - (onHead ? 0.4 : 0.24) * clamp(-dip, 0, 1));
    let legness = 0,
      sum = 0;
    dirV.set(0, 0, 0);
    let gx = 0,
      gy = 0,
      gz = 0;
    const side0 = 0,
      side1 = smooth(-D * 0.004, D * 0.2, x);
    for (let q = 0; q < nl; q++) {
      const o = q * 9,
        b = ln[o],
        ax = ln[o + 1],
        ay = ln[o + 2],
        az = ln[o + 3],
        bx = ln[o + 4],
        by = ln[o + 5],
        bz = ln[o + 6],
        th = ln[o + 7],
        kind = ln[o + 8],
        px = x - ax,
        py = y - ay,
        pz = z - az,
        bb = bx * bx + by * by + bz * bz;
      let t = (px * bx + py * by + pz * bz) / bb;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - bx * t,
        dy = py - by * t,
        dz = pz - bz * t,
        r2 = (th * th) / Math.max(dx * dx + dy * dy + dz * dz, th * th * 0.0144);
      if (r2 < 0.008) continue;
      let w = r2 * r2 * Math.sqrt(r2);
      if (kind > 1) w *= side0;
      else if (kind > 0) w *= side1;
      weight[i * nb + b] = w;
      sum += w;
      if (kind > 0) legness += w;
      const g = (w * (kind < 0 ? -1 : 1)) / Math.sqrt(bb);
      gx += bx * g;
      gy += by * g;
      gz += bz * g;
    }
    dirV.set(gx, gy, gz);
    if (tails) {
      let near = 1e9,
        at = 0,
        own = 0;
      rig.ids.tail.forEach((b, k) => {
        const { a, b: e } = segs[b];
        ab.subVectors(e, a);
        ap.set(x - a.x, y - a.y, z - a.z);
        const t = clamp(ap.dot(ab) / ab.lengthSq(), 0, 1),
          d = ap.addScaledVector(ab, -t).length() / thick[b];
        own += weight[i * nb + b];
        if (d < near) {
          near = d;
          at = k + t;
        }
      });
      const k = own > 0 ? smooth(1.9, 1.25, near) * smooth(0.35, 1.2, at) : 0;
      if (k > 0) {
        for (let b = 0; b < nb; b++) if (bones[b].part !== 'tail') weight[i * nb + b] *= 1 - k;
        legness *= 1 - k;
        sum = own + (sum - own) * (1 - k);
      }
    }
    for (let b = 0; b < nb; b++) weight[i * nb + b] /= sum;
    legness /= sum;
    if (onHead) {
      const id = rig.ids,
        hw = weight[i * nb + id.head];
      const low = smooth(0.012, -0.012, h[1] - f.mouthLine(h[2], Math.abs(h[0]))),
        jaw = hw * low * smooth(0.08, 0.42, h[2]) * smooth(-0.6, -0.2, -Math.abs(h[0]));
      weight[i * nb + id.jaw] = jaw;
      weight[i * nb + id.head] -= jaw;
      f.eyes.forEach((o, k) => {
        const ex = x - o.p.x,
          ey = y - o.p.y,
          ez = z - o.p.z,
          s = Math.hypot(ex, ey, ez) / o.r;
        if (s > 1.7) return;
        const a = (ex * o.out.x + ey * o.out.y + ez * o.out.z) / o.r,
          b = (ex * o.up.x + ey * o.up.y + ez * o.up.z) / o.r;
        const lid =
          smooth(1.5, 0.8, Math.atan2(b, a)) * smooth(0.02, 0.2, b) * smooth(1.62, 1.28, s) * smooth(-0.2, 0.2, a);
        if (lid > 0) {
          const b0 = id.lids[k * 2];
          for (let b = 0; b < nb; b++) weight[i * nb + b] *= 1 - lid;
          weight[i * nb + b0] += lid;
        }
        part[i * 4 + 1] = Math.max(part[i * 4 + 1], smooth(1.27, 1.04, s) * smooth(-0.3, 0.1, a));
      });
      const lipE = Math.abs(h[1] - f.mouthLine(h[2], Math.abs(h[0]))),
        ns = Math.hypot(Math.abs(h[0]) - f.nostril[0], h[1] - f.nostril[1] + 0.02, h[2] - f.nostril[2] + 0.03);
      part[i * 4 + 1] = Math.max(
        part[i * 4 + 1],
        smooth(0.02, 0.004, lipE) * smooth(plan.head.gape, plan.head.gape + 0.1, h[2]) * 0.8,
        smooth(0.055, 0.02, ns),
        smooth(0.8, 0.92, h[2]) * 0.35 * (plan.head.beak ? 0 : 1),
      );
    }
    let d0 = 1e9,
      d1 = 1e9,
      soft = 0;
    for (let q = 0; q < n * 3; q += 3) {
      const o = f.info[c[q]],
        d = f.dist1(c, q, Math.abs(x), y, z);
      if (o.horn) d1 = Math.min(d1, d);
      else d0 = Math.min(d0, d);
      if (o.soft && d < H * 0.01) soft = 1;
    }
    part[i * 4] = smooth(-H * 0.004, H * 0.004, d0 - d1);
    const spineY = f.table[clamp(Math.round((z - f.z0) / f.dz), 0, f.N) * 4],
      under = (y - spineY) / D;
    part[i * 4 + 3] = Math.max(soft, (1 - legness) * smooth(-0.35, -0.7, under) * (z > f.z0 && z < f.z1 ? 1 : 0) * 0.8);
    const body = clamp(0.5 + 0.34 * ny + 0.55 * (under + 0.16), 0, 1),
      limb = clamp(0.5 + 0.22 * nx + 0.14 * ny, 0, 1);
    tone[i * 4] = open;
    const headness = smooth(0, 0.3, h[2]) * smooth(0.55, 0.38, Math.abs(h[1])) * smooth(0.6, 0.45, Math.abs(h[0])),
      neckness = clamp((z - f.z1 + D * 0.3) / (D * 0.5), 0, 1),
      nape = clamp(0.5 + 0.55 * ny, 0, 1);
    tone[i * 4 + 1] = lerp(
      lerp(lerp(body, nape, neckness), clamp(0.54 + 0.42 * ny + h[1] * 0.4, 0, 1), headness),
      limb,
      clamp(legness * 1.2, 0, 1),
    );
    let fold = 0;
    for (const [p, R, back] of joints) {
      const dx = x - p.x,
        dy = y - p.y,
        dz = z - p.z,
        d = Math.sqrt(dx * dx + dy * dy + dz * dz) / R;
      if (d < 2.2)
        fold = Math.max(fold, Math.exp(-d * d * 0.9) * (back ? clamp(0.55 - ((back * dz) / R) * 0.5, 0.2, 1) : 0.7));
    }
    fold = Math.max(
      fold,
      smooth(0.42, 0.12, open) * 0.7,
      Math.exp(-(((z - f.z1) / (f.neckR * 0.9)) ** 2)) * (1 - legness) * 0.45,
    );
    tone[i * 4 + 2] = fold;
    const legY = y / (0.62 * H);
    tone[i * 4 + 3] = clamp(lerp(1, legY, clamp(legness * 1.4, 0, 1)), 0, 1);
    dirV.addScaledVector(ab.set(nx, ny, nz), -(dirV.x * nx + dirV.y * ny + dirV.z * nz));
    if (dirV.lengthSq() < 1e-8) dirV.set(0, 0, -1);
    dirV.normalize();
    grain[i * 3] = dirV.x;
    grain[i * 3 + 1] = dirV.y;
    grain[i * 3 + 2] = dirV.z;
  }

  {
    const start = new Int32Array(total + 1),
      still = new Uint8Array(total);
    for (let t = 0; t < index.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const i = index[t + e],
          j = index[t + ((e + 1) % 3)];
        if (i <= j) {
          start[i + 1]++;
          start[j + 1]++;
        }
      }
    for (let i = 0; i < total; i++) {
      start[i + 1] += start[i];
      f.inHead(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], h);
      still[i] = h[2] > 0.05 && Math.abs(h[1]) < 0.5 ? 1 : 0;
    }
    const giver = new Int32Array(start[total]),
      at = start.slice(0, total);
    for (let t = 0; t < index.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = index[t + e],
          b = index[t + ((e + 1) % 3)];
        if (a > b) continue;
        giver[at[a]++] = b;
        giver[at[b]++] = a;
      }
    const words = Math.ceil(nb / 32),
      sum = new Float32Array(nb);
    let next = new Float32Array(total * nb),
      knows = new Int32Array(total * words),
      learnt = new Int32Array(total * words);
    const who = new Int32Array(nb);
    for (let i = 0; i < total; i++)
      for (let q = 0; q < nb; q++) if (weight[i * nb + q] !== 0) knows[i * words + (q >> 5)] |= 1 << (q & 31);
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 0; i < total; i++) {
        const o = i * nb,
          w = i * words,
          from = start[i],
          to = start[i + 1],
          k = 0.6 / (to - from || 1);
        let many = 0;
        let s = weight[o + rig.ids.jaw];
        for (const b of rig.ids.lids) s += weight[o + b];
        const fixed = still[i] || s > 0.001;
        for (let n = 0; n < words; n++) {
          let m = knows[w + n];
          if (!fixed) for (let e = from; e < to; e++) m |= knows[giver[e] * words + n];
          const lost = learnt[w + n] & ~m;
          learnt[w + n] = m;
          for (let b = m; b; b &= b - 1) who[many++] = n * 32 + 31 - Math.clz32(b & -b);
          for (let b = lost; b; b &= b - 1) next[o + n * 32 + 31 - Math.clz32(b & -b)] = 0;
        }
        if (fixed) {
          for (let n = 0; n < many; n++) next[o + who[n]] = weight[o + who[n]];
          continue;
        }
        for (let n = 0; n < many; n++) sum[n] = 0;
        for (let e = from; e < to; e++) {
          const g = giver[e] * nb;
          for (let n = 0; n < many; n++) sum[n] += weight[g + who[n]];
        }
        for (let n = 0; n < many; n++) {
          const q = o + who[n];
          next[q] = weight[q] * 0.4 + sum[n] * k;
        }
      }
      let t: Floats | Int32Array<ArrayBuffer> = weight;
      weight = next;
      next = t;
      t = knows;
      knows = learnt;
      learnt = t;
    }
  }

  const last = mould(plan, walker, f);
  last?.run(pos, normal, tone, part, total);

  const all = total * 2.1 + 4000,
    row = (n: number) => new Row<Floats>(Float32Array, all * n),
    out: Record<Exclude<keyof Growth, 'bone' | 'index' | 'sheets'>, Row<Floats>> & {
      bone: Row<Bytes>;
      index: Row<Indices>;
      sheets?: number[];
    } = {
      position: row(3),
      normal: row(3),
      tone: row(4),
      part: row(4),
      grain: row(3),
      bone: new Row<Bytes>(Uint8Array, all * 4),
      weight: row(4),
      index: new Row<Indices>(Uint32Array, index.length * 2.1 + 12000),
    };
  const best = [0, 0, 0, 0],
    w = [0, 0, 0, 0],
    top4 = (o: number, map: boolean) => {
      best.fill(0);
      w.fill(0);
      for (let q = 0; q < nb; q++) {
        const a = weight[o + q];
        if (a <= w[3]) continue;
        let k = 3;
        while (k > 0 && a > w[k - 1]) {
          w[k] = w[k - 1];
          best[k] = best[k - 1];
          k--;
        }
        w[k] = a;
        best[k] = q;
      }
      const s = w[0] + w[1] + w[2] + w[3];
      for (let k = 0; k < 4; k++) {
        out.bone.push(map ? twin[best[k]] : best[k]);
        out.weight.push(w[k] / s);
      }
    };
  const mirror = new Int32Array(total);
  for (const side of [1, -1])
    for (let i = 0; i < total; i++) {
      const mid = pos[i * 3] === 0;
      if (side < 0 && mid) {
        mirror[i] = i;
        continue;
      }
      if (side < 0) mirror[i] = out.position.length / 3;
      out.position.push(pos[i * 3] * side, pos[i * 3 + 1], pos[i * 3 + 2]);
      out.normal.push(normal[i * 3] * side, normal[i * 3 + 1], normal[i * 3 + 2]);
      for (let q = 0; q < 4; q++) {
        out.tone.push(tone[i * 4 + q]);
        out.part.push(part[i * 4 + q]);
      }
      out.grain.push(grain[i * 3] * side, grain[i * 3 + 1], grain[i * 3 + 2]);
      top4(i * nb, side < 0);
    }
  for (const i of index) out.index.push(i);
  for (let t = 0; t < index.length; t += 3)
    out.index.push(mirror[index[t]], mirror[index[t + 2]], mirror[index[t + 1]]);

  const { hard, bothSides } = tubes(out);
  for (const c of f.claws)
    if (c.nail)
      bothSides(
        c.points,
        (t) => c.r * Math.pow(Math.max(0, 1 - (1 - 2 * Math.min(0.5, t)) ** 2), 0.5) * (1 - 0.12 * t) + c.r * 0.02,
        { bone: rig.ids.legs[c.leg][c.seg], flat: 1, rings: 14, sides: 16, long: c.r * 3, foot: true, side: c.side },
        { bone: rig.ids.legs[c.leg ^ 1][c.seg] },
      );
    else {
      const long = c.points[0].distanceTo(c.points[2]);
      bothSides(
        c.points,
        (t) => c.r * Math.pow(1 - t, 0.62) + c.r * 0.03,
        { bone: rig.ids.legs[c.leg][c.seg], flat: 0.72, rings: 9, sides: 9, long, foot: true },
        { bone: rig.ids.legs[c.leg ^ 1][c.seg] },
      );
    }

  const { P } = f,
    hs = plan.head.skull,
    hb = plan.head.broad,
    x = plan.extras,
    hl = x.hornLength / L,
    hd = rig.ids.head;
  if (x.horns === 'swept')
    for (let k = 0; k < x.hornPairs; k++) {
      const s = 1 - k * 0.35,
        y = r.range(0.1, 0.7),
        o = r.range(0.15, 0.5);
      bothSides(
        [
          P(hb * 0.2, hs * 0.28, 0.2 - k * 0.1),
          P(hb * 0.34 + hl * o * 0.35 * s, hs * 0.5 + hl * 0.28 * s, 0.1 - k * 0.12 - hl * 0.12),
          P(hb * 0.4 + hl * o * s, hs * 0.5 + hl * (0.4 + y * 0.4) * s, -hl * 0.55 * s),
          P(hb * 0.36 + hl * o * 0.9 * s, hs * 0.5 + hl * (0.45 + y) * s, -hl * 0.95 * s),
        ],
        (t) => L * 0.062 * s * Math.pow(1 - t, 0.75) + L * 0.004,
        { bone: hd, rings: 30, sides: 16, long: x.hornLength },
      );
    }
  if (x.horns === 'brow')
    bothSides(
      [
        P(hb * 0.16, hs * 0.04, 0.355),
        P(hb * 0.42, hs * 0.52, 0.37),
        P(hb * 0.5, hs * 0.6 + hl * 0.35, 0.42 + hl * 0.16),
      ],
      (t) => L * 0.046 * Math.pow(1 - t, 0.8) + L * 0.003,
      { bone: hd, rings: 18, sides: 12, long: x.hornLength * 0.5 },
    );
  if (x.horns === 'nose')
    hard(
      [P(0, 0.02, 0.74), P(0, 0.12 + hl * 0.3, 0.77), P(0, 0.14 + hl * 0.75, 0.68 + hl * 0.05)],
      (t) => L * 0.07 * Math.pow(1 - t, 0.7) + L * 0.004,
      { bone: hd, rings: 24, sides: 16, long: x.hornLength * 0.8, flat: 0.8 },
    );

  if (plan.head.tusks) {
    const t = plan.head.tusks,
      w = plan.head.snoutWide * 0.5,
      y = f.mouthLine(0.76);
    bothSides(
      [
        P(w * 0.62, y - 0.01, 0.7),
        P(w * 1.12, y - 0.02 + t * 0.1, 0.74 + t * 0.25),
        P(w * 1.25, y + t * 0.62, 0.76 + t * 0.42),
      ],
      (q) => L * 0.03 * Math.pow(1 - q, 0.6) + L * 0.002,
      { bone: rig.ids.jaw, rings: 16, sides: 12, long: t * L },
    );
  }
  const chain = [...rig.ids.tail.slice().reverse(), ...rig.ids.spine, ...rig.ids.neck],
    links = chain.map((b) => segs[b]);
  const ride = (p: Vector3) => {
    const w = chain
        .map((b, i) => {
          const s = links[i],
            q = s.a.clone().add(s.b).multiplyScalar(0.5);
          return [b, Math.pow(1 / Math.max(0.02 * H, Math.hypot(p.z - q.z, (p.y - q.y) * 0.5)), 4)] as const;
        })
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      s = w.reduce((a, q) => a + q[1], 0);
    return w.map((q) => [q[0], q[1] / s] as const);
  };
  const topOf = (z: number) => {
    let y = f.table[clamp(Math.round((z - f.z0) / f.dz), 0, f.N) * 4] + D;
    for (let i = 0; i < 60; i++) {
      const d = f.field(0, y, z, f.all, count);
      if (d < H * 0.001) break;
      y -= Math.max(d * 0.8, H * 0.001);
    }
    return y + (last ? last.lift(y, z) : 0);
  };
  const from = f.z0 + D * 0.1,
    to = f.z1 - f.neckR * 0.2,
    long = to - from,
    rh = x.ridgeHeight;
  if (x.ridge === 'spines' || x.ridge === 'plates') {
    const n = Math.round(clamp(long / (D * (x.ridge === 'plates' ? 0.3 : 0.17)), 8, 26));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        z = lerp(from, to, t),
        y = topOf(z),
        s = rh * (0.35 + 0.65 * Math.sin(Math.PI * Math.pow(t, 0.85))) * r.range(0.9, 1.1),
        w = ride(v(0, y, z)),
        lean = -s * 0.35,
        wide = x.ridge === 'plates';
      const sx = wide ? (i % 2 ? 1 : -1) * D * 0.06 : 0;
      hard(
        [v(sx * 0.5, y - s * 0.18, z + s * 0.05), v(sx, y + s * 0.4, z + lean * 0.3), v(sx * 1.7, y + s, z + lean)],
        (q) =>
          (wide
            ? s * 0.42 * Math.pow(Math.sin(Math.PI * clamp(0.18 + q * 0.82, 0, 1)), 0.8)
            : s * 0.17 * Math.pow(1 - q, 0.8)) +
          s * 0.006,
        {
          weights: () => w,
          flat: wide ? 0.16 : 0.7,
          rings: wide ? 14 : 12,
          sides: wide ? 14 : 9,
          long: s,
          horn: wide ? 0.85 : 1,
        },
      );
    }
  }
  if (x.ridge === 'sail') {
    const n = 60,
      m = 10,
      base = out.position.length / 3;
    for (const face of [1, -1])
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          z = lerp(from, to, t),
          y0 = topOf(z) - D * 0.03,
          s = rh * Math.pow(Math.sin(Math.PI * clamp(t * 0.96 + 0.02, 0, 1)), 0.6),
          w = ride(v(0, y0, z)),
          rib = Math.pow(Math.abs(Math.cos(t * 13 * Math.PI)), 6);
        for (let j = 0; j <= m; j++) {
          const q = j / m,
            thin = (D * 0.012 * (1 - q * 0.7) + D * 0.016 * rib * (1 - q * 0.6)) * face,
            edge = 1 - 0.06 * (1 - rib) * q;
          out.position.push(thin, y0 + s * q * edge, z - s * 0.22 * q * q);
          const nz = -Math.sin(t * 26 * Math.PI) * 0.35 * (rib > 0.02 ? 1 : 0.2);
          const l = Math.hypot(1, 0.1, nz);
          out.normal.push(face / l, 0.1 / l, nz / l);
          out.tone.push(lerp(0.6, 1, q), 0.85, rib * 0.2, 1);
          out.part.push(0, 0, clamp(1 - rib * 0.8, 0, 1) * smooth(0.02, 0.25, q), 0);
          out.grain.push(0, 1, 0);
          for (let k = 0; k < 4; k++) {
            out.bone.push(w[k][0]);
            out.weight.push(w[k][1]);
          }
        }
      }
    const row = m + 1,
      half = (n + 1) * row;
    for (const s of [0, 1])
      for (let i = 0; i < n; i++)
        for (let j = 0; j < m; j++) {
          const a = base + s * half + i * row + j,
            b = a + row;
          if (s) out.index.push(a, b, a + 1, b, b + 1, a + 1);
          else out.index.push(a, a + 1, b, b, a + 1, b + 1);
        }
  }
  if (x.ears) {
    const n = 26,
      m = 16,
      e = x.ears,
      way = (i: number) => 1 - (1 - i / n) ** 1.5,
      axis = v(0.82, 0.5, -0.32).normalize(),
      front = v(0.42, -0.12, 0.9);
    front.addScaledVector(axis, -front.dot(axis)).normalize();
    const wide = front.clone().cross(axis);
    for (const s of [1, -1])
      for (const face of [1, -1]) {
        const base = out.position.length / 3,
          id = rig.ids.ears[s > 0 ? 0 : 1],
          pts: Vector3[] = [];
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= m; j++) {
            const t = way(i),
              a = (j / m - 0.5) * 2,
              w =
                e *
                lerp(0.385, 0.35, smooth(0.1, 0.5, t)) *
                Math.pow(1 - Math.pow(t, 2.1), 0.85) *
                (1 + 0.04 * Math.sin(t * 9 + a * 2) * Math.abs(a)),
              roll = lerp(3.13, 0.72, smooth(0.17, 0.8, t) ** 0.85),
              r = w / roll + face * -e * 0.017 * (1 - a ** 4) * (1 - 0.6 * t),
              l = e * (t * 1.36 - 0.06);
            const q = axis
              .clone()
              .multiplyScalar(l)
              .addScaledVector(wide, r * Math.sin(a * roll))
              .addScaledVector(front, (w / roll) * 0.4 * smooth(0.15, 0.6, t) - r * Math.cos(a * roll));
            pts.push(P(hb * 0.4 + q.x, hs * 0.32 + q.y, 0.1 + q.z - e * 0.12 * t * t));
          }
        const N = pts.map(() => v(0, 0, 0)),
          tri: Triple[] = [];
        for (let i = 0; i < n; i++)
          for (let j = 0; j < m; j++) {
            const a = i * (m + 1) + j,
              b = a + m + 1;
            tri.push([a, a + 1, b], [b, a + 1, b + 1]);
          }
        for (const [a, b, c] of tri) {
          const q = pts[b].clone().sub(pts[a]).cross(pts[c].clone().sub(pts[a]));
          N[a].add(q);
          N[b].add(q);
          N[c].add(q);
        }
        pts.forEach((p, i) => {
          const q = N[i].normalize().multiplyScalar(face);
          out.position.push(p.x * s, p.y, p.z);
          out.normal.push(q.x * s, q.y, q.z);
          const t = way(Math.floor(i / (m + 1))),
            a = Math.abs((i % (m + 1)) / m - 0.5) * 2;
          out.tone.push(
            face > 0 ? lerp(lerp(0.22, 0.8, smooth(0.05, 0.55, t)), 1, a ** 4 * smooth(0.1, 0.5, t)) : 0.95,
            face > 0 ? lerp(0.08, 0.55, a ** 6) : 0.7,
            0,
            1,
          );
          out.part.push(0, 0, smooth(0.05, 0.4, t), 0);
          out.grain.push(s * 0.8, 0.5, -0.3);
          out.bone.push(id, hd, 0, 0);
          const w = smooth(0, 0.15, t);
          out.weight.push(w, 1 - w, 0, 0);
        });
        for (const [a, b, c] of tri)
          if (face * s > 0) out.index.push(base + a, base + b, base + c);
          else out.index.push(base + a, base + c, base + b);
      }
  }

  display(plan, { walker, ids: rig.ids, out, P, hard, bothSides });
  lashes(plan, f, rig.ids, out, weight, nb, bothSides);

  const eyes: Eye[] = [];
  for (const o of f.eyes)
    for (const s of [1, -1]) {
      const c = f.inHead(o.p.x, o.p.y, o.p.z, [0, 0, 0]),
        l = (q: Vector3, m: number) => v(q.x * m, q.y * f.up.y + q.z * f.up.z, q.y * f.dir.y + q.z * f.dir.z);
      eyes.push({
        centre: v(c[0] * s, c[1], c[2]).multiplyScalar(L),
        r: o.r,
        out: l(o.out, s),
        up: l(o.up, s),
        axis: l(o.along, s),
        close: -s * 1.12,
      });
    }
  return {
    face: {
      frame: [f.H0.y, f.H0.z, f.up.y, f.up.z],
      orbits: eyes.filter((_, i) => i % 2 === 0).map((e) => [...e.centre.toArray(), e.r].map((v) => v / L)),
      nose: [f.nostril[0], f.nostril[1] - 0.02, f.nostril[2] - 0.03],
    },
    sheets: out.sheets,
    position: out.position.done(),
    normal: out.normal.done(),
    tone: out.tone.done(),
    part: out.part.done(),
    grain: out.grain.done(),
    bone: out.bone.done(),
    weight: out.weight.done(),
    index: out.index.done(),
    eyes: eyes.map((e) => ({
      ...e,
      centre: e.centre.toArray(),
      out: e.out.toArray(),
      up: e.up.toArray(),
      axis: e.axis.toArray(),
    })),
  };
}

export function tubes(out: Growth): Tubes {
  const hard = (points: Vector3[], rad: (t: number) => number, o: TubeOptions = {}) => {
    const n = o.rings ?? 14,
      m = o.sides ?? 12,
      base = out.position.length / 3,
      p = v(0, 0, 0),
      t0 = v(0, 0, 0),
      side = (o.side ?? v(1, 0, 0)).clone(),
      nor = v(0, 0, 0),
      bi = v(0, 0, 0);
    const at = (t: number) => {
      const k = Math.min(points.length - 2, Math.floor(t * (points.length - 1))),
        u = t * (points.length - 1) - k,
        a = points[Math.max(0, k - 1)],
        b = points[k],
        c = points[k + 1],
        d = points[Math.min(points.length - 1, k + 2)];
      const u2 = u * u,
        u3 = u2 * u,
        g = (q: 'x' | 'y' | 'z') =>
          0.5 *
          (2 * b[q] +
            (c[q] - a[q]) * u +
            (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u2 +
            (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u3);
      return v(g('x'), g('y'), g('z'));
    };
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      p.copy(at(t));
      t0.copy(at(Math.min(1, t + 0.01)))
        .sub(at(Math.max(0, t - 0.01)))
        .normalize();
      nor.copy(side).addScaledVector(t0, -side.dot(t0)).normalize();
      bi.crossVectors(t0, nor);
      const R = rad(t),
        flat = o.flat ?? 1,
        dr =
          ((rad(Math.min(1, t + 0.02)) - rad(Math.max(0, t - 0.02))) / (o.long ?? p.distanceTo(points[0]) + 1e-3)) * 12;
      const w = o.weights ? o.weights(p) : [[o.bone!, 1] as const],
        wet = o.wet ? o.wet(t) : 0;
      for (let j = 0; j <= m; j++) {
        const a = (j / m) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a);
        out.position.push(
          p.x + nor.x * c * R * flat + bi.x * s * R,
          p.y + nor.y * c * R * flat + bi.y * s * R,
          p.z + nor.z * c * R * flat + bi.z * s * R,
        );
        const q = v(nor.x * c + bi.x * s * flat, nor.y * c + bi.y * s * flat, nor.z * c + bi.z * s * flat)
          .normalize()
          .addScaledVector(t0, clamp(-dr * 0.04, 0, 0.6))
          .normalize();
        out.normal.push(q.x, q.y, q.z);
        out.tone.push(lerp(0.45, 1, smooth(0, 0.25, t)), 0.6, 0, o.foot ? 0 : 1);
        out.part.push(o.horn ?? 1, wet, o.thin ?? 0, 0);
        out.grain.push(t0.x, t0.y, t0.z);
        for (let k = 0; k < 4; k++) {
          out.bone.push(w[k]?.[0] ?? 0);
          out.weight.push(w[k]?.[1] ?? 0);
        }
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = base + i * (m + 1) + j,
          b = a + m + 1;
        out.index.push(a, a + 1, b, b, a + 1, b + 1);
      }
  };
  const flip = (p: Vector3) => v(-p.x, p.y, p.z),
    bothSides = (points: Vector3[], rad: (t: number) => number, o: TubeOptions, right: TubeOptions = o) => {
      hard(points, rad, { ...o });
      hard(points.map(flip), rad, { ...o, ...right, side: flip(o.side ?? v(1, 0, 0)) });
    };
  return { hard, bothSides };
}
