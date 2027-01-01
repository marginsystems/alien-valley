import { Shop, rect, rounded, type Model, type Pair, type Triple } from '../pod/shape.ts';
import { M } from '../pod/model.ts';
export const LCD = { w: 0.108, h: 0.072, y: 0.008, z: 0.0262 };
export const GRIP: { top: Triple; low: Triple; half: number; deep: number } = {
  top: [0, -0.054, -0.008],
  low: [0, -0.176, 0.022],
  half: 0.0165,
  deep: 0.0225,
};
export const WRIST: { at: Triple; along: Triple } = { at: [0.063, -0.1475, 0.1235], along: [0.3, -0.45, 0.84] };
export const SLEEVE = { rows: 74, columns: 96 };
export const SHEET = 1024;

export function buildTool(size = SHEET): Model {
  const S = new Shop(),
    PI = Math.PI,
    W = 0.076,
    H = 0.057;
  S.into('tool').use(M.olive, { tone: 0.55 });
  S.slab(rect(-W, -H, W, H, 0.015, 6), { thick: 0.034, base: -0.0365, bevel: 0.0045, seg: 3, back: true, rim: 0.008 });
  S.use(M.rubber, { tone: 0.45 }).slab(rect(-W + 0.0006, -H + 0.0006, W - 0.0006, H - 0.0006, 0.0145, 6), {
    thick: 0.003,
    base: -0.003,
    bevel: 0.0004,
    seg: 1,
    front: false,
  });
  const hole = rect(
    -LCD.w / 2 - 0.005,
    LCD.y - LCD.h / 2 - 0.005,
    LCD.w / 2 + 0.005,
    LCD.y + LCD.h / 2 + 0.005,
    0.006,
    5,
  );
  S.use(M.olive, { tone: 0.5 }).slab(rect(-W, -H, W, H, 0.015, 6), {
    holes: [hole],
    thick: 0.029,
    base: 0,
    bevel: 0.0042,
    seg: 3,
    rim: 0.007,
  });
  S.use(M.plastic, { tone: 0.4 }).slab(
    rect(-LCD.w / 2 - 0.0053, LCD.y - LCD.h / 2 - 0.0053, LCD.w / 2 + 0.0053, LCD.y + LCD.h / 2 + 0.0053, 0.006, 5),
    {
      holes: [rect(-LCD.w / 2, LCD.y - LCD.h / 2, LCD.w / 2, LCD.y + LCD.h / 2, 0.002, 3)],
      thick: 0.012,
      base: 0.0155,
      bevel: 0.0009,
      sides: false,
      rim: 0.0008,
    },
  );
  {
    const y1 = LCD.y + LCD.h / 2 + 0.0085,
      x1 = LCD.w / 2 + 0.0085,
      t = 0.0022,
      U: Pair[] = [
        [-x1, LCD.y - 0.006],
        [-x1, y1 - 0.007],
        [-x1 + 0.007, y1],
        [x1 - 0.007, y1],
        [x1, y1 - 0.007],
        [x1, LCD.y - 0.006],
        [x1 - t, LCD.y - 0.006],
        [x1 - t, y1 - 0.007],
        [x1 - 0.007, y1 - t],
        [-x1 + 0.007, y1 - t],
        [-x1 + t, y1 - 0.007],
        [-x1 + t, LCD.y - 0.006],
      ];
    S.use(M.plastic, { tone: 0.6 }).slab(U, { thick: 0.02, base: 0.0285, bevel: 0.0006, seg: 2, rim: 0.0002 });
    const f = 0.0042;
    S.slab(
      [
        [-x1 - f, LCD.y - 0.006],
        [-x1 - f, y1 - 0.005],
        [-x1 + 0.005, y1 + f],
        [x1 - 0.005, y1 + f],
        [x1 + f, y1 - 0.005],
        [x1 + f, LCD.y - 0.006],
        [x1 - t, LCD.y - 0.006],
        [x1 - t, y1 - 0.007],
        [x1 - 0.007, y1 - t],
        [-x1 + 0.007, y1 - t],
        [-x1 + t, y1 - 0.007],
        [-x1 + t, LCD.y - 0.006],
      ],
      { thick: 0.0024, base: 0.0286, bevel: 0.0006, rim: 0.001 },
    );
  }
  S.use(M.metal, { tone: 0.4 });
  for (const i of [1, -1]) {
    S.screw(i * (W - 0.0075), H - 0.0075, 0.029, 0.0026);
    S.screw(i * (W - 0.0075), -H + 0.0075, 0.029, 0.0026);
  }
  S.use(M.plastic, { tone: 0.45 }).slab(rect(-0.052, -0.0515, 0.02, -0.0365, 0.004, 4), {
    thick: 0.0012,
    base: 0.0288,
    bevel: 0.0005,
  });
  for (const [k, m, t] of [
    [0, M.rubber, 0.5],
    [1, M.rubber, 0.85],
    [2, M.signal, 0.5],
  ])
    S.use(m, { tone: t }).slab(rect(-0.048 + k * 0.0225, -0.0485, -0.029 + k * 0.0225, -0.0395, 0.0036, 5), {
      thick: 0.0044,
      base: 0.0292,
      bevel: 0.0014,
      seg: 3,
    });
  S.use(M.plastic, { tone: 0.55 }).at(0.044, -0.0445, 0.0288, PI / 2);
  S.lathe(
    [
      [0.0105, 0],
      [0.0105, 0.0016],
      [0.0088, 0.0024],
      [0.0082, 0.011],
      [0.007, 0.0124],
      [0, 0.0124],
    ],
    { seg: 28, bevel: 0.0004 },
  );
  S.use(M.rubber, { tone: 0.55 });
  for (let k = 0; k < 14; k++)
    S.at(0, 0.0068, 0, 0, (k * PI) / 7)
      .box(0.0084, 0, 0, 0.0012, 0.0074, 0.0013, { bevel: 0.0003, seg: 1, r: 0.0003 })
      .done();
  S.done();
  S.use(M.liner, { tone: 0.95 }).box(0.044, -0.04, 0.0414, 0.0011, 0.0052, 0.0004, { bevel: 0.0001, seg: 1 });
  S.use(M.lamp, { tone: 0.3 })
    .at(0.064, -0.0445, 0.0288, PI / 2)
    .lathe(
      [
        [0.003, 0],
        [0.003, 0.0008],
        [0.0021, 0.0016],
        [0, 0.002],
      ],
      { seg: 14, bevel: 0, smooth: 1 },
    )
    .done();
  S.use(M.metal, { tone: 0.5 })
    .at(0.064, -0.0445, 0.0288, PI / 2)
    .lathe(
      [
        [0.0043, 0],
        [0.0043, 0.0009],
        [0.0031, 0.0011],
      ],
      { seg: 16, bevel: 0.0002 },
    )
    .done();
  S.use(M.rubber, { tone: 0.5 });
  for (const i of [1, -1])
    for (const k of [1, -1]) {
      const a = W + 0.0028,
        b = H + 0.0028,
        o = [
          [W - 0.021, k * b],
          [a, k * b],
          [a, H - 0.021 ? k * (H - 0.021) : 0],
          [a - 0.0056, k * (H - 0.021)],
          [a - 0.0056, k * (H - 0.009)],
          [W - 0.009, k * (b - 0.0056)],
          [W - 0.021, k * (b - 0.0056)],
        ].map(([x, y]): Pair => [i * x, y]);
      S.slab(rounded(o, [0.0012, 0.0165, 0.0012, 0.0012, 0.006, 0.006, 0.0012], 6), {
        thick: 0.0705,
        base: -0.039,
        bevel: 0.0016,
        seg: 2,
        back: true,
        rim: 0.003,
      });
      for (const z of [-0.028, -0.014, 0.01, 0.022])
        S.box(i * (W - 0.01), k * (b + 0.0002), z, 0.017, 0.0014, 0.0055, { bevel: 0.0005, seg: 1 });
    }
  S.at(0.026, 0.012, -0.0365, -PI / 2);
  S.use(M.plastic, { tone: 0.5 }).lathe(
    [
      [0.03, 0],
      [0.03, 0.006],
      [0.0265, 0.009],
      [0.0265, 0.036],
      [0.0285, 0.038],
      [0.0285, 0.06],
      [0.0262, 0.063],
      [0.0262, 0.07],
      [0.0232, 0.07],
      [0.0215, 0.052],
    ],
    { seg: 48, bevel: 0.0008 },
  );
  S.use(M.rubber, { tone: 0.5 });
  for (let k = 0; k < 40; k++)
    S.at(0, 0.049, 0, 0, (k * PI) / 20)
      .box(0.0288, 0, 0, 0.0014, 0.0185, 0.0021, { bevel: 0.0004, seg: 1, r: 0.0004 })
      .done();
  S.use(M.signal, { tone: 0.5 }).lathe(
    [
      [0.0267, 0.03],
      [0.027, 0.03],
      [0.027, 0.0322],
      [0.0267, 0.0322],
    ],
    { seg: 40, bevel: 0 },
  );
  S.use(M.gas, { tone: 0.1 }).lathe(
    [
      [0.0216, 0.054],
      [0.014, 0.0565],
      [0, 0.0575],
    ],
    { seg: 28, bevel: 0, smooth: 1 },
  );
  S.done();
  S.at(-0.034, 0.018, -0.0365, -PI / 2)
    .use(M.plastic, { tone: 0.45 })
    .lathe(
      [
        [0.0165, 0],
        [0.0165, 0.01],
        [0.014, 0.012],
        [0.014, 0.026],
        [0.0118, 0.026],
        [0.011, 0.018],
        [0, 0.019],
      ],
      { seg: 32, bevel: 0.0006 },
    )
    .done();
  S.use(M.metal, { tone: 0.5 });
  for (const [x, y] of [
    [-0.056, -0.012],
    [-0.01, -0.04],
    [0.06, -0.03],
  ])
    S.at(x, y, -0.0365, PI).screw(0, 0, 0, 0.0032).done();
  S.use(M.metal, { tone: 0.45 })
    .at(-0.012, H, -0.018, -PI / 2)
    .slab(rect(-0.03, -0.0085, 0.03, 0.0085, 0.002, 3), { thick: 0.0022, bevel: 0.0006 })
    .slab(rect(-0.03, -0.0068, 0.03, 0.0068, 0.001, 2), { thick: 0.0062, base: 0.0004, bevel: 0.0008 })
    .done();
  S.use(M.plastic, { tone: 0.3 });
  for (let k = 0; k < 7; k++)
    S.box(-0.012 - 0.0255 + k * 0.0085, H + 0.0066, -0.018, 0.003, 0.001, 0.0128, { bevel: 0.0003, seg: 1, r: 0.0003 });
  S.at(0.052, H, -0.022)
    .use(M.plastic, { tone: 0.5 })
    .lathe(
      [
        [0.0085, 0],
        [0.0085, 0.004],
        [0.0066, 0.0055],
        [0.0062, 0.014],
        [0.0052, 0.017],
        [0, 0.0178],
      ],
      { seg: 22, bevel: 0.0005, smooth: 0.4 },
    );
  S.use(M.metal, { tone: 0.4 }).lathe(
    [
      [0.0098, 0],
      [0.0098, 0.0024],
      [0.0086, 0.0028],
    ],
    { seg: 6, bevel: 0.0003, smooth: 0.1 },
  );
  S.done();
  S.at(W, 0.016, -0.018, 0, 0, -PI / 2)
    .use(M.plastic, { tone: 0.5 })
    .lathe(
      [
        [0.0125, 0],
        [0.0125, 0.002],
        [0.0112, 0.003],
        [0.0112, 0.0095],
        [0.0098, 0.0112],
        [0, 0.0112],
      ],
      { seg: 30, bevel: 0.0005 },
    )
    .done();
  S.at(-W, -0.03, -0.018, 0, 0, PI / 2)
    .use(M.metal, { tone: 0.45 })
    .lathe(
      [
        [0.0095, 0],
        [0.0095, 0.003],
        [0.0082, 0.0034],
        [0.0082, 0.012],
        [0.0062, 0.0135],
        [0.0062, 0.018],
      ],
      { seg: 26, bevel: 0.0005 },
    );
  S.use(M.rubber, { tone: 0.5 }).lathe(
    [
      [0.0064, 0.0165],
      [0.0064, 0.021],
      [0.005, 0.032],
      [0.0034, 0.038],
    ],
    { seg: 18, bevel: 0.0004, smooth: 0.6 },
  );
  S.done();
  {
    const A = [-W - 0.038, -0.03, -0.018],
      B = [-0.118, -0.105, 0.014],
      C = [-0.02, -0.262, 0.1],
      E = [0.105, -0.275, 0.165],
      q: Triple[] = [],
      n = 300,
      turns = 26,
      at = (t: number) => {
        const s = 1 - t;
        return [0, 1, 2].map((k) => s * s * s * A[k] + 3 * s * s * t * B[k] + 3 * s * t * t * C[k] + t * t * t * E[k]);
      };
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        p = at(t),
        a = at(Math.max(0, t - 0.01)),
        b = at(Math.min(1, t + 0.01)),
        d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        l = Math.hypot(...d);
      const T = d.map((v) => v / l),
        u = [T[1], -T[0], 0],
        ul = Math.hypot(...u);
      u.forEach((v, k) => (u[k] = v / ul));
      const w = [T[1] * u[2] - T[2] * u[1], T[2] * u[0] - T[0] * u[2], T[0] * u[1] - T[1] * u[0]],
        k = Math.min(1, Math.max(0, (t - 0.1) / 0.06)) * Math.min(1, Math.max(0, (0.97 - t) / 0.05)),
        R = 0.0062 * k * k * (3 - 2 * k),
        f = t * turns * 2 * PI;
      q.push([0, 1, 2].map((j) => p[j] + (u[j] * Math.cos(f) + w[j] * Math.sin(f)) * R) as Triple);
    }
    S.use(M.cable, { tone: 0.5, dense: 0.5 }).tube(q, 0.0021, { bend: 0.0005, seg: 6 });
  }
  {
    const [t, l] = [GRIP.top, GRIP.low],
      lean = Math.atan2(l[2] - t[2], t[1] - l[1]),
      long = Math.hypot(l[1] - t[1], l[2] - t[2]);
    S.at(0, t[1], t[2], -lean);
    S.use(M.rubber, { tone: 0.55 })
      .at(0, 0, 0, PI / 2)
      .slab(
        rounded(
          [
            [-GRIP.half, -GRIP.deep],
            [GRIP.half, -GRIP.deep],
            [GRIP.half, GRIP.deep],
            [-GRIP.half, GRIP.deep],
          ],
          [0.012, 0.012, 0.01, 0.01],
          7,
        ),
        { thick: long + 0.004, base: -0.004, bevel: 0.003, back: true },
      )
      .done();
    S.use(M.plastic, { tone: 0.5 })
      .at(0, -long, 0, PI / 2)
      .slab(
        rounded(
          [
            [-GRIP.half - 0.002, -GRIP.deep - 0.002],
            [GRIP.half + 0.002, -GRIP.deep - 0.002],
            [GRIP.half + 0.002, GRIP.deep + 0.002],
            [-GRIP.half - 0.002, GRIP.deep + 0.002],
          ],
          0.012,
          7,
        ),
        { thick: 0.012, base: -0.004, bevel: 0.002, back: true },
      )
      .done();
    S.use(M.signal, { tone: 0.45 }).box(0, -0.026, -GRIP.deep - 0.006, 0.011, 0.026, 0.012, { bevel: 0.002, r: 0.003 });
    S.done();
    S.use(M.plastic, { tone: 0.5 })
      .at(0, 0, 0, 0, PI / 2)
      .tube(
        [
          [0.028, -H + 0.002, 0],
          [0.058, -H - 0.004, 0],
          [0.056, -0.098, 0],
          [0.024, -0.104, 0],
        ].map((p) => [p[0], p[1], 0]),
        0.0034,
        { bend: 0.014, seg: 10 },
      )
      .done();
  }
  {
    const [x, y, z] = WRIST.at;
    S.face(x, y, z, ...WRIST.along).at(0, 0, 0, PI / 2);
    S.use(M.metal, { tone: 0.5 }).lathe(
      [
        [0.0445, -0.013],
        [0.047, -0.012],
        [0.047, -0.004],
        [0.0452, -0.003],
        [0.0452, 0.002],
        [0.0486, 0.003],
        [0.0486, 0.012],
        [0.0466, 0.014],
        [0.0445, 0.014],
      ],
      { seg: 60, bevel: 0.001 },
    );
    S.use(M.signal, { tone: 0.5 }).lathe(
      [
        [0.0453, -0.0022],
        [0.0455, -0.0022],
        [0.0455, 0.0012],
        [0.0453, 0.0012],
      ],
      { seg: 60, bevel: 0 },
    );
    S.use(M.metal, { tone: 0.45 });
    for (let k = 0; k < 6; k++)
      S.at(0, 0.0075, 0, 0, (k * PI) / 3 + 0.35)
        .at(0.0486, 0, 0, 0, 0, -PI / 2)
        .box(0, 0.0012, 0, 0.0066, 0.0036, 0.015, { bevel: 0.0008 })
        .done(2);
    S.done(2);
  }
  return S.pack(size);
}
