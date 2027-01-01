import { Vector3 } from 'three';
import { seeded, smooth, lerp } from './random.ts';
import type { Coated, FacePlan, Hull } from './types.ts';

type Shape = (t: number, g: number, c: number, h: number) => number[];
export interface FlierEye {
  x: number;
  y: number;
  z: number;
  radius: number;
}
export interface Flier {
  plan: Coated;
  body: Hull;
  eyes: FlierEye[];
  face: FacePlan;
}

const plumage = [
  ['#13647a', '#0f3043', '#f0d19b', '#ce591e', '#c98926'],
  ['#b24a1a', '#552518', '#e9c99b', '#158a89', '#d69231'],
  ['#667322', '#22331f', '#f1d8a3', '#df8017', '#b54915'],
  ['#223951', '#131b28', '#e6d6b4', '#c63216', '#f0b749'],
];

function lining(c: number, dark: number) {
  return 0.5 + 0.4 * c + 0.73 * dark * smooth(0.17, 0.85, -c);
}

export function makeFlier(seed: number): Flier {
  const r = seeded(seed),
    span = r.range(1.83, 1.98),
    sweep = r.range(0.22, 0.34);
  const crest = r.range(0.09, 0.15),
    stream = r.range(0.85, 1.14);
  const [base, back, belly, display, eye] = plumage[(seed - 1) & 3];
  const plan: Coated = {
    seed,
    form: 'flier',
    name: 'Seyra',
    height: 0.4,
    walk: 8,
    top: 14,
    head: { length: 0.33, broad: 0.55, beak: true },
    skin: {
      kind: 'scales',
      surface: 'feathers',
      base,
      back,
      belly,
      display,
      eye,
      mark: '#101c23',
      horn: '#302018',
      pattern: 'stripes',
      motif: 'rings',
      patternScale: r.range(0.24, 0.33),
      contrast: 0.9,
      grain: 0.034,
      dust: 0.016,
      seed: r.int(1, 1e6),
    },
  };
  const points: Vector3[] = [],
    grain: number[] = [],
    tone: number[] = [],
    part: number[] = [],
    bone: number[] = [],
    weight: number[] = [],
    index: number[] = [],
    eyes: FlierEye[] = [];
  function loft(rows: number, sides: number, s: number, shape: Shape) {
    const start = points.length;
    const at = (i: number, j: number) =>
      start + (i === 0 ? 0 : i === rows ? (rows - 1) * sides + 1 : 1 + (i - 1) * sides + (j % sides));
    for (let i = 0; i <= rows; i++) {
      const pole = i === 0 || i === rows,
        t = i / rows,
        arch = pole ? 0 : Math.sin(t * Math.PI) ** 0.64;
      for (let j = 0; j < (pole ? 1 : sides); j++) {
        const a = (j * Math.PI * 2) / sides;
        const [x, y, z, back, thin = 0, horn = 0, wet = 0, sky = 1] = shape(
          t,
          arch,
          pole ? 0 : Math.cos(a),
          Math.sin(a),
        );
        points.push(new Vector3(x, y, z));
        tone.push(sky, back, (1 - sky) * 0.4, 1);
        part.push(horn, wet, thin, 0);
        if (s) {
          const arm = smooth(0.08, 0.25, Math.abs(x)),
            hand = smooth(0.8, 1.1, Math.abs(x));
          bone.push(0, s > 0 ? 1 : 3, s > 0 ? 2 : 4, 0);
          weight.push(1 - arm, arm - hand, hand, 0);
        } else {
          const tail = smooth(0.34, 0.54, -z);
          bone.push(0, 5, 0, 0);
          weight.push(1 - tail, tail, 0, 0);
        }
      }
    }
    const along = new Vector3();
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < sides; j++) {
        const a = at(i, j),
          b = at(i, j + 1);
        if (i < rows) {
          const c = at(i + 1, j),
            d = at(i + 1, j + 1);
          if (a !== b) index.push(a, c, b);
          if (c !== d) index.push(b, c, d);
        }
        if (!j || (i && i < rows)) {
          along.subVectors(points[at(Math.min(i + 1, rows), j)], points[at(Math.max(i - 1, 0), j)]).normalize();
          grain.push(along.x, along.y, along.z);
        }
      }
  }

  loft(30, 24, 0, (t, g, c, h) => {
    const neck = smooth(0.69, 0.93, t);
    return [h * g * (0.174 - 0.067 * neck), 0.055 * neck + g * (0.128 * c - 0.014), -0.53 + t * 1.01, 0.49 + 0.44 * c];
  });
  loft(20, 20, 0, (t, g, c, h) => [
    0.091 * g * h,
    0.071 + 0.011 * g - 0.041 * t * t + 0.095 * g * c,
    0.315 + 0.28 * t,
    0.5 + 0.41 * c,
  ]);
  for (const upper of [true, false])
    loft(14, 14, 0, (t, g, c, h) => {
      const taper = g * (1 - 0.78 * t),
        height = (upper ? 0.074 : 0.048) * (upper === c > 0 ? 1 : 0.25);
      return [
        (upper ? 0.082 : 0.071) * h * taper,
        (upper ? 0.049 - 0.075 * t ** 3 : 0.027 - 0.044 * t * t) + height * c * taper,
        0.506 + (upper ? 0.202 : 0.17) * t,
        0.55,
        0,
        1,
        0.08,
      ];
    });
  for (const s of [1, -1]) {
    eyes.push({ x: s * 0.077, y: 0.092, z: 0.499, radius: 0.022 });
    loft(10, 10, 0, (t, g, c, h) => [
      s * (0.054 + 0.028 * g) + 0.013 * g * h,
      0.093 + 0.025 * g + 0.011 * g * c,
      0.425 + 0.12 * t,
      0.71,
      0.21,
      0,
      0.38,
      0.8,
    ]);
    loft(16, 10, 0, (t, g, c, h) => [
      s * (0.016 + 0.05 * t) - 0.018 * g * h,
      0.12 + crest * t + g * (0.048 * c + 0.029),
      0.468 - 0.34 * t,
      0.67,
      0.86 * g,
    ]);

    loft(40, 26, s, (t, g, c, h) => {
      const q = s * h,
        edge = smooth(0.53, 1, q),
        rib = Math.cos(10 * Math.PI * t) ** 6;
      const width = (0.411 - 0.162 * t) * smooth(0, 0.083, t) ** 0.5 * (1 - smooth(0.78, 1, t)) ** 0.5;
      const z = -0.052 + 0.092 * g - sweep * t * t - width * (q - 0.041 * edge * (1 - rib));
      const y = 0.058 * g - 0.042 * t + width * (0.105 * c * c + 0.21 * (1 - 0.56 * t) * (1 - 0.63 * q) * c);
      const wrist = smooth(0.43, 0.52, t + q * 0.058) * (1 - smooth(0.6, 0.72, t + q * 0.058));
      return [
        s * (0.018 + 1.54 * t),
        y,
        z,
        lining(c, wrist),
        0.11 + edge * (0.54 - 0.24 * rib),
        0,
        0,
        0.7 + 0.3 * smooth(0.06, 0.2, t),
      ];
    });
    for (let i = 0; i < 7; i++) {
      const x0 = 0.19 + i * 0.127,
        u = (x0 - 0.018) / 1.54;
      const arch = Math.sin(u * Math.PI) ** 0.64,
        chord = 0.411 - 0.162 * u;
      const z0 = -0.052 + 0.092 * arch - sweep * u * u - 0.41 * chord;
      const y0 = 0.058 * arch - 0.042 * u + 0.087 * chord;
      const length = 0.358 + 0.062 * Math.sin(i * 0.51) + 0.057 * u;
      loft(10, 8, s, (t, g, c, h) => {
        const width = 0.102 * g * (1 + 0.27 * t),
          x = x0 + (0.09 + 0.16 * u) * t;
        return [
          s * x - h * width,
          y0 - 0.071 * t + 0.036 * t * t + 0.018 * g * c + s * 0.011 * g * h,
          z0 - length * t - s * 0.045 * h * g,
          lining(c, smooth(0.59, 0.73, t) * (1 - smooth(0.76, 0.94, t))),
          0.09 + 0.32 * smooth(0.69, 1, t),
        ];
      });
    }

    for (let i = 0; i < 5; i++) {
      const f = i / 4,
        root = 1.16 - 0.19 * f,
        u = (root - 0.018) / 1.54,
        q = lerp(-0.62, 0.68, f);
      const arch = Math.sin(Math.PI * u) ** 0.64,
        chord = 0.411 - 0.162 * u;
      const z0 = -0.052 + 0.092 * arch - sweep * u * u - q * chord;
      const y0 = 0.058 * arch - 0.042 * u + chord * 0.105 * (1 - q * q);
      loft(14, 10, s, (t, g, c, h) => {
        const x = lerp(root, span - 0.49 * f * f, t);
        const z = lerp(z0, -0.19 - 0.58 * f - (sweep - 0.28), t ** 1.36);
        return [
          s * x,
          y0 + (0.105 - 0.061 * f) * t * t + 0.018 * g * c,
          z - s * 0.096 * g * h,
          lining(c, smooth(0.43, 0.59, t) * (1 - smooth(0.65, 0.8, t))),
          0.19 + 0.54 * smooth(0.58, 0.9, t),
          0.24 * t,
        ];
      });
    }
    loft(22, 14, 0, (t, g, c, h) => {
      const paddle = smooth(0.62, 0.88, t),
        wide = 0.101 * (1 - smooth(0.15, 0.57, t)) + 0.017 + 0.091 * paddle;
      return [
        s * (0.021 + 0.263 * t ** 1.37) - wide * g * h,
        0.016 - 0.093 * t + 0.071 * g + 0.024 * g * c,
        -0.34 - stream * t,
        0.5 + 0.35 * c,
        0.12 + 0.68 * paddle,
      ];
    });
  }
  const normals = points.map(() => new Vector3()),
    ab = new Vector3(),
    ac = new Vector3();
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    ab.subVectors(points[b], points[a]).cross(ac.subVectors(points[c], points[a]));
    normals[a].add(ab);
    normals[b].add(ab);
    normals[c].add(ab);
  }
  const position = new Float32Array(points.length * 3),
    normal = new Float32Array(position.length);
  points.forEach((p, i) => {
    p.toArray(position, i * 3);
    normals[i].normalize().toArray(normal, i * 3);
  });
  const body: Hull = {
    position,
    normal,
    grain: Float32Array.from(grain),
    tone: Float32Array.from(tone),
    part: Float32Array.from(part),
    bone: Uint8Array.from(bone),
    weight: Float32Array.from(weight),
    index: Uint32Array.from(index),
  };
  const e = eyes[0],
    l = plan.head.length;
  const face: FacePlan = {
    frame: [0.06, 0.32, 1, 0],
    orbits: [[e.x / l, (e.y - 0.06) / l, (e.z - 0.32) / l, e.radius / l]],
    nose: [0, 0, 1],
  };
  return { plan, body, eyes, face };
}
