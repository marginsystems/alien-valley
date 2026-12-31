// How long the layout of one body takes, and how much memory its tables use. `--cpu-prof` tells where.
import {standIn} from './body.js'
import {fitBody} from '../../src/skin/fit.js'
const {geometry: g} = standIn(), a = Object.fromEntries(['position', 'normal', 'tone', 'part', 'grain'].map(k => [k, g.attributes[k].array])); a.index = g.index.array
for (const [grain, seed] of [[.013, 1], [.013, 1], [.013, 1], [.026, 2], [.006, 5]]) {
  const t = performance.now(), l = fitBody(a, {kind: 'scales', grain, seed}).scales
  console.log(`grain ${grain}: ${Math.round(performance.now() - t)} ms, ${l.style.name}, ${l.many} scales (${l.small} fillers), ${l.cells} cells, ${l.lost} left out, ${((l.lists.byteLength + l.spots.byteLength + l.shift.byteLength) / 1e6).toFixed(1)} MB`)
}
