import { PATHS, engines, play, record } from '../../test/people/track.ts';
import { flat, valley } from '../../test/pod/ground.ts';
const names = process.argv.slice(2),
  ground = valley(),
  s = ground.starts[0],
  cm = (x: number) => (x * 100).toFixed(1).padStart(5);
for (const e of await engines())
  for (const [place, g, at] of [
    ['flat', flat, {}],
    ['valley', ground, { x: s.x, z: s.z, heading: s.heading ?? 1 }],
  ] as const)
    for (const n in PATHS) {
      if (names.length && !names.includes(n)) continue;
      for (const jitter of n === 'walk' ? [0, 0.004] : [0])
        try {
          const f = record(g, PATHS[n], { ...at, jitter }),
            r = play(e, g, f);
          console.log(
            `${e.name.padEnd(8)} ${place.padEnd(6)} ${(n + (jitter ? '~' : '')).padEnd(7)} slide cm mid ${cm(r.middle)} most ${cm(r.slide)}  off mean ${cm(r.offs)} most ${cm(r.off)}  sink ${cm(r.sink)} float ${cm(r.float)}  turn ${r.turn.toFixed(0).padStart(3)} (${r.at})  jump ${r.jerk.toFixed(1)} (${r.joint})  steps ${r.steps}  ${r.ms.toFixed(3)} ms`,
          );
        } catch (x) {
          console.log(e.name, place, n, (x as Error).stack!.split('\n').slice(0, 5).join(' | '));
        }
    }
