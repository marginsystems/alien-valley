// Every kind walking past at 12 m and at 3 m, in two hours of the day: node tools/skin/walk.mjs out kinds hours valley w h
import {mkdirSync} from 'node:fs'
import {open, snap} from '../film/browser.mjs'
const [out = 'shots/walk', kinds = '', hours = '0,2', valley = 1, width = 1280, height = 720] = process.argv.slice(2); mkdirSync(out, {recursive: true})
const {page, errors, close} = await open(`?play&bare=pod,storm&quality=1&valley=${valley}`, {width: +width, height: +height})
const forms = kinds ? kinds.split(',') : await page.evaluate(() => game().valley.species.map(k => k.form))
await page.evaluate(async forms => { const g = game(); g.ready = true; g.begin(); await Promise.all(forms.map(f => g.body(g.valley.species.find(s => s.form === f)))); g.empty(); document.querySelectorAll('#hud, .hud').forEach(e => e.style.display = 'none') }, forms)
for (const hour of hours.split(',').map(Number)) {
  if (hour) await page.evaluate(async hour => { const {world, camera} = parts; await world.prepareDay(hour); world.day(hour); for (let i = 0; i < 400; i++) world.update(1 / 60, camera) }, hour)
  for (const f of forms) {
    const slip = await page.evaluate(f => {
      const g = game(), {world} = parts, k = g.valley.species.find(s => s.form === f); window.one?.dispose(); const a = window.one = g.born(k, {x: 14, z: 30, heading: 5.6}), w = a.walker; let low = 0
      for (let i = 0; i < 260; i++) { w.want.speed = a.plan.walk; w.want.turn = 0; w.want.low = 0; w.want.gaze = null; w.want.call = 0; a.update(1 / 60, world); if (i > 120) { let best = 9; for (const l of w.legs) best = Math.min(best, Math.abs(l.tip.y - world.ground.height(l.tip.x, l.tip.z))); low = Math.max(low, best) } }
      return (low * 1000).toFixed(0) + ' mm above the ground at worst, for the lowest toe'
    }, f); console.log(hour, f, slip)
    for (const far of [12, 3]) {
      await page.evaluate(far => {
        const {T, camera, renderer, scene, world} = parts, a = window.one, w = a.walker, first = w.spine[0].p, last = w.spine[w.spine.length - 1].p, fwd = last.clone().sub(first).setY(0).normalize(), left = new T.Vector3(fwd.z, 0, -fwd.x), c = a.focus.clone()
        const eye = c.clone().addScaledVector(left, far * .86 + a.plan.width / 2).addScaledVector(fwd, far * .5); eye.y = world.ground.height(eye.x, eye.z) + 1.68; if (far > 5) c.y -= a.plan.height * .15
        camera.position.copy(eye); camera.fov = far > 5 ? 34 : 60; camera.updateProjectionMatrix(); camera.lookAt(c); camera.updateMatrixWorld()
        a.detail(eye, 2 * Math.tan(camera.fov * Math.PI / 360) / renderer.domElement.height, 1); a.shade.visible = a.mesh.visible = true; for (const e of a.eyes) e.visible = true
        world.update(1 / 60, camera, a.focus, a.size * 1.4 + 2); renderer.render(scene, camera)
      }, far); await snap(page, `${out}/${hour}-${f}-${far}.jpg`, 90)
    }
  }
}
console.log('errors', errors.length, errors[0] ?? ''); await close(); process.exit(0)
