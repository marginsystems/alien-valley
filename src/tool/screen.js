// The scanner's small display: grey-green liquid crystal with dark segments, like a field meter.
import * as T from 'three'
const W = 384, H = 256, INK = '#1c211b', PALE = '#7f8a77', BACK = '#a9b39c', FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif'

export function createScreen({anisotropy = 4} = {}) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d'), texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace; texture.anisotropy = anisotropy
  let want = {mode: 'idle'}, shown = {share: 0, far: 0}, was = '', wait = 0, now = 0
  const text = (s, x, y, size, {weight = 600, color = INK, align = 'left', most = 0} = {}) => { do { g.font = `${weight} ${size}px ${FONT}` } while (most && g.measureText(s).width > most && --size > 11); g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y) }
  const metres = v => v === undefined || !isFinite(v) ? '--' : v < 10 ? v.toFixed(1) : v.toFixed(0)
  function bar(x, y, w, h, k, parts) { const one = w / parts; for (let i = 0; i < parts; i++) { g.fillStyle = i < k * parts ? INK : '#97a28b'; g.fillRect(x + i * one, y, one - 3, h) } }
  function draw() {
    const d = want, warn = d.mode === 'warn'; g.fillStyle = BACK; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic'
    const title = {idle: 'READY', search: 'SEARCHING', scan: 'SCANNING', done: 'STORED', warn: 'STORM'}[d.mode] ?? ''
    if (warn) { const on = Math.floor(now * 2) % 2 === 0; g.fillStyle = on ? INK : BACK; g.fillRect(0, 0, W, 44); text(title, 16, 32, 26, {weight: 700, color: on ? BACK : INK}) } else { text(title, 16, 32, 24, {weight: 700}); g.fillStyle = INK; g.fillRect(12, 43, W - 24, 3) }
    if (d.mode !== 'idle' && !warn) text(metres(shown.far) + ' m', W - 16, 32, 24, {weight: 700, align: 'right'})
    if (d.mode === 'idle') { text(d.note ?? 'Hold to scan', 16, 92, 26, {weight: 500, most: W - 32}); for (let i = 0; i < 9; i++) { g.fillStyle = PALE; g.fillRect(16 + i * 40, 190, 30, 4) } }
    else if (warn) { text(d.note ?? 'Back to the pod', 16, 104, 34, {weight: 700, most: W - 32}); if (d.far !== undefined) text(`Pod ${metres(shown.far)} m`, 16, 156, 30, {weight: 500}) }
    else {
      text(d.name ?? (d.mode === 'search' ? 'No animal' : 'Unknown kind'), 16, 88, 34, {weight: 700, most: W - 32})
      const known = d.mode === 'done' || shown.share > .45
      text(known && d.legs ? `${d.legs} legs` : '', 16, 126, 25, {weight: 500}); text(known && d.height ? `${(+d.height).toFixed(d.height < 1 ? 2 : 1)} m high` : '', W - 16, 126, 25, {weight: 500, align: 'right'})
      // A trace that calms down as the scan fills up.
      g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 88; i++) { const x = 16 + i * 4, k = i / 88, busy = d.mode === 'scan' ? 1 : d.mode === 'search' ? .35 : .12, y = 166 + busy * (13 * Math.sin(i * .37 + now * 7) * Math.sin(k * Math.PI) * Math.sin(i * .11 - now * 2) + 5 * Math.sin(i * 1.9 + now * 11) * (1 - shown.share)); i ? g.lineTo(x, y) : g.moveTo(x, y) } g.stroke()
      bar(16, 200, W - 32, 24, shown.share, 22)
      if (d.note) text(d.note, 16, 246, 17, {weight: 500, most: W - 32})
    }
    texture.needsUpdate = true
  }
  draw()
  return {
    texture, get mode() { return want.mode },
    show(d) { want = d },
    update(dt) {
      now += dt; wait -= dt; const k = 1 - Math.exp(-dt * 12), far = isFinite(want.far) ? want.far : shown.far
      shown.share += ((want.mode === 'done' ? 1 : want.share ?? 0) - shown.share) * k; shown.far += (far - shown.far) * k
      if (wait > 0) return
      const moving = want.mode === 'scan' || want.mode === 'search', key = `${want.mode}|${want.name}|${want.note}|${want.legs}|${want.height}|${Math.round(shown.share * 200)}|${metres(shown.far)}|${moving ? Math.floor(now * 15) : want.mode === 'warn' ? Math.floor(now * 2) : ''}`
      if (key !== was) { was = key; wait = .062; draw() }
    },
    dispose() { texture.dispose() }
  }
}
