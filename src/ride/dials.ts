import * as T from 'three';
import { DIALS, panel } from './cabin.ts';
import type { CabinLight } from './light.ts';
import { DIAL_MPS, K } from './plan.ts';

function dial(c: CanvasRenderingContext2D, cx: number, label: string, max: number, mark: number) {
  c.save();
  c.translate(cx, 512);
  c.fillStyle = '#11191a';
  c.beginPath();
  c.arc(0, 0, 505, 0, 2 * Math.PI);
  c.fill();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const arc = (r: number, width: number, a: number, b: number, color: string) => {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2);
    c.stroke();
  };
  arc(448, 7, -2.2, 2.2, '#d4caac');
  arc(462, 15, 1.32, 2.2, '#c95123');
  for (let j = 0; j <= 40; j++) {
    const a = (j / 40 - 0.5) * 4.4,
      major = j % 5 === 0;
    c.save();
    c.rotate(a);
    c.fillStyle = j > 34 ? '#ff7134' : '#ece1c1';
    const w = major ? 16 : 8;
    c.fillRect(-w / 2, -448, w, major ? 69 : 30);
    c.restore();
    if (j % mark === 0) {
      c.fillStyle = '#fff2d1';
      c.font = 'bold 84px sans-serif';
      c.fillText(String(Math.round((j * max) / 40)), Math.sin(a) * 304, -Math.cos(a) * 304);
    }
  }
  c.fillStyle = '#c4bca8';
  c.font = 'bold 51px sans-serif';
  c.fillText('CR–07', 0, -150);
  c.font = 'bold 84px sans-serif';
  c.fillStyle = '#edbd75';
  c.fillText(label, 0, 245);
  c.restore();
}
export interface Instruments {
  mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  dispose(): void;
}
export function instruments(anisotropy: number, light: Pick<CabinLight, 'dress'>): Instruments | undefined {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  dial(c, 512, 'MPH', Math.round(DIAL_MPS / 0.44704), 5);
  dial(c, 1536, 'LOAD %', 100, 8);
  const face = new T.CanvasTexture(canvas);
  face.colorSpace = T.SRGBColorSpace;
  face.anisotropy = Math.min(16, anisotropy);
  const points: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  DIALS.forEach(([x, y], i) => {
    const transform = panel(x, y, 0.015);
    for (const u of [0, 1])
      for (const v of [0, 1]) {
        points.push(
          ...new T.Vector3((0.5 - u) * 0.294, (v - 0.5) * 0.294, 0).applyMatrix4(transform).multiplyScalar(K).toArray(),
        );
        uv.push((i + u) * 0.5, v);
      }
    const n = i * 4;
    index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    map: face,
    emissiveMap: face,
    emissive: 0xffd6a0,
    alphaTest: 0.5,
    roughness: 0.58,
  });
  light.dress(mat);
  const mesh = new T.Mesh(g, mat);
  mesh.name = 'speed and motor load';
  mesh.receiveShadow = true;
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      face.dispose();
      g.dispose();
      mat.dispose();
    },
  };
}
