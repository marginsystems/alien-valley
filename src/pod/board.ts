import * as T from 'three';
import type { BoardView } from './types.ts';

interface TextStyle {
  weight?: number;
  color?: string;
  align?: CanvasTextAlign;
  wide?: number;
}

export interface BoardUniforms {
  uSheetA: T.IUniform<T.CanvasTexture>;
  uSheetB: T.IUniform<T.CanvasTexture>;
  uTurn: T.IUniform<number>;
}

export interface Board {
  uniforms: BoardUniforms;
  width: number;
  height: number;
  show(view: BoardView): void;
  update(dt: number, near: boolean): void;
  dispose(): void;
}

const W = 1024,
  H = 640,
  INK = '#23241f',
  PALE = '#8b8a7c',
  PAPER = '#d9d5c3',
  RED = '#8e2f1c';
const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';
const many = (v?: number | unknown[]) => (Array.isArray(v) ? v.length : +v! || 0);
const clock = (s: number) =>
  !isFinite(s)
    ? '--:--'
    : `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function createBoard({ anisotropy = 4 }: { anisotropy?: number } = {}): Board {
  const sheets = [0, 1].map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const t = new T.CanvasTexture(canvas);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = anisotropy;
    return { canvas, pen: canvas.getContext('2d', { willReadFrequently: true })!, texture: t };
  });
  const uniforms = {
    uSheetA: { value: sheets[0].texture },
    uSheetB: { value: sheets[1].texture },
    uTurn: { value: 0 },
  };
  let front = 0,
    was = '',
    next: BoardView | null = null,
    turn = 0,
    waited = 9;

  function text(
    g: CanvasRenderingContext2D,
    s: string,
    x: number,
    y: number,
    size: number,
    { weight = 500, color = INK, align = 'left', wide = 0 }: TextStyle = {},
  ) {
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillStyle = color;
    g.textAlign = align;
    if ('letterSpacing' in g) g.letterSpacing = `${wide}px`;
    g.fillText(s, x, y);
  }
  function draw(g: CanvasRenderingContext2D, d: BoardView) {
    g.fillStyle = PAPER;
    g.fillRect(0, 0, W, H);
    g.textBaseline = 'alphabetic';
    const list = d.species ?? [],
      found = list.filter((s) => s.found).length,
      danger = d.phase === 'coming' || d.phase === 'here';
    g.fillStyle = INK;
    g.fillRect(0, 0, W, 52);
    text(g, 'VALLEY SURVEY', 24, 36, 25, { weight: 700, color: PAPER, wide: 2 });
    text(g, `${found} of ${Math.max(8, list.length)} kinds`, W - 24, 36, 25, { color: PAPER, align: 'right' });
    const cw = 168,
      ch = 254,
      gap = 12,
      x0 = 20,
      y0 = 72;
    for (let i = 0; i < 8; i++) {
      const s = list[i],
        x = x0 + (i % 4) * (cw + gap),
        y = y0 + Math.floor(i / 4) * (ch + gap),
        px = x + 8,
        py = y + 8,
        pw = cw - 16,
        ph = 150;
      g.strokeStyle = s?.found ? INK : PALE;
      g.lineWidth = s?.found ? 3 : 2;
      g.strokeRect(x, y, cw, ch);
      g.fillStyle = s?.found ? '#c5bfa9' : '#cdc9b8';
      g.fillRect(px, py, pw, ph);
      if (s?.found && s.picture) {
        const p = s.picture,
          k = Math.max(pw / p.width, ph / p.height),
          sw = pw / k,
          sh = ph / k;
        g.drawImage(p, (p.width - sw) / 2, (p.height - sh) / 2, sw, sh, px, py, pw, ph);
      } else if (!s?.found) {
        g.strokeStyle = '#b3af9d';
        g.lineWidth = 2;
        g.beginPath();
        for (let k = -ph; k < pw; k += 22) {
          g.moveTo(px + Math.max(0, k), py + Math.max(0, -k));
          const e = Math.min(pw - k, ph);
          g.lineTo(px + k + e, py + e);
        }
        g.save();
        g.clip();
        g.restore();
        g.stroke();
      }
      if (s?.found || s?.carried) {
        let size = 23;
        do {
          g.font = `700 ${size}px ${FONT}`;
        } while (g.measureText(s.name ?? '').width > pw && --size > 13);
        text(g, s.name ?? '', px, y + 186, size, { weight: 700 });
        text(g, s.found ? `${s.legs} legs` : 'With you,', px, y + 212, 19);
        text(
          g,
          s.found ? `${(+s.height || 0).toFixed(s.height < 1 ? 2 : 1)} m high` : 'not stored yet',
          px,
          y + 236,
          19,
        );
      } else text(g, 'not scanned', px, y + 186, 19, { color: PALE });
    }
    const x = 752,
      w = W - x - 20;
    let y = 72;
    g.fillStyle = danger ? RED : '#c9c4b1';
    g.fillRect(x, y, w, 330);
    const on = danger ? '#efe6d2' : INK;
    text(g, 'STORM', x + 18, y + 36, 22, { weight: 700, color: on, wide: 2 });
    text(
      g,
      d.phase === 'here' ? 'HERE' : d.phase === 'coming' ? clock(d.eta!) : d.phase === 'passing' ? 'passing' : 'none',
      x + 18,
      y + 102,
      d.phase === 'passing' ? 48 : 60,
      { weight: 700, color: on },
    );
    const cx = x + w / 2,
      cy = y + 214,
      r = 88;
    g.lineWidth = 3;
    g.strokeStyle = on;
    g.beginPath();
    g.arc(cx, cy, r, 0, 6.2832);
    g.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        l = i % 6 ? 8 : 18;
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
      g.lineTo(cx + Math.sin(a) * (r - l), cy - Math.cos(a) * (r - l));
      g.stroke();
    }
    if (d.phase && d.phase !== 'calm' && isFinite(d.from!)) {
      const a = d.from!;
      g.fillStyle = on;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, r - 24, a - 0.34 - Math.PI / 2, a + 0.34 - Math.PI / 2);
      g.closePath();
      g.fill();
    }
    g.fillStyle = on;
    g.beginPath();
    g.arc(cx, cy, 6, 0, 6.2832);
    g.fill();
    y += 346;
    g.strokeStyle = INK;
    g.lineWidth = 3;
    for (const [name, n] of [
      ['Stored', many(d.stored)],
      ['With you', many(d.carried)],
    ] as const) {
      g.strokeRect(x, y, w, 80);
      text(g, name, x + 18, y + 50, 26);
      text(g, String(n), x + w - 18, y + 57, 46, { weight: 700, align: 'right' });
      y += 94;
    }
  }
  const key = (d: BoardView) =>
    JSON.stringify([
      d.phase,
      Math.floor(isFinite(d.eta!) ? d.eta! : -1),
      Math.round((d.from ?? 0) * 20),
      many(d.stored),
      many(d.carried),
      (d.species ?? []).map((s) => [s.name, s.legs, s.height, !!s.found, !!s.carried, !!s.picture]),
    ]);
  for (const s of sheets) draw(s.pen, {});
  return {
    uniforms,
    width: W,
    height: H,
    show(d) {
      const k = key(d);
      if (k !== was) {
        was = k;
        next = d;
      }
    },
    update(dt, near) {
      waited += dt;
      turn += ((front ? 1 : 0) - turn) * (1 - Math.exp(-dt * 14));
      uniforms.uTurn.value = turn;
      if (!next || waited < 0.25 || !near || Math.abs(turn - front) > 0.02) return;
      const s = sheets[1 - front];
      draw(s.pen, next);
      s.texture.needsUpdate = true;
      front = 1 - front;
      next = null;
      waited = 0;
    },
    dispose() {
      for (const s of sheets) s.texture.dispose();
    },
  };
}
