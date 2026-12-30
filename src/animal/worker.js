import {grow} from './genome.js'
import {Walker} from './walker.js'
import {assemble} from './assemble.js'
const flat = {half: 1e4, height: () => 0}
self.onmessage = ({data: {id, seed, wish}}) => {
  const plan = grow(seed, wish), body = assemble(plan, new Walker(plan, flat))
  const own = ['position', 'normal', 'tone', 'part', 'grain', 'bone', 'weight', 'index'].map(k => body[k].buffer)
  self.postMessage({id, plan, body}, own)
}
