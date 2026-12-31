// Makes src/storm/blue.js: 64 x 64 thresholds without clumps or lattice (void and cluster). `node tools/storm/blue.mjs`
import { writeFileSync } from 'node:fs';
const S = 64, N = S * S, sigma = 1.9, reach = 9;
const near = [];
for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) near.push([x, y, Math.exp(-(x * x + y * y) / (2 * sigma * sigma))]);
const put = (field, i, k) => { const x = i % S, y = i / S | 0; for (const [a, b, w] of near) field[((y + b + S) % S) * S + (x + a + S) % S] += k * w; };
const pick = (field, on, want, sign) => { let best = -1, v = Infinity; for (let i = 0; i < N; i++) if (on[i] === want && sign * field[i] < v) { v = sign * field[i]; best = i; } return best; };
let seed = 1234567;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const on = new Uint8Array(N), field = new Float64Array(N), first = Math.floor(N / 10);
for (let k = 0; k < first;) { const i = Math.floor(random() * N); if (!on[i]) { on[i] = 1; put(field, i, 1); k++; } }
for (;;) { // move the tightest cluster into the widest void until nothing moves
  const a = pick(field, on, 1, -1); on[a] = 0; put(field, a, -1);
  const b = pick(field, on, 0, 1); on[b] = 1; put(field, b, 1);
  if (a === b) break;
}
const rank = new Uint16Array(N), on2 = on.slice(), f2 = field.slice();
for (let k = first - 1; k >= 0; k--) { const i = pick(f2, on2, 1, -1); on2[i] = 0; put(f2, i, -1); rank[i] = k; }
for (let k = first; k < N; k++) { const i = pick(field, on, 0, 1); on[i] = 1; put(field, i, 1); rank[i] = k; }
const out = Buffer.from(Uint8Array.from(rank, r => r * 256 / N));
writeFileSync(new URL('../../src/storm/blue.js', import.meta.url), `// 64 x 64 thresholds without clumps or lattice, made by tools/storm/blue.mjs.\nexport const BLUE = '${out.toString('base64')}';\n`);
