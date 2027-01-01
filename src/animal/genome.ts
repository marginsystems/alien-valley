import { seeded, clamp, lerp } from './random.ts';
import type {
  Coat,
  Extras,
  Face,
  Form,
  Girdle,
  HeadPlan,
  Horns,
  Motif,
  Pattern,
  Plan,
  Ridge,
  SkinPlan,
  Stance,
  Wish,
} from './types.ts';

type Range = [number, number];
interface Shape {
  skull: Range;
  broad: Range;
  snout: Range;
  wide: Range;
  profile: Range;
  gape: Range;
  eyeAt: Range;
}

export const G = 9.81;

const COATS = [
  [
    ['#935f40', '#613827', '#d3b28d', '#2d1f19', '#312721', '#307475'],
    ['#935639', '#653826', '#c69f71', '#3b271a', '#403329', '#e4b75e'],
  ],
  [
    ['#457569', '#223d3c', '#9ebda9', '#1b2b25', '#2b3430', '#c3672d'],
    ['#497567', '#254040', '#b9c8ad', '#1b2d2b', '#2b2e29', '#c69143'],
  ],
  [
    ['#b29050', '#785431', '#d3bb7e', '#2c1e15', '#352721', '#a8371e'],
    ['#a48648', '#69492c', '#cab47e', '#231913', '#29221b', '#33655c'],
  ],
  [
    ['#646a3d', '#333823', '#adb77d', '#272a19', '#38332a', '#ae5f38'],
    ['#586239', '#2c3524', '#a7b589', '#1d251c', '#26241e', '#ce9c49'],
  ],
  [
    ['#71362e', '#45221e', '#b98569', '#2b1e19', '#2e2925', '#ce9646'],
    ['#693328', '#3e1d1a', '#bb947f', '#211613', '#31251f', '#478084'],
  ],
  [
    ['#344c6a', '#1d2b39', '#9cacb8', '#171f28', '#1f2223', '#c6703b'],
    ['#31445f', '#1b2531', '#a4b4bb', '#141a24', '#2b2b2a', '#cc984d'],
  ],
  [
    ['#c4bca5', '#817461', '#dfd2b7', '#4e2818', '#483425', '#974124'],
    ['#bbb7a6', '#716854', '#d6c9ad', '#29231d', '#322d24', '#297071'],
  ],
  [['#242522', '#111513', '#836035', '#c2851c', '#191914', '#d68516']],
];
const MOTIFS: Record<Form, Motif[]> = {
  strider: ['rings', 'bands', 'eyespots'],
  runner: ['rosettes', 'stripes', 'bands'],
  grazer: ['rings', 'bands', 'stripes'],
  crawler: ['network', 'rings', 'eyespots'],
  hexer: ['patches', 'network', 'eyespots'],
  skink: ['rings', 'network', 'rosettes'],
  strand: ['rosettes', 'bands', 'network'],
  crab: ['bands', 'eyespots', 'rings'],
  giant: ['network', 'stripes', 'saddle'],
};
const PATTERN: Partial<Record<Motif, Pattern>> = {
  rings: 'stripes',
  bands: 'stripes',
  eyespots: 'spots',
  rosettes: 'spots',
  network: 'patches',
};
const EYES = ['#b8862f', '#7d5a22', '#a9a24a', '#5c3a1c', '#8a9a86', '#c0602a'];
const A = [
  'Ka',
  'Mo',
  'Tor',
  'Vel',
  'Un',
  'Sha',
  'Bro',
  'Ith',
  'Gal',
  'Os',
  'Ren',
  'Dra',
  'Hul',
  'Ya',
  'Cer',
  'Zum',
  'Ab',
  'Lor',
  'Pel',
  'Nok',
];
const B = ['ra', 'lo', 'gu', 'mi', 'the', 'dor', 'va', 'ku', 'sha', 'ne', 'bo', 'ri', 'zan', 'mu', 'la'];
const C = ['k', 'th', 'n', 'x', 'don', 'rus', 'mar', 'l', 'kan', 'phis', 'r', 'ta', 'gon', 'bek'];

const FORMS: Record<Form, { pairs: number; stance: Stance }> = {
  strider: { pairs: 1, stance: 'upright' },
  runner: { pairs: 2, stance: 'upright' },
  grazer: { pairs: 2, stance: 'upright' },
  crawler: { pairs: 2, stance: 'sprawl' },
  hexer: { pairs: 3, stance: 'upright' },
  skink: { pairs: 3, stance: 'sprawl' },
  strand: { pairs: 4, stance: 'upright' },
  crab: { pairs: 4, stance: 'arch' },
  giant: { pairs: 2, stance: 'column' },
};
export const formNames = Object.keys(FORMS) as Form[],
  coats = COATS.length;

export function grow(seed: number, wish: Wish = {}): Plan {
  const r = seeded(seed);
  const roll = r.next();
  const form: Form =
    wish.form ??
    (roll < 0.16
      ? 'strider'
      : roll < 0.33
        ? 'runner'
        : roll < 0.5
          ? 'grazer'
          : roll < 0.6
            ? 'crawler'
            : roll < 0.76
              ? 'hexer'
              : roll < 0.82
                ? 'skink'
                : roll < 0.91
                  ? 'strand'
                  : 'crab');
  const { stance } = FORMS[form];
  let { pairs } = FORMS[form];
  const giant = form === 'giant';
  if (giant && r.chance(0.45)) pairs = 3;
  const upright = stance === 'upright',
    column = stance === 'column',
    side = stance === 'sprawl',
    arch = stance === 'arch';

  const grownUp = giant
    ? r.range(5.6, 6.8)
    : side
      ? 0.22 * Math.pow(3.4, r.next())
      : arch
        ? 0.32 * Math.pow(3.6, r.next())
        : form === 'strider'
          ? 0.7 * Math.pow(3, r.next())
          : 0.55 * Math.pow(3.4, r.next());
  const H = (wish.height ?? grownUp) * (wish.young ?? 1);
  const big = clamp((Math.log(H) - Math.log(0.3)) / (Math.log(6.5) - Math.log(0.3)), 0, 1);
  const stout = column ? 1 : clamp(r.bell(0.1, 1) + big * 0.3 - (form === 'runner' ? 0.35 : 0), 0, 1);

  const spread = column ? 0.935 : upright ? lerp(form === 'strider' ? 1.2 : 1.15, 1.09, stout) : side ? 1.98 : 2.42;
  const reach = H * spread;
  const share = column
    ? [0.48, 0.41, 0.11]
    : upright
      ? form === 'strider'
        ? [0.31, 0.38, 0.31]
        : [lerp(0.34, 0.4, stout), 0.36, lerp(0.3, 0.24, stout)]
      : side
        ? [0.42, 0.4, 0.18]
        : [0.36, 0.38, 0.26];
  const footLength = H * (column ? 0.13 : upright ? lerp(0.1, 0.14, stout) : side ? 0.3 : 0.06);
  const thick = H * (column ? 0.1 : upright ? lerp(0.05, 0.085, stout) : side ? 0.125 : 0.092);
  const toes = column ? r.int(3, 5) : arch ? 1 : form === 'strider' ? r.int(2, 3) : r.pick([1, 2, 2, 3, 3, 4]);
  const hoof = toes === 1 && !arch;

  const gap =
    H *
    (pairs === 1
      ? 0
      : column
        ? r.range(1.05, 1.25) * (pairs === 3 ? 0.85 : 1)
        : upright
          ? pairs === 2
            ? lerp(r.range(1.02, 1.2), r.range(0.95, 1.15), stout)
            : pairs === 3
              ? r.range(0.82, 0.95)
              : r.range(0.72, 0.82)
          : side
            ? pairs === 2
              ? r.range(2.2, 2.8)
              : r.range(1.5, 1.8)
            : r.range(0.42, 0.52));
  const depth =
    H *
    (column
      ? r.range(0.5, 0.58)
      : upright
        ? lerp(0.4, 0.58, clamp(stout + r.range(-0.15, 0.2), 0, 1))
        : side
          ? r.range(0.72, 0.92)
          : r.range(0.46, 0.62)) *
    (form === 'strider' ? 0.95 : 1);
  const width = depth * (side ? r.range(1.0, 1.35) : arch ? r.range(1.1, 1.5) : r.range(0.66, 0.82));
  const hipOut = width * (column ? 0.37 : upright ? 0.37 : side ? 0.5 : 0.55);
  const footOut = column
    ? hipOut * 1.0
    : upright
      ? hipOut * (form === 'strider' ? 0.85 : 1.0)
      : side
        ? hipOut + H * r.range(0.72, 0.88)
        : hipOut + H * r.range(1.05, 1.32);
  const girdles: Girdle[] = [];
  for (let i = 0; i < pairs; i++) {
    const at = pairs === 1 ? 0 : i / (pairs - 1),
      front = i === pairs - 1 && pairs > 1;
    const kind: Girdle['kind'] = !upright && !column ? stance : front ? 'fore' : 'hind';
    const middle = pairs > 2 && i > 0 && !front;
    const mul = arch ? [1.12, 0.94, 0.94, 1.08][i] : 1;
    girdles.push({
      z: (at - 0.5) * gap * (pairs - 1),
      kind,
      knee: kind === 'fore' ? -1 : 1,
      hipOut: hipOut * (front && upright ? 0.9 : 1),
      hipDrop: depth * (column ? 0.22 : upright ? 0.2 : 0.05),
      footOut:
        footOut *
        (upright && pairs === 3 && middle ? 1.38 : upright && pairs === 4 ? [1, 1.36, 1, 1.36][i] : middle ? 1.12 : 1) *
        mul,
      footZ: arch
        ? (at - 0.5) * 1.7 * H
        : side
          ? (front ? 0.22 : -0.1) * H
          : column
            ? -0.03 * H
            : kind === 'fore'
              ? -0.085 * H
              : pairs > 1
                ? -0.1 * H
                : 0,
      bone: share.map((s) => s * reach * mul * (kind === 'fore' && upright ? 0.945 : 1)),
      lean: column ? 0.06 : upright ? (kind === 'fore' ? 0.1 : lerp(0.42, 0.26, stout)) : side ? 0.5 : -0.5,
      toe: footLength * (kind === 'fore' && upright ? 0.9 : 1),
      thigh: thick * (middle && upright ? 0.86 : kind === 'hind' ? 1.12 : 1),
      shank: thick * (arch ? 0.72 : column ? 0.8 : 0.74),
      bony: thick * (hoof ? 0.5 : column ? 0.74 : arch ? 0.5 : 0.56),
      sole: H * (column ? 0.075 : upright ? lerp(0.026, 0.048, stout) : side ? 0.06 : 0.022),
      toes,
      hoof,
    });
  }

  const reachHead = H + depth * 0.3;
  const headLength =
    H *
    (column
      ? r.range(0.26, 0.34)
      : side
        ? r.range(0.75, 1.05)
        : arch
          ? r.range(0.3, 0.5)
          : lerp(r.range(0.36, 0.48), r.range(0.4, 0.54), stout)) *
    lerp(1.06, 0.86, big);
  const longNeck = !side && !arch && r.chance(giant ? 0.7 : 0.4);
  const neckLength =
    H * (side ? r.range(0.35, 0.7) : arch ? 0.12 : longNeck ? r.range(0.72, giant ? 1.35 : 1.15) : r.range(0.34, 0.55));
  const neckRise = side || arch ? r.range(0.05, 0.3) : longNeck ? r.range(0.75, 1.15) : r.range(0.2, 0.75);
  const heavyTail = form === 'strider' ? r.chance(0.65) : side || r.chance(giant ? 0.6 : 0.45);
  const tailLength = H * (arch ? 0 : side ? r.range(2.2, 3.6) : heavyTail ? r.range(1.1, 1.7) : r.range(0.35, 0.8));
  const tailThick = depth * (heavyTail ? r.range(0.3, 0.42) : 0.13);

  const own = r.next() * coats,
    family = COATS[(wish.coat ?? Math.floor(own)) % coats];
  const coat = family[Math.floor((own % 1) * family.length)];
  const kind: Coat = column
    ? 'hide'
    : side
      ? r.pick<Coat>(['scales', 'scales', 'smooth'])
      : arch
        ? r.pick<Coat>(['scales', 'hide'])
        : r.pick<Coat>(['hide', 'hide', 'scales', 'smooth']);
  const skin = {
    kind,
    base: coat[0],
    back: coat[1],
    belly: coat[2],
    mark: coat[3],
    horn: coat[4],
    display: coat[5],
    eye: r.pick(EYES),
    motif: r.pick(MOTIFS[form]),
    patternScale: depth * r.range(0.46, 0.84),
    contrast: r.range(0.78, 0.98),
    grain: (kind === 'hide' ? 0.02 : 0.011) * Math.pow(H, 0.7),
    dust: r.range(0.12, 0.42),
    seed: r.int(1, 1e6),
  } as SkinPlan;

  skin.pattern = (PATTERN[skin.motif] ?? skin.motif) as Pattern;
  skin.eyeSeed = skin.seed;
  skin.surface = kind;
  if (kind !== 'smooth' && (arch || form === 'strand')) {
    skin.surface = 'shell';
    if (kind === 'scales') skin.grain = 0.04 * Math.pow(H, 0.7);
  } else if (kind === 'scales' && upright) {
    skin.surface = 'feathers';
    skin.grain = 0.034 * Math.pow(H, 0.7);
  } else if (kind === 'hide' && (form === 'strider' || form === 'runner' || form === 'grazer')) {
    skin.surface = 'fur';
  }

  const face = r.pick<Face>(
    side
      ? ['wedge', 'wedge', 'broad']
      : arch
        ? ['wedge', 'broad', 'bill']
        : column
          ? ['ram', 'broad', 'long']
          : form === 'strider'
            ? ['bill', 'wedge', 'long', 'ram']
            : ['long', 'ram', 'ram', 'broad', 'wedge', 'bill'],
  );
  const F: Shape = (
      {
        long: {
          skull: [0.36, 0.44],
          broad: [0.34, 0.42],
          snout: [0.17, 0.22],
          wide: [0.9, 1.1],
          profile: [0, 0.03],
          gape: [0.52, 0.62],
          eyeAt: [0.36, 0.42],
        },
        ram: {
          skull: [0.44, 0.54],
          broad: [0.36, 0.44],
          snout: [0.26, 0.34],
          wide: [0.75, 0.95],
          profile: [0.06, 0.13],
          gape: [0.6, 0.72],
          eyeAt: [0.3, 0.37],
        },
        broad: {
          skull: [0.4, 0.5],
          broad: [0.54, 0.7],
          snout: [0.24, 0.3],
          wide: [1.5, 2.0],
          profile: [-0.03, 0.02],
          gape: [0.4, 0.5],
          eyeAt: [0.34, 0.42],
        },
        wedge: {
          skull: [0.38, 0.48],
          broad: [0.48, 0.6],
          snout: [0.13, 0.18],
          wide: [1.05, 1.4],
          profile: [-0.04, 0],
          gape: [0.34, 0.44],
          eyeAt: [0.4, 0.48],
        },
        bill: {
          skull: [0.4, 0.5],
          broad: [0.36, 0.46],
          snout: [0.12, 0.16],
          wide: [1.5, 2.3],
          profile: [-0.05, -0.01],
          gape: [0.46, 0.56],
          eyeAt: [0.28, 0.36],
        },
      } satisfies Record<Face, Shape>
    )[face],
    pick = (k: keyof Shape) => r.range(...F[k]),
    snout = pick('snout');
  const headShape: HeadPlan = {
    face,
    length: headLength,
    skull: pick('skull'),
    broad: pick('broad'),
    snout,
    snoutWide: snout * pick('wide'),
    profile: pick('profile'),
    gape: pick('gape'),
    eyes: r.chance(0.25) ? 2 : 1,
    eye: r.range(0.05, 0.068) * lerp(1.22, 0.62, big) * (side || arch ? 1.1 : 1),
    eyeAt: pick('eyeAt'),
    brow: r.range(0.4, 1),
    beak: face === 'bill' && r.chance(0.7),
    tusks: (face === 'ram' || face === 'broad') && r.chance(0.45) ? r.range(0.18, 0.42) : 0,
    tilt: side || arch ? 0.05 : r.range(0.2, 0.6),
  };
  const horns =
    side || arch
      ? r.pick<Horns>(['none', 'none', 'brow'])
      : r.pick<Horns>(['none', 'brow', 'swept', 'swept', 'nose', 'crest', 'crest']);
  const ridge = r.pick<Ridge>(['none', 'none', 'spines', 'plates', 'sail', 'knobs']);
  const extras: Extras = {
    horns,
    hornLength: headLength * r.range(0.35, 1.0),
    hornPairs: r.chance(0.25) ? 2 : 1,
    ridge: giant && ridge === 'sail' ? 'knobs' : ridge,
    ridgeHeight: depth * (ridge === 'sail' ? r.range(0.7, 1.1) : ridge === 'knobs' ? 0.1 : r.range(0.2, 0.45)),
    ears: !side && !arch && kind !== 'scales' && r.chance(0.6) ? r.range(0.28, 0.5) : 0,
    dewlap: r.chance(0.35) ? r.range(0.2, 0.5) : 0,
    club: heavyTail && r.chance(0.25),
  };
  const room = (e: number) => {
    const x = headShape.broad * 0.42,
      y = headShape.skull * (upright || column ? 0.2 : 0.26) + e * 0.04 + (upright || column ? 0.172 : 0.344) * x,
      z = headShape.eyeAt - e * 0.15 + (side ? 0.02 : 0) + 0.323 * x;
    return Math.hypot(headShape.broad * 0.01, y - headShape.skull * 0.47, z - 0.37) / (headShape.eye * (e ? 0.72 : 1));
  };
  if (extras.horns === 'brow' && headShape.eyes > 1 && room(1) < 0.9) headShape.eyes = 1;
  if (extras.horns === 'brow' && room(0) < 1.6) extras.horns = 'none';
  const neckThick = depth * (longNeck ? 0.3 : 0.4) * (arch ? 0.8 : 1);
  if (column) extras.dewlap = 0;
  else if (upright) extras.dewlap = Math.min(extras.dewlap, (neckThick / depth) * (longNeck ? 0.9 : 0.8));

  const leg = upright ? H : column ? H : side ? H * 1.5 : H * 1.55;
  const agile = form === 'runner' || (form === 'grazer' && stout < 0.6);
  const topFroude = column
    ? 0.62
    : form === 'strider'
      ? 4
      : agile
        ? 5.2
        : form === 'grazer'
          ? 2.6
          : form === 'hexer'
            ? 2.6
            : side
              ? 1.5
              : form === 'strand'
                ? 1.7
                : 1.5;
  const speed = (f: number) => Math.sqrt(f * G * leg);
  const name = (r.pick(A) + (r.chance(0.6) ? r.pick(B) : '') + r.pick(C)).replace(
    /(th|[kbsmn])(th|[knxlr])$/,
    (end: string, a: string, b: string) => (/^(nk|nth|nn|sk)$/.test(end) ? end : a + 'a' + b),
  );
  const trunk = depth * width * (gap * (pairs - 1) + depth * 1.6) * 0.75;
  const mass =
    1000 *
    (trunk + pairs * 2 * reach * thick * thick * 2.2 + headLength ** 3 * 0.1 + tailLength * tailThick ** 2 * 1.1);
  return {
    seed,
    form,
    stance,
    giant,
    name,
    height: H,
    big,
    stout,
    pairs,
    legs: pairs * 2,
    leg,
    girdles,
    gap,
    depth,
    width,
    reach,
    tilt: form === 'strider' ? (heavyTail ? r.range(0.06, 0.16) : r.range(0.18, 0.34)) : 0,
    front: H * (form === 'strider' ? r.range(0.5, 0.62) : 0) + depth * (arch ? 0.75 : form === 'strider' ? 0.2 : 0.52),
    rear: depth * (arch ? 1.0 : 0.5) + (form === 'strider' ? H * 0.16 : 0),
    neck: { length: neckLength, rise: neckRise, thick: neckThick, n: longNeck ? 6 : 4 },
    head: headShape,
    tail: {
      length: tailLength,
      thick: tailThick,
      heavy: heavyTail,
      n: tailLength > 0 ? (side || heavyTail ? 9 : 6) : 0,
      lift: side ? -0.12 : heavyTail ? r.range(-0.12, 0.1) : r.range(-1.1, -0.4),
    },
    skin,
    extras,
    mass: Math.round(mass),
    agile,
    reachHead,
    walk: speed(column ? 0.07 : side ? 0.16 : arch ? 0.16 : 0.2),
    trot: speed(column ? 0.3 : side || arch ? 0.6 : 0.95),
    top: speed(topFroude),
  };
}
