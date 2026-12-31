import {raise} from './raise.js'
self.onmessage = ({data}) => {
  const {plan, body, laid} = raise(data), own = ['position', 'normal', 'tone', 'part', 'grain', 'bone', 'weight', 'index'].map(k => body[k].buffer).concat(body.light.map(a => a.buffer))
  if (laid) { for (const b of laid.buffers) if (!own.includes(b)) own.push(b); delete laid.buffers }
  self.postMessage({id: data.id, plan, body, laid}, own)
}
