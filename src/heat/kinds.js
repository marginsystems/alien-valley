// The two see-through kinds, in the shape of the entries of valley().species. None of the eight known kinds is built like them.
import {grow} from '../animal/genome.js'
import {Stalker} from './stalker.js'

// The seeds were chosen from pictures, see tools/heat, and checked to give smooth skin (plan.skin.kind): light goes through skin, not through scales.
const KINDS = [
  {form: 'skink', seed: 16, height: .52, many: 2, mood: 'Hardly there. Follows you, and stands still when you turn round.'},
  {form: 'strider', seed: 21, height: 2.1, many: 1, mood: 'A bend in the light, taller than you. Comes near when you stand still and look for its warmth.'}
]
export const wishOf = k => ({form: k.form, height: k.height})
export const VEILED = KINDS.map((k, i) => { const plan = grow(k.seed, wishOf(k)); return {wave: 0, young: 0, calm: 5, slow: 9, fast: 24, index: 8 + i, ...k, wish: wishOf(k), plan, name: plan.name, veiled: true, mind: Stalker} })
