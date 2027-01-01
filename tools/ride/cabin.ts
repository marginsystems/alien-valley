import { mkdirSync, writeFileSync } from 'node:fs';
import { Color } from 'three';
import { block, tube, turned, LOOKS } from '../../src/ride/model.ts';
import { cabin } from '../../src/ride/cabin.ts';
import { K } from '../../src/ride/plan.ts';

const pos: number[] = [],
  tris: number[] = [],
  material: number[] = [],
  colors: Record<string, number[]> = {};
for (const [g, name, m] of cabin(block, tube, turned)) {
  if (m) g.applyMatrix4(m);
  const a = g.attributes.position,
    base = pos.length / 3;
  for (const v of a.array) pos.push(v * K);
  const count = g.index?.count ?? a.count;
  for (let j = 0; j < count; j++) tris.push(base + (g.index?.getX(j) ?? j));
  const [color, , metal] = LOOKS[name];
  colors[name] ??= new Color(color).multiplyScalar(1 - metal * 0.9).toArray();
  for (let j = 0; j < count; j += 3) material.push(Object.keys(colors).indexOf(name));
}
mkdirSync('shots/bake', { recursive: true });
const files = { positions: new Float32Array(pos), faces: new Int32Array(tris), slots: new Int32Array(material) };
for (const [name, a] of Object.entries(files)) writeFileSync('shots/bake/' + name, new Uint8Array(a.buffer));
writeFileSync('shots/bake/paints.json', JSON.stringify(colors));
console.log(pos.length / 3, 'points', tris.length / 3, 'triangles');
