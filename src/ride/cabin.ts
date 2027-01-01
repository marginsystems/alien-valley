import * as T from 'three';
import type { Block, LookName, Made, Tube, Turned } from './model.ts';
import { BRACE, HELM, LADDER, PEDAL, SEATS, type Triple } from './plan.ts';

export const DASH = { y: 1.055, z: 5.995, tilt: 0.36 },
  DIALS = [
    [0.822, 1.24],
    [0.418, 1.24],
  ],
  FEET = -0.156;
export const panel = (x: number, y: number, z = 0): T.Matrix4 =>
  m4(0, DASH.y, DASH.z, DASH.tilt).multiply(m4(x, y - 1.02, -0.025 - z));
const SILL = 0.9,
  TOP = 2.17,
  FRONT = { low: 7.03, high: 6.42 };
export const WINDOWS = [
  ...[1, -1].map((s) => ({
    wiped: true,
    at: [
      [s * 0.05, SILL, FRONT.low],
      [s * 1.5, SILL, FRONT.low],
      [s * 1.4, TOP, FRONT.high],
      [s * 0.05, TOP, FRONT.high],
    ],
  })),
  ...[1, -1].map((s) => ({
    wiped: false,
    at: [
      [s * 1.69, 0.52, 6.95],
      [s * 1.69, 0.52, 3.95],
      [s * 1.47, TOP, 3.95],
      [s * 1.47, TOP, 6.42],
    ],
  })),
];

const m4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
    new T.Vector3(1, 1, 1),
  );
const A = new T.Vector3(),
  B = new T.Vector3(),
  D = new T.Vector3();
let most = 4;
export function pillow(w: number, h: number, d: number, r: number, n = 4): T.BoxGeometry {
  n = Math.min(n, most);
  const g = new T.BoxGeometry(1, 1, 1, 2 * n + 1, 2 * n + 1, 2 * n + 1),
    p = g.attributes.position,
    q = g.attributes.normal,
    half = [w / 2 - r, h / 2 - r, d / 2 - r],
    v = new T.Vector3();
  const bend = (c: number) => {
    const i = Math.round((c + 0.5) * (2 * n + 1));
    return i <= n ? [-1, i / n - 1] : [1, (i - n - 1) / n];
  };
  for (let i = 0; i < p.count; i++) {
    const a = [bend(p.getX(i)), bend(p.getY(i)), bend(p.getZ(i))];
    v.set(...(a.map((b) => Math.sin((b[1] * Math.PI) / 4) / Math.SQRT1_2) as Triple)).normalize();
    p.setXYZ(i, ...(a.map((b, k) => b[0] * half[k] + v.getComponent(k) * r) as Triple));
    q.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
function rail(list: [number, number][], w: number, c = 0.02) {
  const s = new T.Shape(list.map(([z, y]) => new T.Vector2(-z, y)));
  return new T.ExtrudeGeometry(s, {
    depth: w - 2 * c,
    bevelEnabled: true,
    bevelThickness: c,
    bevelSize: c,
    bevelOffset: -c,
    bevelSegments: 3,
    curveSegments: 1,
  })
    .translate(0, 0, -w / 2 + c)
    .rotateY(Math.PI / 2);
}

export function cabin(block: Block, tube: Tube, turned: Turned, fine = true): Made[] {
  most = fine ? 4 : 2;
  const list: Made[] = [],
    add = (g: T.BufferGeometry, look: LookName, m: T.Matrix4 | null, open = 170) => list.push([g, look, m, open]);
  const along = (a: Triple, b: Triple, up: Triple): [number, T.Matrix4] => {
    A.set(...a);
    B.set(...b);
    D.subVectors(B, A);
    const l = D.length(),
      y = D.divideScalar(l).clone(),
      x = new T.Vector3().crossVectors(y, new T.Vector3(...up)).normalize(),
      z = new T.Vector3().crossVectors(x, y);
    return [l, new T.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(0.5))];
  };
  const beam = (
    a: Triple,
    b: Triple,
    w: number,
    d: number,
    look: LookName,
    open?: number,
    up: Triple = [0, 0, 1],
    soft?: boolean,
  ) => {
    const [l, m] = along(a, b, up);
    add(soft ? pillow(w, l, d, Math.min(w, d) * 0.42, 3) : block(w, l, d, Math.min(w, d) * 0.16), look, m, open);
  };
  const pipe = (a: Triple, b: Triple, r: number, look: LookName, open?: number) => {
    const [l, m] = along(a, b, Math.abs(a[2] - b[2]) > Math.abs(a[0] - b[0]) ? [1, 0, 0] : [0, 0, 1]);
    add(tube(r, l, 14), look, m, open);
  };
  const screws = (a: Triple, b: Triple, n: number, face: Triple, open?: number) => {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.set(...face).normalize());
      add(
        tube(0.013, 0.014, 6),
        'BoltsChrome',
        new T.Matrix4().compose(new T.Vector3(...a).lerp(B.set(...b), t), q, new T.Vector3(1, 1, 1)),
        open,
      );
    }
  };
  const zl = FRONT.low,
    zt = FRONT.high,
    back = 1.95;

  for (const s of [-1, 1]) {
    beam(
      [s * 1.53, SILL - 0.12, zl + 0.05],
      [s * 1.45, TOP + 0.05, zt - 0.02],
      0.14,
      0.12,
      'Liner',
      200,
      [0, 0, 1],
      true,
    );
    beam([s * 1.63, 0.3, 6.99], [s * 1.63, SILL + 0.02, 6.99], 0.14, 0.12, 'Liner', 150, [0, 0, 1], true);
    screws([s * 1.455, SILL + 0.05, zl - 0.03], [s * 1.385, TOP - 0.06, zt - 0.08], 7, [-s * 0.9, 0, -1], 210);
    beam([s * 1.72, 0.34, 3.93], [s * 1.52, TOP + 0.02, 3.93], 0.13, 0.2, 'Liner', 150, [0, 0, 1], true);
    beam([s * 1.7, 0.48, 7.0], [s * 1.7, 0.48, 3.9], 0.16, 0.11, 'Liner', 180, [0, 1, 0], true);
    beam([s * 1.52, TOP + 0.02, 6.55], [s * 1.52, TOP + 0.02, back], 0.14, 0.13, 'Liner', 140, [0, 1, 0], true);
    beam([s * 1.7, 0.5, 5.55], [s * 1.52, TOP, 5.55], 0.055, 0.075, 'HullDarkSteel', 170);
    pipe([s * 1.6, 0.9, 6.98], [s * 1.6, 0.9, 5.55], 0.022, 'HullDarkSteel', 190);
    screws([s * 1.625, 0.56, 6.8], [s * 1.625, 0.56, 4.05], 14, [-s, 0.3, 0], 200);
    add(block(0.06, 0.4, 3.1, 0.015), 'HullArmorMid', m4(s * 1.75, 0.26, 5.45), 120);
    add(block(0.08, 2.1, 1.98, 0.02), 'Liner', m4(s * 1.62, 1.18, 2.94, 0, 0, s * 0.105), 150);
    for (const y of [0.5, 1.0, 1.5, 2.0])
      add(
        pillow(0.07, 0.44, 1.72, 0.03),
        'Quilt',
        m4(s * (1.655 - (y - 0.5) * 0.105), y + 0.06, 2.94, 0, 0, s * 0.105),
        160,
      );
    pipe([s * 1.33, 2.08, 6.02], [s * 1.33, 2.08, 5.7], 0.02, 'Rubber', 190);
    for (const z of [6.02, 5.7]) pipe([s * 1.33, 2.08, z], [s * 1.42, 2.17, z], 0.016, 'HullDarkSteel', 160);
    pipe([s * 1.36, 2.17, 6.2], [s * 1.36, 2.17, 2.1], 0.016, 'Rubber', 130);
    for (const z of [5.9, 5.1, 4.3, 3.5, 2.7])
      add(block(0.06, 0.02, 0.05, 0.005), 'Alloy', m4(s * 1.36, 2.185, z), 140);
    pipe([s * 0.78, SILL - 0.02, zl + 0.05], [s * 1.36, SILL + 0.045, zl + 0.03], 0.01, 'Graphite', 240);
    beam(
      [s * 0.62, SILL + 0.055, zl + 0.012],
      [s * 1.4, SILL + 0.055, zl + 0.012],
      0.016,
      0.012,
      'Rubber',
      240,
      [0, 1, 0],
    );
    add(tube(0.026, 0.05, 14).rotateX(Math.PI / 2 - 0.47), 'Graphite', m4(s * 0.78, SILL - 0.02, zl + 0.05), 240);
  }
  beam([0, SILL - 0.08, zl + 0.04], [0, TOP + 0.03, zt + 0.01], 0.07, 0.1, 'Liner', 210, [0, 0, 1], true);
  beam([-1.56, SILL - 0.05, zl + 0.04], [1.56, SILL - 0.05, zl + 0.04], 0.1, 0.12, 'Liner', 210, [0, 1, 0], true);
  beam([-1.54, TOP + 0.05, zt - 0.02], [1.54, TOP + 0.05, zt - 0.02], 0.15, 0.15, 'Liner', 160, [0, 1, 0], true);
  screws([-1.4, TOP - 0.005, zt - 0.09], [1.4, TOP - 0.005, zt - 0.09], 16, [0, -0.6, -1], 170);
  for (const s of [-1, 1]) {
    beam(
      [s * 0.045, SILL + 0.015, zl - 0.005],
      [s * 1.47, SILL + 0.015, zl - 0.005],
      0.024,
      0.03,
      'Rubber',
      200,
      [0, 1, 0],
    );
    beam([s * 0.045, TOP - 0.03, zt + 0.015], [s * 1.4, TOP - 0.03, zt + 0.015], 0.024, 0.03, 'Rubber', 180, [0, 1, 0]);
    beam([s * 0.048, SILL, zl - 0.005], [s * 0.048, TOP - 0.02, zt + 0.012], 0.02, 0.03, 'Rubber', 200);
    beam([s * 1.468, SILL, zl - 0.005], [s * 1.39, TOP - 0.02, zt + 0.012], 0.02, 0.03, 'Rubber', 200);
  }
  add(block(3.0, 0.05, 4.7, 0.01), 'Liner', m4(0, 2.3, 4.2), 150);
  for (const [z, d] of [
    [5.86, 0.86],
    [4.88, 0.86],
    [3.9, 0.86],
    [2.92, 0.86],
  ]) {
    for (const x of [-1.0, 0, 1.0]) add(pillow(0.93, 0.09, d, 0.04, 4), 'Quilt', m4(x, 2.245, z), 235);
    beam([-1.45, 2.225, z - 0.49], [1.45, 2.225, z - 0.49], 0.07, 0.07, 'Liner', 140, [0, 1, 0]);
  }
  for (const z of [4.88, 2.92]) {
    add(block(0.34, 0.03, 0.13, 0.008), 'Alloy', m4(0, 2.192, z), 150);
    add(block(0.29, 0.02, 0.085, 0.006), 'Screen', m4(0, 2.18, z), 150);
  }
  add(pillow(1.02, 0.13, 0.4, 0.03), 'Graphite', m4(0, 2.16, 6.0, 0.28), 150);
  for (let i = 0; i < 9; i++) {
    const x = -0.4 + i * 0.1;
    add(
      turned(
        [
          [0.0, 0],
          [0.026, 0],
          [0.026, 0.012],
          [0.018, 0.02],
          [0, 0.02],
        ],
        14,
      ).rotateX(Math.PI),
      'Alloy',
      m4(x, 2.099, 5.94, 0.28),
      170,
    );
    add(
      tube(0.008, 0.05, 8),
      i === 3 ? 'Signal' : 'BoltsChrome',
      m4(x, 2.072, 5.94, 0.28 + (i % 3 ? 0.35 : -0.35)),
      190,
    );
    add(block(0.05, 0.012, 0.03, 0.004), i % 4 ? 'Ceramic' : 'Screen', m4(x, 2.083, 6.04, 0.28), 180);
  }

  add(block(2.96, 0.06, 1.02, 0.02), 'HullArmorLight', m4(0, 0.74, 7.6, 0.16), 245);
  for (const s of [-1, 1]) {
    add(block(0.1, 0.09, 1.06, 0.02), 'HullArmorSlate', m4(s * 1.45, 0.765, 7.6, 0.16), 245);
    add(block(0.46, 0.05, 0.4, 0.015), 'HullArmorMid', m4(s * 0.74, 0.785, 7.55, 0.16), 245);
    for (const dx of [-0.18, 0.18])
      for (const dz of [-0.15, 0.15])
        add(tube(0.018, 0.02, 8), 'BoltsChrome', m4(s * 0.74 + dx, 0.815 - dz * 0.16, 7.55 + dz, 0.16), 245);
    pipe([s * 1.05, 0.74, 8.02], [s * 1.05, 0.9, 8.02], 0.022, 'HullDarkSteel', 245);
  }
  for (let i = 0; i < 7; i++)
    add(block(0.34, 0.02, 0.05, 0.006), 'Graphite', m4(0, 0.8 - i * 0.01, 7.36 + i * 0.075, 0.16 + 0.5), 230);
  pipe([-1.05, 0.9, 8.02], [1.05, 0.9, 8.02], 0.026, 'HullDarkSteel', 245);
  add(block(3.0, 0.34, 0.1, 0.02), 'HullArmorSlate', m4(0, 0.52, 8.12, -0.1), 230);

  add(
    rail(
      [
        [7.02, 0.84],
        [6.1, 0.975],
        [5.98, 0.98],
        [5.93, 0.955],
        [5.95, 0.915],
        [6.05, 0.9],
        [7.02, 0.72],
      ],
      3.02,
      0.02,
    ),
    'Pad',
    null,
    215,
  );
  add(
    rail(
      [
        [7.0, 0.8],
        [6.06, 0.925],
        [6.17, 0.66],
        [6.1, 0.62],
        [6.1, 0.56],
        [6.42, 0.3],
        [7.0, 0.3],
      ],
      2.98,
      0.012,
    ),
    'HullDarkSteel',
    null,
    140,
  );
  screws([-1.4, 0.605, 6.09], [1.4, 0.605, 6.09], 14, [0, 0, -1], 130);
  const face = panel;
  add(pillow(0.914, 0.515, 0.3, 0.044), 'Graphite', face(0.62, 1.18, -0.145), 195);
  add(pillow(0.867, 0.36, 0.02, 0.009), 'HullDarkSteel', face(0.62, 1.24, -0.004), 190);
  add(pillow(0.97, 0.049, 0.4, 0.019), 'Pad', face(0.62, 1.445, -0.125), 210);
  for (const s of [-1, 1])
    for (const d of [-1, 1])
      add(tube(0.011, 0.009, 6).rotateX(Math.PI / 2), 'Alloy', face(0.62 + s * 0.398, 1.24 + d * 0.145, 0.009), 190);
  for (const [x, y] of DIALS) {
    add(
      turned(
        [
          [0.14, -0.014],
          [0.16, -0.012],
          [0.165, 0.008],
          [0.162, 0.026],
          [0.147, 0.039],
          [0.142, 0.03],
          [0.142, -0.012],
        ],
        56,
      ).rotateX(-Math.PI / 2),
      'Alloy',
      face(x, y),
      215,
    );
    add(new T.TorusGeometry(0.142, 0.005, 8, 56), 'Rubber', face(x, y, 0.022), 180);
    add(tube(0.145, 0.009, 48).rotateX(Math.PI / 2), 'Ink', face(x, y, 0.009), 190);
  }
  add(pillow(0.44, 0.36, 0.12, 0.025), 'Graphite', face(FEET, 1.1, -0.055), 190);
  for (let i = 0; i < 8; i++) {
    const x = FEET + ((i % 4) - 1.5) * 0.085,
      y = 1.1 + (i < 4 ? 0.078 : -0.078);
    add(block(0.028, 0.135, 0.006, 0.002), 'Ink', face(x, y, 0.008), 190);
    add(block(0.056, 0.0035, 0.004, 0.001), 'Screen', face(x, y, 0.01), 180);
  }
  add(pillow(0.62, 0.27, 0.1, 0.02), 'HullArmorSlate', face(-0.86, 1.05, -0.045), 180);
  add(block(0.27, 0.1, 0.012, 0.004), 'Ink', face(-1.0, 1.1, 0.01), 180);
  for (let i = 0; i < 4; i++)
    add(
      block(0.045 + (i % 3) * 0.02, 0.008, 0.004, 0.001),
      'Screen',
      face(-1.06 + (i % 2) * 0.1, 1.125 - (i >> 1) * 0.035, 0.018),
      180,
    );
  for (const [x, y, r] of [
    [-0.78, 1.1, 0.034],
    [-0.66, 1.1, 0.026],
  ]) {
    add(tube(r, 0.05, 24).rotateX(Math.PI / 2), 'Alloy', face(x, y, 0.03), 200);
    add(block(0.006, r * 0.8, 0.006, 0.001), 'Ceramic', face(x, y + r * 0.4, 0.056), 200);
  }
  for (let i = 0; i < 10; i++)
    add(
      pillow(0.034, 0.03, 0.03, 0.008, 2),
      i % 4 === 1 ? 'Signal' : i % 3 ? 'Ceramic' : 'Graphite',
      face(-1.1 + i * 0.053, 0.985, 0.016),
      200,
    );
  for (const x of [1.24, -1.36]) {
    add(
      turned(
        [
          [0.075, -0.02],
          [0.088, -0.01],
          [0.088, 0.015],
          [0.072, 0.02],
        ],
        28,
      ).rotateX(-Math.PI / 2),
      'Graphite',
      face(x, 1.0),
      190,
    );
    for (let i = 0; i < 4; i++)
      add(
        block(0.135 - Math.abs(i - 1.5) * 0.02, 0.006, 0.03, 0.002),
        'Graphite',
        face(x, 1.0 + (i - 1.5) * 0.034, 0).multiply(m4(0, 0, 0, 0.6)),
        170,
      );
  }
  pipe([-1.2, 0.74, 5.98], [-0.52, 0.74, 5.98], 0.024, 'Rubber', 190);
  for (const x of [-1.2, -0.52]) pipe([x, 0.74, 5.98], [x, 0.74, 6.14], 0.018, 'Alloy', 160);
  add(block(0.34, 0.012, 0.46, 0.004), 'Alloy', m4(-0.72, 0.962, 6.42, 0.147, 0.22), 225);
  add(block(0.3, 0.006, 0.41, 0.001), 'Paper', m4(-0.72, 0.972, 6.42, 0.147, 0.22), 235);
  add(block(0.1, 0.02, 0.04, 0.005), 'BoltsChrome', m4(-0.765, 0.955, 6.61, 0.147, 0.22), 225);
  const axis = (x: number, y: number, z: number) => m4(...HELM.at, HELM.tilt).multiply(m4(x, y, z));
  const at = (x: number, y: number, z: number) => new T.Vector3().setFromMatrixPosition(axis(x, y, z)).toArray();
  pipe(at(0, 0, 0.02), at(0, 0, 0.4), 0.046, 'Alloy', 170);
  add(pillow(0.19, 0.174, 0.285, 0.042), 'Graphite', axis(0, 0, 0.31), 170);
  for (let i = 0; i < 5; i++)
    add(new T.TorusGeometry(0.06 + 0.005 * i, 0.014, 8, 24), 'Rubber', axis(0, 0, 0.072 + 0.023 * i), 130);
  pipe(at(0, -0.02, 0.38), [0.62, 0.62, 6.16], 0.085, 'HullDarkSteel', 145);
  for (const s of [-1, 1]) {
    pipe(at(s * 0.07, 0.015, 0.217), at(s * 0.285, 0.095, 0.142), 0.012, 'Alloy', 195);
    add(pillow(0.112, 0.04, 0.045, 0.018, 3), 'Graphite', axis(0.294 * s, 0.095, 0.142), 195);
    add(block(0.009, 0.034, 0.046, 0.003), 'Ceramic', axis(0.323 * s, 0.095, 0.142), 190);
  }
  for (const [x, w] of PEDAL.pads) {
    const pad = m4(x, PEDAL.y, PEDAL.z, PEDAL.tilt);
    pipe([x, PEDAL.y, PEDAL.z + 0.012], [x, 0.603, 6.21], 0.022, 'HullDarkSteel', 125);
    add(pillow(w, 2 * PEDAL.half, 2 * PEDAL.depth, 0.015, 3), 'Rubber', pad, 125);
    for (let i = -3; i <= 3; i++)
      add(block(w - 0.02, 0.012, 0.012, 0.003), 'Graphite', pad.clone().multiply(m4(0, 0.024 * i, -0.019)), 140);
  }
  add(pillow(0.354, 0.394, 1.372, 0.04), 'HullArmorSlate', m4(0, 0.375, 4.825), 150);
  add(pillow(0.334, 0.037, 1.305, 0.017), 'Graphite', m4(0, 0.583, 4.825), 170);
  add(pillow(0.322, 0.13, 0.57, 0.05), 'Pad', m4(0, 0.644, 4.49), 185);
  add(pillow(0.237, 0.025, 0.366, 0.011), 'Alloy', m4(-0.024, 0.611, 5.22), 205);
  add(pillow(0.158, 0.018, 0.304, 0.009), 'Rubber', m4(-0.024, 0.623, 5.22), 150);
  for (let i = 0; i < 4; i++)
    add(
      new T.TorusGeometry(0.066 - 0.01 * i, 0.012, 7, 24).rotateX(Math.PI / 2),
      'Graphite',
      m4(-0.024, 0.64 + 0.018 * i, 5.22),
      155,
    );
  pipe([-0.024, 0.627, 5.22], [-0.024, 0.853, 5.169], 0.017, 'BoltsChrome', 205);
  add(pillow(0.102, 0.088, 0.134, 0.039), 'Rubber', m4(-0.024, 0.875, 5.164, -0.17), 190);
  add(pillow(0.068, 0.019, 0.089, 0.009), 'Signal', m4(-0.024, 0.914, 5.158, -0.17), 210);
  pipe([0.129, 0.6, 4.85], [0.129, 0.72, 5.13], 0.021, 'Alloy', 150);
  pipe([0.129, 0.662, 4.994], [0.129, 0.742, 5.18], 0.032, 'Rubber', 180);
  add(block(3.52, 0.15, 5.26, 0.011), 'HullArmorSlate', m4(0, 0.108, 4.48), 130);
  for (let i = 0; i < 30; i++) add(block(3.41, 0.009, 0.028, 0.003), 'HullDarkSteel', m4(0, 0.186, 2 + i * 0.163), 145);
  for (const [x, , z] of SEATS) {
    add(block(0.918, 0.016, 0.922, 0.005), 'Rubber', m4(x, 0.195, z + 0.804), 135);
    for (let j = -5; j <= 5; j++)
      add(block(0.015, 0.009, 0.825, 0.003), 'Graphite', m4(x + j * 0.078, 0.205, z + 0.804), 146);
  }
  add(block(3.3, 2.2, 0.06, 0.02), 'Liner', m4(0, 1.2, back), 140);
  add(pillow(0.9, 1.52, 0.06, 0.025), 'HullArmorMid', m4(0, 0.92, back + 0.05), 150);
  add(new T.TorusGeometry(0.14, 0.016, 10, 32), 'Signal', m4(0, 0.98, back + 0.13), 120);
  for (const a of [0, 1.05, 2.1]) add(tube(0.01, 0.27, 8), 'Alloy', m4(0, 0.98, back + 0.13, 0, 0, a), 110);
  add(
    turned(
      [
        [0, 0],
        [0.075, 0.01],
        [0.08, 0.04],
        [0.08, 0.4],
        [0.05, 0.47],
        [0.025, 0.49],
        [0.025, 0.54],
        [0, 0.54],
      ],
      24,
    ),
    'Signal',
    m4(1.18, 0.55, back + 0.16),
    110,
  );
  add(tube(0.083, 0.03, 24), 'Alloy', m4(1.18, 0.82, back + 0.16), 110);

  for (const [x, , z] of SEATS) {
    const at = (g: T.BufferGeometry, look: LookName, m: T.Matrix4, open: number) =>
      add(g, look, m4(x, 0, z).multiply(m), open);
    at(pillow(0.551, 0.205, 0.434, 0.025, 2), 'HullDarkSteel', m4(0, 0.301, -0.112), 107);
    for (const q of [-1, 1]) {
      if (x !== SEATS[0][0] || z !== SEATS[0][2]) {
        const { half, y, reach } = BRACE,
          a = q * half;
        at(block(0.065, 0.16, 0.6, 0.018), 'HullArmorSlate', m4(a, 0.592, 0.184), 144);
        at(pillow(0.093, 0.099, 0.51, 0.031), 'Pad', m4(a, 0.699, 0.175), 171);
        at(tube(0.021, y - 0.47, 18), 'Alloy', m4(a, (y + 0.47) / 2 + 0.106, reach), 179);
        at(tube(0.029, 0.19, 18), 'Rubber', m4(a, y, reach), 204);
        for (const end of [-1, 1]) at(tube(0.031, 0.015, 18), 'Signal', m4(a, y + end * 0.099, reach), 192);
      }
      at(block(0.067, 0.08, 0.724), 'Alloy', m4(q * 0.263, 0.237, -0.017), 137);
      at(block(0.055, 0.212, 0.464), 'Graphite', m4(q * 0.261, 0.353, -0.081), 126);
      for (const end of [-0.3, 0.302]) at(tube(0.018, 0.012, 6), 'BoltsChrome', m4(q * 0.263, 0.279, end), 160);
      at(pillow(0.085, 0.24, 0.091, 0.023, 3), 'Graphite', m4(q * 0.379, 0.563, -0.03, -0.16), 163);
      at(pillow(0.067, 0.027, 0.051, 0.012, 2), 'Signal', m4(q * 0.379, 0.679, -0.049, -0.16), 199);
    }
    at(pillow(0.64, 0.1, 0.62, 0.04), 'Graphite', m4(0, 0.44, 0.06, -0.1), 110);
    for (let i = 0; i < 5; i++)
      at(pillow(0.5, 0.12, 0.15, 0.05), 'Seat', m4(0, 0.515 + (i - 2) * 0.013, -0.2 + i * 0.125, -0.1), 150);
    at(pillow(0.62, 0.98, 0.1, 0.04), 'HullArmorSlate', m4(0, 0.96, -0.4, -0.14), 180);
    at(pillow(0.46, 0.34, 0.05, 0.02), 'Seat', m4(0, 0.74, -0.44, -0.14), 170);
    at(pillow(0.47, 0.05, 0.06, 0.02), 'Harness', m4(0, 0.92, -0.47, -0.14), 170);
    for (let i = 0; i < 6; i++)
      at(pillow(0.48, 0.165, 0.13, 0.055), 'Seat', m4(0, 0.62 + i * 0.145, -0.27 - i * 0.0205, -0.14), 160);
    at(pillow(0.36, 0.22, 0.13, 0.055), 'Seat', m4(0, 1.6, -0.43, -0.14), 170);
    for (const q of [-0.09, 0.09]) at(tube(0.012, 0.2, 10), 'BoltsChrome', m4(q, 1.46, -0.42, -0.14), 150);
    for (const s of [-1, 1]) {
      at(pillow(0.12, 0.17, 0.58, 0.055), 'Seat', m4(s * 0.295, 0.53, 0.06, -0.1), 150);
      at(pillow(0.12, 0.8, 0.19, 0.055), 'Seat', m4(s * 0.285, 0.94, -0.29, -0.14), 150);
      at(pillow(0.052, 0.84, 0.014, 0.006, 2), 'Harness', m4(s * 0.13, 1.02, -0.232, -0.14), 170);
      at(pillow(0.075, 0.05, 0.02, 0.006, 2), 'Alloy', m4(s * 0.13, 1.12, -0.232, -0.14), 180);
    }
  }
  return list;
}
export function wheel(tube: Tube, block: Block): Made[] {
  const r = HELM.radius;
  const list: Made[] = [
    [new T.TorusGeometry(r, 0.026, 18, 88), 'Rubber'],
    [new T.TorusGeometry(r - 0.016, 0.003, 6, 88), 'Harness', m4(0, 0, -0.02)],
    [tube(0.074, 0.09, 32).rotateX(Math.PI / 2), 'HullDarkSteel', m4(0, 0, 0.037)],
    [pillow(0.207, 0.154, 0.09, 0.041), 'Pad', m4(0, -0.005, 0)],
    [tube(0.044, 0.012, 32).rotateX(Math.PI / 2), 'Alloy', m4(0, 0, -0.045)],
    [tube(0.037, 0.015, 32).rotateX(Math.PI / 2), 'Graphite', m4(0, 0, -0.047)],
  ];
  for (const a of [-1.83, 1.83, Math.PI]) {
    const at = (x: number, y: number, z: number) => m4(0, 0, 0, 0, 0, a).multiply(m4(x, y, z));
    list.push(
      [pillow(0.063, 0.191, 0.033, 0.014, 3), 'Graphite', at(0, 0.149, 0.005)],
      [pillow(0.043, 0.129, 0.013, 0.006, 2), 'Alloy', at(0, 0.15, -0.011)],
      [pillow(0.019, 0.084, 0.013, 0.006, 2), 'Rubber', at(0, 0.154, -0.013)],
    );
  }
  for (let i = -1; i <= 1; i++)
    list.push([
      block(0.008, 0.037 - 0.016 * Math.abs(i), 0.004, 0.001),
      'Ceramic',
      m4(i * 0.013, 0, -0.055, 0, 0, -0.31),
    ]);
  list.push([new T.TorusGeometry(r, 0.027, 14, 8, 0.149), 'Signal', m4(0, 0, 0, 0, 0, Math.PI / 2 - 0.0745)]);
  return list.map(([g, l, m]): Made => [g, l, m, 222]);
}
export function ladders(tube: Tube, block: Block): Made[] {
  const { x, half, low, high, pitch } = LADDER,
    list: Made[] = [];
  for (const side of [1, -1]) {
    for (const z of [-half, half]) {
      list.push([tube(0.0285, high - low + 0.05, 14), 'HullTitanium', m4(side * x, (high + low) / 2, z)]);
      for (const y of [0.21, 1.473])
        list.push([tube(0.028, 0.54, 14).rotateZ(Math.PI / 2), 'HullGunmetal', m4(side * (x - 0.267), y, z)]);
      for (const y of [low + 0.18, -0.24, 1.235])
        list.push([tube(0.033, 0.126, 14), 'HullSignalRed', m4(side * x, y, z)]);
    }
    for (let y = low; y < 0.29; y += pitch) {
      list.push([block(0.128, 0.064, half * 2 + 0.045, 0.01), 'HullGunmetal', m4(side * x, y, 0)]);
      for (const z of [-0.248, 0.248])
        list.push([block(0.015, 0.046, 0.13, 0.006), 'HullHazardYel', m4(side * (x + 0.062), y, z)]);
    }
  }
  return list;
}
export const needle = (block: Block): Made[] => [
  [block(0.011, 0.139, 0.005, 0.002), 'Screen', m4(0, 0.046, 0), 230],
  [new T.CylinderGeometry(0.016, 0.016, 0.012, 16).rotateX(Math.PI / 2), 'Graphite', null, 220],
];
export const slider = (block: Block): Made[] => [[block(0.044, 0.02, 0.016, 0.004), 'Screen', null, 220]];
export function film(): T.BufferGeometry {
  const pos: number[] = [],
    at: number[] = [],
    idx: number[] = [];
  for (const { wiped, at: c } of WINDOWS) {
    const n = pos.length / 3,
      w = Math.hypot(c[1][0] - c[0][0], c[1][2] - c[0][2]),
      h = Math.hypot(c[3][1] - c[0][1], c[3][2] - c[0][2]);
    c.forEach((p, i) => {
      pos.push(...p);
      at.push(i === 1 || i === 2 ? w : 0, i > 1 ? h : 0, wiped ? 1 : 0);
    });
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('at', new T.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
