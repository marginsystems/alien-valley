// Eight emblems of the expedition's teams, drawn once in code: a dark round cloth, a border in the trim colour, a sign.
// Red holds the light parts, green the parts in the trim colour, blue where the emblem is.
import * as T from 'three'
export const PATCHES = 8
const S = 192
const signs = [
  c => { c.beginPath(); c.moveTo(-62, 34); c.lineTo(-22, -22); c.lineTo(-2, 4); c.lineTo(20, -36); c.lineTo(62, 34); c.closePath(); c.fill(); return () => { c.beginPath(); c.arc(-34, -38, 12, 0, 7); c.fill() } }, // hills and a sun
  c => { c.beginPath(); c.ellipse(-4, -20, 34, 13, -.12, 0, 7); c.fill(); c.lineWidth = 6; c.lineCap = 'round'; for (const [x, k, e] of [[-26, -36, -32], [-10, -12, -4], [12, 20, 12], [24, 42, 40]]) { c.beginPath(); c.moveTo(x, -16); c.lineTo(k, 14); c.lineTo(e, 46); c.stroke() } return () => { c.beginPath(); c.arc(38, -34, 9, 0, 7); c.fill() } }, // somebody on long legs
  c => { for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(0, -58); c.lineTo(11, -11); c.lineTo(-11, -11); c.closePath(); c.fill(); c.restore() } return () => { c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 31, 0, 7); c.stroke() } }, // a compass
  c => { c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * 14, r = 5 + a * 3.4; c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) } c.stroke(); return () => { c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill() } }, // a shell
  c => { c.lineWidth = 9; c.lineCap = 'round'; for (const y of [-6, 18, 42]) { c.beginPath(); for (let x = -58; x <= 58; x += 4) c[x > -58 ? 'lineTo' : 'moveTo'](x, y + Math.sin(x / 13) * 8); c.stroke() } return () => { c.beginPath(); c.arc(0, -36, 15, 0, 7); c.fill() } }, // dunes
  c => { c.beginPath(); c.moveTo(0, -56); c.bezierCurveTo(52, -20, 30, 40, 0, 54); c.bezierCurveTo(-30, 40, -52, -20, 0, -56); c.fill(); return () => { c.lineWidth = 6; c.beginPath(); c.moveTo(0, -36); c.lineTo(0, 62); for (const y of [-8, 14]) { c.moveTo(0, y + 12); c.lineTo(20, y - 8); c.moveTo(0, y + 12); c.lineTo(-20, y - 8) } c.stroke() } }, // a leaf
  c => { for (const [x, y, r] of [[0, 14, 19], [-31, -9, 10], [-12, -31, 10], [14, -31, 10], [33, -9, 10]]) { c.beginPath(); c.ellipse(x, y, r, r * 1.15, 0, 0, 7); c.fill() } return () => { c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 60, 2.2, .95, false); c.stroke() } }, // a track in the dust
  c => { c.lineWidth = 7; c.beginPath(); c.ellipse(0, 0, 56, 21, .5, 0, 7); c.stroke(); c.beginPath(); c.ellipse(0, 0, 56, 21, -.5, 0, 7); c.stroke(); return () => { c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fill() } } // two moons on their way
]
let made = null
export function patches() {
  if (made) return made
  const e = document.createElement('canvas'); e.width = S * 4; e.height = S * 2; const c = e.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, e.width, e.height); c.globalCompositeOperation = 'lighter'
  signs.forEach((draw, i) => { c.save(); c.translate(S * (i % 4 + .5), S * ((i >> 2) + .5)); c.scale(S / 192, S / 192); c.lineJoin = 'round'; c.fillStyle = '#00f'; c.beginPath(); c.arc(0, 0, 90, 0, 7); c.fill(); c.strokeStyle = '#0f0'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 82, 0, 7); c.stroke(); c.fillStyle = c.strokeStyle = '#f00'; const more = draw(c); c.fillStyle = c.strokeStyle = '#0f0'; more(); c.restore() })
  made = new T.CanvasTexture(e); made.generateMipmaps = true; made.minFilter = T.LinearMipmapLinearFilter; made.anisotropy = 8; made.colorSpace = T.NoColorSpace; return made
}
