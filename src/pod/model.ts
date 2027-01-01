import {
  Shop,
  hullSheet,
  rect,
  rounded,
  disc,
  type Model,
  type Pair,
  type Sheet,
  type Six,
  type Triple,
} from './shape.ts';
import { HULL, FLOOR, CEILING, DOOR, PANE, RAMP, RAIL, LEG } from './plan.ts';

export const M = {
  hull: 0,
  dark: 1,
  signal: 2,
  metal: 3,
  rod: 4,
  rubber: 5,
  liner: 6,
  cloth: 7,
  plastic: 8,
  tread: 9,
  nozzle: 10,
  lamp: 11,
  strap: 12,
  olive: 13,
  gas: 14,
  cable: 15,
  pad: 16,
  paper: 17,
};
export const DESK = { screen: { x: 0.3, y: FLOOR + 0.86, z: -1.075, w: 0.54, h: 0.3375, lean: -0.62 } };
export const LOOSE = {
  bulb: { x: 1.02, y: CEILING - 0.012, z: 0.62, long: 0.34 },
  bulb2: { x: 0.37, y: CEILING - 0.02, z: -1.05, long: 0.34 },
  tag: { x: -0.56, y: PANE.high - 0.008, z: -1.185, long: 0.17 },
  strap: [
    { x: -0.62, y: CEILING - 0.085, z: 0.3, long: 0.2 },
    { x: 0.42, y: CEILING - 0.085, z: 0.52, long: 0.2 },
  ],
};
export const LAMPS = {
  ceiling: { x: 0, y: CEILING - 0.045, z: 0.12, w: 0.66, d: 0.2 },
  door: { x: 0, y: 3.15, z: 1.262 },
  mast: { x: -0.98, y: 4.05, z: -0.72 },
};

const { half: A, deep: B, low: LOW, wall: _WALL, shoulder: SH, roof: ROOF, thick: TH } = HULL,
  D = DOOR,
  P = PANE,
  PI = Math.PI;
const IN = { half: A - TH, deep: B - TH, corner: HULL.corner - TH, wall: 2.8, shoulder: 0.2 };

interface PlateOptions {
  t?: number;
  mat?: number;
  tone?: number;
  r?: number;
  step?: number;
  screws?: boolean;
  holes?: Pair[][];
}
interface PanelOptions {
  m?: number;
  tone?: number;
  t?: number;
  screws?: boolean;
  bevel?: number;
}

export const SHEET = 2048;
export function buildModel(size = SHEET): Model {
  const S = new Shop(),
    out = hullSheet(HULL),
    inn = hullSheet(IN, true),
    back = out.around / 2,
    _front = 0;
  const edgeBolts = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    step: number,
    put: (x: number, y: number) => void,
  ) => {
    const nx = Math.max(1, Math.round((x1 - x0) / step)),
      ny = Math.max(1, Math.round((y1 - y0) / step));
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx;
      put(x, y0);
      put(x, y1);
    }
    for (let i = 1; i < ny; i++) {
      const y = y0 + ((y1 - y0) * i) / ny;
      put(x0, y);
      put(x1, y);
    }
  };
  const o: Six = [0, 0, 0, 0, 0, 0],
    on = (sheet: Sheet, s: number, v: number, d: number, fn: () => void) => {
      sheet.map(s, v, d, 0, 0, 1, o);
      S.face(o[0], o[1], o[2], o[3], o[4], o[5]);
      fn();
      S.done();
    };

  S.into('hull').use(M.dark, { inside: 0 });
  {
    const door = rect(-D.half - 0.03, 0.7, D.half + 0.03, D.high + 0.03, 0.12),
      pane = rect(back - P.half - 0.03, P.low - 0.03, back + P.half + 0.03, P.high + 0.03, 0.16),
      seam = back / 2;
    S.use(M.dark, { tone: 0.25, dense: 0.5 }).slab(rect(-seam, LOW, seam, out.top, 0), {
      holes: [door],
      thick: 0.03,
      base: -0.032,
      bevel: 0.001,
      sheet: out,
      sides: false,
    });
    S.slab(rect(seam, LOW, out.around - seam, out.top, 0), {
      holes: [pane],
      thick: 0.03,
      base: -0.032,
      bevel: 0.001,
      sheet: out,
      sides: false,
    });
  }
  const plate = (
    s0: number,
    v0: number,
    s1: number,
    v1: number,
    { t = 0.011, mat = M.hull, tone = 0.5, r = 0.014, step = 0.15, screws = true, holes }: PlateOptions = {},
  ) => {
    const g = 0.0045;
    S.use(mat, { tone }).slab(rect(s0 + g, v0 + g, s1 - g, v1 - g, r, 3), {
      thick: t,
      bevel: 0.0028,
      sheet: out,
      holes,
    });
    if (screws) {
      S.use(M.metal, { tone: 0.4 });
      edgeBolts(s0 + 0.026, v0 + 0.026, s1 - 0.026, v1 - 0.026, step, (s, v) =>
        on(out, s, v, t, () => S.screw(0, 0, 0, 0.0062)),
      );
    }
  };
  const _c1 = out.marks[0],
    _side0 = out.marks[1],
    _side1 = out.marks[2],
    tones = [0.46, 0.54, 0.5, 0.58, 0.43, 0.52];
  for (const i of [1, -1]) {
    const p = (a: number, b: number, c: number, d: number, more?: PlateOptions) =>
        i > 0 ? plate(a, b, c, d, more) : plate(-c, b, -a, d, more),
      k = i > 0 ? 0 : 3;
    p(0.735, 0.985, 1.62, 1.72, { tone: tones[k] });
    p(0.735, 1.72, 1.62, 2.4, { tone: tones[k + 1] });
    p(0.735, 2.4, 1.62, 2.9, { tone: tones[k + 2] });
    p(1.62, 0.985, 2.665, 1.55, { tone: tones[(k + 2) % 6] });
    p(2.665, 0.985, 3.71, 1.55, { tone: tones[(k + 4) % 6] });
    p(1.62, 1.55, 3.71, 2.4, { tone: tones[(k + 1) % 6] });
    p(1.62, 2.4, 2.665, 2.9, { tone: tones[(k + 5) % 6] });
    p(2.665, 2.4, 3.71, 2.9, { tone: tones[(k + 3) % 6] });
    p(3.71, 0.985, 4.265, 1.72, { tone: tones[(k + 1) % 6] });
    p(3.71, 1.72, 4.265, 2.4, { tone: tones[(k + 4) % 6] });
    p(3.71, 2.4, 4.265, 2.9, { tone: tones[k] });
    p(4.265, 0.985, back, 1.585, { tone: tones[(k + 2) % 6] });
    p(0.735, 2.9, 1.62, out.top, { tone: tones[(k + 3) % 6], step: 0.2 });
    p(1.62, 2.9, 3.71, out.top, { tone: tones[k], step: 0.2 });
    p(3.71, 2.9, 4.265, out.top, { tone: tones[(k + 2) % 6], step: 0.2 });
    p(0.735, LOW, 1.62, 0.985, { t: 0.024, mat: M.dark, tone: 0.5, step: 0.11 });
    p(1.62, LOW, 3.71, 0.985, { t: 0.024, mat: M.dark, tone: 0.56, step: 0.13 });
    p(3.71, LOW, back, 0.985, { t: 0.024, mat: M.dark, tone: 0.47, step: 0.13 });
  }
  plate(-0.735, 2.985, 0.735, out.top, { tone: 0.5, step: 0.2 });
  plate(4.265, 2.955, out.around - 4.265, out.top, { tone: 0.55, step: 0.2 });
  S.use(M.hull, { tone: 0.52 })
    .at(0, ROOF, 0, -PI / 2)
    .slab(
      rounded(
        [
          [-A + SH, -B + SH],
          [A - SH, -B + SH],
          [A - SH, B - SH],
          [-A + SH, B - SH],
        ],
        HULL.corner - SH,
        8,
      ),
      { thick: 0.012, base: -0.006, bevel: 0.003 },
    )
    .done();

  const gate = rect(-D.half, D.low, D.half, D.high, D.corner, 7);
  S.use(M.dark, { tone: 0.55, dense: 1.2 })
    .at(0, 0, B)
    .slab(
      rounded(
        [
          [-0.73, 0.7],
          [0.73, 0.7],
          [0.73, 2.975],
          [-0.73, 2.975],
        ],
        0.07,
        5,
      ),
      { holes: [gate], thick: 0.205, base: -0.175, bevel: 0.006, seg: 3 },
    )
    .done();
  S.use(M.metal, { tone: 0.5 });
  for (const y of [0.86, 1.15, 1.45, 1.75, 2.05, 2.35, 2.62])
    for (const i of [1, -1])
      S.at(0, 0, B + 0.03)
        .bolt(i * 0.672, y, 0, 0.0085, { turn: y * 7 + i })
        .done();
  for (const x of [-0.5, -0.25, 0, 0.25, 0.5])
    S.at(0, 0, B + 0.03)
      .bolt(x, 0.738, 0, 0.0085, { turn: x * 9 })
      .done();
  {
    const r = 0.024,
      h = D.half + r,
      l = D.low - r,
      t = D.high + r,
      k = rect(-h, l, h, t, D.corner + r, 8);
    S.use(M.rubber, { tone: 0.4 }).tube(
      k.map((p) => [p[0], p[1], B + 0.034]),
      0.013,
      { closed: true, seg: 8 },
    );
    S.tube(
      k.map((p) => [p[0] * 1.03, 1.78 + (p[1] - 1.78) * 1.013, B + 0.031]),
      0.008,
      { closed: true, seg: 6 },
    );
  }
  S.use(M.metal, { tone: 0.42 }).box(0, FLOOR - 0.002, B - 0.06, 1.0, 0.012, 0.23, { bevel: 0.004 });

  S.at(0, 0, -B, 0, PI);
  const hole = rect(-P.half, P.low, P.half, P.high, P.corner, 8);
  S.use(M.dark, { tone: 0.5, dense: 1.2 }).slab(
    rounded(
      [
        [-1.06, 1.59],
        [1.06, 1.59],
        [1.06, 2.95],
        [-1.06, 2.95],
      ],
      0.25,
      8,
    ),
    { holes: [hole], thick: 0.21, base: -0.175, bevel: 0.007, seg: 3 },
  );
  S.use(M.metal, { tone: 0.5 });
  {
    const ring = rounded(
        [
          [-0.992, 1.655],
          [0.992, 1.655],
          [0.992, 2.885],
          [-0.992, 2.885],
        ],
        0.205,
        6,
      ),
      L: number[] = [];
    let sum = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      L.push(sum);
      sum += Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    const n = 44;
    for (let k = 0; k < n; k++) {
      const at = (sum * k) / n;
      const i = L.findLastIndex((v) => v <= at);
      const p = ring[i],
        q = ring[(i + 1) % ring.length],
        t = (at - L[i]) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1);
      S.bolt(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 0.035, 0.0092, { turn: k * 1.7 });
    }
  }
  S.use(M.rubber, { tone: 0.35 });
  for (const [r, z] of [
    [0.012, -0.028],
    [0.012, -0.075],
  ])
    S.tube(
      rect(-P.half + r * 0.4, P.low + r * 0.4, P.half - r * 0.4, P.high - r * 0.4, P.corner, 8).map((p) => [
        p[0],
        p[1],
        z,
      ]),
      r,
      { closed: true, seg: 8 },
    );
  S.use(M.signal, { tone: 0.5 }).tube(
    [
      [-0.86, 1.5, 0.012],
      [-0.86, 1.5, 0.085],
      [-0.3, 1.5, 0.085],
      [-0.3, 1.5, 0.012],
    ],
    0.013,
    { bend: 0.035 },
  );
  S.use(M.dark, { tone: 0.5 });
  for (const x of [-0.86, -0.3])
    S.at(x, 1.5, 0.012, PI / 2)
      .lathe(
        [
          [0.03, 0],
          [0.03, 0.008],
          [0.016, 0.012],
        ],
        { seg: 16 },
      )
      .done();
  S.done();

  for (const x of [-0.36, 0.36]) {
    S.use(M.dark, { tone: 0.6 }).at(x, 0, B + 0.028);
    S.box(0, D.hinge.y + 0.03, 0.012, 0.2, 0.15, 0.024, { bevel: 0.004, r: 0.012 });
    for (const i of [-1, 1]) {
      S.at(i * 0.066, 0, 0, 0, PI / 2)
        .slab(
          rounded(
            [
              [0.01, D.hinge.y - 0.055],
              [0.01, D.hinge.y + 0.085],
              [-0.055, D.hinge.y + 0.04],
              [-0.095, D.hinge.y],
              [-0.055, D.hinge.y - 0.045],
            ],
            [0.004, 0.004, 0.03, 0.036, 0.03],
            5,
          ),
          { thick: 0.02, base: -0.01, bevel: 0.003, back: true },
        )
        .done();
    }
    S.use(M.metal, { tone: 0.45 });
    for (const i of [-1, 1])
      for (const y of [-0.018, 0.078]) S.bolt(i * 0.088, D.hinge.y + y, 0.024, 0.0085, { turn: x + y * 40 });
    S.at(-0.088, D.hinge.y, D.hinge.z - B - 0.028, 0, 0, -PI / 2)
      .lathe(
        [
          [0, 0],
          [0.021, 0],
          [0.021, 0.012],
          [0.0145, 0.014],
          [0.0145, 0.162],
          [0.021, 0.164],
          [0.021, 0.176],
          [0, 0.176],
        ],
        { seg: 18, bevel: 0.002 },
      )
      .done();
    S.done();
  }
  for (const i of [1, -1]) {
    const f = D.strut.foot,
      x = i * D.strut.x;
    S.use(M.dark, { tone: 0.6 })
      .at(x, f.y, B + 0.03)
      .box(0, -0.005, 0.008, 0.115, 0.17, 0.016, { bevel: 0.003, r: 0.012 });
    for (const k of [-1, 1])
      S.at(k * 0.036, 0, 0, 0, PI / 2)
        .slab(
          rounded(
            [
              [-0.01, -0.05],
              [-0.01, 0.05],
              [-0.065, 0.028],
              [-0.095, 0],
              [-0.065, -0.03],
            ],
            [0.003, 0.003, 0.02, 0.03, 0.02],
            5,
          ),
          { thick: 0.014, base: -0.007, bevel: 0.002, back: true },
        )
        .done();
    S.use(M.metal);
    for (const k of [-1, 1]) for (const y of [-0.068, 0.058]) S.bolt(k * 0.038, y, 0.016, 0.0075, { turn: y * 30 });
    S.at(-0.052, 0, f.z - B - 0.03, 0, 0, -PI / 2)
      .lathe(
        [
          [0, 0],
          [0.017, 0],
          [0.017, 0.1],
          [0, 0.1],
        ],
        { seg: 14 },
      )
      .done();
    S.done();
  }
  for (const i of [1, -1]) {
    S.use(M.signal, { tone: 0.55 }).tube(
      [
        [i * 0.845, 1.38, B + 0.005],
        [i * 0.845, 1.38, B + 0.085],
        [i * 0.845, 2.12, B + 0.085],
        [i * 0.845, 2.12, B + 0.005],
      ],
      0.0155,
      { bend: 0.04, seg: 12 },
    );
    S.use(M.dark, { tone: 0.55 });
    for (const y of [1.38, 2.12])
      S.at(i * 0.845, y, B + 0.009, PI / 2)
        .lathe(
          [
            [0.036, 0],
            [0.036, 0.009],
            [0.02, 0.014],
          ],
          { seg: 18 },
        )
        .done();
  }
  {
    const l = LAMPS.door;
    S.use(M.dark, { tone: 0.5 }).at(l.x, l.y, l.z, 0.3);
    for (const x of [-0.11, 0.11])
      S.at(x, 0, 0, 0, PI / 2)
        .slab(
          rounded(
            [
              [0.05, -0.1],
              [0.05, 0.02],
              [-0.05, 0.02],
              [-0.075, -0.075],
            ],
            0.012,
            4,
          ),
          { thick: 0.012, base: -0.006, bevel: 0.002, back: true },
        )
        .done();
    S.box(0, 0, 0, 0.34, 0.1, 0.12, { bevel: 0.008, r: 0.02 });
    S.use(M.lamp, { tone: 0.2 }).box(0, 0, 0.063, 0.27, 0.062, 0.014, { bevel: 0.004, r: 0.012 });
    S.use(M.metal, { tone: 0.4 });
    for (const x of [-0.09, 0, 0.09])
      S.tube(
        [
          [x, -0.052, 0.05],
          [x, -0.045, 0.088],
          [x, 0.045, 0.088],
          [x, 0.052, 0.05],
        ],
        0.0032,
        { bend: 0.012, seg: 6 },
      );
    S.tube(
      [
        [-0.15, 0, 0.05],
        [-0.145, 0, 0.088],
        [0.145, 0, 0.088],
        [0.15, 0, 0.05],
      ],
      0.0032,
      { bend: 0.012, seg: 6 },
    );
    S.done();
  }

  S.at(A + 0.011, 0, 0, 0, PI / 2);
  S.use(M.hull, { tone: 0.62 }).slab(rect(-0.05, 1.66, 0.62, 2.3, 0.05, 5), { thick: 0.014, bevel: 0.004 });
  S.use(M.rubber, { tone: 0.4 }).tube(
    rect(-0.058, 1.652, 0.628, 2.308, 0.055, 5).map((p) => [p[0], p[1], 0.003]),
    0.005,
    { closed: true, seg: 6 },
  );
  S.use(M.metal, { tone: 0.45 });
  for (const y of [1.8, 2.16]) {
    S.at(-0.048, y, 0.012).box(0, 0, 0.006, 0.05, 0.075, 0.012, { bevel: 0.002 }).done();
    S.at(-0.062, y - 0.045, 0.018)
      .lathe(
        [
          [0, 0],
          [0.011, 0],
          [0.011, 0.09],
          [0, 0.09],
        ],
        { seg: 12 },
      )
      .done();
  }
  for (const y of [1.84, 2.12]) {
    S.use(M.dark, { tone: 0.4 })
      .at(0.55, y, 0.014, PI / 2)
      .lathe(
        [
          [0.036, 0],
          [0.036, 0.004],
          [0.03, 0.006],
          [0, 0.006],
        ],
        { seg: 20 },
      )
      .done();
    S.use(M.metal, { tone: 0.5 }).box(0.55, y, 0.026, 0.013, 0.054, 0.012, { bevel: 0.002 });
  }
  for (let k = 0; k < 7; k++)
    S.use(M.dark, { tone: 0.45 })
      .at(0.24, 1.86 + k * 0.045, 0.014, 0.45)
      .box(0, 0, 0.002, 0.3, 0.036, 0.004, { bevel: 0.0015 })
      .done();
  for (const [x, t] of [
    [-0.3, 0.5],
    [-0.52, 0.42],
  ]) {
    S.use(M.gas, { tone: t })
      .at(x, 1.09, 0.105)
      .lathe(
        [
          [0, 0],
          [0.055, 0.004],
          [0.088, 0.035],
          [0.093, 0.075],
          [0.093, 0.72],
          [0.082, 0.79],
          [0.05, 0.835],
          [0.03, 0.85],
          [0.03, 0.875],
          [0, 0.875],
        ],
        { seg: 28, bevel: 0.001, smooth: 0.7 },
      )
      .done();
    S.use(M.metal, { tone: 0.45 })
      .at(x, 1.965, 0.105)
      .lathe(
        [
          [0.017, 0],
          [0.017, 0.05],
          [0.026, 0.052],
          [0.026, 0.066],
          [0, 0.066],
        ],
        { seg: 14 },
      )
      .done();
    S.use(M.signal, { tone: 0.4 })
      .at(x, 2.033, 0.105)
      .lathe(
        [
          [0.004, 0],
          [0.032, 0.002],
          [0.034, 0.012],
          [0.028, 0.018],
          [0, 0.018],
        ],
        { seg: 10, bevel: 0.002 },
      )
      .done();
    S.use(M.rubber, { tone: 0.5 }).tube(
      [
        [x, 1.99, 0.13],
        [x, 1.99, 0.19],
        [x + 0.02, 2.12, 0.16],
        [x + 0.03, 2.22, 0.05],
        [x + 0.03, 2.22, 0.0],
      ],
      0.009,
      { bend: 0.05 },
    );
  }
  for (const y of [1.24, 1.68]) {
    S.use(M.metal, { tone: 0.4 });
    S.tube(
      [
        [-0.655, y, 0.0],
        [-0.655, y, 0.1],
        [-0.6, y, 0.203],
        [-0.22, y, 0.203],
        [-0.165, y, 0.1],
        [-0.165, y, 0.0],
      ],
      0.0095,
      { bend: 0.05, seg: 6 },
    );
    S.box(-0.41, y, 0.204, 0.06, 0.035, 0.014, { bevel: 0.002 });
    for (const x of [-0.655, -0.165]) S.bolt(x, y - 0.028, 0.001, 0.007);
  }
  S.use(M.dark, { tone: 0.5 }).box(-0.41, 1.055, 0.1, 0.5, 0.025, 0.205, { bevel: 0.003 });
  for (const x of [-0.62, -0.2])
    S.at(x, 1.0, 0.09, 0, PI / 2)
      .slab(
        [
          [-0.09, -0.0],
          [0.09, 0.045],
          [-0.09, 0.045],
        ].map((p) => [p[0], p[1]]),
        { thick: 0.012, base: -0.006, bevel: 0.002, back: true },
      )
      .done();
  S.done();

  S.at(-A - 0.011, 0, 0, 0, -PI / 2);
  S.use(M.dark, { tone: 0.55 }).box(-0.1, 1.98, 0.02, 0.96, 0.62, 0.026, { bevel: 0.004, r: 0.02 });
  S.use(M.metal, { tone: 0.62, dense: 0.6 });
  for (let k = 0; k < 24; k++)
    S.box(-0.1 - 0.43 + k * 0.0374, 1.98, 0.052, 0.0035, 0.56, 0.045, { bevel: 0.001, r: 0.001, seg: 1 });
  S.use(M.dark, { tone: 0.5 });
  for (const x of [-0.565, 0.365]) S.box(x, 1.98, 0.05, 0.026, 0.62, 0.07, { bevel: 0.003 });
  for (const x of [-0.565, 0.365])
    for (const y of [1.72, 2.24]) {
      S.use(M.metal);
      S.bolt(x, y, 0.085, 0.008);
    }
  S.use(M.rubber, { tone: 0.45 });
  for (const x of [0.24, 0.29])
    S.tube(
      [
        [x, 1.69, 0.045],
        [x, 1.52, 0.05],
        [x + 0.03, 1.32, 0.035],
        [x + 0.03, 1.12, 0.035],
        [x + 0.03, 1.02, 0.0],
      ],
      0.013,
      { bend: 0.06 },
    );
  S.use(M.metal, { tone: 0.4 });
  for (const y of [1.18, 1.4]) S.box(0.295, y, 0.035, 0.12, 0.02, 0.04, { bevel: 0.003 });
  for (const y of [1.18, 1.52, 1.86, 2.2, 2.54]) {
    S.use(M.signal, { tone: 0.5 }).tube(
      [
        [0.52, y, 0.0],
        [0.52, y, 0.11],
        [0.86, y, 0.11],
        [0.86, y, 0.0],
      ],
      0.0135,
      { bend: 0.03, seg: 10 },
    );
    S.use(M.dark, { tone: 0.5 });
    for (const x of [0.52, 0.86])
      S.at(x, y, 0.0, PI / 2)
        .lathe(
          [
            [0.03, 0],
            [0.03, 0.007],
            [0.017, 0.011],
          ],
          { seg: 14 },
        )
        .done();
  }
  S.done();

  S.use(M.dark, { tone: 0.52 });
  for (const x of [-0.55, 0.55]) S.box(x, ROOF + 0.025, 0, 0.07, 0.045, 1.9, { bevel: 0.006 });
  S.use(M.hull, { tone: 0.56 })
    .at(0.05, ROOF + 0.006, -0.1)
    .lathe(
      [
        [0.36, 0],
        [0.36, 0.035],
        [0.33, 0.045],
        [0.3, 0.075],
        [0, 0.085],
      ],
      { seg: 40, bevel: 0.005 },
    )
    .done();
  S.use(M.metal);
  for (let k = 0; k < 12; k++)
    S.at(0.05 + Math.cos((k * PI) / 6) * 0.343, ROOF + 0.045, -0.1 + Math.sin((k * PI) / 6) * 0.343, -PI / 2)
      .bolt(0, 0, 0, 0.008, { turn: k })
      .done();
  {
    const l = LAMPS.mast;
    S.use(M.dark, { tone: 0.5 })
      .at(l.x, ROOF, l.z)
      .lathe(
        [
          [0.07, 0],
          [0.07, 0.02],
          [0.03, 0.035],
          [0.022, 0.06],
          [0.022, 0.5],
          [0.016, 0.51],
          [0.016, 0.86],
          [0, 0.86],
        ],
        { seg: 18 },
      )
      .done();
    S.use(M.dark)
      .at(l.x, l.y - 0.075, l.z)
      .lathe(
        [
          [0, 0],
          [0.045, 0.002],
          [0.05, 0.02],
          [0.05, 0.035],
        ],
        { seg: 20 },
      )
      .done();
    S.use(M.lamp, { tone: 0.8 })
      .at(l.x, l.y - 0.042, l.z)
      .lathe(
        [
          [0.043, 0],
          [0.044, 0.05],
          [0.03, 0.075],
          [0, 0.083],
        ],
        { seg: 20, bevel: 0, smooth: 1 },
      )
      .done();
    S.use(M.metal);
    S.tube(
      [
        [l.x + 0.3, ROOF, l.z + 0.1],
        [l.x + 0.012, ROOF + 0.42, l.z + 0.005],
      ],
      0.004,
      { seg: 6 },
    );
    S.tube(
      [
        [l.x + 0.02, ROOF, l.z + 0.32],
        [l.x + 0.003, ROOF + 0.42, l.z + 0.012],
      ],
      0.004,
      { seg: 6 },
    );
  }
  S.use(M.dark, { tone: 0.4 })
    .at(0.92, ROOF, -0.78)
    .lathe(
      [
        [0.05, 0],
        [0.05, 0.03],
        [0.012, 0.06],
        [0.008, 0.5],
        [0.004, 1.25],
        [0, 1.25],
      ],
      { seg: 10 },
    )
    .done();
  S.use(M.hull, { tone: 0.6 })
    .at(0.62, ROOF + 0.04, 0.55, 0, 0.5)
    .box(0, 0.06, 0, 0.34, 0.14, 0.26, { bevel: 0.012, r: 0.03 });
  S.use(M.plastic, { tone: 0.5 }).box(0, 0.06, 0.134, 0.22, 0.07, 0.01, { bevel: 0.003 });
  S.done();
  for (const [x, z] of [
    [1.02, 0.92],
    [-1.02, 0.92],
    [1.02, -0.92],
    [-1.02, -0.92],
  ]) {
    const a = Math.atan2(x, z);
    S.at(x, ROOF - 0.02, z, 0, a);
    S.use(M.dark, { tone: 0.58 }).box(0, 0.045, 0.02, 0.2, 0.15, 0.16, { bevel: 0.01, r: 0.02 });
    S.use(M.nozzle, { tone: 0.5 });
    for (const [ry, dx, dz] of [
      [PI / 2, 0.1, 0],
      [-PI / 2, -0.1, 0],
      [0, 0, 0.1],
    ])
      S.at(dx, 0.05, 0.02 + dz * 1.0, 0, ry)
        .at(0, 0, 0, PI / 2)
        .lathe(
          [
            [0.018, 0],
            [0.02, 0.015],
            [0.034, 0.06],
            [0.036, 0.062],
            [0.031, 0.058],
            [0.012, 0.008],
          ],
          { seg: 18, bevel: 0, smooth: 1 },
        )
        .done(2);
    S.done();
  }

  S.use(M.dark, { tone: 0.4, dense: 0.6 });
  S.at(0, LOW + 0.02, 0, PI / 2)
    .slab(
      rounded(
        [
          [-A + 0.03, -B + 0.03],
          [A - 0.03, -B + 0.03],
          [A - 0.03, B - 0.03],
          [-A + 0.03, B - 0.03],
        ],
        0.46,
        8,
      ),
      { thick: 0.02, bevel: 0.002 },
    )
    .done();
  for (const x of [-0.72, 0, 0.72]) S.box(x, LOW - 0.035, 0, 0.09, 0.09, 2.5, { bevel: 0.008 });
  for (const z of [-0.82, 0.82]) S.box(0, LOW - 0.03, z, 2.7, 0.08, 0.09, { bevel: 0.008 });
  for (const z of [-0.36, 0.36])
    S.use(M.metal, { tone: 0.55, dense: 0.6 })
      .at(-0.36, LOW - 0.05, z, 0, 0, 0)
      .at(0, 0, 0, 0, 0, -PI / 2)
      .lathe(
        [
          [0, -0.3],
          [0.08, -0.29],
          [0.13, -0.24],
          [0.14, -0.18],
          [0.14, 0.18],
          [0.13, 0.24],
          [0.08, 0.29],
          [0, 0.3],
        ],
        { seg: 26, bevel: 0, smooth: 1 },
      )
      .done(2);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      S.at(x * 0.98, LOW, z * 0.56);
      S.use(M.nozzle, { tone: 0.5, dense: 0.7 }).lathe(
        [
          [0.03, -0.05],
          [0.06, -0.1],
          [0.1, -0.198],
          [0.108, -0.202],
          [0.105, -0.2],
          [0.075, -0.12],
          [0.045, -0.05],
          [0.05, 0.0],
        ],
        { seg: 28, bevel: 0, smooth: 1 },
      );
      S.use(M.metal, { tone: 0.4 }).lathe(
        [
          [0.052, -0.03],
          [0.07, -0.025],
          [0.07, 0.01],
        ],
        { seg: 20 },
      );
      S.done();
    }
  S.use(M.cable, { tone: 0.5 });
  S.tube(
    [
      [-0.9, LOW - 0.03, 0.2],
      [-0.4, LOW - 0.07, 0.02],
      [0.4, LOW - 0.05, -0.05],
      [0.95, LOW - 0.03, -0.3],
    ],
    0.014,
    { bend: 0.1 },
  );
  S.tube(
    [
      [0.3, LOW - 0.03, 0.9],
      [0.3, LOW - 0.08, 0.3],
      [0.5, LOW - 0.06, -0.7],
    ],
    0.02,
    { bend: 0.1 },
  );

  {
    const t = LEG.top,
      f = LEG.foot,
      dx = f.x - t.x,
      dy = f.y - t.y,
      dz = f.z - t.z,
      l = Math.hypot(dx, dy, dz),
      n: Triple = [dx / l, dy / l, dz / l],
      at = (k: number): Triple => [t.x + n[0] * k, t.y + n[1] * k, t.z + n[2] * k];
    for (const i of [1, -1])
      for (const k of [1, -1]) {
        S.flip(i, 1, k);
        S.use(M.dark, { tone: 0.55 });
        const yaw = Math.atan2(1, 1);
        S.at(1.3, 0, 1.18, 0, yaw);
        S.slab(
          rounded(
            [
              [-0.17, 0.66],
              [0.17, 0.66],
              [0.17, 1.36],
              [0.1, 1.5],
              [-0.1, 1.5],
              [-0.17, 1.36],
            ],
            0.03,
            4,
          ),
          { thick: 0.05, base: 0.055, bevel: 0.006, seg: 3 },
        );
        for (const x of [-0.105, 0.105])
          S.at(x, 0, 0.1, 0, PI / 2)
            .slab(
              rounded(
                [
                  [0.0, 0.72],
                  [0.0, 1.44],
                  [-0.075, 1.42],
                  [-0.13, 1.33],
                  [-0.09, 1.18],
                  [-0.03, 0.74],
                ],
                [0.004, 0.004, 0.05, 0.05, 0.06, 0.02],
                5,
              ),
              { thick: 0.018, base: -0.009, bevel: 0.003, back: true },
            )
            .done();
        S.use(M.metal);
        for (const y of [0.71, 0.86, 1.02, 1.18, 1.34])
          for (const x of [-0.145, 0.145]) S.bolt(x, y, 0.105, 0.0095, { turn: y * 20 + x });
        S.done();
        S.face(t.x, t.y, t.z, ...n);
        S.at(0, 0, 0, PI / 2);
        S.use(M.dark, { tone: 0.62 }).lathe(
          [
            [0, -0.055],
            [0.045, -0.05],
            [0.058, -0.02],
            [0.058, 0.1],
            [0.066, 0.105],
            [0.066, 0.14],
            [0.058, 0.145],
            [0.058, 0.68],
            [0.069, 0.685],
            [0.069, 0.76],
            [0.05, 0.765],
            [0.047, 0.74],
          ],
          { seg: 28, bevel: 0.003 },
        );
        S.use(M.metal, { tone: 0.4 }).lathe(
          [
            [0.0705, 0.7],
            [0.0705, 0.705],
            [0.0705, 0.74],
            [0.0705, 0.745],
          ],
          { seg: 28, bevel: 0 },
        );
        S.done(2);
        S.at(t.x, t.y, t.z, 0, yaw)
          .at(-0.125, 0, 0, 0, 0, -PI / 2)
          .use(M.metal, { tone: 0.45 })
          .lathe(
            [
              [0, 0],
              [0.03, 0],
              [0.03, 0.014],
              [0.021, 0.016],
              [0.021, 0.234],
              [0.03, 0.236],
              [0.03, 0.25],
              [0, 0.25],
            ],
            { seg: 18 },
          )
          .done(2);
        const c = at(0.72);
        S.use(M.metal, { tone: 0.5 });
        for (const [x, y, z] of [
          [1.0, 0.7, B + 0.01],
          [A + 0.01, 0.7, 0.86],
        ]) {
          S.tube([[x, y, z], c], 0.017, { seg: 12 });
          S.face(x, y, z, z > B ? 0 : 1, 0, z > B ? 1 : 0)
            .box(0, 0, 0.01, 0.09, 0.08, 0.02, { bevel: 0.003, r: 0.01 })
            .done();
        }
        S.use(M.rubber, { tone: 0.5 }).tube(
          [
            [1.18, 0.92, B - 0.02],
            [1.24, 0.98, B + 0.1],
            [at(0.4)[0] - 0.02, at(0.4)[1], at(0.4)[2] + 0.075],
            [at(0.62)[0], at(0.62)[1], at(0.62)[2] + 0.07],
          ],
          0.0085,
          { bend: 0.08 },
        );
        S.done();
      }
    S.into('foot');
    const m: Triple = [-n[0], -n[1], -n[2]];
    S.face(0, 0, 0, ...m);
    S.at(0, 0, 0, PI / 2);
    S.use(M.rod, { tone: 0.5 }).lathe(
      [
        [0.036, 0.06],
        [0.036, 0.7],
        [0.036, 1.05],
      ],
      { seg: 28, bevel: 0 },
    );
    S.use(M.metal, { tone: 0.4 }).lathe(
      [
        [0.0, -0.02],
        [0.04, 0.0],
        [0.046, 0.035],
        [0.046, 0.085],
        [0.036, 0.09],
      ],
      { seg: 24 },
    );
    S.done(2);
    S.into('pad')
      .use(M.metal, { tone: 0.4 })
      .lathe(
        [
          [0.055, -0.085],
          [0.06, -0.05],
          [0.052, -0.02],
          [0.043, 0.012],
        ],
        { seg: 24, bevel: 0.003 },
      );
    S.use(M.dark, { tone: 0.5 }).lathe(
      [
        [0, -0.134],
        [0.2, -0.132],
        [0.24, -0.122],
        [0.24, -0.108],
        [0.225, -0.098],
        [0.185, -0.092],
        [0.09, -0.075],
        [0.05, -0.06],
      ],
      { seg: 40, bevel: 0.004 },
    );
    for (let k = 0; k < 8; k++)
      S.at(0, 0, 0, 0, (k * PI) / 4)
        .at(0.055, 0, 0)
        .slab(
          [
            [0, -0.078],
            [0.155, -0.094],
            [0.155, -0.086],
            [0.0, -0.03],
          ],
          { thick: 0.009, base: -0.0045, bevel: 0.0015, back: true },
        )
        .done(2);
    S.use(M.metal);
    for (let k = 0; k < 8; k++)
      S.at(Math.cos(((k + 0.5) * PI) / 4) * 0.115, -0.079, Math.sin(((k + 0.5) * PI) / 4) * 0.115, -PI / 2)
        .bolt(0, 0, 0, 0.0085, { turn: k })
        .done();
  }
  S.into('ramp');
  {
    const h = RAMP.half,
      L = RAMP.long;
    S.use(M.tread, { tone: 0.5 })
      .at(0, 0, 0, -PI / 2)
      .slab(
        rect(-h + 0.04, -L + 0.02, h - 0.04, -0.03, 0.01, 2).map((p) => [p[0], p[1]]),
        { thick: 0.006, base: -0.006, bevel: 0.0015 },
      )
      .done();
    S.use(M.dark, { tone: 0.55 });
    for (const x of [-h + 0.02, h - 0.02])
      S.box(x, -0.022, L / 2 + 0.01, 0.04, 0.085, L - 0.02, { bevel: 0.005, r: 0.008 });
    for (let k = 0; k < 6; k++)
      S.box(0, -0.032, 0.1 + (k * (L - 0.2)) / 5, 2 * h - 0.07, 0.045, 0.03, { bevel: 0.003 });
    S.use(M.metal, { tone: 0.5 });
    for (let k = 0; k < 14; k++)
      S.box(0, 0.004, 0.13 + (k * (L - 0.24)) / 13, 2 * h - 0.14, 0.009, 0.016, { bevel: 0.003, r: 0.002, seg: 1 });
    S.use(M.metal, { tone: 0.42 })
      .at(0, -0.012, L - 0.035, 0.1)
      .box(0, 0, 0, 2 * h, 0.012, 0.11, { bevel: 0.003 })
      .done();
    for (const x of [-0.44, -0.15, 0.15, 0.44])
      S.at(x - 0.06, -0.012, 0, 0, 0, -PI / 2)
        .lathe(
          [
            [0, 0],
            [0.022, 0],
            [0.022, 0.12],
            [0, 0.12],
          ],
          { seg: 16 },
        )
        .done();
    for (const i of [1, -1]) {
      const x = i * RAIL.x,
        a = 0.16,
        b = RAIL.to - RAMP.sill.z + 0.06;
      S.use(M.signal, { tone: 0.5 }).tube(
        [
          [x, 0.0, a],
          [x, RAIL.high, a],
          [x, RAIL.high, b - 0.22],
          [x, RAIL.high * 0.52, b],
          [x, -0.01, b],
        ],
        0.017,
        { bend: 0.11, seg: 12 },
      );
      S.tube(
        [
          [x, RAIL.high * 0.5, a],
          [x, RAIL.high * 0.5, b - 0.01],
        ],
        0.011,
        { seg: 10 },
      );
      S.use(M.dark, { tone: 0.5 });
      for (const z of [a, b]) {
        S.box(i * (h + 0.012), -0.02, z, 0.028, 0.075, 0.09, { bevel: 0.003 });
        S.use(M.metal);
        for (const k of [-1, 1])
          S.at(i * (h + 0.026), -0.02, z + k * 0.03, 0, (i * PI) / 2)
            .bolt(0, 0, 0, 0.0065)
            .done();
        S.use(M.dark, { tone: 0.5 });
      }
    }
  }
  S.into('sleeve')
    .use(M.dark, { tone: 0.55 })
    .lathe(
      [
        [0, -0.022],
        [0.022, -0.02],
        [0.026, 0.0],
        [0.026, 0.035],
        [0.03, 0.06],
        [0.034, 0.065],
        [0.034, 0.9],
        [0.038, 0.905],
        [0.038, 0.955],
        [0.022, 0.96],
        [0.021, 0.94],
      ],
      { seg: 24, bevel: 0.002 },
    );
  S.use(M.metal, { tone: 0.4 }).lathe(
    [
      [0.0392, 0.915],
      [0.0392, 0.945],
    ],
    { seg: 24, bevel: 0 },
  );
  S.at(0, 0.1, 0.034, PI / 2)
    .lathe(
      [
        [0.012, -0.01],
        [0.012, 0.02],
        [0.016, 0.021],
        [0.016, 0.032],
        [0, 0.032],
      ],
      { seg: 12 },
    )
    .done();
  S.into('rod')
    .use(M.rod, { tone: 0.5 })
    .lathe(
      [
        [0.0175, -1.08],
        [0.0175, -0.06],
      ],
      { seg: 20, bevel: 0 },
    );
  S.use(M.metal, { tone: 0.45 }).lathe(
    [
      [0.0175, -0.075],
      [0.026, -0.065],
      [0.026, -0.02],
      [0.024, 0.0],
      [0.018, 0.02],
      [0, 0.026],
    ],
    { seg: 20, bevel: 0.002 },
  );

  S.into('door');
  {
    const l = D.leaf,
      w = l.half,
      H = l.drop,
      face = 0.07;
    const port = disc(0, -0.66, 0.135, 36),
      leaf = rounded(
        [
          [-w, -H],
          [w, -H],
          [w, -0.075],
          [-w, -0.075],
        ],
        [0.15, 0.15, 0.06, 0.06],
        7,
      );
    S.use(M.hull, { tone: 0.5, dense: 1.3 }).slab(leaf, {
      holes: [port],
      thick: face - 0.012,
      base: 0.012,
      bevel: 0.01,
      seg: 3,
      rim: 0.028,
    });
    S.use(M.hull, { tone: 0.47 }).slab(rect(-w + 0.1, -H + 0.12, w - 0.1, -0.98, 0.07, 6), {
      thick: 0.01,
      base: face - 0.001,
      bevel: 0.005,
    });
    S.slab(
      rounded(
        [
          [-w + 0.1, -0.9],
          [w - 0.1, -0.9],
          [w - 0.1, -0.4],
          [-w + 0.1, -0.4],
        ],
        0.07,
        6,
      ),
      { holes: [disc(0, -0.66, 0.19, 36)], thick: 0.01, base: face - 0.001, bevel: 0.005 },
    );
    S.use(M.dark, { tone: 0.55 }).slab(disc(0, -0.66, 0.185, 40), {
      holes: [port],
      thick: 0.022,
      base: face - 0.002,
      bevel: 0.004,
    });
    S.use(M.metal);
    for (let k = 0; k < 10; k++)
      S.bolt(Math.cos((k * PI) / 5) * 0.16, -0.66 + Math.sin((k * PI) / 5) * 0.16, face + 0.02, 0.0072, { turn: k });
    S.use(M.rubber, { tone: 0.4 }).tube(
      disc(0, -0.66, 0.131, 32).map((p) => [p[0], p[1], 0.045]),
      0.008,
      { closed: true, seg: 8 },
    );
    S.use(M.dark, { tone: 0.45 })
      .at(0.3, -1.2, face + 0.009, PI / 2)
      .lathe(
        [
          [0.085, 0],
          [0.085, 0.008],
          [0.075, 0.012],
          [0.03, 0.01],
          [0.028, 0.03],
          [0, 0.03],
        ],
        { seg: 32, bevel: 0.002 },
      )
      .done();
    S.use(M.signal, { tone: 0.45 })
      .at(0.3, -1.2, face + 0.052, 0, 0, 0.0)
      .slab(
        rounded(
          [
            [-0.24, -0.018],
            [-0.02, -0.032],
            [0.03, -0.032],
            [0.03, 0.032],
            [-0.02, 0.032],
            [-0.24, 0.018],
          ],
          0.014,
          4,
        ),
        { thick: 0.016, base: -0.008, bevel: 0.004, back: true, seg: 3 },
      )
      .done();
    S.use(M.metal).bolt(0.3, -1.2, face + 0.06, 0.013);
    S.use(M.signal, { tone: 0.5 }).tube(
      [
        [-0.3, -1.55, face],
        [-0.3, -1.55, face + 0.07],
        [0.3, -1.55, face + 0.07],
        [0.3, -1.55, face],
      ],
      0.0145,
      { bend: 0.035, seg: 12 },
    );
    S.use(M.dark, { tone: 0.5 });
    for (const x of [-0.3, 0.3])
      S.at(x, -1.55, face + 0.009, PI / 2)
        .lathe(
          [
            [0.032, 0],
            [0.032, 0.008],
            [0.018, 0.012],
          ],
          { seg: 16 },
        )
        .done();
    S.use(M.rubber, { tone: 0.45 });
    for (const x of [-0.43, 0.43]) S.box(x, -H + 0.065, face + 0.012, 0.15, 0.06, 0.03, { bevel: 0.008, r: 0.012 });
    for (const i of [1, -1]) {
      const e = D.strut;
      S.use(M.dark, { tone: 0.58 });
      S.box(i * (w - 0.045), -e.along, face + 0.008, 0.09, 0.22, 0.016, { bevel: 0.003, r: 0.012 });
      S.box(i * (w + 0.004), -e.along, face * 0.5 + 0.03, 0.016, 0.22, 0.11, { bevel: 0.003 });
      for (const x of [0.032, 0.098])
        S.at(i * (w + x - 0.02), -e.along, 0, 0, PI / 2)
          .slab(
            rounded(
              [
                [-0.05, -0.09],
                [-0.05, 0.09],
                [-0.135, 0.045],
                [-e.out - 0.03, 0],
                [-0.135, -0.045],
              ],
              [0.004, 0.004, 0.025, 0.028, 0.025],
              5,
            ),
            { thick: 0.012, base: -0.006, bevel: 0.002, back: true },
          )
          .done();
      S.use(M.metal, { tone: 0.45 });
      for (const y of [-0.075, 0.075]) S.bolt(i * (w - 0.055), -e.along + y, face + 0.016, 0.0085, { turn: y * 9 });
      S.at(i * e.x - 0.05, -e.along, e.out, 0, 0, -PI / 2)
        .lathe(
          [
            [0, 0],
            [0.017, 0],
            [0.017, 0.1],
            [0, 0.1],
          ],
          { seg: 14 },
        )
        .done();
    }
    for (const x of [-0.36, 0.36]) {
      S.use(M.dark, { tone: 0.6 }).box(x, -0.2, face + 0.011, 0.105, 0.3, 0.022, { bevel: 0.004, r: 0.014 });
      S.at(x, 0, 0, 0, PI / 2)
        .slab(
          rounded(
            [
              [-face - 0.02, -0.2],
              [-face + 0.02, -0.2],
              [0.034, -0.03],
              [0.034, 0.034],
              [-0.034, 0.034],
              [-face - 0.02, -0.04],
            ],
            [0.004, 0.02, 0.03, 0.034, 0.034, 0.04],
            5,
          ),
          { thick: 0.104, base: -0.052, bevel: 0.004, back: true },
        )
        .done();
      S.use(M.metal);
      for (const y of [-0.31, -0.22, -0.13])
        for (const k of [-1, 1]) S.bolt(x + k * 0.032, y, face + 0.022, 0.0095, { turn: y * 30 + k });
    }
    const inside = { inside: 0.7, dense: 1.3 };
    const g = D.half - 0.012,
      top = D.high - D.hinge.y - 0.012,
      bottom = D.low - D.hinge.y + 0.012;
    S.at(0, 0, -0.012, 0, PI);
    S.use(M.liner, { tone: 0.5, ...inside }).slab(
      rounded(
        [
          [-g, bottom],
          [g, bottom],
          [g, top],
          [-g, top],
        ],
        D.corner - 0.012,
        7,
      ),
      { holes: [port], thick: l.plug - 0.012, bevel: 0.012, seg: 3, rim: 0.025 },
    );
    S.use(M.rubber, { tone: 0.4, ...inside }).tube(
      rounded(
        [
          [-g - 0.022, bottom - 0.022],
          [g + 0.022, bottom - 0.022],
          [g + 0.022, top + 0.022],
          [-g - 0.022, top + 0.022],
        ],
        D.corner + 0.01,
        7,
      ).map((p) => [p[0], p[1], 0.006]),
      0.014,
      { closed: true, seg: 8 },
    );
    const q = l.plug - 0.012;
    S.use(M.dark, { tone: 0.6, ...inside });
    for (const x of [-0.27, 0.27]) S.box(x, -1.36, q + 0.01, 0.055, 1.08, 0.022, { bevel: 0.004 });
    for (const y of [-1.02, -1.88]) S.box(0, y, q + 0.011, 0.86, 0.055, 0.022, { bevel: 0.004 });
    S.slab(disc(0, -0.66, 0.185, 40), { holes: [port], thick: 0.02, base: q, bevel: 0.004 });
    S.use(M.metal, inside);
    for (let k = 0; k < 10; k++)
      S.bolt(Math.cos((k * PI) / 5 + 0.3) * 0.16, -0.66 + Math.sin((k * PI) / 5 + 0.3) * 0.16, q + 0.02, 0.0072, {
        turn: k,
      });
    S.use(M.rod, { tone: 0.5, ...inside });
    for (const x of [-0.4, 0.4])
      S.tube(
        [
          [x, -0.36, q + 0.03],
          [x, -1.86, q + 0.03],
        ],
        0.011,
        { seg: 12 },
      );
    S.use(M.metal, { tone: 0.45, ...inside });
    for (const x of [-0.4, 0.4])
      for (const y of [-0.42, -1.12, -1.8]) {
        S.box(x, y, q + 0.022, 0.05, 0.07, 0.04, { bevel: 0.004 });
        S.box(x + Math.sign(x) * 0.05, y, q + 0.02, 0.07, 0.032, 0.026, { bevel: 0.004 });
      }
    S.use(M.dark, { tone: 0.5, ...inside })
      .at(0, -1.2, q, PI / 2)
      .lathe(
        [
          [0.06, 0],
          [0.06, 0.03],
          [0.045, 0.036],
          [0.022, 0.038],
          [0.022, 0.075],
          [0, 0.075],
        ],
        { seg: 28 },
      )
      .done();
    S.use(M.signal, { tone: 0.5, ...inside }).tube(
      disc(0, -1.2, 0.135, 36).map((p) => [p[0], p[1], q + 0.068]),
      0.013,
      { closed: true, seg: 10 },
    );
    S.use(M.metal, inside);
    for (let k = 0; k < 3; k++) {
      const a = (k * PI * 2) / 3 + 0.4;
      S.tube(
        [
          [Math.cos(a) * 0.018, -1.2 + Math.sin(a) * 0.018, q + 0.066],
          [Math.cos(a) * 0.13, -1.2 + Math.sin(a) * 0.13, q + 0.068],
        ],
        0.009,
        { seg: 8 },
      );
    }
    for (const x of [-1, 1])
      S.tube(
        [
          [x * 0.055, -1.2, q + 0.02],
          [x * 0.39, -1.2, q + 0.03],
        ],
        0.008,
        { seg: 8 },
      );
    S.done();
  }

  S.into('cabin');
  cabin(S, inn);

  S.into('marks');
  const write = (cell: number, w: number, h: number, put: (x: number, y: number) => Six, inside = 0) => {
    const nx = Math.max(1, Math.ceil(w / 0.06)),
      rows: number[][] = [];
    S.use(cell, { inside, dense: 0.6 });
    S.chart();
    for (let j = 0; j < 2; j++) {
      const row: number[] = [];
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          x = (u - 0.5) * w,
          y = (j - 0.5) * h,
          k = put(x, y);
        row.push(S.vert(k, [k[3], k[4], k[5]], x, y, u));
        const t = S.bin.tag;
        t[t.length - 2] = j * 255;
      }
      rows.push(row);
    }
    S.strip(rows[0], rows[1], false);
  };
  const onHull =
      (s: number, v: number, d = 0.0112) =>
      (x: number, y: number) => {
        const q: Six = [0, 0, 0, 0, 0, 0];
        out.map(s + x, v + y, d, 0, 0, 1, q);
        return q;
      },
    flat = (x: number, y: number): Six => [x, y, 0, 0, 0, 1];
  write(0, 0.66, 0.165, onHull(1.22, 2.655));
  write(1, 0.8, 0.2, onHull(2.13, 2.655));
  write(0, 0.92, 0.23, onHull(-2.2, 2.665));
  write(0, 0.84, 0.21, onHull(back, 1.38));
  write(2, 0.3, 0.075, onHull(1.22, 1.62));
  write(6, 0.28, 0.07, onHull(1.18, 0.8, 0.0252));
  write(6, 0.28, 0.07, onHull(-1.18, 0.8, 0.0252));
  write(11, 0.2, 0.1, onHull(-1.0, 1.52));
  write(7, 0.34, 0.085, onHull(-3.25, 1.45));
  write(14, 0.26, 0.065, onHull(3.07, 1.12));
  S.at(A + 0.0255, 0, 0, 0, PI / 2);
  S.at(0.17, 2.235, 0);
  write(13, 0.24, 0.06, flat);
  S.done(2);
  S.at(0, DOOR.hinge.y, DOOR.hinge.z);
  S.done();
  S.into('doorMarks');
  S.at(0.02, -1.05, D.leaf.half > 0 ? 0.0793 : 0);
  write(5, 0.34, 0.085, flat);
  S.done();
  S.at(0, -1.86, 0.0793);
  write(4, 0.74, 0.055, flat);
  S.done();
  S.at(-0.18, -1.32, 0.0793);
  write(12, 0.2, 0.05, flat);
  S.done();
  S.into('marks');
  S.at(-0.8, 0, 1.216 - 0.0941, 0, PI);
  S.at(0, 1.845, 0);
  write(8, 0.12, 0.03, flat, 1);
  S.done(2);
  {
    const s = DESK.screen;
    S.at(0, s.y, s.z, s.lean).at(-0.55, 0, 0.0046);
    S.at(-0.196, -0.133, 0);
    write(9, 0.44, 0.055, flat, 1);
    S.done();
    S.at(-0.25, 0.105, 0);
    write(10, 0.4, 0.05, flat, 1);
    S.done();
    S.done(2);
  }
  {
    S.at(1.338, 0, -0.02, 0, -PI / 2).at(0.69, 0, 0.3435);
    S.at(-0.07, FLOOR + 1.02, 0, 0, 0, -0.03);
    write(16, 0.24, 0.17, flat, 1);
    S.done();
    S.at(0.02, FLOOR + 0.22, 0);
    write(17, 0.3, 0.075, flat, 1);
    S.done(3);
  }
  S.at(1.318, 2.4, -0.02, 0, -PI / 2).at(0, 0, 0.1848);
  write(15, 0.3, 0.075, flat, 1);
  S.done(2);
  S.at(0, 0, 1.23, 0, PI).at(0, 2.79, 0.0205);
  write(3, 0.34, 0.034, flat, 1);
  S.done(2);
  return S.pack(size);
}

function cabin(S: Shop, inn: Sheet) {
  const use = (m: number, tone = 0.5, dense = 1.3) => S.use(m, { tone, dense, inside: 1 }),
    PI = Math.PI,
    back = inn.around / 2,
    o: Six = [0, 0, 0, 0, 0, 0];
  const on = (s: number, v: number, d: number, fn: () => void) => {
    inn.map(s, v, d, 0, 0, 1, o);
    S.face(o[0], o[1], o[2], o[3], o[4], o[5]);
    fn();
    S.done();
  };
  {
    const door = rect(-D.half - 0.02, 0.72, D.half + 0.02, D.high + 0.02, 0.12),
      pane = rect(back - P.half - 0.02, P.low - 0.02, back + P.half + 0.02, P.high + 0.02, 0.15),
      seam = back / 2;
    use(M.dark, 0.3, 0.5);
    S.slab(rect(-seam, 0.7, seam, inn.top, 0), {
      holes: [door],
      thick: 0.02,
      base: -0.022,
      bevel: 0.001,
      sheet: inn,
      sides: false,
    });
    S.slab(rect(seam, 0.7, inn.around - seam, inn.top, 0), {
      holes: [pane],
      thick: 0.02,
      base: -0.022,
      bevel: 0.001,
      sheet: inn,
      sides: false,
    });
  }
  const panel = (
    s0: number,
    v0: number,
    s1: number,
    v1: number,
    { m = M.liner, tone = 0.5, t = 0.012, screws = true, bevel = 0.003 }: PanelOptions = {},
  ) => {
    use(m, tone).slab(rect(s0 + 0.003, v0 + 0.003, s1 - 0.003, v1 - 0.003, 0.012, 3), { thick: t, bevel, sheet: inn });
    if (screws) {
      use(M.metal, 0.4);
      const f = 0.022;
      for (const s of [s0 + f, (s0 + s1) / 2, s1 - f])
        for (const v of [v0 + f, v1 - f]) on(s, v, t, () => S.screw(0, 0, 0, 0.0058));
    }
  };
  const rows = [
    [0.8, 1.16, M.dark, 0.55],
    [1.16, 1.98, M.liner, 0.5],
    [1.98, 2.72, M.liner, 0.55],
    [2.72, inn.top, M.liner, 0.47],
  ];
  const stops = [0.6, 1.45, 2.15, 2.85, 3.62],
    soft = (i: number, k: number, j: number) => k === 2 && (i > 0 || j === 0);
  for (const i of [1, -1])
    for (const [k, [v0, v1, m, tone]] of rows.entries())
      for (let j = 0; j + 1 < stops.length; j++) {
        const a = stops[j],
          b = stops[j + 1];
        if (soft(i, k, j)) {
          use(M.pad, 0.5 + 0.04 * j, 1);
          quilt(S, inn, i > 0 ? a : -b, v0, i > 0 ? b : -a, v1);
          continue;
        }
        i > 0
          ? panel(a, v0, b, v1, { m, tone: tone + 0.03 * (((j + k) % 3) - 1) })
          : panel(-b, v0, -a, v1, { m, tone: tone + 0.03 * (((j + k + 1) % 3) - 1) });
      }
  panel(-0.6, 2.8, 0.6, inn.top, {});
  panel(3.62, 2.86, inn.around - 3.62, inn.top, {});
  panel(3.62, 0.8, inn.around - 3.62, 1.68, { m: M.dark });
  S.at(0, 0, 1.23, 0, PI);
  use(M.dark, 0.6).slab(rect(-0.6, 0.8, 0.6, 2.8, 0.05, 4), {
    holes: [rect(-D.half, D.low - 0.1, D.half, D.high, D.corner, 7)],
    thick: 0.022,
    base: -0.002,
    bevel: 0.006,
    seg: 3,
  });
  use(M.metal, 0.45);
  for (const y of [0.95, 1.35, 1.75, 2.15, 2.55])
    for (const x of [-0.56, 0.56]) S.bolt(x, y, 0.02, 0.0075, { turn: y * 9 });
  S.done();
  const trim = S.bin?.pos.length ?? 0;
  S.at(0, 0, -1.23);
  use(M.dark, 0.55).slab(
    rounded(
      [
        [-1.02, 1.665],
        [1.02, 1.665],
        [1.02, 2.875],
        [-1.02, 2.875],
      ],
      0.19,
      7,
    ),
    { holes: [rect(-P.half, P.low, P.half, P.high, P.corner, 8)], thick: 0.03, base: -0.002, bevel: 0.008, seg: 3 },
  );
  {
    const e = S.bin.pos,
      mid = (P.low + P.high) / 2,
      r = P.corner;
    for (let k = trim; k < e.length; k += 3) {
      const x = Math.abs(e[k]) - P.half + r,
        y = Math.abs(e[k + 1] - mid) - (P.high - P.low) / 2 + r,
        u = Math.max(x, 0),
        v = Math.max(y, 0),
        l = Math.hypot(u, v),
        d = l + Math.min(Math.max(x, y), 0) - r;
      if (d < 0.012) {
        const n = l > 1e-6 ? [u / l, v / l] : x > y ? [1, 0] : [0, 1];
        e[k] += Math.sign(e[k]) * n[0] * 0.004;
        e[k + 1] += Math.sign(e[k + 1] - mid) * n[1] * 0.004;
      }
    }
  }
  use(M.rubber, 0.5).tube(
    rect(-P.half - 0.012, P.low - 0.012, P.half + 0.012, P.high + 0.012, P.corner + 0.01, 8).map((p) => [
      p[0],
      p[1],
      0.03,
    ]),
    0.016,
    { closed: true, seg: 10 },
  );
  use(M.metal, 0.45);
  for (let k = 0; k < 14; k++)
    for (const y of [1.692, 2.852]) S.bolt(-0.8 + (k * 1.6) / 13, y, 0.028, 0.0062, { turn: k + y, washer: false });
  S.done();

  use(M.tread, 0.5)
    .at(0, FLOOR, 0, -PI / 2)
    .slab(
      rounded(
        [
          [-1.35, -1.23],
          [1.35, -1.23],
          [1.35, 1.23],
          [-1.35, 1.23],
        ],
        0.35,
        6,
      ),
      { thick: 0.02, base: -0.02, bevel: 0.002 },
    )
    .done();
  use(M.rubber, 0.55)
    .at(0, FLOOR, 0.08, -PI / 2)
    .slab(rect(-0.5, -0.62, 0.5, 0.52, 0.04, 4), { thick: 0.009, bevel: 0.003 })
    .done();
  for (const [x, z] of [
    [-0.7, 0.95],
    [0.7, 0.95],
    [-0.62, -0.6],
    [0.62, -0.6],
  ]) {
    use(M.metal, 0.4)
      .at(x, FLOOR + 0.001, z, -PI / 2)
      .screw(0, 0, 0, 0.012)
      .done();
  }
  use(M.liner, 0.55)
    .at(0, CEILING, 0, PI / 2)
    .slab(
      rounded(
        [
          [-1.15, -1.03],
          [1.15, -1.03],
          [1.15, 1.03],
          [-1.15, 1.03],
        ],
        0.15,
        5,
      ),
      { thick: 0.014, base: -0.006, bevel: 0.003 },
    )
    .done();
  {
    const l = LAMPS.ceiling;
    use(M.dark, 0.55).box(l.x, CEILING - 0.027, l.z, l.w + 0.09, 0.04, l.d + 0.08, { bevel: 0.008, r: 0.02 });
    use(M.lamp, 0.1).box(l.x, l.y - 0.008, l.z, l.w, 0.016, l.d, { bevel: 0.005, r: 0.015 });
    use(M.metal, 0.5);
    for (const x of [-0.25, -0.085, 0.085, 0.25])
      S.tube(
        [
          [x, l.y + 0.005, l.z - 0.13],
          [x, l.y - 0.035, l.z - 0.12],
          [x, l.y - 0.035, l.z + 0.12],
          [x, l.y + 0.005, l.z + 0.13],
        ],
        0.0028,
        { bend: 0.012, seg: 6 },
      );
  }
  use(M.dark, 0.5).box(-0.88, CEILING - 0.075, -0.05, 0.26, 0.13, 1.7, { bevel: 0.012, r: 0.03 });
  use(M.plastic, 0.4);
  for (const z of [-0.6, -0.05, 0.5])
    for (let k = 0; k < 5; k++)
      S.at(-0.752, CEILING - 0.105 + k * 0.014, z, 0, PI / 2)
        .box(0, 0, 0.002, 0.22, 0.005, 0.006, { bevel: 0.001, seg: 1 })
        .done();
  use(M.signal, 0.5);
  for (const x of [0.42, -0.62]) {
    S.tube(
      [
        [x, CEILING - 0.005, -0.8],
        [x, CEILING - 0.085, -0.8],
        [x, CEILING - 0.085, 0.85],
        [x, CEILING - 0.005, 0.85],
      ],
      0.014,
      { bend: 0.04, seg: 12 },
    );
  }
  use(M.cable, 0.4);
  for (const [x, r] of [
    [0.72, 0.014],
    [0.755, 0.01],
    [0.785, 0.012],
  ])
    S.tube(
      [
        [x, CEILING - 0.022, -1.0],
        [x, CEILING - 0.022, 0.3],
        [x + 0.05, CEILING - 0.024, 0.9],
      ],
      r,
      { bend: 0.1, seg: 8 },
    );
  use(M.metal, 0.4);
  for (const z of [-0.75, -0.2, 0.3]) S.box(0.753, CEILING - 0.024, z, 0.13, 0.036, 0.018, { bevel: 0.003 });

  S.at(1.338, 0, -0.02, 0, -PI / 2);
  use(M.dark, 0.55).box(0, 1.19, 0.025, 0.5, 0.08, 0.05, { bevel: 0.006 });
  use(M.dark, 0.5);
  for (const x of [-0.22, 0.22])
    S.at(x, 0, 0, 0, PI / 2)
      .slab(
        rounded(
          [
            [-0.02, 1.13],
            [-0.02, 1.23],
            [-0.31, 1.235],
            [-0.33, 1.2],
            [-0.31, 1.18],
          ],
          [0.01, 0.01, 0.012, 0.012, 0.012],
          3,
        ),
        { thick: 0.022, base: -0.011, bevel: 0.003, back: true },
      )
      .done();
  use(M.cloth, 0.5, 1.6);
  cushion(S, 0, 1.262, 0.185, 0.46, 0.3, 0.062, 0);
  S.at(0, 1.6, 0.06, -PI / 2 + 0.06);
  cushion(S, 0, 0, 0, 0.44, 0.5, 0.058, 0);
  S.done();
  S.at(0, 2.02, 0.062, -PI / 2 + 0.04);
  cushion(S, 0, 0, 0, 0.28, 0.17, 0.055, 0);
  S.done();
  use(M.metal, 0.5);
  for (const x of [-0.24, 0.24]) {
    S.tube(
      [
        [x, 1.22, 0.012],
        [x, 2.1, 0.012],
      ],
      0.012,
      { seg: 10 },
    );
  }
  for (const i of [-1, 1]) {
    use(M.strap, 0.5, 1);
    belt(
      S,
      [
        [i * 0.1, 1.92, 0.088],
        [i * 0.105, 1.8, 0.097],
        [i * 0.095, 1.62, 0.099],
        [i * 0.07, 1.45, 0.1],
        [i * 0.06, 1.34, 0.13],
        [i * 0.05, 1.297, 0.16],
      ],
      0.045,
    );
    use(M.metal, 0.45)
      .at(i * 0.1, 1.75, 0.102, 0.04)
      .box(0, 0, 0, 0.062, 0.05, 0.008, { bevel: 0.002 })
      .done();
    use(M.strap, 0.5, 1);
    belt(
      S,
      [
        [i * 0.235, 1.27, 0.06],
        [i * 0.2, 1.302, 0.1],
        [i * 0.12, 1.3, 0.17],
        [i * 0.05, 1.3, 0.2],
      ],
      0.045,
    );
  }
  use(M.metal, 0.4)
    .at(0, 1.303, 0.19, -PI / 2)
    .box(0, 0, 0.008, 0.075, 0.06, 0.02, { bevel: 0.005, r: 0.01 })
    .done();
  use(M.signal, 0.5)
    .at(0, 1.303, 0.19, -PI / 2)
    .box(0, 0, 0.021, 0.03, 0.03, 0.008, { bevel: 0.003 })
    .done();
  use(M.liner, 0.6).box(0, 2.4, 0.1, 0.62, 0.3, 0.19, { bevel: 0.012, r: 0.03 });
  use(M.dark, 0.5).slab(rect(-0.27, 2.28, 0.27, 2.52, 0.02, 4), { thick: 0.01, base: 0.194, bevel: 0.003 });
  use(M.metal, 0.45);
  for (const x of [-0.19, 0.19]) S.box(x, 2.29, 0.212, 0.05, 0.05, 0.016, { bevel: 0.003 });
  S.done();
  S.at(1.338, 0, -0.02, 0, -PI / 2);
  {
    const x = 0.69,
      w = 0.5,
      y0 = FLOOR,
      h = 1.52,
      d = 0.325;
    use(M.liner, 0.38).box(x, y0 + h / 2, d / 2 + 0.005, w, h, d, { bevel: 0.006, r: 0.014 });
    for (const [a, b, t] of [
      [y0 + 0.05, y0 + 0.74, 0.46],
      [y0 + 0.77, y0 + 1.47, 0.52],
    ]) {
      use(M.liner, t).slab(rect(x - w / 2 + 0.022, a, x + w / 2 - 0.022, b, 0.018, 4), {
        thick: 0.016,
        base: d + 0.002,
        bevel: 0.004,
        seg: 3,
      });
      use(M.dark, 0.5);
      for (let k = 0; k < 6; k++)
        S.at(x + 0.02, b - 0.1 - k * 0.026, d + 0.018, 0.5)
          .box(0, 0, 0.001, 0.22, 0.02, 0.003, { bevel: 0.001, seg: 1 })
          .done();
      use(M.plastic, 0.5).box(x + w / 2 - 0.062, (a + b) / 2 - 0.06, d + 0.022, 0.038, 0.1, 0.012, { bevel: 0.003 });
      use(M.metal, 0.5).tube(
        [
          [x + w / 2 - 0.062, (a + b) / 2 - 0.1, d + 0.026],
          [x + w / 2 - 0.062, (a + b) / 2 - 0.1, d + 0.05],
          [x + w / 2 - 0.062, (a + b) / 2 - 0.02, d + 0.05],
          [x + w / 2 - 0.062, (a + b) / 2 - 0.02, d + 0.026],
        ],
        0.0055,
        { bend: 0.012, seg: 8 },
      );
      use(M.metal, 0.4);
      for (const y of [a + 0.09, b - 0.09])
        S.at(x - w / 2 + 0.016, y - 0.03, d + 0.012)
          .lathe(
            [
              [0, 0],
              [0.0075, 0],
              [0.0075, 0.06],
              [0, 0.06],
            ],
            { seg: 10 },
          )
          .done();
    }
    use(M.cloth, 0.4, 1);
    S.at(x - 0.02, y0 + h + 0.002, 0.16);
    cushion(S, 0, 0.045, 0, 0.4, 0.24, 0.09, 0);
    S.done();
    use(M.strap, 0.5, 1);
    for (const e of [-0.1, 0.11])
      belt(
        S,
        [
          [x - 0.02 + e, y0 + h + 0.004, 0.288],
          [x - 0.02 + e, y0 + h + 0.06, 0.284],
          [x - 0.02 + e, y0 + h + 0.092, 0.24],
        ],
        0.026,
      );
    const X = -0.74;
    use(M.dark, 0.6).box(X, 2.36, 0.065, 0.33, 0.5, 0.13, { bevel: 0.006, r: 0.014 });
    use(M.liner, 0.3).slab(rect(X - 0.145, 2.13, X + 0.145, 2.59, 0.01, 3), {
      thick: 0.004,
      base: 0.13,
      bevel: 0.0012,
    });
    for (let r2 = 0; r2 < 3; r2++)
      for (let k = 0; k < 6; k++) {
        use(M.plastic, 0.5).box(X - 0.105 + k * 0.042, 2.5 - r2 * 0.1, 0.14, 0.03, 0.062, 0.014, { bevel: 0.002 });
        use((k * 5 + r2) % 7 ? M.plastic : M.signal, 0.8)
          .at(
            X - 0.105 + k * 0.042,
            2.5 - r2 * 0.1 + ((k + r2 * 2) % 5 ? 0.01 : -0.01),
            0.15,
            (k + r2 * 2) % 5 ? -0.5 : 0.5,
          )
          .box(0, 0, 0, 0.012, 0.018, 0.016, { bevel: 0.002 })
          .done();
      }
    use(M.gas, 0.3)
      .at(X - 0.09, 2.18, 0.134, PI / 2)
      .lathe(
        [
          [0.016, 0],
          [0.016, 0.006],
          [0.012, 0.009],
          [0, 0.01],
        ],
        { seg: 16 },
      )
      .done();
    use(M.metal, 0.5);
    for (const k of [0, 1, 2])
      S.at(X - 0.1 + k * 0.1, 2.11, 0.07, 0, 0, PI)
        .lathe(
          [
            [0.018, 0],
            [0.018, 0.012],
            [0.014, 0.014],
            [0.014, 0.03],
            [0, 0.03],
          ],
          { seg: 18 },
        )
        .done();
    use(M.cable, 0.5);
    for (const [k, r2, sag] of [
      [0, 0.01, 0.3],
      [1, 0.008, 0.42],
      [2, 0.012, 0.24],
    ])
      S.tube(
        [
          [X - 0.1 + k * 0.1, 2.085, 0.07],
          [X - 0.1 + k * 0.1, 2.085 - sag * 0.55, 0.075],
          [X - 0.2 - 0.03 * k, 1.78 - 0.05 * k, 0.06 + 0.02 * k],
          [X - 0.235, 1.68, 0.07 + 0.03 * k],
        ],
        r2,
        { bend: 0.08, seg: 8 },
      );
    for (const [k, r2] of [
      [-0.1, 0.011],
      [-0.06, 0.008],
      [-0.02, 0.009],
      [0.05, 0.013],
    ])
      S.tube(
        [
          [X + k, 2.6, 0.06],
          [X + k, 2.74, 0.035],
          [X + k * 0.8 + 0.02, 2.9, 0.1],
          [X + k * 0.6 + 0.1, 2.965, 0.34],
          [X + k + 0.5, 2.968, 0.5 + k],
        ],
        r2,
        { bend: 0.09, seg: 8 },
      );
    use(M.metal, 0.4);
    S.box(X - 0.02, 2.7, 0.034, 0.2, 0.018, 0.05, { bevel: 0.003 });
  }
  S.done();
  use(M.metal, 0.5).tube(
    [
      [-1.0, 2.5, 1.16],
      [-0.985, 2.5, 1.1],
      [-0.985, 2.53, 1.075],
    ],
    0.006,
    { bend: 0.02, seg: 8 },
  );
  use(M.signal, 0.6, 1);
  for (let k = 0; k < 6; k++) {
    const a = 0.075 + 0.006 * (k % 3),
      b = 0.15 + 0.012 * ((k * 5) % 4),
      z = 1.092 + 0.0115 * (k - 2.5),
      l: Triple[] = [];
    for (let q = 0; q < 26; q++) {
      const t = (q / 26) * PI * 2;
      l.push([
        -0.985 + Math.sin(t) * a * (1 + 0.12 * Math.sin(k * 2 + t)),
        2.355 + Math.cos(t) * b - 0.01 * (k % 2),
        z + 0.008 * Math.sin(t * 2 + k),
      ]);
    }
    S.tube(l, 0.0058, { closed: true, seg: 7 });
  }
  use(M.signal, 0.25)
    .at(1.02, FLOOR + 0.32, 1.1)
    .lathe(
      [
        [0, 0],
        [0.05, 0.003],
        [0.064, 0.02],
        [0.066, 0.05],
        [0.066, 0.36],
        [0.055, 0.41],
        [0.026, 0.435],
        [0.02, 0.45],
        [0, 0.45],
      ],
      { seg: 24, bevel: 0.001, smooth: 0.8 },
    )
    .done();
  use(M.plastic, 0.4).box(1.02, FLOOR + 0.8, 1.1, 0.035, 0.06, 0.035, { bevel: 0.005 });
  S.at(1.02, FLOOR + 0.84, 1.09, 0.25)
    .box(0, 0, -0.03, 0.022, 0.014, 0.12, { bevel: 0.004 })
    .done();
  use(M.rubber, 0.4).tube(
    [
      [1.02, FLOOR + 0.79, 1.08],
      [0.95, FLOOR + 0.74, 1.05],
      [0.935, FLOOR + 0.56, 1.07],
      [0.95, FLOOR + 0.45, 1.09],
    ],
    0.009,
    { bend: 0.06 },
  );
  use(M.metal, 0.45);
  for (const y of [0.42, 0.66])
    S.at(1.02, FLOOR + y, 1.1)
      .lathe(
        [
          [0.0675, -0.012],
          [0.069, -0.012],
          [0.069, 0.012],
          [0.0675, 0.012],
        ],
        { seg: 24, bevel: 0 },
      )
      .done();
  S.at(-0.8, 0, 1.216, 0, PI);
  use(M.dark, 0.6).box(0, 1.92, 0.045, 0.2, 0.34, 0.09, { bevel: 0.008, r: 0.015 });
  use(M.metal, 0.5).slab(rect(-0.08, 1.78, 0.08, 2.06, 0.01, 3), { thick: 0.003, base: 0.09, bevel: 0.001 });
  use(M.signal, 0.3)
    .at(0, 1.99, 0.093, PI / 2)
    .lathe(
      [
        [0.022, 0],
        [0.022, 0.012],
        [0.032, 0.014],
        [0.034, 0.026],
        [0.026, 0.034],
        [0, 0.036],
      ],
      { seg: 24, bevel: 0.001, smooth: 0.7 },
    )
    .done();
  use(M.gas, 0.8)
    .at(0, 1.89, 0.093, PI / 2)
    .lathe(
      [
        [0.026, 0],
        [0.026, 0.014],
        [0.02, 0.018],
        [0, 0.018],
      ],
      { seg: 24 },
    )
    .done();
  use(M.metal, 0.45);
  for (const x of [-0.066, 0.066]) for (const y of [1.795, 2.045]) S.screw(x, y, 0.093, 0.005);
  use(M.cable, 0.5).tube(
    [
      [0, 2.09, 0.04],
      [0, 2.4, 0.02],
      [0.05, 2.7, 0.02],
    ],
    0.012,
    { bend: 0.1 },
  );
  S.done();

  S.at(-1.338, 0, -0.08, 0, PI / 2);
  use(M.dark, 0.55);
  for (const x of [-0.78, 0, 0.78]) for (const z of [0.03, 0.36]) S.box(x, 1.64, z, 0.03, 1.66, 0.03, { bevel: 0.004 });
  for (const y of [0.88, 1.42, 1.94, 2.46]) {
    S.box(0, y, 0.195, 1.59, 0.022, 0.36, { bevel: 0.004 });
    S.box(0, y + 0.03, 0.372, 1.56, 0.012, 0.012, { bevel: 0.003 });
  }
  const box = (x: number, y: number, w: number, h: number, d: number, m: number, tone: number) => {
    use(m, tone);
    S.box(x, y + h * 0.31, 0.2, w, h * 0.62, d, { bevel: 0.012, r: 0.022, seg: 3 });
    S.box(x, y + h * 0.82, 0.2, w, h * 0.35, d, { bevel: 0.012, r: 0.022, seg: 3 });
    use(M.rubber, 0.4).box(x, y + h * 0.632, 0.2, w - 0.012, 0.012, d - 0.012, { bevel: 0.002 });
    use(M.plastic, 0.5);
    for (const i of [-1, 1]) {
      S.box(x + i * w * 0.3, y + h * 0.64, 0.2 + d / 2 + 0.005, 0.042, 0.066, 0.013, { bevel: 0.003 });
    }
    S.tube(
      [
        [x - 0.06, y + h * 0.42, 0.2 + d / 2],
        [x - 0.06, y + h * 0.42, 0.2 + d / 2 + 0.028],
        [x + 0.06, y + h * 0.42, 0.2 + d / 2 + 0.028],
        [x + 0.06, y + h * 0.42, 0.2 + d / 2],
      ],
      0.008,
      { bend: 0.016, seg: 8 },
    );
    use(M.liner, 0.75).slab(rect(x - w * 0.2, y + h * 0.1, x + w * 0.2, y + h * 0.27, 0.004, 2), {
      thick: 0.0015,
      base: 0.2 + d / 2 - 0.0005,
      bevel: 0.0005,
    });
  };
  box(-0.4, 0.893, 0.68, 0.36, 0.3, M.olive, 0.5);
  box(0.36, 0.893, 0.6, 0.34, 0.3, M.olive, 0.42);
  box(-0.55, 1.433, 0.4, 0.27, 0.28, M.signal, 0.55);
  box(-0.16, 1.433, 0.3, 0.25, 0.27, M.olive, 0.55);
  box(0.41, 1.433, 0.66, 0.32, 0.3, M.liner, 0.4);
  box(-0.46, 1.953, 0.56, 0.3, 0.29, M.olive, 0.46);
  box(0.17, 1.953, 0.3, 0.26, 0.27, M.liner, 0.55);
  use(M.cloth, 0.35, 1.2);
  for (const [x, y, r] of [
    [0.56, 2.035, 0.078],
    [0.6, 2.555, 0.075],
    [-0.3, 2.56, 0.082],
  ])
    S.at(x, y, 0.03, PI / 2)
      .lathe(
        [
          [0, 0],
          [r * 0.3, 0.0],
          [r * 0.35, 0.012],
          [r * 0.55, 0.0],
          [r * 0.6, 0.012],
          [r * 0.92, 0.0],
          [r, 0.02],
          [r, 0.31],
          [r * 0.92, 0.33],
          [0, 0.33],
        ],
        { seg: 22, bevel: 0.003, smooth: 0.6 },
      )
      .done();
  use(M.strap, 0.5, 1);
  for (const [x, y, r] of [
    [0.56, 2.035, 0.08],
    [0.6, 2.555, 0.077],
    [-0.3, 2.56, 0.084],
  ])
    for (const z of [0.1, 0.26])
      S.at(x, y, z, PI / 2)
        .lathe(
          [
            [r, -0.014],
            [r + 0.002, -0.014],
            [r + 0.002, 0.014],
            [r, 0.014],
          ],
          { seg: 22, bevel: 0 },
        )
        .done();
  use(M.strap, 0.5, 1);
  for (const [x, y0, y1, d] of [
    [-0.4, 0.9, 1.41, 0.358],
    [0.36, 0.9, 1.41, 0.358],
    [0.41, 1.44, 1.93, 0.358],
    [-0.46, 1.96, 2.45, 0.355],
  ]) {
    belt(
      S,
      [
        [x + 0.12, y0, d - 0.004],
        [x + 0.12, y0 + 0.1, d],
        [x + 0.12, y1 - 0.12, d],
        [x + 0.12, y1 - 0.005, d - 0.012],
      ],
      0.03,
    );
  }
  S.done();

  use(M.dark, 0.55).box(0, FLOOR + 0.36, -1.085, 2.36, 0.72, 0.27, { bevel: 0.008, r: 0.02 });
  use(M.liner, 0.45);
  for (const x of [-0.76, 0, 0.76])
    S.slab(rect(x - 0.35, FLOOR + 0.1, x + 0.35, FLOOR + 0.64, 0.02, 4), { thick: 0.008, base: -0.951, bevel: 0.003 });
  use(M.metal, 0.4);
  for (const x of [-0.76, 0, 0.76])
    for (const i of [-1, 1])
      for (const y of [0.13, 0.61])
        S.at(0, 0, -0.943)
          .screw(x + i * 0.32, FLOOR + y, 0, 0.0065)
          .done();
  {
    const s = DESK.screen,
      L = s.lean;
    use(M.dark, 0.62);
    S.at(0, s.y, s.z, L).box(0, 0, -0.022, 2.3, 0.42, 0.04, { bevel: 0.008, r: 0.02 });
    use(M.dark, 0.5);
    for (const x of [-1.14, 1.14]) S.box(x, -0.05, -0.1, 0.02, 0.3, 0.2, { bevel: 0.004 });
    use(M.plastic, 0.5)
      .at(s.x, 0, 0)
      .slab(rect(-s.w / 2 - 0.035, -s.h / 2 - 0.035, s.w / 2 + 0.035, s.h / 2 + 0.035, 0.02, 5), {
        holes: [rect(-s.w / 2, -s.h / 2, s.w / 2, s.h / 2, 0.006, 2)],
        thick: 0.02,
        base: -0.002,
        bevel: 0.005,
        seg: 3,
      })
      .done();
    use(M.metal, 0.5);
    for (const i of [-1, 1])
      for (const k of [-1, 1]) S.screw(s.x + i * (s.w / 2 + 0.02), k * (s.h / 2 + 0.02), 0.018, 0.0048);
    use(M.liner, 0.3).slab(rect(-0.98, -0.17, -0.12, 0.17, 0.012, 3), { thick: 0.006, base: -0.002, bevel: 0.002 });
    use(M.metal, 0.4);
    for (const x of [-0.965, -0.55, -0.135]) for (const y of [-0.155, 0.155]) S.screw(x, y, 0.004, 0.0048);
    for (let k = 0; k < 7; k++) {
      const x = -0.92 + k * 0.058;
      use(M.metal, 0.5)
        .at(x, -0.09, 0.004, PI / 2)
        .lathe(
          [
            [0.013, 0],
            [0.013, 0.004],
            [0.008, 0.006],
            [0.0065, 0.012],
            [0, 0.012],
          ],
          { seg: 12, bevel: 0.0005 },
        )
        .done();
      S.at(x, -0.09, 0.014, ((k * 7) % 3 ? 1 : -1) * 0.42)
        .at(0, 0, 0, PI / 2)
        .lathe(
          [
            [0.0028, 0],
            [0.0045, 0.022],
            [0.003, 0.026],
            [0, 0.027],
          ],
          { seg: 10, bevel: 0, smooth: 1 },
        )
        .done(2);
    }
    for (let k = 0; k < 3; k++) {
      const x = -0.9 + k * 0.1;
      use(M.plastic, 0.55)
        .at(x, 0.05, 0.004, PI / 2)
        .lathe(
          [
            [0.034, 0],
            [0.034, 0.004],
            [0.024, 0.006],
            [0.022, 0.026],
            [0.018, 0.03],
            [0, 0.03],
          ],
          { seg: 24, bevel: 0.001 },
        )
        .done();
      use(M.liner, 0.9)
        .at(x, 0.05, 0.034, 0, 0, k * 1.1 - 0.8)
        .box(0, 0.013, 0.0, 0.003, 0.014, 0.001, { bevel: 0.0002, seg: 1 })
        .done();
    }
    for (const x of [-0.5, -0.3]) {
      use(M.plastic, 0.45)
        .at(x, 0.02, 0.004, PI / 2)
        .lathe(
          [
            [0.084, 0],
            [0.084, 0.012],
            [0.078, 0.018],
            [0.07, 0.018],
            [0.068, 0.006],
          ],
          { seg: 36, bevel: 0.001 },
        )
        .done();
      use(M.liner, 0.95)
        .at(x, 0.02, 0.01, PI / 2)
        .lathe(
          [
            [0.069, 0],
            [0, 0],
          ],
          { seg: 30, bevel: 0 },
        )
        .done();
      use(M.plastic, 0.3);
      for (let k = 0; k < 11; k++) {
        const a = -0.8 + (k * (PI + 1.6)) / 10;
        S.at(x + Math.cos(a) * 0.058, 0.02 + Math.sin(a) * 0.058, 0.0108, 0, 0, a)
          .box(0, 0, 0, 0.014, 0.0022, 0.0006, { bevel: 0.0001, seg: 1 })
          .done();
      }
      const a = x < -0.4 ? 2.1 : 0.9;
      use(M.signal, 0.2)
        .at(x, 0.02, 0.013, 0, 0, a)
        .box(0.02, 0, 0, 0.062, 0.0032, 0.0014, { bevel: 0.0003, seg: 1 })
        .done();
      use(M.plastic, 0.4)
        .at(x, 0.02, 0.01, PI / 2)
        .lathe(
          [
            [0.008, 0],
            [0.008, 0.006],
            [0, 0.007],
          ],
          { seg: 12, bevel: 0.0005 },
        )
        .done();
    }
    for (let k = 0; k < 4; k++)
      use([M.gas, M.liner, M.liner, M.signal][k], 0.7)
        .at(-0.52 + k * 0.045, -0.115, 0.004, PI / 2)
        .lathe(
          [
            [0.012, 0],
            [0.012, 0.005],
            [0.009, 0.008],
            [0, 0.009],
          ],
          { seg: 14, bevel: 0.0005 },
        )
        .done();
    use(M.plastic, 0.5)
      .at(0.82, 0, 0)
      .slab(rect(-0.13, -0.12, 0.13, 0.12, 0.02, 4), { thick: 0.02, base: -0.002, bevel: 0.005 });
    S.slab(rect(-0.105, -0.09, 0.105, 0.095, 0.015, 4), {
      holes: [rect(-0.088, -0.073, 0.088, 0.078, 0.012, 4)],
      thick: 0.022,
      base: 0.016,
      bevel: 0.004,
    });
    use(M.metal, 0.45);
    for (let k = 0; k < 5; k++) S.box(-0.03 + k * 0.015, -0.05, 0.0195, 0.007, 0.018, 0.003, { bevel: 0.0008, seg: 1 });
    S.done();
    S.done();
    use(M.signal, 0.5).tube(
      [
        [-1.0, FLOOR + 0.7, -0.945],
        [-1.0, FLOOR + 0.725, -0.9],
        [1.0, FLOOR + 0.725, -0.9],
        [1.0, FLOOR + 0.7, -0.945],
      ],
      0.0145,
      { bend: 0.03, seg: 12 },
    );
    use(M.metal, 0.45);
    for (const x of [-0.5, 0.0, 0.5])
      S.tube(
        [
          [x, FLOOR + 0.725, -0.902],
          [x, FLOOR + 0.69, -0.95],
        ],
        0.008,
        { seg: 8 },
      );
  }
  {
    const keep = S.bin.name;
    S.into('bulb');
    const l = LOOSE.bulb.long;
    use(M.cable, 0.4).tube(
      [
        [0, 0.004, 0],
        [0, -l + 0.1, 0],
      ],
      0.0042,
      { seg: 8 },
    );
    use(M.metal, 0.5)
      .at(0, -0.012, 0)
      .lathe(
        [
          [0, 0],
          [0.012, 0],
          [0.024, 0.008],
          [0.026, 0.016],
          [0, 0.016],
        ],
        { seg: 20 },
      )
      .done();
    use(M.dark, 0.55)
      .at(0, -l + 0.05, 0)
      .lathe(
        [
          [0.052, -0.004],
          [0.054, 0.0],
          [0.046, 0.02],
          [0.02, 0.036],
          [0.012, 0.05],
          [0.007, 0.062],
          [0, 0.062],
        ],
        { seg: 40, bevel: 0.001, smooth: 0.7 },
      )
      .done();
    use(M.liner, 0.95)
      .at(0, -l + 0.05, 0)
      .lathe(
        [
          [0, 0.042],
          [0.013, 0.04],
          [0.042, 0.016],
          [0.0495, -0.001],
          [0.052, -0.004],
        ],
        { seg: 40, bevel: 0, smooth: 0.9 },
      )
      .done();
    use(M.lamp, 0.1)
      .at(0, -l + 0.05, 0)
      .lathe(
        [
          [0, -0.056],
          [0.016, -0.053],
          [0.027, -0.042],
          [0.031, -0.028],
          [0.028, -0.01],
          [0.022, 0.0],
          [0.018, 0.014],
        ],
        { seg: 34, bevel: 0, smooth: 1.2 },
      )
      .done();
    use(M.metal, 0.5);
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 4 + 0.2,
        c = Math.cos(a) * 0.042,
        n = Math.sin(a) * 0.042;
      S.tube(
        [
          [c, -l + 0.048, n],
          [c, -l - 0.004, n],
          [0, -l - 0.02, 0],
          [-c, -l - 0.004, -n],
          [-c, -l + 0.048, -n],
        ],
        0.0018,
        { bend: 0.018, seg: 6 },
      );
    }
    S.tube(
      disc(0, 0, 0.0425, 26).map((p) => [p[0], -l + 0.022, p[1]]),
      0.0018,
      { closed: true, seg: 6 },
    );
    S.into('tag');
    use(M.strap, 0.5, 1);
    belt(
      S,
      [
        [0, 0, 0.004],
        [0.001, -0.03, 0.005],
        [0, -0.062, 0.004],
      ],
      0.014,
    );
    use(M.metal, 0.6).tube(
      [
        [0, -0.058, 0.004],
        [0.01, -0.064, 0.004],
        [0.011, -0.092, 0.004],
        [0, -0.1, 0.004],
        [-0.011, -0.092, 0.004],
        [-0.01, -0.064, 0.004],
      ],
      0.0021,
      { closed: true, seg: 7 },
    );
    use(M.metal, 0.45)
      .at(0.001, -0.128, 0.005, 0, 0, 0.08)
      .slab(
        rounded(
          [
            [-0.016, -0.026],
            [0.016, -0.026],
            [0.016, 0.026],
            [-0.016, 0.026],
          ],
          0.012,
          6,
        ),
        { holes: [disc(0, 0.019, 0.0035, 12)], thick: 0.0022, base: -0.0011, bevel: 0.0006, back: true },
      )
      .done();
    use(M.signal, 0.5)
      .at(-0.006, -0.122, 0.0085, 0, 0, -0.16)
      .slab(
        rounded(
          [
            [-0.012, -0.021],
            [0.012, -0.021],
            [0.012, 0.021],
            [-0.012, 0.021],
          ],
          0.006,
          5,
        ),
        { thick: 0.003, base: -0.0015, bevel: 0.0008, back: true },
      )
      .done();
    S.into('strap');
    use(M.strap, 0.55, 1);
    belt(
      S,
      [
        [0, 0.016, 0],
        [0.0, 0, 0.016],
        [0, -0.05, 0.01],
        [0, -0.115, 0.004],
      ],
      0.026,
    );
    belt(
      S,
      [
        [0, 0.016, -0.001],
        [0.0, 0, -0.017],
        [0, -0.05, -0.008],
        [0, -0.115, 0.001],
      ],
      0.026,
    );
    use(M.metal, 0.5).box(0, -0.052, 0.002, 0.036, 0.024, 0.022, { bevel: 0.002 });
    use(M.rubber, 0.5).tube(
      (
        [
          [0, -0.112, 0.002],
          [0.018, -0.12, 0.002],
          [0.056, -0.186, 0.002],
          [-0.056, -0.186, 0.002],
          [-0.018, -0.12, 0.002],
        ] as Triple[]
      ).slice(0),
      0.0082,
      { closed: true, seg: 9 },
    );
    S.into(keep);
  }
  use(M.metal, 0.5);
  for (const [x, r] of [
    [1.2, 0.016],
    [1.245, 0.011],
    [-1.22, 0.014],
  ])
    S.tube(
      [
        [x, FLOOR + 0.7, -1.12],
        [x, 2.62, -1.12],
        [x * 0.93, 2.86, -1.02],
      ],
      r,
      { bend: 0.09, seg: 10 },
    );
  use(M.plastic, 0.5);
  for (const y of [1.75, 2.25]) {
    S.box(1.222, y, -1.135, 0.12, 0.022, 0.05, { bevel: 0.003 });
    S.box(-1.22, y, -1.135, 0.06, 0.022, 0.05, { bevel: 0.003 });
  }
}

function cushion(S: Shop, x: number, y: number, z: number, w: number, d: number, h: number, spare: number): void;
function cushion(S: Shop, x: number, y: number, z: number, w: number, d: number, h: number) {
  const n = 14,
    _rows: number[][] = [];
  S.at(x, y, z);
  S.chart(1.2);
  const f = (u: number, v: number): Triple => {
    const a = Math.max(0, 1 - Math.abs(u) ** 5),
      b = Math.max(0, 1 - Math.abs(v) ** 5),
      puff = Math.pow(a * b, 0.32),
      tuck = 0.1 * Math.exp(-Math.pow(Math.abs(v) - 0.36, 2) / 0.0016) * a;
    return [
      ((u * w) / 2) * (1 - 0.012 * v * v),
      (h / 2) * puff * (1 + 0.12 * (1 - u * u) * (1 - v * v)) - h * tuck,
      (v * d) / 2,
    ];
  };
  const spread = (i: number) => {
    const t = (i / n) * 2 - 1;
    return Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.7));
  };
  for (const side of [1, -1]) {
    const g: number[] = [];
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n * 2; j++) {
        const u = spread(i),
          t = (j / (n * 2)) * 2 - 1,
          v = Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.35)),
          e = 0.004,
          p = f(u, v),
          a = f(Math.min(1, u + e), v),
          a2 = f(Math.max(-1, u - e), v),
          b = f(u, Math.min(1, v + e)),
          b2 = f(u, Math.max(-1, v - e));
        const tx = [a[0] - a2[0], a[1] - a2[1], a[2] - a2[2]],
          tz = [b[0] - b2[0], b[1] - b2[1], b[2] - b2[2]],
          N = [tz[1] * tx[2] - tz[2] * tx[1], tz[2] * tx[0] - tz[0] * tx[2], tz[0] * tx[1] - tz[1] * tx[0]],
          q = side * (N[1] < 0 ? -1 : 1),
          edge = Math.min(1, (1 - Math.max(Math.abs(u), Math.abs(v))) * 12);
        const l = Math.hypot(...N) || 1,
          m =
            Math.max(Math.abs(u), Math.abs(v)) > 0.999
              ? [Math.abs(u) > Math.abs(v) ? Math.sign(u) : 0, 0.3 * side, Math.abs(u) > Math.abs(v) ? 0 : Math.sign(v)]
              : [(N[0] / l) * q, (side * Math.abs(N[1])) / l, (N[2] / l) * q];
        if (side < 0) {
          m[0] = Math.abs(m[0]) * Math.sign(p[0]);
          m[2] = Math.abs(m[2]) * Math.sign(p[2]);
        }
        g.push(S.vert([p[0], p[1] * side, p[2]], m, p[0] + (side < 0 ? w + 0.02 : 0), p[2], edge));
      }
    const W = n * 2 + 1;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n * 2; j++) {
        const a = g[i * W + j],
          b = g[(i + 1) * W + j],
          c = g[(i + 1) * W + j + 1],
          d2 = g[i * W + j + 1];
        S.tri(a, b, c);
        S.tri(a, c, d2);
      }
  }
  S.tube(
    rect(-w / 2, -d / 2, w / 2, d / 2, 0.02, 4).map((p) => [p[0], 0, p[1]]),
    0.0055,
    { closed: true, seg: 6 },
  );
  S.done();
}
function quilt(S: Shop, sheet: Sheet, s0: number, v0: number, s1: number, v1: number) {
  const nx = Math.max(1, Math.round((s1 - s0) / 0.15)),
    ny = Math.max(1, Math.round((v1 - v0) / 0.15)),
    k = 7,
    g = 0.006,
    o: Six = [0, 0, 0, 0, 0, 0],
    a = s0 + g,
    b = v0 + g,
    w = s1 - s0 - 2 * g,
    h = v1 - v0 - 2 * g,
    wave = (t: number) => Math.pow(Math.abs(Math.sin(t * Math.PI)), 0.55);
  const high = (x: number, y: number) => {
    const e = Math.min(x * w, (1 - x) * w, y * h, (1 - y) * h) / 0.02;
    return (
      0.008 * Math.min(1, Math.max(0, e)) ** 0.5 +
      0.021 * wave(x * nx) * wave(y * ny) * (1 + 0.1 * Math.sin(x * 23 + y * 17 + s0 * 5))
    );
  };
  S.chart(0.8);
  const spread = (i: number) => {
      const c = Math.floor(i / k),
        t = (i - c * k) / k;
      return c + (t - Math.sin(t * Math.PI * 2) * 0.085);
    },
    rows: number[][] = [];
  for (let j = 0; j <= ny * k; j++) {
    const row: number[] = [];
    for (let i = 0; i <= nx * k; i++) {
      const x = spread(i) / nx,
        y = spread(j) / ny,
        e = 0.0025,
        d = high(x, y),
        dx = (high(Math.min(1, x + e), y) - high(Math.max(0, x - e), y)) / (2 * e * w),
        dy = (high(x, Math.min(1, y + e)) - high(x, Math.max(0, y - e))) / (2 * e * h),
        l = Math.hypot(dx, dy, 1);
      sheet.map(a + x * w, b + y * h, d, -dx / l, -dy / l, 1 / l, o);
      row.push(S.vert(o, [o[3], o[4], o[5]], a + x * w, b + y * h, Math.min(1, wave(x * nx) * wave(y * ny) * 1.6)));
    }
    rows.push(row);
  }
  for (let j = 0; j + 1 < rows.length; j++) S.strip(rows[j], rows[j + 1], false);
}
function belt(S: Shop, P: Triple[], w: number) {
  S.chart(1);
  let along = 0,
    last: number[] | null = null;
  const n = P.length,
    fine: Triple[] = [];
  for (let i = 0; i + 1 < n; i++)
    for (let k = 0; k < 5; k++) {
      const t = k / 5,
        a = P[Math.max(0, i - 1)],
        b = P[i],
        c = P[i + 1],
        d = P[Math.min(n - 1, i + 2)];
      fine.push(
        [0, 1, 2].map(
          (q) =>
            0.5 *
            (2 * b[q] +
              (c[q] - a[q]) * t +
              (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
              (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t),
        ) as Triple,
      );
    }
  fine.push(P[n - 1]);
  for (let i = 0; i < fine.length; i++) {
    const a = fine[Math.max(0, i - 1)],
      b = fine[Math.min(fine.length - 1, i + 1)],
      t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...t);
    if (i) along += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1], fine[i][2] - fine[i - 1][2]);
    const _nx = 0;
    let ny = t[2] / l,
      nz = -t[1] / l;
    if (nz < 0 || (Math.abs(nz) < 0.02 && ny < 0)) {
      ny = -ny;
      nz = -nz;
    }
    const p = fine[i],
      h = 0.0012,
      row = [
        [-w / 2, -h, 0],
        [-w / 2, h, 0],
        [-w * 0.25, h * 1.4, 1],
        [w * 0.25, h * 1.4, 1],
        [w / 2, h, 0],
        [w / 2, -h, 0],
      ].map(([x, d, e], k) =>
        S.vert(
          [p[0] + x, p[1] + ny * d, p[2] + nz * d],
          k === 0 ? [-1, 0, 0] : k === 5 ? [1, 0, 0] : [x * 4, ny, nz],
          x,
          along,
          e,
        ),
      );
    if (last) S.strip(last, row, false);
    last = row;
  }
}
