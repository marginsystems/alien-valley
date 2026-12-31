import {makeWorm} from './worm-form.js'
import {spray} from './sand-spray.js'

self.onmessage = ({data: seed}) => {
  const grown = makeWorm(seed), drops = spray(seed)
  const buffers = Object.values(grown.body).map(a => a.buffer)
  self.postMessage({...grown, drops}, [...buffers, grown.laid.data.buffer, ...Object.values(drops).map(a => a.buffer)])
}
