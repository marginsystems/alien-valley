import * as T from 'three';

export type Warning =
  'heat' | 'engine' | 'power' | 'hull' | 'air' | 'attitude' | 'terrain' | 'pod' | 'crawler' | 'link';

export interface ScreenState {
  high: number;
  speed: number;
  heading: number;
  pitch: number;
  roll: number;
  heat: number;
  time: number;
  noise: number;
  power: number;
  warnings: ReadonlySet<Warning>;
  blink: boolean;
  podWay: number;
  podFar: number;
  hatch: 'shut' | 'moving' | 'open';
}

const SIZE = 1024;
const INK = '#07090a';
const PALE = '#aebfae';
const DIM = '#50604f';
const FAINT = '#1c2620';
const AMBER = '#e39a45';
const RED = '#e0553a';
const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const cell = (u: number, v: number, w: number, h: number): Box => ({
  x: u * SIZE,
  y: (1 - v - h) * SIZE,
  w: w * SIZE,
  h: h * SIZE,
});

const RACK = cell(0, 0, 0.25, 0.25);
const LEFT = cell(0, 0.25, 0.25, 0.5);
const CENTRE = cell(0.25, 0.25, 0.5, 0.5);
const RIGHT = cell(0.75, 0.25, 0.25, 0.5);
const FIELD = { columns: 10, rows: 3, u: 0.25, v: 0.8, w: 0.05, h: 1 / 30 };

const FIELD_LABELS: [text: string, warning: Warning | null][] = [
  ['HEAT\nSHIELD', 'heat'],
  ['ENGINE\n1', 'engine'],
  ['ENGINE\n2', null],
  ['MAIN\nBUS A', 'power'],
  ['MAIN\nBUS B', null],
  ['HULL', 'hull'],
  ['CABIN\nAIR', 'air'],
  ['ATTI-\nTUDE', 'attitude'],
  ['TERRAIN', 'terrain'],
  ['LINK', 'link'],
  ['POD\nLOCK', 'pod'],
  ['CRAWLER\nLOCK', 'crawler'],
  ['CHUTE', null],
  ['FUEL', null],
  ['COOL-\nANT', 'engine'],
  ['BATT', 'power'],
  ['HATCH', null],
  ['O2', 'air'],
  ['GYRO', 'attitude'],
  ['RADAR', null],
  ['LAMPS', null],
  ['PUMP 1', 'heat'],
  ['PUMP 2', null],
  ['VALVE', null],
  ['SMOKE', 'power'],
  ['DOOR\nREAR', null],
  ['WATER', null],
  ['LOG', null],
  ['CLOCK', null],
  ['TEST', null],
];

export class Screens {
  declare readonly texture: T.CanvasTexture;
  declare private readonly pen: CanvasRenderingContext2D;
  declare private readonly relief: HTMLCanvasElement;
  private waited = 1;

  constructor(anisotropy: number) {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const pen = canvas.getContext('2d');
    if (!pen) throw new Error('This browser gave no canvas for the screens of the ship');
    this.pen = pen;
    this.relief = drawRelief();
    this.texture = new T.CanvasTexture(canvas);
    this.texture.colorSpace = T.NoColorSpace;
    this.texture.anisotropy = anisotropy;
  }

  update(dt: number, state: ScreenState): void {
    this.waited += dt;
    if (this.waited < 1 / 15) return;
    this.waited = 0;
    this.pen.fillStyle = INK;
    this.pen.fillRect(0, 0, SIZE, SIZE);
    this.framed(LEFT, () => this.attitude(state));
    this.framed(CENTRE, () => this.approach(state));
    this.framed(RIGHT, () => this.systems(state));
    this.framed(RACK, () => this.beacon(state));
    this.warnings(state);
    if (state.noise > 0) this.disturb(state);
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }

  private framed(box: Box, draw: () => void): void {
    this.pen.save();
    this.pen.beginPath();
    this.pen.rect(box.x, box.y, box.w, box.h);
    this.pen.clip();
    draw();
    this.pen.restore();
  }

  private text(
    value: string,
    x: number,
    y: number,
    size: number,
    colour = PALE,
    align: CanvasTextAlign = 'left',
    weight = 500,
  ): void {
    this.pen.font = `${weight} ${size}px ${FONT}`;
    this.pen.textAlign = align;
    this.pen.textBaseline = 'alphabetic';
    this.pen.fillStyle = colour;
    this.pen.fillText(value, x, y);
  }

  private line(points: [number, number][], colour: string, width = 2): void {
    this.pen.strokeStyle = colour;
    this.pen.lineWidth = width;
    this.pen.beginPath();
    points.forEach(([x, y], i) => (i ? this.pen.lineTo(x, y) : this.pen.moveTo(x, y)));
    this.pen.stroke();
  }

  private attitude(state: ScreenState): void {
    const { x, y, w, h } = LEFT;
    const { pen } = this;
    const middle = { x: x + w / 2, y: y + 190 };
    pen.save();
    pen.beginPath();
    pen.rect(x + 22, y + 60, w - 44, 260);
    pen.clip();
    pen.translate(middle.x, middle.y);
    pen.rotate(state.roll);
    const shift = (state.pitch * 180 * 3.4) / Math.PI;
    pen.fillStyle = '#1d3038';
    pen.fillRect(-300, -600 + shift, 600, 600);
    pen.fillStyle = '#3a2a1b';
    pen.fillRect(-300, shift, 600, 600);
    this.line(
      [
        [-300, shift],
        [300, shift],
      ],
      PALE,
      3,
    );
    for (let step = -6; step <= 6; step++) {
      if (step === 0) continue;
      const at = shift - step * 34;
      const half = step % 2 ? 22 : 44;
      this.line(
        [
          [-half, at],
          [half, at],
        ],
        DIM,
        2,
      );
      if (step % 2 === 0) this.text(String(Math.abs(step * 10)), half + 8, at + 6, 17, DIM);
    }
    pen.restore();
    this.line(
      [
        [middle.x - 62, middle.y],
        [middle.x - 24, middle.y],
        [middle.x - 14, middle.y + 12],
      ],
      AMBER,
      5,
    );
    this.line(
      [
        [middle.x + 62, middle.y],
        [middle.x + 24, middle.y],
        [middle.x + 14, middle.y + 12],
      ],
      AMBER,
      5,
    );
    this.text('ATTITUDE', x + 22, y + 42, 21, DIM, 'left', 600);
    const degrees = ((((state.heading * 180) / Math.PI) % 360) + 360) % 360;
    this.text(String(Math.round(degrees)).padStart(3, '0'), x + w - 22, y + 42, 24, PALE, 'right');
    this.text('PITCH', x + 22, y + 368, 18, DIM);
    this.text(((state.pitch * 180) / Math.PI).toFixed(1), x + w / 2 - 14, y + 370, 27, PALE, 'right');
    this.text('ROLL', x + w / 2 + 4, y + 368, 18, DIM);
    const tilted = Math.abs(state.roll) > 0.35;
    this.text(((state.roll * 180) / Math.PI).toFixed(1), x + w - 22, y + 370, 27, tilted ? AMBER : PALE, 'right');
    for (let i = 0; i < 24; i++) {
      const on = i < Math.round(state.heat * 24);
      pen.fillStyle = on ? (i > 17 ? RED : i > 12 ? AMBER : PALE) : FAINT;
      pen.fillRect(x + 22 + i * 8.9, y + 430, 6, 34);
    }
    this.text('SHIELD TEMPERATURE', x + 22, y + 418, 17, DIM);
    this.text(`${Math.round(240 + state.heat * 1490)} C`, x + 22, y + h - 18, 22, state.heat > 0.72 ? AMBER : PALE);
  }

  private approach(state: ScreenState): void {
    const { x, y, w, h } = CENTRE;
    const { pen } = this;
    pen.globalAlpha = 0.85;
    pen.drawImage(this.relief, x, y + 52, w, h - 118);
    pen.globalAlpha = 1;
    pen.fillStyle = INK;
    pen.fillRect(x, y, w, 52);
    pen.fillRect(x, y + h - 66, w, 66);
    this.text('APPROACH', x + 20, y + 36, 22, DIM, 'left', 600);
    this.text('VALLEY 01', x + w - 20, y + 36, 22, PALE, 'right');
    const goal = { x: x + w * 0.62, y: y + h * 0.45 };
    const from = { x: x + w * 0.05, y: y + h * 0.84 };
    const done = T.MathUtils.clamp(1 - state.high / 120, 0, 1);
    const off = state.warnings.has('attitude') ? 1 : 0;
    const track: [number, number][] = [];
    for (let i = 0; i <= 30; i++) {
      const k = i / 30;
      track.push([
        T.MathUtils.lerp(from.x, goal.x, k),
        T.MathUtils.lerp(from.y, goal.y, k) - Math.sin(k * Math.PI) * 60,
      ]);
    }
    pen.setLineDash([9, 8]);
    this.line(track, DIM, 3);
    pen.setLineDash([]);
    const here = track[Math.min(30, Math.round(done * 30))];
    this.line(track.slice(0, Math.max(2, Math.round(done * 30) + 1)), off ? AMBER : PALE, 4);
    pen.strokeStyle = PALE;
    pen.lineWidth = 3;
    pen.strokeRect(goal.x - 13, goal.y - 13, 26, 26);
    this.text('POD', goal.x + 22, goal.y + 7, 19, PALE);
    pen.fillStyle = off ? AMBER : PALE;
    pen.beginPath();
    pen.arc(here[0], here[1] + off * 14, 8, 0, 7);
    pen.fill();
    const height = state.high >= 10 ? state.high.toFixed(1) : (state.high * 1000).toFixed(0);
    this.text('HEIGHT', x + 20, y + h - 38, 17, DIM);
    this.text(`${height} ${state.high >= 10 ? 'km' : 'm'}`, x + 20, y + h - 12, 28);
    this.text('SPEED', x + w * 0.4, y + h - 38, 17, DIM);
    this.text(`${Math.round(state.speed)} m/s`, x + w * 0.4, y + h - 12, 28);
    this.text('TO GROUND', x + w - 20, y + h - 38, 17, DIM, 'right');
    const left = state.speed > 1 ? Math.min(599, (state.high * 1000) / Math.max(state.speed * 0.42, 20)) : 0;
    const clock = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    this.text(clock, x + w - 20, y + h - 12, 28, PALE, 'right');
    if (state.warnings.has('terrain') && state.blink) {
      pen.fillStyle = RED;
      pen.fillRect(x + w / 2 - 110, y + 74, 220, 46);
      this.text('BRACE', x + w / 2, y + 107, 32, INK, 'center', 700);
    }
  }

  private systems(state: ScreenState): void {
    const { x, y, w } = RIGHT;
    const rows: [string, string, Warning | null][] = [
      ['Bus A', '28.1 V', 'power'],
      ['Bus B', '27.9 V', null],
      ['Engine 1', '71 %', 'engine'],
      ['Engine 2', '70 %', null],
      ['Cabin', '1013 hPa', 'air'],
      ['Air', '21 % O2', null],
      ['Hull', 'sound', 'hull'],
      ['Pod', 'locked', 'pod'],
      ['Crawler', 'locked', 'crawler'],
    ];
    const failed: Partial<Record<Warning, string>> = {
      power: '9.4 V',
      engine: 'stopped',
      air: '968 hPa',
      hull: 'check',
      pod: 'released',
      crawler: 'released',
    };
    this.text('SYSTEMS', x + 18, y + 42, 21, DIM, 'left', 600);
    rows.forEach(([name, value, warning], i) => {
      const bad = warning !== null && state.warnings.has(warning);
      const at = y + 88 + i * 44;
      this.text(name, x + 18, at, 21, bad ? AMBER : DIM);
      this.text(bad && warning ? (failed[warning] ?? value) : value, x + w - 18, at, 22, bad ? AMBER : PALE, 'right');
      this.line(
        [
          [x + 18, at + 14],
          [x + w - 18, at + 14],
        ],
        FAINT,
        1,
      );
    });
  }

  private beacon(state: ScreenState): void {
    const { x, y, w, h } = RACK;
    const { pen } = this;
    this.text('RESEARCH POD', x + 14, y + 30, 18, DIM, 'left', 600);
    if (!Number.isFinite(state.podFar)) {
      for (let i = 0; i < 40; i++) {
        const level = 0.5 + 0.5 * Math.sin(i * 1.7 + state.time * 2.1) * Math.sin(i * 0.31 + state.time * 0.7);
        pen.fillStyle = i % 9 === 4 ? PALE : DIM;
        pen.fillRect(x + 14 + i * 5.7, y + h - 40 - level * 120, 3.4, level * 120);
      }
      this.text('docked', x + w - 14, y + 30, 18, PALE, 'right');
      return;
    }
    const cx = x + 84;
    const cy = y + 140;
    pen.strokeStyle = DIM;
    pen.lineWidth = 2;
    for (const r of [22, 44, 66]) {
      pen.beginPath();
      pen.arc(cx, cy, r, 0, 7);
      pen.stroke();
    }
    const pulse = (state.time * 0.7) % 1;
    pen.globalAlpha = 1 - pulse;
    pen.strokeStyle = PALE;
    pen.beginPath();
    pen.arc(cx + Math.sin(state.podWay) * 52, cy - Math.cos(state.podWay) * 52, 4 + pulse * 18, 0, 7);
    pen.stroke();
    pen.globalAlpha = 1;
    pen.fillStyle = PALE;
    pen.beginPath();
    pen.arc(cx + Math.sin(state.podWay) * 52, cy - Math.cos(state.podWay) * 52, 5, 0, 7);
    pen.fill();
    this.text(`${Math.round(state.podFar)} m`, x + w - 14, y + 122, 34, PALE, 'right');
    this.text('beacon on', x + w - 14, y + 152, 18, DIM, 'right');
  }

  private warnings(state: ScreenState): void {
    const { pen } = this;
    FIELD_LABELS.forEach(([text, warning], i) => {
      const column = i % FIELD.columns;
      const row = Math.floor(i / FIELD.columns);
      const box = cell(FIELD.u + column * FIELD.w, FIELD.v + (FIELD.rows - 1 - row) * FIELD.h, FIELD.w, FIELD.h);
      const on = warning !== null && state.warnings.has(warning) && (state.blink || i % 2 === 1);
      const grave = warning === 'terrain' || warning === 'engine' || warning === 'hull';
      const ready = i === 16 && state.hatch !== 'shut';
      pen.fillStyle = on ? (grave ? '#c8412a' : '#d38b38') : ready ? '#6f9a72' : '#17190f';
      pen.fillRect(box.x, box.y, box.w, box.h);
      const lines = text.split('\n');
      lines.forEach((line, k) => {
        const at = box.y + box.h / 2 + 4 + (k - (lines.length - 1) / 2) * 12;
        this.text(line, box.x + box.w / 2, at, 11, on || ready ? '#120c06' : '#5d5f4c', 'center', 700);
      });
    });
  }

  private disturb(state: ScreenState): void {
    const { pen } = this;
    const roll = (n: number): number => {
      const value = Math.sin(n * 127.1 + Math.floor(state.time * 15) * 311.7) * 43758.5453;
      return value - Math.floor(value);
    };
    for (const box of [LEFT, CENTRE, RIGHT]) {
      for (let i = 0; i < 14; i++) {
        if (roll(i + box.x) > state.noise) continue;
        const y = box.y + roll(i * 3.1 + box.x) * box.h;
        const h = 3 + roll(i * 7.7 + box.x) * 26;
        const shift = (roll(i * 5.3 + box.x) - 0.5) * 90 * state.noise;
        pen.drawImage(pen.canvas, box.x, y, box.w, h, box.x + shift, y, box.w, h);
        pen.fillStyle = `rgba(174, 191, 174, ${0.12 * roll(i * 2.2)})`;
        pen.fillRect(box.x, y, box.w, h);
      }
    }
    pen.fillStyle = INK;
    pen.fillRect(0, RACK.y - 1, 2, 2);
  }
}

function drawRelief(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 400;
  const pen = canvas.getContext('2d');
  if (!pen) return canvas;
  const height = (x: number, y: number): number => {
    let sum = 0;
    let size = 1;
    for (let octave = 0; octave < 5; octave++) {
      const f = 0.006 * 2 ** octave;
      sum +=
        size *
        Math.sin(x * f * 1.7 + octave * 2.1 + Math.sin(y * f * 1.3 + octave)) *
        Math.cos(y * f * 1.9 + octave * 1.3);
      size *= 0.52;
    }
    return sum;
  };
  const image = pen.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const here = height(x, y);
      const light = (here - height(x + 2, y + 1.4)) * 9;
      const level = Math.abs(((here * 5 + 50) % 1) - 0.5) > 0.465 ? 0.28 : 0;
      const value = T.MathUtils.clamp(0.16 + light * 0.5 + level, 0.02, 0.62);
      const i = (y * canvas.width + x) * 4;
      image.data[i] = value * 150;
      image.data[i + 1] = value * 185;
      image.data[i + 2] = value * 156;
      image.data[i + 3] = 255;
    }
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}
