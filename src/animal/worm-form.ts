import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { clamp, seeded, smooth } from './random.ts';
import type { Laid } from '../skin/types.ts';
import type { Coated, Floats, Hull, Triple } from './types.ts';

type Point = (i: number, a: number, t: number, g: number) => number[];
type Hinge = (i: number, a: number) => number[];
type Shape = (t: number, g: number, c: number, h: number) => number[];
export interface WormPlan extends Coated {
  scale: number;
}
export interface Jaw {
  angle: number;
  radius: number;
  z: number;
  swing: number;
}
export interface WormEye {
  x: number;
  y: number;
  z: number;
  radius: number;
  axis: Triple;
  seat: number;
  across: Triple;
}
export interface Worm {
  body: Hull;
  joints: Jaw[];
  eyes: WormEye[];
  plans: WormPlan[];
  laid: Laid;
}

const tau = 2 * Math.PI;
export const spine = 65,
  length = 104;
const colours = [
  ['#a95320', '#241e1c', '#d6b67b', '#187779'],
  ['#27635c', '#152326', '#dbb884', '#c9581f'],
  ['#86412a', '#241714', '#dbbd84', '#e29920'],
  ['#53432a', '#171b1a', '#ebc784', '#a53214'],
];

function planFor(seed: number, young: boolean, storm = false): WormPlan {
  const r = seeded(seed ^ (storm ? 0x568a : young ? 0xae7 : 0x5aa)),
    scale = young ? 0.79 : 1;
  const [base, back, belly, display] = colours[(seed + (storm ? 2 : young ? 1 : 0) - 1) & 3];
  return {
    form: 'sandworm',
    name: 'Orren',
    seed,
    scale,
    height: 6.2 * scale,
    head: { length: 9 * scale, broad: 0.7 },
    walk: 8,
    top: storm ? 17.4 : 16,
    skin: {
      kind: 'hide',
      surface: 'shell',
      base,
      back,
      belly,
      display,
      eye: '#e29a29',
      mark: '#231c19',
      horn: '#deb979',
      pattern: 'stripes',
      motif: 'bands',
      patternScale: r.range(2.4, 3.1),
      contrast: 0.58,
      grain: 0.09,
      dust: 0.18,
      seed: r.int(1, 1e6),
    },
  };
}

export function makeWorm(seed: number): Worm {
  const r = seeded(seed ^ 0x1419),
    joints: Jaw[] = [],
    eyes: WormEye[] = [];
  const pos: number[] = [],
    grain: number[] = [],
    tone: number[] = [],
    part: number[] = [],
    bone: number[] = [],
    weight: number[] = [],
    index: number[] = [],
    fit: number[] = [];
  const along = new Vector3(),
    before = new Vector3();

  function loft(rows: number, sides: number, point: Point, hinge?: number | Hinge) {
    const start = pos.length / 3;
    const at = (i: number, j: number) =>
      start + (i === 0 ? 0 : i === rows ? (rows - 1) * sides + 1 : 1 + (i - 1) * sides + (j % sides));
    for (let i = 0; i <= rows; i++) {
      const t = i / rows,
        pole = i === 0 || i === rows,
        g = pole ? 0 : Math.sin(Math.PI * t) ** 0.6;
      for (let j = 0; j < (pole ? 1 : sides); j++) {
        const a = (tau * j) / sides;
        const [x, y, z, back, sky = 1, seam = 0, horn = 0, wet = 0, flag = 0, tip = 0] = point(i, a, t, g);
        pos.push(x, y, z);
        tone.push(sky, back, seam, 1);
        part.push(horn, wet, flag, 0);
        fit.push(-z, Math.max(0, tip), 0.12 + seam * 0.78, Math.max(0, -tip));
        const k = clamp(-z / length, 0, 1) * (spine - 1),
          b = Math.min(spine - 2, Math.floor(k));
        if (typeof hinge === 'function') {
          const [seat, lid, w] = hinge(i, a);
          bone.push(seat, lid, 0, 0);
          weight.push(1 - w, w, 0, 0);
        } else if (hinge !== undefined) {
          bone.push(hinge, 0, 0, 0);
          weight.push(1, 0, 0, 0);
        } else {
          bone.push(b, b + 1, 0, 0);
          weight.push(1 - (k - b), k - b, 0, 0);
        }
      }
    }
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < sides; j++) {
        if (i < rows) {
          const a = at(i, j),
            b = at(i, j + 1),
            c = at(i + 1, j),
            d = at(i + 1, j + 1);
          if (a !== b) index.push(a, c, b);
          if (c !== d) index.push(b, c, d);
        }
        if (j && (!i || i === rows)) continue;
        before.fromArray(pos, 3 * at(Math.max(0, i - 1), j));
        along
          .fromArray(pos, 3 * at(Math.min(rows, i + 1), j))
          .sub(before)
          .normalize();
        grain.push(along.x, along.y, along.z);
      }
  }

  const mouth = [
    [0, -8],
    [0.9, -7.8],
    [1.9, -6.7],
    [2.45, -5.1],
    [2.66, -4.65],
    [2.53, -4.2],
    [2.92, -3.9],
    [3.12, -3.1],
    [3.42, -2.6],
    [3.31, -2.35],
    [3.59, -1.74],
    [3.89, -1.54],
    [3.87, -1.1],
    [4.12, -0.67],
    [4.19, 0.03],
    [4.02, 0.47],
    [4.18, 0.71],
    [4.59, 0.98],
    [4.97, 0.91],
    [5.24, 0.44],
    [5.42, -0.59],
    [5.8, -1.32],
    [6.06, -1.83],
    [6.12, -2.54],
    [5.84, -3.68],
    [5.75, -4.36],
  ];
  const plate = [
    [0, 0.852, 0.54, 0],
    [0.14, 0.912, 0.82, 0],
    [0.44, 0.969, 1, 0],
    [0.7, 1, 1, 0],
    [0.816, 1.024, 0.98, 0.4],
    [0.867, 1.019, 0.91, 0.18],
    [0.899, 0.965, 0.78, 0],
    [0.911, 0.884, 0.46, 0],
    [0.947, 0.847, 0.3, 0],
  ];
  const count = 30,
    end = mouth.length + count * plate.length;
  const flute = r.range(0.061, 0.09);
  const bands = Array.from({ length: count }, () => r.range(0.85, 1.13));
  const alongBody = (ring: number) => {
    const t = ring / count;
    return 5 + (t - 0.029 * Math.sin(tau * t)) * (length - 5);
  };
  const width = (s: number) =>
    (5.96 + 0.89 * smooth(4, 12, s) - 1.28 * smooth(16, 53, s)) *
    (1 - 0.85 * smooth(56, length + 3, s)) *
    (1 - smooth(length - 3, length, s));
  loft(end, 88, (i, a) => {
    const c = Math.cos(a),
      h = Math.sin(a);
    if (i < mouth.length) {
      const [u, z] = mouth[i],
        throat = 1 - smooth(13, 19, i);
      const rad =
        u *
        (1 +
          0.043 * Math.cos(12 * a + z * 0.17) * throat +
          0.023 * Math.cos(6 * a) +
          0.019 * Math.sin(28 * a + z * 0.21) * throat);
      const ink = 0.51 + 0.16 * throat + 0.39 * h * (1 - throat);
      const wet = 1 - smooth(16, 21, i),
        flag = smooth(14, 18, i) * (1 - smooth(19, 23, i));
      const lip = 0.11 * Math.sin(a * 12 + 1.6) + 0.14 * Math.sin(a * 6) + 0.047 * Math.cos(a * 25);
      return [
        c * rad,
        h * rad * 0.968,
        z + flag * lip,
        ink,
        0.24 + 0.65 * smooth(4, 19, i),
        0.57 * throat,
        0,
        wet,
        0.82 * flag,
      ];
    }
    if (i === end) return [0, 0, -length, 0.36, 0.8, 0, 0.96, 0, 0, 1];
    const k = i - mouth.length,
      n = Math.floor(k / plate.length);
    const [t, ridge, sky, glaze] = plate[k % plate.length];
    const s = alongBody(n + t);
    const keel = (0.5 + 0.5 * Math.cos(10 * a + 0.46 * Math.sin(0.36 * s))) ** 2;
    const scallop =
      0.69 * h - 0.48 * keel + 0.31 * Math.cos(6 * a + 0.4 * (n + t)) + 0.075 * Math.sin(25 * a + s * 0.31);
    const d = s + scallop * smooth(5, 13, s) * smooth(length, 96, s);
    const edge = Math.sin(24 * a + s * 0.6) + Math.sin(17 * a - s * 0.38);
    const bend = 0.055 * Math.cos(3 * a + 0.25 * (n + t)) + 0.031 * Math.sin(7 * a - 0.16 * s);
    const rad = width(s) * ridge * (1 + flute * keel + bend + 0.032 * glaze * edge);
    const mottling = 0.087 * Math.sin(0.32 * s + 3.1 * h) + 0.068 * Math.cos(6 * a + s * 0.21);
    const ink = clamp(0.54 + 0.39 * h + mottling + 0.08 * (1 - keel) - 0.3 * glaze + 0.56 * (1 - sky), 0.03, 0.995);
    const seam = (1 - sky) * 1.17;
    return [
      c * rad,
      0.97 * h * rad,
      -d,
      ink,
      sky,
      seam,
      smooth(96, 102, s),
      0,
      glaze * (0.48 + 0.52 * keel) * bands[n],
      smooth(96, length, s),
    ];
  });

  function blade(angle: number, rows: number, sides: number, shape: Shape, joint?: number) {
    const x = Math.cos(angle),
      y = Math.sin(angle);
    loft(
      rows,
      sides,
      (_, a, t, g) => {
        const [radius, across, z, ...coat] = shape(t, g, Math.cos(a), -Math.sin(a));
        return [x * radius - y * across, y * radius + x * across, z, ...coat];
      },
      joint,
    );
  }

  const tusk = r.range(8.3, 9.1);
  for (let j = 0; j < 6; j++) {
    const angle = (tau * j) / 6,
      cutter = j % 3 === 0,
      joint = spine + j;
    joints.push({ angle, radius: 4.98, z: -0.78, swing: cutter ? 0.55 : 0.76 });
    blade(
      angle,
      26,
      22,
      (t, g, c, h) => {
        const width = g * (cutter ? 1.64 * (1.18 - t) : 2.43 * (1.27 - 0.77 * t));
        const bevel = 0.68 + 0.32 * Math.abs(c) ** 6;
        const depth = g * (cutter ? 1.2 - 0.73 * t : 0.86 - 0.43 * t);
        const bite = cutter ? 1.73 * g * smooth(0, 0.25, t) - 4.08 * t ** 2.6 : 0.78 * g - 4.04 * t ** 1.67;
        const z = -1.88 + (cutter ? tusk : 6.8) * t - (cutter ? 0.23 : 0.49) * g * g * h * h;
        const horn = smooth(cutter ? 0.13 : 0.48, cutter ? 0.62 : 0.91, t + 0.22 * g * h * h - 0.12 * g * c);
        return [
          4.74 + bite + c * depth * bevel - (cutter ? 0.18 : 0.48) * h * h * g,
          width * h,
          z,
          0.59 + 0.27 * c,
          0.62 + 0.37 * smooth(0.04, 0.44, t),
          0.28 * (1 - g),
          Math.min(1, horn),
          0.38 * smooth(0.26, 0.83, -c),
          0.39 * (1 - Math.abs(h)) * g,
          t,
        ];
      },
      joint,
    );
  }
  for (const [n, radius, z, reach] of [
    [48, 4.49, -0.34, 1.78],
    [37, 4.08, -1.76, 1.55],
    [29, 3.39, -3.25, 1.36],
    [22, 2.91, -4.9, 1.03],
  ]) {
    for (let i = 0; i < n; i++) {
      const angle = ((i + r.range(-0.18, 0.18)) * tau) / n,
        size = r.range(0.63, 1.19) * reach;
      const swept = r.range(-0.18, 0.18),
        thick = r.range(0.18, 0.34),
        curl = r.range(0.81, 1.12);
      blade(angle, 8, 8, (t, g, c, h) => {
        const w = thick * g * (1 - 0.72 * t),
          hook = size * (t * 0.52 + 0.52 * t * t);
        return [
          radius - hook + w * c,
          w * h + swept * t * size,
          z + size * (t - 0.73 * t * t * curl) + 0.91 * w * c,
          0.55,
          0.28 + 0.48 * t,
          0.1,
          smooth(0.17, 0.52, t),
          0.92,
          0,
          t,
        ];
      });
    }
  }

  const rim = [
    [0, -0.31],
    [0.61, -0.13],
    [0.9, -0.06],
    [1, 0.064],
    [1.08, 0.12],
    [1.21, 0.055],
    [1.33, 0.11],
    [1.53, 0.04],
    [1.72, -0.18],
    [2.08, -0.39],
    [2.42, -0.98],
    [0, -1.32],
  ];
  for (const side of [1, -1])
    for (let j = 0; j < 2; j++) {
      const angle = (side < 0 ? Math.PI : 0) + side * (0.4 + j * 0.105);
      const z = (-(j + 1) * length) / (spine - 1),
        rad = 5.85 - 0.04 * j,
        size = j ? 0.315 : 0.51;
      const x = rad * Math.cos(angle),
        y = rad * Math.sin(angle);
      const axis = new Vector3(x, y, 1.71).normalize();
      const across = new Vector3(axis.z, 0, -axis.x).normalize(),
        up = axis.clone().cross(across);
      const lid = spine + joints.length + 2 * eyes.length;
      eyes.push({ x, y, z, radius: size, axis: axis.toArray(), seat: j + 1, across: across.toArray() });
      loft(
        rim.length - 1,
        32,
        (i, a) => {
          const [w, h] = rim[i],
            c = Math.cos(a),
            s = Math.sin(a);
          const u = 0.85 * c,
            v = s * (0.59 - 0.13 * c * c) + 0.075 * side * c;
          const outer = smooth(3, 9, i),
            brow = Math.max(0, s);
          const high = Math.sqrt(1 - u * u - v * v) + h + outer * 0.32 * brow;
          const at = new Vector3(x, y, z)
            .addScaledVector(axis, high * size)
            .addScaledVector(across, u * w * size)
            .addScaledVector(up, v * w * size);
          return [
            at.x,
            at.y,
            at.z,
            0.97 - 0.45 * outer,
            0.54 + 0.4 * outer,
            0.41 * (1 - outer),
            0,
            smooth(6, 3, i),
            0.82 * outer * brow,
            -0.245,
          ];
        },
        (i, a) => {
          const s = Math.sin(a),
            close = smooth(0, 2, i) * smooth(9, 4, i) * Math.abs(s) ** 0.82;
          return [j + 1, lid + (s < 0 ? 1 : 0), close];
        },
      );
    }
  for (let n = 0; n < count - 2; n++) {
    const s = alongBody(n + 0.44),
      w = width(s);
    const crest = smooth(34, 13, s),
      chip = Math.sin(0.6 * n) ** 2;
    const tall = ((1.21 + 0.95 * chip + 1.53 * crest) * bands[n] * w) / 6;
    for (const side of [1, -1]) {
      const angle = Math.PI / 2 + side * (0.32 + 0.17 * Math.sin(0.26 * n) + 0.12 * crest);
      const reach = (2.63 + 0.96 * crest + 0.7 * chip) * bands[n];
      blade(angle, 13, 12, (t, g, c, h) => [
        w * (0.69 + 0.243 * (1 - t)) + tall * (1 - t) ** 1.53 + 0.81 * c * g,
        h * g * (0.23 + 1.42 * t) + side * 0.28 * g,
        -s - reach * (1 - t) ** 1.12 + 0.84 * g * c + 0.48 * g * h * h,
        0.94 - 0.21 * g,
        0.82 + 0.17 * g,
        0,
        0.89 * smooth(0.38, 0.06, t),
        0,
        0.39 * g,
        1 - t,
      ]);
      if (s > 48) continue;
      blade(side < 0 ? 0.32 : Math.PI - 0.32, 9, 8, (t, g, c, h) => [
        w * (0.79 + 0.22 * (1 - t)) + 0.58 * tall * (1 - t) ** 2 + 0.48 * g * c,
        h * g * (0.25 + t),
        -s - reach * 0.86 * (1 - t) + 0.46 * g * c,
        0.76 - 0.19 * g,
        0.94,
        0,
        0.82 * smooth(0.34, 0.04, t),
        0,
        0.28 * g,
        1 - t,
      ]);
    }
  }

  const body = {
    position: Float32Array.from(pos),
    tone: Float32Array.from(tone),
    part: Float32Array.from(part),
    grain: Float32Array.from(grain),
    bone: Uint8Array.from(bone),
    weight: Float32Array.from(weight),
    index: Uint32Array.from(index),
  } as Hull;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(body.position, 3));
  geo.setIndex(new BufferAttribute(body.index, 1));
  geo.computeVertexNormals();
  body.normal = geo.attributes.normal.array as Floats;
  return {
    body,
    joints,
    eyes,
    plans: [planFor(seed, false), planFor(seed, true), planFor(seed, false, true)],
    laid: { vertices: pos.length / 3, data: Float32Array.from(fit) },
  };
}
