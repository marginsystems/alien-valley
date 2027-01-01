import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { seeded } from '../../animal/random.ts';

const RIVER = new Vector3(0.42, 0.55, -0.72).normalize();
const RIVER_WIDTH = 0.22;

export function starGeometry(count: number): BufferGeometry {
  const dice = seeded(4021);
  const places = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const tints = new Float32Array(count * 3);
  const place = new Vector3();

  const roll = () => {
    const y = dice.range(-1, 1);
    const angle = dice.range(0, Math.PI * 2);
    const r = Math.sqrt(1 - y * y);
    place.set(r * Math.cos(angle), y, r * Math.sin(angle));
    return 0.35 + 0.65 * Math.exp(-((place.dot(RIVER) / RIVER_WIDTH) ** 2));
  };

  for (let i = 0; i < count; i++) {
    while (!dice.chance(roll()));
    place.toArray(places, i * 3);
    sizes[i] = Math.min(1.6, 0.01 * dice.next() ** -0.78);
    const warmth = dice.bell(-1, 1);
    tints.set([1 + 0.28 * warmth, 1, 1 - 0.34 * warmth], i * 3);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, 3));
  geometry.setAttribute('size', new BufferAttribute(sizes, 1));
  geometry.setAttribute('tint', new BufferAttribute(tints, 3));
  return geometry;
}
