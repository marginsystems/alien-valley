import { clamp, lerp, smooth } from './random.ts';
import type { Flesh } from './flesh.ts';
import type { Plan } from './types.ts';
import type { Walker } from './walker.ts';

interface Mass {
  taper: number;
  ay: number;
  az: number;
  vy: number;
  vz: number;
  inv: number;
  r: number;
  h: number;
  z: number;
  far: number;
}

const bell = (x: number) => (x > 9 ? 0 : Math.exp(-x));

export interface Mould {
  run: (pos: Float32Array, normal: Float32Array, tone: Float32Array, part: Float32Array, total: number) => void;
  lift: (y: number, z: number) => number;
}

export function mould(plan: Plan, walker: Walker, f: Flesh): Mould | null {
  const H = plan.height,
    D = plan.depth,
    W = plan.width / 2,
    L = plan.head.length,
    x1 = plan.extras,
    many = plan.stance === 'upright' && plan.pairs > 2;
  const broad = plan.head.broad / plan.head.skull,
    collar = x1.horns === 'brow' ? lerp(0.3, 1, smooth(1.02, 1.3, broad)) : 0,
    crest = x1.horns === 'crest' ? outline(plan, f) : null;
  if (!many && !collar && !crest) return null;
  const legs = walker.legs.filter((l) => l.side > 0).sort((a, b) => a.hip.z - b.hip.z),
    first = legs[0],
    last = legs[legs.length - 1];

  const masses: Mass[] = [];
  if (many)
    legs.forEach((l, i) => {
      const { hip, knee, g } = l,
        y = g.p.y,
        z = hip.z,
        big = i && l !== last ? 1.12 : 1,
        add = (ay: number, az: number, by: number, bz: number, r: number, h: number, taper = 1) =>
          masses.push({
            taper,
            ay,
            az,
            vy: by - ay,
            vz: bz - az,
            inv: 1 / ((by - ay) ** 2 + (bz - az) ** 2),
            r: r * D,
            h: h * D * big,
            z: (az + bz) / 2,
            far: Math.abs(bz - az) / 2 + r * D * 2.3,
          });
      if (g.kind === 'fore') {
        add(y + D * 0.15, z - D * 0.2, hip.y + D * 0.03, z + D * 0.04, 0.19, 0.078, 0);
        add(hip.y - D * 0.03, z + D * 0.12, lerp(hip.y, knee.y, 0.62), lerp(z, knee.z, 0.62) + D * 0.03, 0.135, 0.055);
        add(hip.y + D * 0.02, z - D * 0.27, lerp(hip.y, knee.y, 0.6), lerp(z, knee.z, 0.6) - D * 0.13, 0.12, 0.045);
      } else {
        add(y + D * 0.13, z + D * 0.16, hip.y + D * 0.04, z - D * 0.06, 0.2, 0.07, 0);
        add(hip.y - D * 0.02, z + D * 0.17, lerp(hip.y, knee.y, 0.62), lerp(z, knee.z, 0.62) + D * 0.06, 0.145, 0.055);
        add(hip.y + D * 0.04, z - D * 0.27, lerp(hip.y, knee.y, 0.64), lerp(z, knee.z, 0.64) - D * 0.14, 0.12, 0.04);
      }
    });
  const low = many ? Math.min(...legs.map((l) => l.knee.y)) - D * 0.1 : 1e9;
  const horn = collar ? browHorn(plan) : null,
    h = [0, 0, 0];

  let room = 1;
  if (horn) {
    const p = f.P(...horn.p);
    for (const e of f.eyes) room *= smooth(1.4, 2.4, p.distanceTo(e.p) / e.r);
  }

  const at = <A extends number[] | Float64Array>(x: number, y: number, z: number, o: A) => {
    let dx = 0,
      dy = 0,
      dz = 0,
      shade = 0,
      thin = 0;
    if (many && y > low && z > first.hip.z - D && z < last.hip.z + D) {
      let under = 0,
        back = 0;
      const k = clamp((z - first.hip.z) / (last.hip.z - first.hip.z), 0, 1) * (legs.length - 1),
        i = Math.min(legs.length - 2, k | 0),
        sy = lerp(legs[i].g.p.y, legs[i + 1].g.p.y, k - i),
        t = (y - sy) / D;
      const down = smooth(-0.08, -0.58, t) * smooth(low, low + D * 0.3, y),
        top = smooth(0.02, 0.2, t);
      let slim = 0;
      for (let b = 0; b < legs.length - 1; b++) {
        const za = legs[b].hip.z,
          gap = legs[b + 1].hip.z - za,
          u = (z - za) / gap;
        if (u < -0.7 || u > 1.7) continue;
        const front = b === legs.length - 2;
        under += 0.15 * bell(((u - 0.24) / 0.17) ** 2) - (front ? 0.13 : 0.1) * bell(((u - 0.7) / 0.22) ** 2);
        slim += -0.2 * bell(((u - 0.4) / 0.2) ** 2) + (front ? 0.1 : 0.06) * bell(((u - 0.78) / 0.2) ** 2);
        back -= 0.05 * bell(((u - 0.5) / 0.22) ** 2);
      }
      for (const l of legs) back += 0.05 * bell(((z - l.hip.z) / (D * 0.3)) ** 2);
      let leg = 0;
      for (const l of legs) {
        const q = clamp((l.hip.y - y) / (l.hip.y - l.knee.y), 0, 1);
        leg = Math.max(leg, bell(((z - lerp(l.hip.z, l.knee.z, q)) / (D * 0.24)) ** 2) * smooth(0.1, 0.75, q));
      }
      dy += D * (under * down * (1 - leg * smooth(W * 0.25, W * 0.5, x)) + back * top);
      dx += x * slim * smooth(low, low + D * 0.35, y);
      const side = smooth(W * 0.22, W * 0.62, x) * smooth(low + D * 0.1, low + D * 0.42, y);
      if (side > 0) {
        let sum = 0,
          groove = 0;
        for (const m of masses) {
          if (Math.abs(z - m.z) > m.far) continue;
          const py = y - m.ay,
            pz = z - m.az,
            s = clamp((py * m.vy + pz * m.vz) * m.inv, 0, 1),
            q = Math.hypot(py - m.vy * s, pz - m.vz * s) / m.r,
            high = m.h * (m.taper ? lerp(0.4, 1, smooth(0, 0.5, s)) * (1 - 0.55 * s) : 1),
            v = high * bell(q * q * Math.sqrt(q));
          sum += v * v * v;
          groove = Math.max(groove, high * bell(((q - 1.25) / 0.36) ** 2));
        }
        const up = Math.cbrt(sum),
          cut = groove * 0.42 * (1 - clamp(up / (D * 0.05), 0, 1));
        dx += (up - cut) * side;
        shade = clamp(cut / (D * 0.04), 0, 1) * side;
      }
    }
    if (crest || horn) {
      f.inHead(x, y, z, h);
      if (h[2] > -0.8 && h[2] < 1 && h[1] > -0.1) {
        let a = 0,
          b = 0,
          c = 0;
        if (crest) {
          const r = Math.hypot(h[1] - crest.y, h[2] - crest.z),
            q = clamp((Math.atan2(h[1] - crest.y, h[2] - crest.z) - crest.from) / crest.step, 0, crest.n - 1.001),
            i = q | 0,
            t = q - i,
            read = (l: Float64Array) => l[i] + (l[i + 1] - l[i]) * t;
          const skull = read(crest.skull),
            rim = read(crest.rim),
            on = read(crest.on),
            k = (r - skull) / Math.max(0.05, rim - skull);
          if (on > 0 && k > 0) {
            const e = clamp(k, 0, 1),
              grow = lerp(1, read(crest.round) / rim, smooth(0.05, 0.95, k)),
              move = r * (grow - 1) * on;
            b = ((h[1] - crest.y) / r) * move;
            c = ((h[2] - crest.z) / r) * move;
            const slim = 1 - 0.66 * on * smooth(0.1, 0.97, k),
              fan = q * crest.step * 21 + 1.1 * Math.sin(q * crest.step * 5.3) + 0.6 * e,
              rib = Math.sin(fan),
              fold =
                (rib > 0 ? rib : rib * 0.7) *
                smooth(0.08, 0.4, k) *
                smooth(1.02, 0.72, k) *
                on *
                smooth(-0.02, 0.3, (crest.tip - q) * crest.step);
            a = h[0] * (slim - 1) * smooth(0.22, 0.1, h[0]) + 0.019 * fold * smooth(0, 0.03, h[0]);
            shade = Math.max(shade, 0.7 * smooth(0.1, -0.9, rib) * smooth(0.04, 0.3, k) * on);
            thin = 0.75 * smooth(0.5, 1, k) * on;
          }
        }
        if (horn) {
          const px = h[0] - horn.p[0],
            py = h[1] - horn.p[1],
            pz = h[2] - horn.p[2],
            s = px * horn.d[0] + py * horn.d[1] + pz * horn.d[2],
            far = Math.hypot(px - horn.d[0] * s, py - horn.d[1] * s, pz - horn.d[2] * s) / horn.r;
          if (far < 5 && Math.abs(s) < 0.3) {
            let free = room;
            for (const e of f.eyes) free *= smooth(1.4, 2.4, Math.hypot(x - e.p.x, y - e.p.y, z - e.p.z) / e.r);
            const out = Math.max(0, far - 1.02),
              lift =
                collar *
                free *
                smooth(0.3, 0.2, Math.abs(s)) *
                (clamp(0.045 - s, 0, 0.13) * bell(out * 0.95) +
                  0.07 * horn.r * Math.cos(out * 7) * bell(out * out * 0.7) * smooth(0, 0.4, out));
            a += horn.d[0] * lift;
            b += horn.d[1] * lift;
            c += horn.d[2] * lift;
            shade = Math.max(shade, 0.35 * collar * free * bell(out * 2));
          }
        }
        dx += a * L;
        dy += (b * f.up.y + c * f.dir.y) * L;
        dz += (b * f.up.z + c * f.dir.z) * L;
      }
    }
    o[0] = x === 0 ? 0 : dx;
    o[1] = dy;
    o[2] = dz;
    o[3] = shade;
    o[4] = thin;
    return o;
  };

  const run = (pos: Float32Array, normal: Float32Array, tone: Float32Array, part: Float32Array, total: number) => {
    const o = new Float64Array(5),
      a = new Float64Array(5),
      b = new Float64Array(5),
      c = new Float64Array(5),
      e = H * 0.002;
    for (let i = 0; i < total; i++) {
      const q = i * 3,
        x = pos[q],
        y = pos[q + 1],
        z = pos[q + 2];
      at(x, y, z, o);
      if (!o[0] && !o[1] && !o[2] && !o[3] && !o[4]) continue;
      at(x + e, y, z, a);
      at(x, y + e, z, b);
      at(x, y, z + e, c);
      const ox = x === 0 ? 0 : o[0];
      const ax = 1 + (a[0] - ox) / e,
        ay = (a[1] - o[1]) / e,
        az = (a[2] - o[2]) / e,
        bx = (b[0] - ox) / e,
        by = 1 + (b[1] - o[1]) / e,
        bz = (b[2] - o[2]) / e,
        cx = (c[0] - ox) / e,
        cy = (c[1] - o[1]) / e,
        cz = 1 + (c[2] - o[2]) / e;
      const nx = normal[q],
        ny = normal[q + 1],
        nz = normal[q + 2];
      let mx = (by * cz - bz * cy) * nx + (cy * az - cz * ay) * ny + (ay * bz - az * by) * nz;
      const my = (bz * cx - bx * cz) * nx + (cz * ax - cx * az) * ny + (az * bx - ax * bz) * nz,
        mz = (bx * cy - by * cx) * nx + (cx * ay - cy * ax) * ny + (ax * by - ay * bx) * nz;
      if (x === 0) mx = 0;
      const l = 1 / (Math.hypot(mx, my, mz) || 1);
      normal[q] = mx * l;
      normal[q + 1] = my * l;
      normal[q + 2] = mz * l;
      pos[q] = x + o[0];
      pos[q + 1] = y + o[1];
      pos[q + 2] = z + o[2];
      tone[i * 4] *= 1 - 0.3 * o[3];
      tone[i * 4 + 2] = Math.max(tone[i * 4 + 2], 0.5 * o[3]);
      part[i * 4 + 2] = Math.max(part[i * 4 + 2], o[4]);
    }
  };
  const way = [0, 0, 0, 0, 0];
  return { run, lift: (y: number, z: number) => at(0, y, z, way)[1] };
}

function outline(plan: Plan, f: Flesh) {
  const L = plan.head.length,
    _hs = plan.head.skull,
    y = -0.1,
    z = -0.32,
    n = 64,
    from = 0.1,
    step = 2.1 / (n - 1),
    rim = new Float64Array(n),
    skull = new Float64Array(n),
    round = new Float64Array(n),
    on = new Float64Array(n);
  const march = (x: number, q: number) => {
    let r = 1.7;
    const s = Math.sin(q),
      c = Math.cos(q);
    for (let i = 0; i < 70 && r > 0.1; i++) {
      const p = f.P(x, y + s * r, z + c * r),
        d = f.field(p.x, p.y, p.z, f.all, f.count) / L;
      if (d < 0.002) break;
      r -= Math.max(d * 0.8, 0.002);
    }
    return r;
  };
  for (let i = 0; i < n; i++) {
    rim[i] = march(0, from + i * step);
    skull[i] = Math.min(march(0.17, from + i * step), rim[i]);
  }
  let high = 0,
    tip = 0;
  for (let i = 0; i < n; i++) high = Math.max(high, rim[i] - skull[i]);
  for (let i = 0; i < n; i++) if (rim[i] - skull[i] > high * 0.5) tip = i;
  for (let i = tip + 1; i < n; i++) {
    rim[i] = rim[tip];
    skull[i] = Math.max(skull[i], skull[tip] * 0.9);
  }
  for (let i = 0; i < n; i++) {
    let s = 0,
      w = 0;
    for (let j = 0; j < n; j++) {
      const g = Math.exp(-((((i - j) * step) / 0.27) ** 2));
      s += g * rim[j];
      w += g;
    }
    round[i] = rim[i] * clamp(s / w / rim[i], 0.7, 1.03) * (1 - 0.27 * smooth(-0.7, 0.02, (i - tip) * step) ** 1.5);
    on[i] = smooth(0.1, 0.26, rim[i] - skull[i]) * smooth(0, 5, i);
  }
  return { y, z, n, tip, from, step, rim, skull, round, on };
}

function browHorn(plan: Plan): { p: [number, number, number]; d: number[]; r: number } {
  const hs = plan.head.skull,
    hb = plan.head.broad,
    hl = plan.extras.hornLength / plan.head.length,
    d = [hb * 0.5 - hb * 0.29, hs * 0.6 + hl * 0.35 - hs * 0.28, 0.42 + hl * 0.16 - 0.3625],
    l = Math.hypot(...d);
  return { p: [hb * 0.41, hs * 0.47, 0.37], d: d.map((q) => q / l), r: 0.042 };
}
