// A seed becomes a body plan: how many legs, how they fold, how long, how heavy, what grows on it.
// Every number here has a reason in a real animal. Free random numbers grow toys.
import {seeded, clamp, lerp} from './random.js'

export const G = 9.81

const COATS = [
  // base, back, belly, mark, horn
  ['#8a7a66', '#5d5146', '#b7a68c', '#3c342c', '#3a332b'], // rhino grey-brown
  ['#93734f', '#6a4c33', '#cbb189', '#3b2a1e', '#2f2822'], // savanna ochre
  ['#6f7462', '#454b40', '#a9a98d', '#2a2e28', '#4a4437'], // lichen
  ['#7d5a48', '#523a31', '#b89a80', '#2b1f1b', '#57493a'], // rust clay
  ['#6b7278', '#40474e', '#a8aaa3', '#23282d', '#2c2b2a'], // slate
  ['#a08c6c', '#7b6546', '#d3c5a4', '#4a3826', '#6a5a44'], // dune
  ['#54594b', '#33382f', '#8f9079', '#a9864a', '#2b2a25'], // moss with ochre marks
  ['#7a6a5e', '#4b3f3a', '#b5a493', '#a5573a', '#3b322c'], // umber with rust marks
  ['#5f6d6a', '#37454a', '#b3b59d', '#c29a56', '#38362f']  // teal-grey with sand marks
]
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
export const formNames = Object.keys(FORMS)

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
  const H = wish.height ?? (giant ? r.range(5.6, 6.8)
    : side ? .22 * Math.pow(3.4, r.next())
      : arch ? .32 * Math.pow(3.6, r.next())
        : form === 'strider' ? .7 * Math.pow(3, r.next()) : .55 * Math.pow(3.4, r.next()))
  const big = clamp((Math.log(H) - Math.log(.3)) / (Math.log(6.5) - Math.log(.3)), 0, 1)
  const stout = column ? 1 : clamp(r.bell(-.15, .85) + big * .35 - (form === 'runner' ? .3 : 0), 0, 1)

  // Legs. `bone` is thigh, shin, foot bone. Heavy animals keep them straight, runners stand on long foot bones.
  const spread = column ? 1.05 : upright ? lerp(1.2, 1.12, stout) : side ? 2.35 : 3.1
  const reach = H * spread
  const share = column ? [.5, .4, .1] : upright ? (form === 'strider' ? [.31, .38, .31] : [lerp(.34, .4, stout), .36, lerp(.3, .24, stout)]) : side ? [.42, .4, .18] : [.36, .38, .26]
  const footLength = H * (column ? .13 : upright ? lerp(.13, .16, stout) : side ? .34 : .06)
  const thick = H * (column ? .125 : upright ? lerp(.05, .085, stout) : side ? .1 : .055)
  const toes = column ? r.int(3, 5) : arch ? 1 : form === 'strider' ? r.int(2, 3) : r.pick([1, 2, 2, 3, 3, 4])
  const hoof = toes === 1 && !arch

  // The trunk. Girdles are the places where a pair of legs joins the spine, from the back to the front.
  const gap = H * (pairs === 1 ? 0 : column ? r.range(1.0, 1.2) : upright ? (pairs === 2 ? lerp(r.range(1.02, 1.2), r.range(.95, 1.15), stout) : pairs === 3 ? r.range(.82, .95) : r.range(.72, .82))
    : side ? (pairs === 2 ? r.range(2.2, 2.8) : r.range(1.5, 1.8)) : r.range(.5, .62))
  const depth = H * (column ? r.range(.36, .44) : upright ? lerp(.2, .36, clamp(stout + r.range(-.15, .15), 0, 1)) : side ? r.range(.42, .58) : r.range(.3, .42)) * (form === 'strider' ? .95 : 1)
  const width = depth * (side ? r.range(1.0, 1.35) : arch ? r.range(1.1, 1.5) : r.range(.68, .86))
  const hipOut = width * (column ? .62 : upright ? .56 : .72)
  const footOut = column ? hipOut * 1.02 : upright ? hipOut * (form === 'strider' ? .8 : 1.02) : side ? hipOut + H * r.range(1.15, 1.4) : hipOut + H * r.range(1.55, 1.95)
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
      footZ: arch ? (at - .5) * 1.7 * H : side ? (front ? .3 : -.1) * H : kind === 'hind' && pairs > 1 ? -.03 * H : 0,
      bone: share.map(s => s * reach * mul * (kind === 'fore' && upright ? .945 : 1)), // front legs carry straighter
      lean: column ? .06 : upright ? (kind === 'fore' ? .1 : lerp(.42, .26, stout)) : side ? .5 : -.5,
      toe: footLength * (kind === 'fore' && upright ? .9 : 1),
      thigh: thick * (kind === 'hind' ? 1.12 : 1), shank: thick * .74, bony: thick * (hoof ? .5 : column ? .92 : .56),
      sole: H * (column ? .1 : upright ? lerp(.032, .055, stout) : side ? .06 : .022), toes, hoof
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

  const coat = r.pick(COATS)
  const kind = column ? 'hide' : side ? r.pick(['scales', 'scales', 'smooth']) : arch ? r.pick(['scales', 'hide']) : r.pick(['hide', 'hide', 'scales', 'smooth'])
  const skin = {
    kind, base: coat[0], back: coat[1], belly: coat[2], mark: coat[3], horn: coat[4], eye: r.pick(EYES),
    pattern: giant ? r.pick(['plain', 'patches']) : r.pick(['plain', 'patches', 'stripes', 'stripes', 'spots', 'saddle']),
    patternScale: depth * r.range(.3, .8), contrast: r.range(.25, .85),
    grain: (kind === 'hide' ? .02 : .011) * Math.pow(H, .7), dust: r.range(.25, .7), seed: r.int(1, 1e6)
  }

  const headShape = {
    length: headLength,
    skull: r.range(.36, .5) * (side ? 1.05 : 1), // height at the back of the head, share of its length
    broad: r.range(.36, .52) * (side || arch ? 1.25 : 1),
    snout: r.range(.17, .3), snoutWide: r.range(.17, .3) * (side ? 1.3 : 1),
    eyes: r.chance(.22) ? 2 : 1, // pairs
    eye: r.range(.062, .085) * lerp(1.25, .62, big), eyeAt: r.range(.36, .46),
    beak: r.chance(form === 'strider' ? .45 : .14),
    tilt: side || arch ? .05 : r.range(.15, .5) // nose below level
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

  // Speeds follow from size: animals of any size move alike when v² / (g · leg) is alike.
  const leg = upright ? H : column ? H : side ? H * 1.5 : H * 1.55
  const agile = form === 'runner' || (form === 'grazer' && stout < .6)
  const topFroude = column ? .62 : form === 'strider' ? 4 : agile ? 5.2 : form === 'grazer' ? 2.6 : form === 'hexer' ? 2.6 : side ? 1.5 : form === 'strand' ? 1.7 : 1.5
  const speed = f => Math.sqrt(f * G * leg)
  const name = r.pick(A) + (r.chance(.6) ? r.pick(B) : '') + r.pick(C)
  const trunk = depth * width * (gap * (pairs - 1) + depth * 1.6) * .75
  const mass = 1000 * (trunk + pairs * 2 * reach * thick * thick * 2.2 + headLength ** 3 * .1 + tailLength * tailThick ** 2 * 1.1)
  return {
    seed, form, stance, giant, name, height: H, big, stout, pairs, legs: pairs * 2, leg, girdles, gap,
    depth, width, reach, tilt: form === 'strider' ? (heavyTail ? r.range(.06, .16) : r.range(.18, .34)) : 0,
    front: H * (form === 'strider' ? r.range(.5, .62) : 0) + depth * (arch ? .75 : form === 'strider' ? .2 : .52),
    rear: depth * (arch ? 1.0 : .5) + (form === 'strider' ? H * .16 : 0),
    neck: {length: neckLength, rise: neckRise, thick: depth * (longNeck ? .3 : .4) * (arch ? .8 : 1), n: longNeck ? 6 : 4},
    head: headShape, tail: {length: tailLength, thick: tailThick, heavy: heavyTail, n: tailLength > 0 ? (side || heavyTail ? 9 : 6) : 0, lift: side ? -.12 : heavyTail ? r.range(-.12, .1) : r.range(-1.1, -.4)},
    skin, extras, mass: Math.round(mass), agile, reachHead,
    walk: speed(column ? .11 : side ? .16 : arch ? .16 : .2), trot: speed(column ? .3 : side || arch ? .6 : .95), top: speed(topFroude)
  }
}
