import * as T from 'three';
const S = 512;
let made: T.DataTexture | null = null;
export function grain(anisotropy = 8): T.DataTexture {
  if (made) return made;
  let s = 9176;
  const luck = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const layer = (cells: number, octaves: number) => {
    const out = new Float32Array(S * S);
    let _sum = 0;
    for (let o = 0, n = cells, k = 1; o < octaves; o++, n *= 2, k *= 0.55) {
      const v = Float32Array.from({ length: n * n }, luck),
        step = n / S;
      _sum += k;
      for (let y = 0, i = 0; y < S; y++) {
        const fy = y * step,
          y0 = fy | 0,
          ty = fy - y0,
          sy = ty * ty * (3 - 2 * ty),
          a = (y0 % n) * n,
          b = ((y0 + 1) % n) * n;
        for (let x = 0; x < S; x++, i++) {
          const fx = x * step,
            x0 = fx | 0,
            tx = fx - x0,
            sx = tx * tx * (3 - 2 * tx),
            p = x0 % n,
            q = (x0 + 1) % n;
          out[i] += k * ((v[a + p] * (1 - sx) + v[a + q] * sx) * (1 - sy) + (v[b + p] * (1 - sx) + v[b + q] * sx) * sy);
        }
      }
    }
    let lo = 9,
      hi = -9;
    for (const v of out) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const broad = layer(5, 5),
    fine = layer(64, 3),
    scratch = new Float32Array(S * S),
    pits = new Float32Array(S * S);
  for (let n = 0; n < 420; n++) {
    let x = luck() * S,
      y = luck() * S,
      a = luck() * Math.PI * 2;
    const long = 14 + 170 * luck() ** 2.4,
      deep = 0.25 + 0.75 * luck() ** 2,
      bend = (luck() - 0.5) * 0.012;
    for (let t = 0; t < long; t += 0.5) {
      const e = Math.sin(Math.min(1, t / long) * Math.PI) ** 0.5 * deep,
        X = Math.floor(x),
        Y = Math.floor(y),
        fx = x - X,
        fy = y - Y;
      for (const [i, j, w] of [
        [0, 0, (1 - fx) * (1 - fy)],
        [1, 0, fx * (1 - fy)],
        [0, 1, (1 - fx) * fy],
        [1, 1, fx * fy],
      ]) {
        const k = ((Y + j) & 511) * S + ((X + i) & 511);
        scratch[k] = Math.max(scratch[k], e * w);
      }
      x += Math.cos(a) * 0.5;
      y += Math.sin(a) * 0.5;
      a += bend * 0.5;
    }
  }
  for (let n = 0; n < 900; n++) {
    const x = luck() * S,
      y = luck() * S,
      r = 0.8 + 3.6 * luck() ** 4,
      R = Math.ceil(r + 1);
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++) {
        const d = Math.hypot(i - (x % 1), j - (y % 1)),
          k = ((Math.floor(y) + j) & 511) * S + ((Math.floor(x) + i) & 511);
        pits[k] = Math.max(pits[k], Math.min(1, Math.max(0, r - d)));
      }
  }
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    data[i * 4] = broad[i] * 255;
    data[i * 4 + 1] = fine[i] * 255;
    data[i * 4 + 2] = scratch[i] * 255;
    data[i * 4 + 3] = pits[i] * 255;
  }
  made = new T.DataTexture(data, S, S);
  made.wrapS = made.wrapT = T.RepeatWrapping;
  made.minFilter = T.LinearMipmapLinearFilter;
  made.magFilter = T.LinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = anisotropy;
  made.needsUpdate = true;
  return made;
}
