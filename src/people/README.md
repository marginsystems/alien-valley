# The other explorers

Whoever plays with you is a person in a worn space suit. You see them in third person, they see you the same way.

```js
import {createPeople} from './people/index.ts'
const people = await createPeople({renderer, scene, camera, world, quality})
const one = people.add({name: 'Ada', look: {suit: '#a8a190', trim: '#9e4c22', visor: '#c9a24a', patch: 2}})
one.update(dt, {x, y, z, yaw, pitch, vx, vz, crouch, air, scan, seat})   // every frame, before the world is drawn
one.set({name, look})   // any part of it
one.head                // Vector3 a hand above the helmet, for the name
one.group               // what stands in the scene
one.remove()            // fades out by itself in half a second, no updates needed
people.dispose()
```

- `y` is the ground under the boots, or the height of the boots in a jump (`air`). More than 24 cm off the valley's ground counts
  as a floor somebody built. `yaw` 0 looks along +Z, `pitch` up is positive, `crouch` goes from 0 to 1.
- `seat` is `{eye: Vector3, turn: Quaternion}`: the eyes of who sits there, and how the seat stands in the world. `null` on foot.
- Positions should come smooth. A jump of more than about a metre puts the person there at once.
- Footprints go through `world.step` for everybody within 40 m. Sounds of steps: `one.steps` holds `{kind: 'step' | 'land', force, x, z}`
  of the last update.
- `quality` 0 changes to the lighter shapes earlier.

## How it works

| File                                | What                                                                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `bones.ts`, `body.ts`, `plan.ts`    | Skeleton (Quaternius names and lengths, CC0), a pose as turns in the world, how the pose carries the suit                                     |
| `suit.ts`, `paint.ts`, `patches.ts` | Unpacks `public/people/suit.bin`; one material for everybody: cloth, paint, wear, dust, eight emblems                                         |
| `mirror.ts`                         | The ranges around the valley for the visors: looked up along the ground at the start, a few directions a frame, lit in the shader by the hour |
| `motion.ts`, `steer.ts`             | One person: hips turn where the way goes, on top jump, crouch, the look, the arm with the scanner, the seat                                   |
| `plain.ts`, `walk/`                 | Walk and run in code, laid onto rough ground (public, MIT)                                                                                    |
| `cycles.ts`                         | Beyond 26 m whole strides from a table, made at the start from the movement in use                                                            |

One person is one mesh: one draw, one more in the shadow. All share a geometry, a material and a program; colours, emblem and
fading travel as one extra matrix with the bones.

## The recorded movement

The real game moves people with recordings from our Game Dev Kits. They are sold and not public, so they live in `private/people/`,
which Git ignores. `import.meta.glob` finds that folder when it is there. Without it the same page builds and people walk with
`plain.ts`. `people.engine` says which one runs: `recorded` or `made`.

**Never commit anything from `private/`, nor anything made from it.** `suit.bin` holds nothing of it.

## Tools

| What                                                      | Command                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Bake the suit (shape in `tools/people/shape.ts`)          | `sh tools/people/bake.sh`                                                                   |
| Pictures in the valley, listed in `tools/people/views.ts` | `. tools/pod/setup.sh; node tools/people/shots.ts [names] [hour=0..2] [ask=plain] [cost=1]` |
| Slide, distance, joint speed of every path                | `node tools/people/measure.ts [paths]`, one place frame by frame: `trace.ts`                |
| Tests                                                     | `node --test test/people/people.test.ts`                                                    |
