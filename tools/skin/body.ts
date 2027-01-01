import * as T from 'three';
import type { Skin } from '../../src/skin/types.ts';

interface Joint {
  name: string;
  parent: number;
  at: T.Vector3;
}

interface Bones {
  list: Joint[];
  root: number;
  chest: number;
  neck: number;
  head: number;
  tail: number;
  tail2: number;
  legs: Leg[];
}

interface Leg {
  hip: number;
  knee: number;
  ankle: number;
  s: number;
  z: number;
}

interface Solid {
  a: T.Vector3;
  ra: number;
  rb: number;
  bone: number;
  k: number;
  t?: number;
  leg?: [number, number];
  body?: number;
  horn?: number;
  soft?: number;
  thin?: number;
}

interface Cone extends Solid {
  ear?: undefined;
  b: T.Vector3;
}

interface Ear extends Solid {
  ear: true;
  n: T.Vector3;
  up: T.Vector3;
  side: T.Vector3;
  c: T.Vector3;
}

type Reached = Ear | Pick<Cone, 'a' | 'b' | 'ra' | 'rb' | 'ear'>;

export interface EyeStudy {
  group: T.Group;
  lids: T.Mesh<T.BufferGeometry, Skin['material']>;
  ball: T.Mesh<T.SphereGeometry, Skin['eye']>;
}

export interface Stand {
  mesh: T.SkinnedMesh;
  rig: T.Bone[];
  legs: Leg[];
  B: Bones;
  eyes: { at: T.Vector3; out: T.Vector3; r: number }[];
  balls: T.Mesh<T.SphereGeometry, T.Material>[];
}

const V = (x?: number, y?: number, z?: number) => new T.Vector3(x, y, z);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function bones(): Bones {
  const list: Joint[] = [],
    add = (name: string, parent: number, at: T.Vector3) => {
      list.push({ name, parent, at });
      return list.length - 1;
    };
  const root = add('root', -1, V(0, 1.15, -0.55)),
    chest = add('chest', root, V(0, 1.2, 0.15)),
    neck = add('neck', chest, V(0, 1.3, 0.66)),
    head = add('head', neck, V(0, 1.58, 1.08));
  const tail = add('tail', root, V(0, 1.12, -0.82)),
    tail2 = add('tail2', tail, V(0, 0.93, -1.35)),
    legs: Leg[] = [];
  for (const s of [1, -1])
    for (const [z, up] of [
      [0.42, chest],
      [-0.55, root],
    ]) {
      const hip = add('hip', up, V(0.21 * s, 1.03, z)),
        knee = add('knee', hip, V(0.27 * s, 0.6, z + 0.08)),
        ankle = add('ankle', knee, V(0.26 * s, 0.23, z - 0.06));
      legs.push({ hip, knee, ankle, s, z });
    }
  return { list, root, chest, neck, head, tail, tail2, legs };
}

export function standIn(skin: null, eyeMaterial: null, h?: number): { geometry: T.BufferGeometry };
export function standIn(skin: Pick<Skin, 'material'>, eyeMaterial: T.Material, h?: number): Stand;
export function standIn(
  skin: Pick<Skin, 'material'> | null,
  eyeMaterial: T.Material | null,
  h = 0.013,
): { geometry: T.BufferGeometry } | Stand {
  const B = bones(),
    at = (i: number) => B.list[i].at,
    solids: (Cone | Ear)[] = [];
  const add = (a: T.Vector3, b: T.Vector3, ra: number, rb: number, bone: number, more: Partial<Solid> = {}) =>
    solids.push({ a, b, ra, rb, bone, k: 0.07, ...more });
  add(V(0, 1.13, -0.62), V(0, 1.16, -0.1), 0.27, 0.33, B.root, { body: 1 });
  add(V(0, 1.16, -0.1), V(0, 1.2, 0.45), 0.34, 0.27, B.chest, { body: 1 });
  add(V(0, 1.24, 0.55), at(B.head), 0.2, 0.135, B.neck, { body: 1 });
  add(at(B.head), V(0, 1.5, 1.44), 0.145, 0.085, B.head, { body: 1, k: 0.05 });
  add(V(0, 1.49, 1.1), V(0, 1.42, 1.38), 0.09, 0.06, B.head, { body: 1, k: 0.03 });
  add(V(0, 1.13, -0.7), at(B.tail2), 0.19, 0.085, B.tail, { body: 1 });
  add(at(B.tail2), V(0, 0.84, -1.95), 0.085, 0.018, B.tail2, { body: 1 });
  add(V(0, 1.2, 0.62), V(0, 1.36, 0.95), 0.1, 0.06, B.neck, { body: 1, soft: 1, k: 0.06 });
  for (const l of B.legs) {
    add(at(l.hip), at(l.knee), 0.165, 0.088, l.hip, { leg: [1, 0.62] });
    add(at(l.knee), at(l.ankle), 0.09, 0.06, l.knee, { leg: [0.62, 0.3], k: 0.045 });
    add(at(l.ankle), V(0.27 * l.s, 0.06, l.z + 0.06), 0.064, 0.062, l.ankle, { leg: [0.3, 0], k: 0.04 });
    for (const t of [-1, 0, 1]) {
      const foot = V(0.27 * l.s + t * 0.045, 0.045, l.z + 0.1 - Math.abs(t) * 0.015);
      add(foot, foot.clone().add(V(t * 0.012, -0.005, 0.045)), 0.034, 0.028, l.ankle, { leg: [0.02, 0], k: 0.02 });
      add(
        foot.clone().add(V(t * 0.014, 0.004, 0.06)),
        foot.clone().add(V(t * 0.022, -0.036, 0.125)),
        0.02,
        0.003,
        l.ankle,
        { leg: [0, 0], horn: 1, k: 0.006 },
      );
    }
  }
  for (const s of [1, -1]) {
    const p = [V(0.075 * s, 1.69, 1.08), V(0.15 * s, 1.8, 1.0), V(0.22 * s, 1.94, 1.0), V(0.24 * s, 2.06, 1.09)],
      r = [0.045, 0.036, 0.023, 0.004];
    for (let i = 0; i < 3; i++) add(p[i], p[i + 1], r[i], r[i + 1], B.head, { horn: 1, k: i ? 0.012 : 0.014 });
    solids.push({
      ear: true,
      a: V(0.13 * s, 1.52, 0.98),
      n: V(0.42 * s, -0.1, 0.9).normalize(),
      up: V(0.8 * s, 0.5, -0.3).normalize(),
      bone: B.neck,
      k: 0.03,
      thin: 1,
      ra: 0.17,
      rb: 0.009,
    } as Ear);
  }
  const eyes = [1, -1].map((s) => ({
    at: V(0.108 * s, 1.612, 1.2),
    out: V(0.86 * s, 0.24, 0.42).normalize(),
    r: 0.034,
  }));
  for (const s of solids)
    if (s.ear) {
      s.side = new T.Vector3().crossVectors(s.up, s.n).normalize();
      s.up.crossVectors(s.n, s.side);
      s.c = s.a.clone().addScaledVector(s.up, 0.12);
    }

  const ab = V(),
    pa = V();
  function distance(s: Cone | Ear, x: number, y: number, z: number) {
    if (s.ear) {
      const dx = x - s.c.x,
        dy = y - s.c.y,
        dz = z - s.c.z,
        u = (dx * s.up.x + dy * s.up.y + dz * s.up.z) / 1.05,
        v = (dx * s.side.x + dy * s.side.y + dz * s.side.z) * 1.35,
        w = dx * s.n.x + dy * s.n.y + dz * s.n.z - 0.22 * v * v * 4 + 0.02;
      const q = Math.hypot(u, v) - s.ra;
      return (
        Math.hypot(Math.max(q, 0), Math.max(Math.abs(w) - 0.004, 0)) +
        Math.min(Math.max(q, Math.abs(w) - 0.004), 0) -
        s.rb
      );
    }
    ab.subVectors(s.b, s.a);
    pa.set(x - s.a.x, y - s.a.y, z - s.a.z);
    const t = Math.min(1, Math.max(0, pa.dot(ab) / ab.lengthSq()));
    s.t = t;
    return pa.addScaledVector(ab, -t).length() - (s.ra + (s.rb - s.ra) * t);
  }
  const lo = V(-0.55, -0.02, -2.05),
    nx = Math.ceil(1.12 / h),
    ny = Math.ceil(2.18 / h),
    nz = Math.ceil(3.69 / h),
    field = new Float32Array(nx * ny * nz).fill(1),
    id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const reach = (s: Reached, f: (n: number, x: number, y: number, z: number) => void) => {
    const r = s.ear ? 0.3 : Math.max(s.ra, s.rb),
      a = s.ear ? s.c : s.a,
      b = s.ear ? s.c : s.b,
      m = r + 0.09;
    const lim = (v: number, o: number, n: number) => Math.min(n, Math.max(0, Math.floor((v - o) / h)));
    for (let k = lim(Math.min(a.z, b.z) - m, lo.z, nz), k1 = lim(Math.max(a.z, b.z) + m, lo.z, nz); k < k1; k++)
      for (let j = lim(Math.min(a.y, b.y) - m, lo.y, ny), j1 = lim(Math.max(a.y, b.y) + m, lo.y, ny); j < j1; j++)
        for (let i = lim(Math.min(a.x, b.x) - m, lo.x, nx), i1 = lim(Math.max(a.x, b.x) + m, lo.x, nx); i < i1; i++)
          f(id(i, j, k), lo.x + i * h, lo.y + j * h, lo.z + k * h);
  };
  for (const s of solids)
    reach(s, (n, x, y, z) => {
      const d = distance(s, x, y, z),
        o = field[n],
        m = Math.max(s.k - Math.abs(d - o), 0) / s.k;
      field[n] = Math.min(d, o) - (m * m * m * s.k) / 6;
    });
  for (const e of eyes)
    reach({ a: e.at, b: e.at, ra: 0.06, rb: 0.06 }, (n, x, y, z) => {
      const dx = x - e.at.x,
        dy = y - e.at.y,
        dz = z - e.at.z,
        d = Math.hypot(dx, dy * 1.12, dz) - 0.048,
        o = field[n],
        m = Math.max(0.03 - Math.abs(d - o), 0) / 0.03;
      const out = dx * e.out.x + dy * e.out.y + dz * e.out.z,
        off = Math.hypot(dx - e.out.x * out, (dy - e.out.y * out) * 1.5, dz - e.out.z * out);
      field[n] = Math.max(
        Math.min(d, o) - m * m * m * 0.005,
        Math.min(0.03 - Math.hypot(dx, dy, dz), 0) + (out > 0 ? 0.026 - off : -1),
        0.0325 - Math.hypot(dx, dy, dz) - (out > 0 ? 0 : 0.02),
      );
    });

  const cell = new Int32Array(nx * ny * nz).fill(-1),
    pos: number[] = [],
    index: number[] = [],
    corners = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [0, 1, 1],
      [1, 1, 1],
    ],
    edges = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = id(i, j, k),
          sign = field[o] < 0;
        if (
          field[o + 1] < 0 === sign &&
          field[o + nx] < 0 === sign &&
          field[o + nx + 1] < 0 === sign &&
          field[o + nx * ny] < 0 === sign &&
          field[o + nx * ny + 1] < 0 === sign &&
          field[o + nx * ny + nx] < 0 === sign &&
          field[o + nx * ny + nx + 1] < 0 === sign
        )
          continue;
        const v = corners.map(([a, b, c]) => field[id(i + a, j + b, k + c)]);
        let x = 0,
          y = 0,
          z = 0,
          n = 0;
        for (const [a, b] of edges)
          if (v[a] < 0 !== v[b] < 0) {
            const t = v[a] / (v[a] - v[b]);
            x += corners[a][0] + (corners[b][0] - corners[a][0]) * t;
            y += corners[a][1] + (corners[b][1] - corners[a][1]) * t;
            z += corners[a][2] + (corners[b][2] - corners[a][2]) * t;
            n++;
          }
        cell[id(i, j, k)] = pos.length / 3;
        pos.push(lo.x + (i + x / n) * h, lo.y + (j + y / n) * h, lo.z + (k + z / n) * h);
      }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) =>
    flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d);
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = field[id(i, j, k)] < 0;
        if (o !== field[id(i + 1, j, k)] < 0)
          quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !o);
        if (o !== field[id(i, j + 1, k)] < 0)
          quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !o);
        if (o !== field[id(i, j, k + 1)] < 0)
          quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !o);
      }
  const count = pos.length / 3,
    normal = new Float32Array(count * 3),
    tone = new Float32Array(count * 4),
    part = new Float32Array(count * 4),
    grain = new Float32Array(count * 3),
    skinIndex = new Uint16Array(count * 4),
    skinWeight = new Float32Array(count * 4);
  const f = (x: number, y: number, z: number) => {
    const a = Math.min(nx - 2, Math.max(0, (x - lo.x) / h)),
      b = Math.min(ny - 2, Math.max(0, (y - lo.y) / h)),
      c = Math.min(nz - 2, Math.max(0, (z - lo.z) / h)),
      i = a | 0,
      j = b | 0,
      k = c | 0,
      u = a - i,
      v = b - j,
      w = c - k,
      g = (p: number, q: number, r: number) => field[id(i + p, j + q, k + r)],
      m = (p: number, q: number, t: number) => p + (q - p) * t;
    return m(
      m(m(g(0, 0, 0), g(1, 0, 0), u), m(g(0, 1, 0), g(1, 1, 0), u), v),
      m(m(g(0, 0, 1), g(1, 0, 1), u), m(g(0, 1, 1), g(1, 1, 1), u), v),
      w,
    );
  };
  const joints = B.legs.flatMap((l): [T.Vector3, number, number][] => [
    [at(l.hip), 0.1, 0.5],
    [at(l.knee), 0.1, 1],
    [at(l.ankle), 0.07, 0.8],
  ]);
  joints.push([V(0, 1.24, 0.6), 0.22, 0.6], [V(0, 1.12, -0.78), 0.15, 0.4], [V(0, 1.5, 1.0), 0.12, 0.6]);
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2],
      e = h * 1.1,
      n = V(
        f(x + e, y, z) - f(x - e, y, z),
        f(x, y + e, z) - f(x, y - e, z),
        f(x, y, z + e) - f(x, y, z - e),
      ).normalize();
    n.toArray(normal, i * 3);
    const share = new Map<number, number>(),
      g = V();
    let horn = 0,
      thin = 0,
      soft = 0,
      body = 0,
      leg = 0,
      sum = 0,
      first = 9;
    const ds = solids.map((s) => distance(s, x, y, z));
    first = Math.min(...ds);
    solids.forEach((s, m) => {
      const w = Math.exp(-(ds[m] - first) / 0.018);
      if (w < 0.002) return;
      distance(s, x, y, z);
      sum += w;
      share.set(s.bone, (share.get(s.bone) || 0) + Math.exp(-(ds[m] - first) / (s.horn ? 0.004 : 0.035)));
      if (s.horn) horn += w;
      if (s.thin) thin += w;
      if (s.soft) soft += w;
      if (s.body) body += w;
      leg += w * (s.leg ? s.leg[0] + (s.leg[1] - s.leg[0]) * (s.t ?? 0) : 1);
      if (s.ear) g.addScaledVector(s.up, w);
      else
        g.addScaledVector(
          V()
            .subVectors(s.b, s.a)
            .normalize()
            .multiplyScalar(
              s.bone === B.neck || s.bone === B.head || s.bone === B.chest || s.bone === B.root ? (s.horn ? 1 : -1) : 1,
            ),
          w,
        );
    });
    g.addScaledVector(n, -g.dot(n))
      .normalize()
      .toArray(grain, i * 3);
    let occ = 0;
    for (const [d, w] of [
      [0.02, 0.25],
      [0.05, 0.3],
      [0.11, 0.25],
      [0.22, 0.2],
    ])
      occ += (w * Math.max(0, d - f(x + n.x * d, y + n.y * d, z + n.z * d))) / d;
    let crease = 0;
    for (const [p, r, a] of joints) crease = Math.max(crease, a * smooth(r * 1.5, r * 0.5, p.distanceTo(V(x, y, z))));
    let wet = 0;
    for (const q of eyes) wet = Math.max(wet, smooth(0.043, 0.035, q.at.distanceTo(V(x, y, z))));
    wet = Math.max(wet, smooth(0.03, 0.012, V(x, y, z).distanceTo(V(Math.sign(x) * 0.032, 1.53, 1.52))));
    tone.set(
      [
        1 - 0.85 * occ,
        smooth(-0.75, 0.85, n.y) * (body / sum) + (1 - body / sum) * (0.45 + 0.2 * Math.abs(n.x)),
        crease,
        leg / sum,
      ],
      i * 4,
    );
    part.set(
      [
        smooth(0.35, 0.75, horn / sum),
        wet,
        (thin / sum) * 1,
        Math.min(
          1,
          soft / sum + ((smooth(0.35, -0.6, n.y) * body) / sum) * smooth(-0.7, -0.2, z) * smooth(0.6, 0.1, z) * 0.8,
        ),
      ],
      i * 4,
    );
    const top = [...share].sort((a, b) => b[1] - a[1]).slice(0, 4),
      all = top.reduce((m, s) => m + s[1], 0);
    top.forEach(([b, w], k) => {
      skinIndex[i * 4 + k] = b;
      skinWeight[i * 4 + k] = w / all;
    });
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(new T.BufferAttribute(new Uint32Array(index), 1));
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  for (const [name, a, n] of [
    ['normal', normal, 3],
    ['tone', tone, 4],
    ['part', part, 4],
    ['grain', grain, 3],
    ['skinIndex', skinIndex, 4],
    ['skinWeight', skinWeight, 4],
  ] as const)
    geometry.setAttribute(name, new T.BufferAttribute(a, n));
  if (!skin) return { geometry };
  const mesh = new T.SkinnedMesh(geometry, skin.material),
    rig = B.list.map((b) => {
      const o = new T.Bone();
      o.name = b.name;
      return o;
    });
  B.list.forEach((b, i) => {
    if (b.parent >= 0) {
      rig[b.parent].add(rig[i]);
      rig[i].position.subVectors(b.at, at(b.parent));
    } else {
      mesh.add(rig[i]);
      rig[i].position.copy(b.at);
    }
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(rig));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const balls = eyes.map((e) => {
    const ball = new T.Mesh(new T.SphereGeometry(1, 64, 48), eyeMaterial!);
    ball.scale.setScalar(e.r);
    ball.position.subVectors(e.at, at(B.head));
    ball.quaternion.setFromUnitVectors(V(0, 0, 1), e.out);
    ball.receiveShadow = true;
    rig[B.head].add(ball);
    return ball;
  });
  return { mesh, rig, legs: B.legs, B, eyes, balls };
}

export function eyeStudy(skin: Pick<Skin, 'material' | 'eye'>): EyeStudy {
  const across = 160,
    deep = 60,
    n = (across + 1) * (deep + 1),
    pos: number[] = [],
    tone: number[] = [],
    part: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= deep; j++)
    for (let i = 0; i <= across; i++) {
      const a = (i / across) * Math.PI * 2,
        t = j / deep,
        c = Math.cos(a),
        s = Math.sin(a),
        corner = Math.pow(Math.abs(c), 5);
      const ox = 0.86 * c * (1 + 0.1 * corner),
        oy = (s > 0 ? 0.56 : 0.43) * s * (1 - 0.25 * corner),
        lip = Math.min(1, t / 0.1),
        out = Math.max(0, (t - 0.1) / 0.9),
        r = 1 + out * (1.9 - 0.25 * Math.abs(s));
      const x = ox * r + c * lip * 0.05,
        y = oy * r + s * lip * 0.05 + out * s * 0.55,
        ball = Math.sqrt(Math.max(0, 1 - Math.min(0.98, x * x + y * y)));
      const fold = 0.05 * Math.exp(-(((out - 0.3) / 0.05) ** 2)) * (s > 0 ? 1 : 0.5),
        z =
          (t < 0.1
            ? ball * 1.0 + 0.13 * Math.sin((lip * Math.PI) / 2)
            : (ball + 0.13) * Math.exp(-out * out * 3.2) + 0.25 * (1 - Math.exp(-out * out * 3.2)) - out * out * 0.6) -
          fold;
      pos.push(x * 0.02, y * 0.02, z * 0.02);
      tone.push(
        1 - 0.5 * Math.exp(-t * 14) - 0.25 * Math.exp(-(((out - 0.3) / 0.06) ** 2)),
        0.62,
        0.25 * Math.exp(-(((out - 0.3) / 0.1) ** 2)),
        1,
      );
      part.push(0, t < 0.1 ? 1 : Math.max(0, 1 - out / 0.06), 0, 0);
    }
  for (let j = 0; j < deep; j++)
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i,
        b = a + 1,
        c = a + across + 1,
        d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  const g = new T.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const normal = g.attributes.normal;
  for (let j = 0; j <= deep; j++) {
    const a = j * (across + 1),
      b = a + across,
      m = [0, 1, 2].map((k) => normal.array[a * 3 + k] + normal.array[b * 3 + k]),
      l = Math.hypot(...m);
    for (const v of [a, b]) normal.setXYZ(v, m[0] / l, m[1] / l, m[2] / l);
  }
  const grain = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) grain[i * 3] = -1;
  g.setAttribute('tone', new T.Float32BufferAttribute(tone, 4));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 4));
  g.setAttribute('grain', new T.BufferAttribute(grain, 3));
  const group = new T.Group(),
    lids = new T.Mesh(g, skin.material),
    ball = new T.Mesh(new T.SphereGeometry(1, 96, 64), skin.eye);
  ball.scale.setScalar(0.02);
  lids.castShadow = lids.receiveShadow = ball.receiveShadow = true;
  group.add(lids, ball);
  return { group, lids, ball };
}
