import {grow} from './genome.js'
import {Walker} from './walker.js'
import {assemble} from './assemble.js'
import {layOut} from '../skin/fit.js'
const flat = {half: 1e4, height: () => 0}
self.onmessage = ({data: {id, seed, wish, plain}}) => {
  const plan = grow(seed, wish), body = assemble(plan, new Walker(plan, flat)), laid = plain ? null : layOut(plan, body)
  const own = ['position', 'normal', 'tone', 'part', 'grain', 'bone', 'weight', 'index'].map(k => body[k].buffer)
  if (laid) { for (const b of laid.buffers) if (!own.includes(b)) own.push(b); delete laid.buffers }
  self.postMessage({id, plan, body, laid}, own)
}
