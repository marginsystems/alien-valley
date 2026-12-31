// What a picture is made of: node tools/game/count.mjs, triangles by mesh and by pass.
import {open} from '../film/browser.mjs'
const {page, close} = await open('?play&quality=' + (process.argv[2] ?? 1), {width: 1280, height: 720})
console.log(await page.evaluate(() => { const g = game(); g.ready = true; g.begin(); const bot = new parts.Bot(g); for (let i = 0; i < 400; i++) g.advance(1 / 60, bot.update(1 / 60)); g.draw(1 / 60); const {renderer, scene} = parts, rows = []
  scene.traverseVisible(o => { if (!o.isMesh) return; const G = o.geometry, n = (G.index?.count ?? G.attributes.position.count) / 3 * (G.isInstancedBufferGeometry ? Math.min(G.instanceCount, 1e6) : o.isInstancedMesh ? o.count : 1); rows.push([Math.round(n), o.name || o.material.name || o.type, o.castShadow ? 'casts' : '']) }); rows.sort((a, b) => b[0] - a[0])
  const all = renderer.info.render.triangles; return 'all passes ' + all + '\n' + rows.slice(0, 40).map(r => r.join('  ')).join('\n') + '\nsum ' + rows.reduce((s, r) => s + r[0], 0) + '\ncasting ' + rows.filter(r => r[2]).reduce((s, r) => s + r[0], 0) }))
await close(); process.exit(0)
