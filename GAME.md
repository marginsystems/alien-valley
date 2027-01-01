# The valley game

You step out of a landing pod into a valley nobody has seen. Eight kinds of animals live here, all grown
from this valley's number. Get close, scan them, bring the scans back. Every few minutes a dust storm rolls
through, and the herds know it first: when they stop, lift their heads and run, you run too.

First person, on foot. The look is the one we have: a nature film in low sun. No neon, no purple, no
glowing holograms, no low poly, no cartoon. Things people made look used: painted metal, scuffed edges,
rubber, dust in the corners. One exception, by decision of the owner: the wardens scan in electric blue, like classic
science fiction (`docs/drone.md`).

One round takes 8 to 12 minutes.

1. **Out of the pod.** The door opens, light falls in, three kinds graze in sight.
2. **Scan.** Hold the scanner on an animal. Nearer is faster. Each kind reacts its own way: shy ones run if
   you come fast (crouch), curious ones come to you, some charge. A finished scan fills a page of the guide.
   What the animals leave behind lies in the sand: a shed horn, a hatched egg, a claw. The scanner ticks when one is near.
   Whoever carries one reads that kind twice as fast, and in the pod it stands under the window. Each storm bares more.
3. **The storm.** Heads go up, the herd runs away from it, past you. A wall of dust as high as the cliffs
   comes over the ridge. About a minute later it is here. Outside you last some 15 seconds.
4. **In the pod.** The door shuts, sand lashes the window, shapes pass in the dust. Scans are stored here:
   whoever is caught outside loses what was not brought back.
5. **After.** Clean air, smooth ground without a single print, and new animals that came with the storm.
   After the first storm three more kinds, after the second the giant and the last one.
6. **All eight.** The guide is complete: your valley, its number, your time. Another valley is another number.

## Who builds what

| Folder                                                                                                                     | Owner     |
| -------------------------------------------------------------------------------------------------------------------------- | --------- |
| `src/storm/`, `src/world/`, `public/world/`, `public/storm/`, `tools/storm/`, `tools/world/`, `test/storm/`, `test/world/` | **storm** |
| `src/pod/`, `src/tool/`, `public/pod/`, `tools/pod/`, `test/pod/`                                                          | **pod**   |
| everything else: `src/game/`, `src/animal/`, `src/skin/`, `src/main.ts`, `src/lab.ts`, `index.html`, `tools/film/`         | **game**  |

Stay in your folders. `CONTRACT.md` still says how the valley, the skin and the animals work (metres, Y up,
heading 0 faces +Z, left is +X, strict TypeScript, Three.js 0.187.0, nothing else at runtime).

A round must be repeatable for the film: time only comes in through `update(dt)`, chance only from a seed.
Never use `Date.now`, `performance.now` or `Math.random` in anything that is seen.

## Storm

```js
// src/storm/index.ts
export async function createStorm({renderer, scene, camera, world, quality})  // quality as in createWorld
storm.start({from, warn = 60, hold = 40, strength = 1})
    // `from`: the heading it comes from (atan2(x, z)). It is seen at once, far off over the ridge, reaches the
    // middle of the valley after `warn` seconds, stays for `hold` seconds and then thins out in about 12.
storm.update(dt, eye)      // eye: Vector3. Called before world.update, every frame, also in calm air.
storm.phase                // 'calm' | 'coming' | 'here' | 'passing'
storm.eta                  // seconds until it reaches the eye, 0 when there, Infinity in calm air
storm.at(x, z)             // 0..1, how thick it is at a place now. The animals ask this too.
storm.wind                 // Vector3 in m/s at the eye, gusts included, a light breeze in calm air
storm.shelter              // set by the game, 0..1: the eye is inside the closed pod. No sand flies in the
                           // room, but through its window the storm is seen in full.
storm.sound(ctx, out)      // connects its sound to an AudioNode; muffled by `shelter`. Until then it is silent.
storm.clear()              // calm air at once
storm.dispose()
```

What it does to the valley is part of it: the sun goes from gold to a dull red disc to nothing, shadows fade,
haze thickens, the sky closes, loose sand streams over the ground ahead of the wall, and `world.clear()` when it
passes wipes the prints. `world.light` must follow, because the animals and the pod are lit by it. After
`clear()` everything is as it was.

Budget at 1920x1080 on an NVIDIA L4, quality 1: the whole picture stays under 6 ms in the thickest storm,
the storm itself under 2.5 ms. In calm air it costs nothing.

## Pod

```js
// src/pod/index.ts
export async function createPod({renderer, scene, world, place: {x, z, heading}, quality})
pod.group                  // stands level on its legs, whatever the ground does; `heading` is where the door faces
pod.update(dt, {eye, storm})    // storm: 0..1 at the pod: it shakes a little, dust seeps, lamps flicker
pod.open                   // 0..1, how far the door is open now
pod.door(open)             // true or false: starts to open or close. Takes 2.4 s, with weight, and can turn back.
pod.inside(p)              // 0..1: how far a point is inside, 1 past the threshold
pod.walk(p, radius)        // Vector3 at the feet: pushed out of walls, legs and the closed door, in place.
                           // Returns the height to stand on (ramp, floor) or null where only the ground counts.
pod.solid                  // [{x, z, r}] circles the animals go around
pod.stand                  // {x, y, z, heading}: feet of somebody at the window, looking out over the valley
pod.board({species, stored, carried, eta, from, phase})
    // What its one screen shows. species: [{name, legs, height, found, picture}] (8, picture: canvas or null)
pod.sound(ctx, out)        // door, seal, creaking metal in the storm, hum
pod.dispose()
```

Big enough for one person to stand in, about 3.4 m wide and 3.2 m high, with a wide window on the side away from
the door and the ramp under the door. A machine that could be built: hinges, struts, seals, bolts where forces are.

```js
// src/tool/index.ts: the scanner in the hand, always in the picture, so it has to stand a close look
export async function createTool({renderer, scene, camera, world, quality})
tool.update(dt, {speed, crouch, turn: {x, y}, raise, storm})
    // raise 0..1: from carried low to held up in front of the eye. It sways with steps and lags behind turns.
tool.show({mode, name, share, far, legs, height, note, storm})
    // Its small screen. mode: 'idle' | 'search' | 'scan' | 'done' | 'warn'. share 0..1 of the scan.
tool.sound(ctx, out)       // tool.click(), tool.tick(share), tool.done(), tool.warn()
tool.dispose()
```

Held by a gloved hand if that passes a close look, otherwise strapped to the sleeve of the suit.

Budget: pod and tool together under 1.2 ms, 60 draw calls, 6 MB of files.

## Dates (UTC, 31 December 2026)

|          |                                                                                          |
| -------- | ---------------------------------------------------------------------------------------- |
| by 05:15 | a first version of every function above on `main`, however plain, so the game can use it |
| by 07:30 | the look is there                                                                        |
| by 09:00 | last merge                                                                               |

Small pull requests, merged by their owner as soon as `npm test` and `npx vite build` pass.
