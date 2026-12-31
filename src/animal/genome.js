// A seed becomes a body plan: how many legs, how they fold, how long, how heavy, what grows on it.
// Every number here has a reason in a real animal. Free random numbers grow toys.
import {seeded, clamp, lerp} from './random.js'

export const G = 9.81

// A valley deals out families without replacement. The seed chooses the animal's
// local variation within its family, so near neighbours never differ by a tint alone.
// Flank, back, belly, markings, horn and the display colour of throat and crest (sRGB).
const COATS = [
  [ // fox and copper
    ['#a75220', '#6f2d15', '#d8b184', '#321c15', '#35251d', '#247577'],
    ['#a94516', '#742b12', '#cc9d65', '#43230f', '#463122', '#e9b64c']
  ],
  [ // turquoise
    ['#177779', '#123e46', '#9bbea8', '#102c2b', '#253533', '#c76421'],
    ['#237775', '#17414a', '#b8c9aa', '#102e32', '#272f29', '#c99038']
  ],
  [ // yellow ochre
    ['#bb8b20', '#815016', '#d5bb78', '#301c0f', '#38261d', '#aa351a'],
    ['#ac8118', '#724516', '#ccb478', '#261810', '#2b2118', '#31655c']
  ],
  [ // leaf and olive
    ['#4b7328', '#253d1c', '#acb96c', '#1d2e12', '#373423', '#b85824'],
    ['#3d6a2b', '#1d3921', '#a5b77e', '#11281d', '#25251a', '#d69927']
  ],
  [ // carmine
    ['#822323', '#4f1819', '#bf8262', '#301b15', '#312822', '#d29438'],
    ['#79221b', '#471415', '#bf927a', '#251410', '#36231b', '#408185']
  ],
  [ // kingfisher
    ['#244f82', '#122b43', '#98adbb', '#121f2e', '#1d2224', '#cf6a23'],
    ['#254775', '#14253a', '#a0b5be', '#101a2b', '#2b2b29', '#d39536']
  ],
  [ // ivory and bone
    ['#c5bca2', '#82745e', '#dfd2b7', '#512614', '#4a3323', '#974124'],
    ['#bcb7a4', '#726851', '#d6c9ad', '#29231c', '#332d23', '#297071']
  ],
  [ // soot with the warning colours of a salamander
    ['#242522', '#111513', '#836035', '#c2851c', '#191914', '#d68516']
  ]
]
// Keep the broad pattern for consumers of plan.skin. The motif describes its edge and fill.
const MOTIFS = {
  strider: ['rings', 'bands', 'eyespots'], runner: ['rosettes', 'stripes', 'bands'],
  grazer: ['rings', 'bands', 'stripes'], crawler: ['network', 'rings', 'eyespots'],
  hexer: ['patches', 'network', 'eyespots'], skink: ['rings', 'network', 'rosettes'],
  strand: ['rosettes', 'bands', 'network'], crab: ['bands', 'eyespots', 'rings'],
  giant: ['network', 'stripes', 'saddle']
}
const PATTERN = {rings: 'stripes', bands: 'stripes', eyespots: 'spots', rosettes: 'spots', network: 'patches'}
const EYES = ['#b8862f', '#7d5a22', '#a9a24a', '#5c3a1c', '#8a9a86', '#c0602a']
const A = ['Ka', 'Mo', 'Tor', 'Vel', 'Un', 'Sha', 'Bro', 'Ith', 'Gal', 'Os', 'Ren', 'Dra', 'Hul', 'Ya', 'Cer', 'Zum', 'Ab', 'Lor', 'Pel', 'Nok']
const B = ['ra', 'lo', 'gu', 'mi', 'the', 'dor', 'va', 'ku', 'sha', 'ne', 'bo', 'ri', 'zan', 'mu', 'la']
const C = ['k', 'th', 'n', 'x', 'don', 'rus', 'mar', 'l', 'kan', 'phis', 'r', 'ta', 'gon', 'bek']

// kind of body -> the ranges its numbers may take
const FORMS = {
  strider: {pairs: 1, stance: 'upright'}, // runs on two legs, tail or neck as the counterweight
  runner: {pairs: 2, stance: 'upright'},  // light, long legs, gallops
  grazer: {pairs: 2, stance: 'upright'},  // deep chest, trots
  crawler: {pairs: 2, stance: 'sprawl'},  // legs out to the side, back bends with each step
  hexer: {pairs: 3, stance: 'upright'},   // six legs under the body
  skink: {pairs: 3, stance: 'sprawl'},
  strand: {pairs: 4, stance: 'upright'},  // eight legs under a long back
  crab: {pairs: 4, stance: 'arch'},       // eight arched legs, knees above the back
  giant: {pairs: 2, stance: 'column'}
}
export const formNames = Object.keys(FORMS), coats = COATS.length

export function grow(seed, wish = {}) {
  const r = seeded(seed)
  const roll = r.next()
  const form = wish.form ?? (roll < .16 ? 'strider' : roll < .33 ? 'runner' : roll < .50 ? 'grazer' : roll < .60 ? 'crawler' : roll < .76 ? 'hexer' : roll < .82 ? 'skink' : roll < .91 ? 'strand' : 'crab')
  const {stance} = FORMS[form]
  let {pairs} = FORMS[form]
  const giant = form === 'giant'
  if (giant && r.chance(.45)) pairs = 3
  const upright = stance === 'upright', column = stance === 'column', side = stance === 'sprawl', arch = stance === 'arch'

  // Hip height. Small ones are common, big ones are rare.
  const grownUp = giant ? r.range(5.6, 6.8)
    : side ? .22 * Math.pow(3.4, r.next())
      : arch ? .32 * Math.pow(3.6, r.next())
        : form === 'strider' ? .7 * Math.pow(3, r.next()) : .55 * Math.pow(3.4, r.next())
  // `young` below 1 grows the calf of the same animal: all dice fall the same way, only its size differs.
  const H = (wish.height ?? grownUp) * (wish.young ?? 1)
  const big = clamp((Math.log(H) - Math.log(.3)) / (Math.log(6.5) - Math.log(.3)), 0, 1)
  const stout = column ? 1 : clamp(r.bell(.1, 1) + big * .3 - (form === 'runner' ? .35 : 0), 0, 1)

  // Legs. `bone` is thigh, shin, foot bone. Heavy animals keep them straight, runners stand on long foot bones.
  const spread = column ? .935 : upright ? lerp(form === 'strider' ? 1.2 : 1.15, 1.09, stout) : side ? 1.98 : 2.42
  const reach = H * spread
  const share = column ? [.48, .41, .11] : upright ? (form === 'strider' ? [.31, .38, .31] : [lerp(.34, .4, stout), .36, lerp(.3, .24, stout)]) : side ? [.42, .4, .18] : [.36, .38, .26]
  const footLength = H * (column ? .13 : upright ? lerp(.1, .14, stout) : side ? .3 : .06)
  const thick = H * (column ? .1 : upright ? lerp(.05, .085, stout) : side ? .125 : .092)
  const toes = column ? r.int(3, 5) : arch ? 1 : form === 'strider' ? r.int(2, 3) : r.pick([1, 2, 2, 3, 3, 4])
  const hoof = toes === 1 && !arch

  // The trunk. Girdles are the places where a pair of legs joins the spine, from the back to the front.
  const gap = H * (pairs === 1 ? 0 : column ? r.range(1.05, 1.25) * (pairs === 3 ? .85 : 1) : upright ? (pairs === 2 ? lerp(r.range(1.02, 1.2), r.range(.95, 1.15), stout) : pairs === 3 ? r.range(.82, .95) : r.range(.72, .82))
    : side ? (pairs === 2 ? r.range(2.2, 2.8) : r.range(1.5, 1.8)) : r.range(.42, .52))
  const depth = H * (column ? r.range(.5, .58) : upright ? lerp(.4, .58, clamp(stout + r.range(-.15, .2), 0, 1)) : side ? r.range(.72, .92) : r.range(.46, .62)) * (form === 'strider' ? .95 : 1)
  const width = depth * (side ? r.range(1.0, 1.35) : arch ? r.range(1.1, 1.5) : r.range(.66, .82))
  const hipOut = width * (column ? .37 : upright ? .37 : side ? .5 : .55)
  const footOut = column ? hipOut * 1.0 : upright ? hipOut * (form === 'strider' ? .85 : 1.0) : side ? hipOut + H * r.range(.72, .88) : hipOut + H * r.range(1.05, 1.32)
  const girdles = []
  for (let i = 0; i < pairs; i++) {
    const at = pairs === 1 ? 0 : i / (pairs - 1), front = i === pairs - 1 && pairs > 1
    const kind = !upright && !column ? stance : front ? 'fore' : 'hind'
    const middle = pairs > 2 && i > 0 && !front
    const mul = arch ? [1.12, .94, .94, 1.08][i] : 1
    girdles.push({
      z: (at - .5) * gap * (pairs - 1), kind, knee: kind === 'fore' ? -1 : 1,
      hipOut: hipOut * (front && upright ? .9 : 1), hipDrop: depth * (column ? .22 : upright ? .2 : .05),
      footOut: footOut * (upright && pairs === 3 && middle ? 1.38 : upright && pairs === 4 ? [1, 1.36, 1, 1.36][i] : middle ? 1.12 : 1) * mul, // neighbours walk in different lanes
      // Arched and sprawling legs fan out so that neighbours have room.
      footZ: arch ? (at - .5) * 1.7 * H : side ? (front ? .22 : -.1) * H : column ? -.03 * H : kind === 'fore' ? -.085 * H : pairs > 1 ? -.1 * H : 0,
      bone: share.map(s => s * reach * mul * (kind === 'fore' && upright ? .945 : 1)), // front legs carry straighter
      lean: column ? .06 : upright ? (kind === 'fore' ? .1 : lerp(.42, .26, stout)) : side ? .5 : -.5,
      toe: footLength * (kind === 'fore' && upright ? .9 : 1),
      thigh: thick * (middle && upright ? .86 : kind === 'hind' ? 1.12 : 1), shank: thick * (arch ? .72 : column ? .8 : .74), bony: thick * (hoof ? .5 : column ? .74 : arch ? .5 : .56),
      sole: H * (column ? .075 : upright ? lerp(.026, .048, stout) : side ? .06 : .022), toes, hoof
    })
  }

  // Head, neck and tail balance each other.
  const reachHead = H + depth * .3
  const headLength = H * (column ? r.range(.26, .34) : side ? r.range(.75, 1.05) : arch ? r.range(.3, .5) : lerp(r.range(.36, .48), r.range(.4, .54), stout)) * lerp(1.06, .86, big)
  const longNeck = !side && !arch && r.chance(giant ? .7 : .4)
  const neckLength = H * (side ? r.range(.35, .7) : arch ? .12 : longNeck ? r.range(.72, giant ? 1.35 : 1.15) : r.range(.34, .55))
  const neckRise = side || arch ? r.range(.05, .3) : longNeck ? r.range(.75, 1.15) : r.range(.2, .75) // radians above level
  const heavyTail = form === 'strider' ? r.chance(.65) : side || r.chance(giant ? .6 : .45)
  const tailLength = H * (arch ? 0 : side ? r.range(2.2, 3.6) : heavyTail ? r.range(1.1, 1.7) : r.range(.35, .8))
  const tailThick = depth * (heavyTail ? r.range(.3, .42) : .13)

  // One draw, as before. The fractional part varies the coat independently of the family.
  const own = r.next() * coats, family = COATS[(wish.coat ?? Math.floor(own)) % coats]
  const coat = family[Math.floor((own % 1) * family.length)]
  const kind = column ? 'hide' : side ? r.pick(['scales', 'scales', 'smooth']) : arch ? r.pick(['scales', 'hide']) : r.pick(['hide', 'hide', 'scales', 'smooth'])
  const skin = {
    kind, base: coat[0], back: coat[1], belly: coat[2], mark: coat[3], horn: coat[4], display: coat[5], eye: r.pick(EYES),
    motif: r.pick(MOTIFS[form]), patternScale: depth * r.range(.46, .84), contrast: r.range(.78, .98),
    grain: (kind === 'hide' ? .02 : .011) * Math.pow(H, .7), dust: r.range(.12, .42), seed: r.int(1, 1e6)
  }

  skin.pattern = PATTERN[skin.motif] ?? skin.motif
  // A herd shares its pupils even when the game varies the seed of an individual's markings.
  skin.eyeSeed = skin.seed
  // Match the covering to the worker layout. Fur lies along the grain of loose hide,
  // feathers overlap like scales. Plates can either grow in rows or cover a rigid back.
  skin.surface = kind
  if (kind !== 'smooth' && (arch || form === 'strand')) {
    skin.surface = 'shell'
    if (kind === 'scales') skin.grain = .04 * Math.pow(H, .7)
  } else if (kind === 'scales' && upright) {
    skin.surface = 'feathers'
    skin.grain = .034 * Math.pow(H, .7)
  } else if (kind === 'hide' && (form === 'strider' || form === 'runner' || form === 'grazer')) {
    skin.surface = 'fur'
  }

  // Five kinds of skull. `profile` lifts the bridge of the nose, `gape` is where the mouth ends.
  const face = r.pick(side ? ['wedge', 'wedge', 'broad'] : arch ? ['wedge', 'broad', 'bill'] : column ? ['ram', 'broad', 'long'] : form === 'strider' ? ['bill', 'wedge', 'long', 'ram'] : ['long', 'ram', 'ram', 'broad', 'wedge', 'bill'])
  const F = {
    long: {skull: [.36, .44], broad: [.34, .42], snout: [.17, .22], wide: [.9, 1.1], profile: [0, .03], gape: [.52, .62], eyeAt: [.36, .42]},
    ram: {skull: [.44, .54], broad: [.36, .44], snout: [.26, .34], wide: [.75, .95], profile: [.06, .13], gape: [.6, .72], eyeAt: [.3, .37]},
    broad: {skull: [.4, .5], broad: [.54, .7], snout: [.24, .3], wide: [1.5, 2.0], profile: [-.03, .02], gape: [.4, .5], eyeAt: [.34, .42]},
    wedge: {skull: [.38, .48], broad: [.48, .6], snout: [.13, .18], wide: [1.05, 1.4], profile: [-.04, 0], gape: [.34, .44], eyeAt: [.4, .48]},
    bill: {skull: [.4, .5], broad: [.36, .46], snout: [.12, .16], wide: [1.5, 2.3], profile: [-.05, -.01], gape: [.46, .56], eyeAt: [.28, .36]}
  }[face], pick = k => r.range(...F[k]), snout = pick('snout')
  const headShape = {
    face, length: headLength, skull: pick('skull'), broad: pick('broad'), snout, snoutWide: snout * pick('wide'), profile: pick('profile'), gape: pick('gape'),
    eyes: r.chance(.25) ? 2 : 1, // pairs
    eye: r.range(.05, .068) * lerp(1.22, .62, big) * (side || arch ? 1.1 : 1), eyeAt: pick('eyeAt'), brow: r.range(.4, 1),
    beak: face === 'bill' && r.chance(.7), tusks: (face === 'ram' || face === 'broad') && r.chance(.45) ? r.range(.18, .42) : 0,
    tilt: side || arch ? .05 : r.range(.2, .6) // nose below level
  }
  const horns = side || arch ? r.pick(['none', 'none', 'brow']) : r.pick(['none', 'brow', 'swept', 'swept', 'nose', 'crest', 'crest'])
  const ridge = r.pick(['none', 'none', 'spines', 'plates', 'sail', 'knobs'])
  const extras = {
    horns, hornLength: headLength * r.range(.35, 1.0), hornPairs: r.chance(.25) ? 2 : 1,
    ridge: giant && ridge === 'sail' ? 'knobs' : ridge, ridgeHeight: depth * (ridge === 'sail' ? r.range(.7, 1.1) : ridge === 'knobs' ? .1 : r.range(.2, .45)),
    ears: !side && !arch && kind !== 'scales' && r.chance(.6) ? r.range(.28, .5) : 0,
    dewlap: r.chance(.35) ? r.range(.2, .5) : 0,
    club: heavyTail && r.chance(.25)
  }
  // Brow horns and eyes share little room. `room`: from the foot of the horn to the middle of an eye, in radii of that eye.
  const room = e => { const x = headShape.broad * .42, y = headShape.skull * (upright || column ? .2 : .26) + e * .04 + (upright || column ? .172 : .344) * x, z = headShape.eyeAt - e * .15 + (side ? .02 : 0) + .323 * x; return Math.hypot(headShape.broad * .01, y - headShape.skull * .47, z - .37) / (headShape.eye * (e ? .72 : 1)) }
  if (extras.horns === 'brow' && headShape.eyes > 1 && room(1) < .9) headShape.eyes = 1
  if (extras.horns === 'brow' && room(0) < 1.6) extras.horns = 'none'  // nearer than this its root covers the rim of the eye
  // A flap of skin at the throat hangs from the neck, it does not hide it. Lizards may wear more, giants wear none.
  const neckThick = depth * (longNeck ? .3 : .4) * (arch ? .8 : 1)
  if (column) extras.dewlap = 0; else if (upright) extras.dewlap = Math.min(extras.dewlap, neckThick / depth * (longNeck ? .9 : .8))

  // Speeds follow from size: animals of any size move alike when v² / (g · leg) is alike.
  const leg = upright ? H : column ? H : side ? H * 1.5 : H * 1.55
  const agile = form === 'runner' || (form === 'grazer' && stout < .6)
  const topFroude = column ? .62 : form === 'strider' ? 4 : agile ? 5.2 : form === 'grazer' ? 2.6 : form === 'hexer' ? 2.6 : side ? 1.5 : form === 'strand' ? 1.7 : 1.5
  const speed = f => Math.sqrt(f * G * leg)
  // Endings nobody can say get a vowel: Ithx becomes Ithax, Nokk Nokak.
  const name = (r.pick(A) + (r.chance(.6) ? r.pick(B) : '') + r.pick(C)).replace(/(th|[kbsmn])(th|[knxlr])$/, (end, a, b) => /^(nk|nth|nn|sk)$/.test(end) ? end : a + 'a' + b)
  const trunk = depth * width * (gap * (pairs - 1) + depth * 1.6) * .75
  const mass = 1000 * (trunk + pairs * 2 * reach * thick * thick * 2.2 + headLength ** 3 * .1 + tailLength * tailThick ** 2 * 1.1)
  return {
    seed, form, stance, giant, name, height: H, big, stout, pairs, legs: pairs * 2, leg, girdles, gap,
    depth, width, reach, tilt: form === 'strider' ? (heavyTail ? r.range(.06, .16) : r.range(.18, .34)) : 0,
    front: H * (form === 'strider' ? r.range(.5, .62) : 0) + depth * (arch ? .75 : form === 'strider' ? .2 : .52),
    rear: depth * (arch ? 1.0 : .5) + (form === 'strider' ? H * .16 : 0),
    neck: {length: neckLength, rise: neckRise, thick: neckThick, n: longNeck ? 6 : 4},
    head: headShape, tail: {length: tailLength, thick: tailThick, heavy: heavyTail, n: tailLength > 0 ? (side || heavyTail ? 9 : 6) : 0, lift: side ? -.12 : heavyTail ? r.range(-.12, .1) : r.range(-1.1, -.4)},
    skin, extras, mass: Math.round(mass), agile, reachHead,
    walk: speed(column ? .07 : side ? .16 : arch ? .16 : .2), trot: speed(column ? .3 : side || arch ? .6 : .95), top: speed(topFroude)
  }
}
