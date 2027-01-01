import * as T from 'three';
const W = 1024,
  H = 2048,
  FW = 512,
  FH = 128,
  DARK = 'rgb(38,40,42)',
  PALE = 'rgb(222,216,200)',
  RED = 'rgb(158,52,26)',
  YELLOW = 'rgb(214,156,40)';
interface TextStyle {
  color?: string;
  weight?: number;
  align?: CanvasTextAlign;
  wide?: number;
  face?: string;
}

export function drawMarks(anisotropy = 8): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, W, H);
  const field = (n: number, fn: () => void) => {
    g.save();
    g.beginPath();
    g.rect((n % 2) * FW + 3, (n >> 1) * FH + 3, FW - 6, FH - 6);
    g.clip();
    g.translate((n % 2) * FW, (n >> 1) * FH);
    fn();
    g.restore();
  };
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    {
      color = DARK,
      weight = 700,
      align = 'left',
      wide = 0,
      face = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif',
    }: TextStyle = {},
  ) => {
    g.font = `${weight} ${size}px ${face}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = color;
    if ('letterSpacing' in g) g.letterSpacing = `${wide}px`;
    g.fillText(s, x, y);
  };
  const cut = (...xs: [number, number, number, number][]) => {
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (const [x, y, w, h] of xs) g.fillRect(x, y, w, h);
    g.globalCompositeOperation = 'source-over';
  };
  field(0, () => {
    text('SURVEY 02', 256, 68, 92, { align: 'center', wide: 2 });
    cut([0, 65, 512, 5]);
  });
  field(1, () => {
    text('VALLEY FIELD STATION', 256, 40, 36, { align: 'center', wide: 1 });
    g.fillStyle = RED;
    g.fillRect(30, 72, 452, 10);
    g.fillRect(30, 92, 452, 5);
  });
  field(2, () => {
    text('NO STEP', 256, 66, 84, { align: 'center', color: RED, wide: 4 });
    cut([0, 63, 512, 5]);
  });
  field(3, () => {
    text('MIND YOUR HEAD', 256, 66, 46, { align: 'center', color: PALE, wide: 8 });
  });
  field(4, () => {
    for (let x = -120; x < 620; x += 60) {
      g.fillStyle = (x / 60) % 2 ? DARK : YELLOW;
      g.beginPath();
      g.moveTo(x, 124);
      g.lineTo(x + 60, 124);
      g.lineTo(x + 124, 4);
      g.lineTo(x + 64, 4);
      g.closePath();
      g.fill();
    }
  });
  field(5, () => {
    text('TURN TO OPEN', 250, 40, 48, { align: 'center' });
    g.strokeStyle = DARK;
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(120, 92);
    g.lineTo(380, 92);
    g.stroke();
    g.fillStyle = DARK;
    g.beginPath();
    g.moveTo(420, 92);
    g.lineTo(376, 72);
    g.lineTo(376, 112);
    g.fill();
  });
  field(6, () => {
    g.fillStyle = PALE;
    g.beginPath();
    g.moveTo(60, 18);
    g.lineTo(104, 104);
    g.lineTo(16, 104);
    g.fill();
    text('JACK POINT', 130, 66, 60, { color: PALE });
  });
  field(7, () => {
    text('RADIATOR  HOT', 256, 40, 54, { align: 'center', color: RED });
    text('do not cover', 256, 92, 40, { align: 'center', color: RED, weight: 500 });
  });
  field(8, () => {
    text('LAMPS  DOOR', 256, 66, 62, { align: 'center' });
  });
  field(9, () => {
    ['FAN', 'HEAT', 'PUMP', 'LAMP', 'MAST', 'AIR', 'AUX'].forEach((s, i) =>
      text(s, 23 + i * 67.5, 40, 20, { align: 'center' }),
    );
    text('CABIN SUPPLY', 256, 92, 24, { align: 'center', weight: 500 });
  });
  field(10, () => {
    ['FLOW', 'TEMP', 'VOL'].forEach((s, i) => text(s, 62 + i * 128, 100, 26, { align: 'center' }));
  });
  field(11, () => {
    g.strokeStyle = DARK;
    g.lineWidth = 5;
    g.strokeRect(12, 10, 488, 108);
    text('SURVEY 02   DRY 2140 kg', 30, 36, 30, { weight: 600 });
    text('CABIN 1 PERSON   40 h', 30, 66, 28, { weight: 500 });
    text('DOOR 24 V   LEGS 4 x 9 kN', 30, 95, 28, { weight: 500 });
  });
  field(12, () => {
    text('KEEP CLEAR', 256, 66, 74, { align: 'center', color: RED });
  });
  field(13, () => {
    text('SERVICE', 256, 66, 74, { align: 'center' });
  });
  field(14, () => {
    text('BREATHING AIR', 256, 66, 58, { align: 'center' });
  });
  field(15, () => {
    text('FIRST AID', 256, 66, 74, { align: 'center', color: RED });
  });
  field(16, () => {
    g.fillStyle = 'rgb(214,205,180)';
    g.fillRect(3, 3, 506, 122);
    g.lineWidth = 1.6;
    for (let k = 0; k < 9; k++) {
      g.strokeStyle = k % 4 ? 'rgba(120,84,52,.75)' : 'rgba(92,58,34,.95)';
      for (const [cx, cy, s, q] of [
        [150, 40, 1, 0],
        [390, 86, 0.8, 2],
      ]) {
        g.beginPath();
        for (let i = 0; i <= 60; i++) {
          const a = (i / 60) * 6.2832,
            r = (10 + k * 12) * s * (1 + 0.22 * Math.sin(a * 3 + q + k * 0.2) + 0.1 * Math.sin(a * 5 + k * 0.35));
          const x = cx + Math.cos(a) * r * 1.9,
            y = cy + Math.sin(a) * r * 0.55;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
    }
    g.strokeStyle = RED;
    g.lineWidth = 3;
    g.setLineDash([9, 6]);
    g.beginPath();
    g.moveTo(262, 66);
    g.bezierCurveTo(300, 30, 340, 110, 402, 70);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(396, 64);
    g.lineTo(410, 76);
    g.moveTo(410, 64);
    g.lineTo(396, 76);
    g.stroke();
    g.fillStyle = DARK;
    g.fillRect(256, 62, 12, 5);
  });
  field(17, () => {
    text('SUIT  FILTERS  ROPE', 256, 66, 42, { align: 'center' });
  });
  const t = new T.CanvasTexture(canvas);
  t.anisotropy = anisotropy;
  t.premultiplyAlpha = false;
  t.colorSpace = T.NoColorSpace;
  return t;
}
