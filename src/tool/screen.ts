import * as T from 'three';
import type { ToolMode, ToolView } from './types.ts';

interface TextStyle {
  weight?: number;
  color?: string;
  align?: CanvasTextAlign;
  most?: number;
}

const W = 384,
  H = 256,
  INK = '#121911',
  PALE = '#74816d',
  BACK = '#bbc5a9',
  FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';

export interface ToolScreen {
  texture: T.CanvasTexture;
  readonly mode: ToolMode;
  show(view: ToolView): void;
  update(dt: number, home?: number): void;
  dispose(): void;
}

export function createScreen({ anisotropy = 4 }: { anisotropy?: number } = {}): ToolScreen {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true })!,
    texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  let want: ToolView = { mode: 'idle' };
  const shown = { share: 0, far: 0 };
  let was = '',
    wait = 0,
    now = 0,
    safe = 0;
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    { weight = 600, color = INK, align = 'left', most = 0 }: TextStyle = {},
  ) => {
    do {
      g.font = `${weight} ${size}px ${FONT}`;
    } while (most && g.measureText(s).width > most && --size > 11);
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(s, x, y);
  };
  const metres = (v?: number) => (v === undefined || !isFinite(v) ? '--' : v < 10 ? v.toFixed(1) : v.toFixed(0));
  function bar(x: number, y: number, w: number, h: number, k: number, parts: number) {
    const one = w / parts;
    for (let i = 0; i < parts; i++) {
      g.fillStyle = i < Math.floor(k * parts) ? INK : '#89967e';
      g.fillRect(x + i * one, y, one - 3, h);
    }
  }
  const clock = (v: number) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`,
    coming = (d: ToolView) => d.mode !== 'warn' && isFinite(d.storm!) && d.storm! > 0;
  function draw() {
    const d = want,
      warn = d.mode === 'warn',
      storm = coming(d);
    g.fillStyle = BACK;
    g.fillRect(0, 0, W, H);
    g.textBaseline = 'alphabetic';
    const title = storm
      ? `STORM ${clock(d.storm!)}`
      : ({ idle: 'READY', search: 'SEARCHING', scan: 'SCANNING', done: 'STORED', warn: 'STORM' }[d.mode] ?? '');
    const dark = warn ? Math.floor(now * 2) % 2 === 0 : storm;
    if (dark) {
      g.fillStyle = INK;
      g.fillRect(0, 0, W, 50);
    } else {
      g.fillStyle = INK;
      g.fillRect(12, 48, W - 24, 3);
    }
    text(title, 14, 36, 30, { weight: 700, color: dark ? BACK : INK, most: d.mode === 'idle' || warn ? W - 28 : 232 });
    if (d.mode !== 'idle' && !warn)
      text(metres(shown.far) + ' m', W - 14, 37, 34, { weight: 700, align: 'right', color: dark ? BACK : INK });
    if (d.mode === 'idle') {
      text(d.note || 'Hold to scan', 14, 128, 58, { weight: 700, most: W - 28 });
      if (d.note) text('Hold to scan', 14, 182, 32, { weight: 500, most: W - 28 });
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i < (d.count ?? 0) ? INK : PALE;
        g.fillRect(14 + i * 45, 214, 40, i < (d.count ?? 0) ? 16 : 6);
      }
    } else if (warn) {
      const eta = isFinite(d.storm!) && d.storm! > 0;
      text(
        safe
          ? safe > 1
            ? 'Safe in here'
            : 'Shut the door'
          : !d.note || d.note === 'Storm'
            ? 'Back to the pod'
            : d.note,
        14,
        112,
        46,
        { weight: 700, most: W - 28 },
      );
      if (eta) {
        text('here in', 14, 204, 38, { weight: 500 });
        text(clock(d.storm!), W - 14, 210, 84, { weight: 700, align: 'right' });
      } else if (d.far !== undefined && isFinite(d.far)) {
        text('Pod', 14, 204, 38, { weight: 500 });
        text(`${metres(shown.far)} m`, W - 14, 210, 70, { weight: 700, align: 'right' });
      }
    } else {
      text(d.name || (d.mode === 'search' ? 'No animal' : 'Unknown kind'), 14, 98, 44, { weight: 700, most: W - 28 });
      const known = d.mode === 'done' || shown.share > 0.45;
      if (known && d.legs) {
        text(`${d.legs} legs`, 14, 146, 34, { weight: 500 });
        if (d.height)
          text(`${(+d.height).toFixed(d.height < 1 ? 2 : 1)} m`, W - 14, 146, 34, { weight: 500, align: 'right' });
      } else {
        g.strokeStyle = INK;
        g.lineWidth = 4;
        g.beginPath();
        for (let i = 0; i <= 88; i++) {
          const x = 16 + i * 4,
            k = i / 88,
            busy = d.mode === 'scan' ? 1 : 0.35,
            y =
              138 +
              busy *
                (15 * Math.sin(i * 0.37 + now * 7) * Math.sin(k * Math.PI) * Math.sin(i * 0.11 - now * 2) +
                  6 * Math.sin(i * 1.9 + now * 11) * (1 - shown.share));
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
      bar(14, 174, W - 28, 36, shown.share, 16);
      text(d.note ? d.note : '', 14, 245, 31, { weight: 600, most: 250 });
      if (d.mode !== 'search')
        text(`${Math.floor(shown.share * 100)}%`, W - 14, 246, 34, { weight: 700, align: 'right' });
    }
    texture.needsUpdate = true;
  }
  draw();
  return {
    texture,
    get mode() {
      return want.mode;
    },
    show(d) {
      if (d.mode !== want.mode || (d.mode === 'scan' && Math.floor(d.share! * 100) !== Math.floor(want.share! * 100)))
        wait = 0;
      want = d;
    },
    update(dt, home = 0) {
      safe = home;
      now += dt;
      wait -= dt;
      const k = 1 - Math.exp(-dt * 12),
        far = isFinite(want.far!) ? want.far! : shown.far;
      shown.share = want.mode === 'done' ? 1 : (want.share ?? 0);
      shown.far += (far - shown.far) * k;
      if (wait > 0) return;
      const moving = (want.mode === 'scan' || want.mode === 'search') && !(shown.share > 0.45 && want.legs),
        key = `${want.mode}|${safe}|${want.count}|${want.name}|${want.note}|${want.legs}|${want.height}|${isFinite(want.storm!) ? Math.floor(want.storm!) : ''}|${Math.floor(shown.share * 100)}|${metres(shown.far)}|${moving ? Math.floor(now * 11) : want.mode === 'warn' ? Math.floor(now * 2) : ''}`;
      if (key !== was) {
        was = key;
        wait = 0.09;
        draw();
      }
    },
    dispose() {
      texture.dispose();
    },
  };
}
