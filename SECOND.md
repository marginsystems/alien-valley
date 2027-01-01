# Second update: drive, see heat, meet others

What comes on top of [GAME.md](GAME.md). [CONTRACT.md](CONTRACT.md) still says how ground, skin and animals work:
metres, Y up, heading 0 faces +Z, left is +X, strict TypeScript, Three.js 0.187.0, nothing else at runtime.
Time only comes in through `update(dt)`, chance only from a seed, never `Math.random` in anything that is seen or shared:
several people stand in the same valley now and have to see the same things.

The look stays a nature film in low sun. No neon, no purple, no glowing holograms, no low poly. Made things look used.

| Folder                                                                                                | Owner                                                  |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `src/ride/`, `public/ride/`, `tools/ride/`, `test/ride/`                                              | **ride**: the crawler                                  |
| `src/heat/`, `tools/heat/`, `test/heat/`                                                              | **heat**: heat view, zoom, animals one can see through |
| `src/people/`, `public/people/`, `tools/people/`, `test/people/`                                      | **people**: the other explorers                        |
| `src/world/`, `public/world/`, `tools/world/`, `test/world/`                                          | **land**: more valley to drive in                      |
| `src/animal/`, `src/skin/`, `public/skin/`, `tools/skin/`, `test/animal/`, `test/skin/`               | **animals** (another team): colours, skin, bodies      |
| `src/net/`, `src/game/`, `src/main.ts`, `src/parts.ts`, `index.html`, `src/page.css`, everything else | **game**                                               |

Stay in your folders. If you need a change elsewhere, name it in your last message, with the exact lines.

## Ride: the crawler of Caldera Run (MIT, our own)

```js
// src/ride/index.ts
export async function createRides({renderer, scene, world, quality})   // loads the model once
const ride = rides.add({x, z, heading})
ride.pos, ride.yaw, ride.speed     // middle of the machine on the ground, heading, m/s forward
ride.update(dt, want)              // want: {drive -1..1, steer -1..1 (left is +), brake, boost, lamps} or null: parked, brake on
ride.near(p)                       // null or {seat}: somebody whose feet are at p can climb in, seat 0 drives, 1 to 3 ride along
ride.seat(i)                       // {eye: Vector3, turn: Quaternion, out: {x, z, heading}}: where the head is, where one steps out
ride.view(camera, dt, {seat, yaw, pitch, chase})  // sets the camera: from the seat, or behind and above the machine.
                                   // yaw and pitch are what the mouse has turned, 0 is straight ahead
ride.solid                         // [{x, z, r}] circles people and animals go around, refreshed in update
ride.keep(p, radius)               // Vector3 at the feet: pushed out of wheels and hull, in place
ride.pack()                        // array of at most 12 whole numbers: all that another computer needs to draw it
ride.follow(packed, dt)            // instead of update, for a machine that somebody else drives: smooth between packets 10 a second
ride.warm                          // [{object, heat 0..1}] for the heat view: motors, exhaust, tyres after a drive
ride.sound(ctx, out)               // engine, suspension, tyres on gravel, doors
rides.dispose()
```

It drives on `world.ground.height`, without a physics engine: every wheel and track unit looks for its own ground, springs and
dampers carry the hull, slopes and stones slow it, large rocks stop it, it can lean but it never falls over or through.
It leaves tracks and dust. Lamps are real lights in the storm. Budget: 8 MB of files, 1.5 ms, 70 draw calls for the first one.

## Heat: a second pair of eyes

```js
// src/heat/index.ts
export function createHeat({renderer, scene, camera, world, quality})
heat.on = true                     // switches over in about a third of a second, never in one frame
heat.amount                        // 0..1 now
heat.zoom = 1..6                   // eased too, the game sets the camera from heat.fov(base)
heat.render(dt, {animals, people, warm, storm, eye})
    // draws the whole picture in place of renderer.render(scene, camera).
    // animals: Creature[], people: Object3D[], warm: [{object, heat}], storm 0..1 at the eye
heat.veil(creature)                // gives a Creature the see-through look
heat.sound(ctx, out)
heat.dispose()

// src/heat/stalker.ts
export class Stalker               // what a see-through animal decides, same shape as Mind in src/game/herd.ts
```

A camera that sees warmth, like the ones rangers use: cold ground and sky in dark greys, living things from deep red over orange to
white, sharp far beyond what the eye can make out in haze, and usable in dust. Feet leave warm prints that fade in some seconds.

See-through animals: in the plain picture light bends through them. Standing still there is next to nothing, a slight swirl at the edges
that somebody who looks closely can find. Moving, it wobbles more. Shadow, prints and dust under the feet are real. In the storm sand
streams around the shape. In the heat view they are as plain as any other animal, and only there they can be scanned.

## People: the other explorers

```js
// src/people/index.ts
export async function createPeople({renderer, scene, camera, world, quality})
const one = people.add({name, look})    // look: {suit, trim, visor: '#hex', patch: integer}
one.update(dt, {x, y, z, yaw, pitch, vx, vz, crouch 0..1, air: bool, scan: bool, seat: null | {eye, turn}})   // every frame, already smooth
one.set({name, look})
one.group, one.head                      // head: Vector3, for the name above it
one.remove()                             // fades out
people.dispose()
```

A suit made in code, worn, believable at two metres, moved by our own movement code from Game Dev Kits. That code and its data are
not public: they live in `private/people/` (ignored by Git) and are found with `import.meta.glob`. A build without them still works, with
the public movement code of marginsystems/threejs-game-rendering.

## Land: more valley

`ground.half` grows from 60 to at least 220, and everything in the contract holds out there: heights a foot or a wheel can trust,
stones, shadows, prints, no seams, no popping. `world.step` in `src/world/index.ts` takes steps within ±250. In `src/world/ground.ts` `stone()` is `middleStone()` within ±60 and the higher of `middleStone()` and `stones.above()` outside it; `middleStone()` is 0 outside ±63.9. Those bounds change together with `ground.half`. `ground.places` lists spots worth a drive: `[{name, x, z, r}]`, six or more, each
one different to look at. The middle of the valley stays exactly as it is. First load grows by 3 MB at most.

## Together

`src/net/` speaks to our relay (`marginsystems/owa-realtime`, PROTOCOL.md). One computer in the room moves the animals and says where
they walk; on the others their own legs do the rest. Storm and hour of the day follow a clock everybody shares.

## Rules for everybody

- Your own branch and worktree, a pull request to `main`. Never push to `main`. Our bot lands it and may push fixes to your branch: fetch and merge before every push.
- Only things made in code, our own MIT work, or CC0. Write each one into `CREDITS.md`. Never MakeHuman, never Mixamo.
- Delete with `rm` and the full literal path, never with a variable in it.
- No GitHub Actions. Browser runs, builds and tests on a Mergestorm machine: `mergestorm run -- <command>`. Pages start muted.
- Look at rendered pictures, near and far, before you call anything finished.
