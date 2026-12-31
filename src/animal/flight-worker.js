// One body and one set of skin coordinates for the entire flock.
import {makeFlier} from './flight-form.js'
import {layOut} from '../skin/fit.js'

self.onmessage = ({data: seed}) => {
  const grown = makeFlier(seed)
  const laid = layOut(grown.plan, grown.body)
  const buffers = new Set(laid.buffers)
  for (const a of Object.values(grown.body)) if (ArrayBuffer.isView(a)) buffers.add(a.buffer)
  delete laid.buffers
  self.postMessage({...grown, laid}, [...buffers])
}
