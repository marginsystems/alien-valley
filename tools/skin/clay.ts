import { writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { valley } from '../../src/game/valley.ts';
import { assemble } from '../../src/animal/assemble.ts';
import { Walker } from '../../src/animal/walker.ts';
const [out = 'clay.ppm', form = 'grazer', views = 'head,chest,hip', number = 1, size = 700] = process.argv.slice(2),
  S = +size,
  list = views.split(',');
const { plan } = valley(+number).species.find((s) => s.form === form)!,
  w = new Walker(plan, { half: 1e4, height: () => 0 }),
  t0 = performance.now(),
  body = assemble(plan, w),
  { position: P, normal: N, tone, part, index } = body;
console.log(
  form,
  plan.skin.kind,
  plan.head.face,
  plan.extras.horns,
  `H ${plan.height.toFixed(2)}`,
  (performance.now() - t0).toFixed(0),
  'ms',
  P.length / 3,
  'vertices',
);
const V = (x: number, y: number, z: number) => new Vector3(x, y, z),
  h = w.head,
  L = plan.head.length,
  H = plan.height,
  legs = w.legs.filter((l) => l.side > 0),
  last = legs[legs.length - 1],
  first = legs[0],
  sun = V(0.55, 0.75, 0.35).normalize();
const eyes = body.eyes.map((e) => {
  const c = V(...e.centre),
    q = h.base
      .clone()
      .add(V(c.x, 0, 0))
      .addScaledVector(h.up, c.y)
      .addScaledVector(h.dir, c.z);
  return { c: q, r: e.r };
});
const see: Record<string, () => [Vector3, Vector3, number]> = {
  head: () => {
    const c = h.base.clone().addScaledVector(h.dir, L * 0.45);
    return [
      c,
      c
        .clone()
        .add(V(L * 3, 0, 0))
        .addScaledVector(h.dir, L * 1.2)
        .add(V(0, L * 0.5, 0)),
      L * 0.75,
    ];
  },
  front: () => {
    const c = h.base.clone().addScaledVector(h.dir, L * 0.55);
    return [
      c,
      c
        .clone()
        .add(V(L * 1.4, L * 0.3, 0))
        .addScaledVector(h.dir, L * 3),
      L * 0.6,
    ];
  },
  eye: () => {
    const c = eyes[0].c;
    return [
      c,
      c
        .clone()
        .add(V(L * 3, L * 0.4, 0))
        .addScaledVector(h.dir, L * 0.9),
      L * 0.26,
    ];
  },
  side: () => {
    const c = V(0, H * 0.8, (last.hip.z + first.hip.z) / 2);
    return [c, c.clone().add(V(H * 6, H, H * 2)), H * 1.5];
  },
  chest: () => {
    const c = last.hip.clone();
    return [c, c.clone().add(V(H * 4, H * 0.6, H * 2)), H * 0.75];
  },
  neck: () => {
    const c = w.neck[1].clone();
    return [c, c.clone().add(V(H * 6, H * 0.3, H * 0.3)), H * 0.42];
  },
  hip: () => {
    const c = first.hip.clone();
    return [c, c.clone().add(V(H * 4, H * 0.6, -H * 1.2)), H * 0.75];
  },
  foot: () => {
    const c = last.ball.clone().lerp(last.ankle, 0.3);
    return [c, c.clone().add(V(H * 2, H * 0.8, H * 2)), H * 0.28];
  },
};
const img = Buffer.alloc(S * list.length * S * 3, 40);
list.forEach((name, col) => {
  const [c, eye, half] = see[name](),
    f = c.clone().sub(eye).normalize(),
    x = V(0, 1, 0).cross(f).negate().normalize(),
    y = f.clone().cross(x).negate(),
    k = S / 2 / half,
    Z = new Float32Array(S * S).fill(1e9),
    nv = P.length / 3,
    sx = new Float32Array(nv),
    sy = new Float32Array(nv),
    sz = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const a = P[i * 3] - c.x,
      b = P[i * 3 + 1] - c.y,
      d = P[i * 3 + 2] - c.z;
    sx[i] = S / 2 + (a * x.x + b * x.y + d * x.z) * k;
    sy[i] = S / 2 - (a * y.x + b * y.y + d * y.z) * k;
    sz[i] = a * f.x + b * f.y + d * f.z;
  }
  const put = (px: number, py: number, z: number, n: number[], ao: number, wet: number, horn: number) => {
    const o = py * S + px;
    if (z >= Z[o]) return;
    Z[o] = z;
    const l = Math.max(0, n[0] * sun.x + n[1] * sun.y + n[2] * sun.z),
      sky = (0.5 + 0.5 * n[1]) * ao,
      v = (l * 0.75 + 0.3 * sky + 0.05) * (horn > 0.5 ? 0.55 : 1) * (1 - 0.35 * wet),
      q = (py * S * list.length + col * S + px) * 3,
      g = Math.min(255, 255 * Math.pow(v * 0.9, 1 / 2.2));
    img[q] = g;
    img[q + 1] = g * 0.97;
    img[q + 2] = g * 0.92;
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t],
      b = index[t + 1],
      d = index[t + 2],
      x0 = Math.max(0, Math.ceil(Math.min(sx[a], sx[b], sx[d]))),
      x1 = Math.min(S - 1, Math.floor(Math.max(sx[a], sx[b], sx[d]))),
      y0 = Math.max(0, Math.ceil(Math.min(sy[a], sy[b], sy[d]))),
      y1 = Math.min(S - 1, Math.floor(Math.max(sy[a], sy[b], sy[d])));
    if (x0 > x1 || y0 > y1) continue;
    const area = (sx[b] - sx[a]) * (sy[d] - sy[a]) - (sy[b] - sy[a]) * (sx[d] - sx[a]);
    if (area >= 0 && name) {
      if (area === 0) continue;
    }
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const u = ((sx[d] - sx[b]) * (py - sy[b]) - (sy[d] - sy[b]) * (px - sx[b])) / area,
          v = ((sx[a] - sx[d]) * (py - sy[d]) - (sy[a] - sy[d]) * (px - sx[d])) / area,
          q = 1 - u - v;
        if (u < 0 || v < 0 || q < 0) continue;
        const m = [0, 1, 2].map((e) => N[a * 3 + e] * u + N[b * 3 + e] * v + N[d * 3 + e] * q),
          l = Math.hypot(...m) || 1;
        put(
          px,
          py,
          sz[a] * u + sz[b] * v + sz[d] * q,
          m.map((e) => e / l),
          tone[a * 4] * u + tone[b * 4] * v + tone[d * 4] * q,
          part[a * 4 + 1] * u + part[b * 4 + 1] * v + part[d * 4 + 1] * q,
          part[a * 4],
        );
      }
  }
  for (const e of eyes) {
    const q = e.c.clone().sub(c),
      ex = S / 2 + q.dot(x) * k,
      ey = S / 2 - q.dot(y) * k,
      R = e.r * k;
    for (let py = Math.max(0, Math.floor(ey - R)); py < Math.min(S, ey + R); py++)
      for (let px = Math.max(0, Math.floor(ex - R)); px < Math.min(S, ex + R); px++) {
        const u = (px - ex) / R,
          v = (ey - py) / R,
          d = 1 - u * u - v * v;
        if (d < 0) continue;
        const s = Math.sqrt(d),
          n = [0, 1, 2].map((i) => x.getComponent(i) * u + y.getComponent(i) * v - f.getComponent(i) * s);
        put(px, py, q.dot(f) - s * e.r, n, 0.3, 0, 1);
      }
  }
});
writeFileSync(out, Buffer.concat([Buffer.from(`P6 ${S * list.length} ${S} 255\n`), img]));
