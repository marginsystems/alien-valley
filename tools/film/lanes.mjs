// Finds open lanes for the film: node tools/film/lanes.mjs heading side length width cameraDistance
import {readFileSync} from 'node:fs'
import {openGround} from '../../src/world/ground.js'
const [h, side, long, wide, far, want = 0] = process.argv.slice(2).map(Number), // `want`: how rough it should be, 0 for the smoothest
  b = readFileSync('public/world/top.bin')
const g = openGround({top: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), info: JSON.parse(readFileSync('public/world/top.json', 'utf8'))})
const fx = Math.sin(h), fz = Math.cos(h), cx = Math.sin(h + side), cz = Math.cos(h + side), out = []
for (let x = -52; x <= 52; x += 1.5) for (let z = -52; z <= 52; z += 1.5) {
  let stone = 0, rough = 0, hide = 0, n = 0, bad = false
  for (let s = -long * .35; s <= long * .65 && !bad; s += .5) for (let w = -wide / 2; w <= wide / 2; w += wide / 4) {
    const px = x + fx * s + fz * w, pz = z + fz * s - fx * w; if (Math.abs(px) > 58 || Math.abs(pz) > 58) { bad = true; break }
    stone = Math.max(stone, g.stone(px, pz)); rough += Math.abs(g.base(px + .4, pz) - g.base(px, pz)) + Math.abs(g.base(px, pz + .4) - g.base(px, pz)); n++
    if (w === 0) { const y0 = g.height(px, pz), cy = g.height(px + cx * far, pz + cz * far) + far * .14; for (let q = .15; q < 1; q += .1) hide = Math.max(hide, g.height(px + cx * far * q, pz + cz * far * q) - (y0 + .02 * far + (cy - y0) * q)) }
  }
  if (!bad) out.push({x, z, stone, rough: rough / n, hide, cost: want ? Math.max(0, stone - .35) * 4 + Math.abs(rough / n - want) * 6 + Math.max(0, hide) * 3 : stone * 1.5 + rough / n * 6 + Math.max(0, hide) * 3})
}
out.sort((a, b) => a.cost - b.cost); const kept = []; for (const o of out) { if (kept.every(k => Math.hypot(k.x - o.x, k.z - o.z) > 9)) kept.push(o); if (kept.length > 5) break }
for (const o of kept) console.log(Object.entries(o).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  '))
