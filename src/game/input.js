// Keyboard and mouse, or two thumbs. Turns them into what the player wants; knows nothing of the game.
import {clamp} from '../animal/random.js'
export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.held = new Set(); this.turnX = this.turnY = 0; this.hits = []; this.on = false; this.scan = false; this.touch = matchMedia('(pointer: coarse)').matches; this.stick = {x: 0, z: 0}; this.low = false; this.speed = 1; this.want = {x: 0, z: 0, run: false, crouch: false, jump: false}
    const typing = e => e.metaKey || e.ctrlKey && e.code !== 'ControlLeft' || e.altKey
    addEventListener('keydown', e => { if (typing(e)) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code) && this.on) e.preventDefault(); if (!e.repeat) { this.held.add(e.code); this.hits.push(e.code) } })
    addEventListener('keyup', e => this.held.delete(e.code)); addEventListener('blur', () => this.drop())
    document.addEventListener('pointerlockchange', () => { const locked = document.pointerLockElement === canvas; if (this.locked && !locked) { this.drop(); this.onFree?.() } this.locked = locked })
    // Without a locked pointer (some frames forbid it) dragging turns the head instead.
    canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return this.down(e); if (!this.on) return; if (!this.locked) this.lock(); if (e.button === 0) { this.scan = true; this.drag = [e.clientX, e.clientY] } if (e.button === 2) this.scan = true })
    addEventListener('pointermove', e => { if (e.pointerType === 'touch') return this.move(e); if (!this.on) return; if (this.locked) { this.turnX += clamp(e.movementX, -200, 200) * .0021; this.turnY += clamp(e.movementY, -200, 200) * .0021 } else if (this.drag) { this.turnX += (e.clientX - this.drag[0]) * .0045; this.turnY += (e.clientY - this.drag[1]) * .0045; this.drag = [e.clientX, e.clientY] } })
    addEventListener('pointerup', e => { if (e.pointerType === 'touch') return this.up(e); this.scan = false; this.drag = null }); addEventListener('pointercancel', e => this.up(e)); canvas.addEventListener('contextmenu', e => e.preventDefault())
    this.fingers = new Map(); this.zoom = 0; this.pair = 0
    canvas.addEventListener('wheel', e => { if (!this.on) return; e.preventDefault(); this.zoom -= clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * .0035 }, {passive: false})
  }
  lock() { try { const p = this.canvas.requestPointerLock?.({unadjustedMovement: true}); p?.catch?.(() => this.canvas.requestPointerLock?.()?.catch?.(() => {})) } catch { /* dragging still works */ } }
  free() { if (document.pointerLockElement) document.exitPointerLock() }
  drop() { this.held.clear(); this.scan = this.scanTouch = this.brake = this.stick.fast = false; this.drag = null; this.stick.x = this.stick.z = 0 }
  // The left thumb walks, the right thumb looks.
  down(e) { if (!this.on) return; this.canvas.setPointerCapture(e.pointerId); const left = e.clientX < innerWidth * .42 && ![...this.fingers.values()].some(f => f.left); this.fingers.set(e.pointerId, {left, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY}) }
  move(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return
    // Two fingers on the right half pull far things near.
    const right = [...this.fingers.values()].filter(f => !f.left); if (!f.left && right.length === 2) { const o = right.find(o => o !== f), was = Math.hypot(f.x - o.x, f.y - o.y); f.x = e.clientX; f.y = e.clientY; if (o) this.zoom += Math.log(Math.max(20, Math.hypot(f.x - o.x, f.y - o.y)) / Math.max(20, was)) * 1.6; return }
    if (f.left) { const dx = (e.clientX - f.x0) / 56, dy = (e.clientY - f.y0) / 56, l = Math.max(1, Math.hypot(dx, dy)); this.stick.x = dx / l; this.stick.z = -dy / l; this.stick.fast = l > 1.55 } else { this.turnX += (e.clientX - f.x) * .0055; this.turnY += (e.clientY - f.y) * .0045 }
    f.x = e.clientX; f.y = e.clientY
  }
  up(e) { const f = this.fingers.get(e.pointerId); if (f?.left) { this.stick.x = this.stick.z = 0; this.stick.fast = false } this.fingers.delete(e.pointerId) }
  read() {
    const h = this.held, on = (...c) => c.some(k => h.has(k)) ? 1 : 0, w = this.want
    w.x = clamp(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + this.stick.x, -1, 1); w.z = clamp(on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') + this.stick.z, -1, 1)
    w.run = !!on('ShiftLeft', 'ShiftRight') || !!this.stick.fast; w.crouch = !!on('KeyC', 'ControlLeft') || this.low; w.jump = this.hits.includes('Space'); w.scan = this.scan || !!on('KeyF') || !!this.scanTouch; w.brake = this.brake || !!on('Space'); w.zoom = this.zoom; this.zoom = 0
    w.turnX = this.turnX * this.speed; w.turnY = this.turnY * this.speed; this.turnX = this.turnY = 0; w.hits = this.hits; this.hits = []; return w
  }
}
