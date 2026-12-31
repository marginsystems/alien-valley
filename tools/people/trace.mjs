// Where a path goes wrong, frame by frame:  node tools/people/trace.mjs engine path from to [heading]
import {PATHS, engines, play, record} from '../../test/people/track.js'
import {valley} from '../../test/pod/ground.js'
import {J} from '../../src/people/body.js'
const [who, path, from, to, heading = 1] = process.argv.slice(2), g = valley(), s = g.starts[0], e = (await engines()).find(e => e.name === who); let t = 0
play(e, g, record(g, PATHS[path], {x: s.x, z: s.z, heading: +heading}), (f, b, P, m, S) => {
  t += f.dt; if (t < +from || t > +to) return
  const say = S.map((l, i) => { const gaps = l.map(p => p.y - g.height(p.x, p.z)), k = gaps.indexOf(Math.min(...gaps)), hip = P[J[i ? 'thigh_r' : 'thigh_l']], foot = P[J[i ? 'foot_r' : 'foot_l']]; return `${m.stride.contacts?.[i] ? 'on ' : 'up '} low ${(gaps[k] * 100).toFixed(1).padStart(5)} high ${(Math.max(...gaps) * 100).toFixed(1).padStart(5)} at ${l[k].x.toFixed(2)} ${l[k].y.toFixed(2)} ${l[k].z.toFixed(2)} leg ${hip.distanceTo(foot).toFixed(3)}` })
  console.log(t.toFixed(2), 'floor', g.height(f.x, f.z).toFixed(2), 'hips', b.p.y.toFixed(2), '|', say.join(' | '))
})
