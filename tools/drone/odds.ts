import { flatDistance } from '../../src/drone/math.ts';
import { patrolsOf } from '../../src/drone/patrol.ts';
import { isHidden } from '../../src/drone/sight.ts';
import { DETECTION } from '../../src/drone/tuning.ts';
import { home, preyAt, valley } from '../../test/drone/valley.ts';
import { Warden } from '../../src/drone/warden.ts';
import type { WardenEvent } from '../../src/drone/warden.ts';

const SECONDS = 1500;
const FRAME = 1 / 30;
const VISITORS = [
  { name: 'walks the middle', pace: 1.7, way: valley.path },
  { name: 'runs the middle', pace: 4.4, way: valley.path },
  { name: 'walks the wide ring', pace: 1.7, way: valley.roam },
  { name: 'stands about', pace: 0, way: valley.path },
];

function lengthOf(way: typeof valley.path): number {
  const point = { x: 0, z: 0 };
  const before = { x: 0, z: 0 };
  let length = 0;
  way(0, before);
  for (let i = 1; i <= 400; i++) {
    way(i / 400, point);
    length += flatDistance(point, before);
    Object.assign(before, point);
  }
  return length;
}

function visit(number: number, { name, pace, way }: (typeof VISITORS)[number]): void {
  const wardens = patrolsOf(valley, number, [home]).map((patrol, id) => new Warden({ id, patrol, ground: valley }));
  const length = lengthOf(way);
  const counts = new Map<WardenEvent, number>();
  const place = { x: 0, z: 0 };
  let share = 0.1;
  let near = 0;
  let lit = 0;
  let mercy = 0;
  for (const warden of wardens) warden.returnToPatrol(0);
  for (let clock = 0; clock < SECONDS; clock += FRAME) {
    share += (pace * FRAME) / length;
    way(share + (pace ? 0 : Math.floor(clock / 60) * 0.137), place);
    const y = valley.height(place.x, place.z) + 1.7;
    const prey = preyAt({ ...place, y, speed: pace, loudness: pace > 3 ? DETECTION.hearsRunner : 0 });
    mercy = Math.max(0, mercy - FRAME);
    for (const warden of wardens) {
      warden.update(FRAME, clock, {
        prey,
        mercy,
        visibleShare: (eye) =>
          [0.12, 0.62].filter((depth) => !isHidden(valley, eye, { ...place, y: y - depth })).length / 2,
      });
      for (const event of warden.events) counts.set(event, (counts.get(event) ?? 0) + 1);
      if (warden.events.includes('seized')) mercy = DETECTION.mercySeconds;
    }
    if (wardens.some((warden) => flatDistance(warden.position, prey) < 45)) near += FRAME;
    if (wardens.some((warden) => warden.lightOnPrey > 0.05)) lit += FRAME;
  }
  const percent = (seconds: number): string => `${((seconds / SECONDS) * 100).toFixed(1)} %`;
  const summary = [...counts].map(([event, count]) => `${event} ${count}`).join(', ');
  console.log(`valley ${number}, ${name}: near ${percent(near)}, in the light ${percent(lit)}; ${summary}`);
}

for (const number of [1, 2, 3, 4]) for (const visitor of VISITORS) visit(number, visitor);
