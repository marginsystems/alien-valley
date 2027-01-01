# The opening

Everything before the game proper: the ship falls, crashes, the hatch opens, the walk to the research pod, the first animal, the way to the crawler, the first drive. It ends there. Without this folder the game would start at the pod as before.

| Part                            | What it is                                                                                                             |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                      | The conductor: which picture is drawn, where the camera is, who gets the keys, what is said and heard                  |
| `story.ts`                      | The clock. Every time, every level and every line of the sequence, as curves over seconds                              |
| `plan.ts`, `frame.ts`           | Measures that all parts share, and the way from the ship's frame into the world                                        |
| `path.ts`, `head.ts`, `walk.ts` | How the ship flies into the valley, how the pilot's head moves, how somebody walks in a ship that lies on its side     |
| `light.ts`                      | What lights the cabin: in space, in the cloud, in the valley                                                           |
| `guide.ts`, `flare.ts`          | The way to pod and crawler: a flare over the pod, a lamp on its mast, the voice, never an arrow                        |
| `drops.ts`, `cloud.ts`          | Pod and crawler falling away, the white of the cloud at the panes                                                      |
| `clearing.ts`                   | Where the two crawlers land, and where nothing may grow: trench, landing places, the lane ahead of each crawler        |
| `screen.ts`, `opening.css`      | The spoken line, the skip button, the title card, the words on the first page                                          |
| `host.ts`                       | What this folder expects of the game around it                                                                         |
| `cabin/`                        | Inside the ship: modelled and baked in Blender, one material, nine groups of lamps mixed live                          |
| `wreck/`, `fall/`, `sound/`     | The ship from outside with everything that broke off, space and planet and clouds, voice and noises. Each has a README |

## Course

| Seconds      | What happens                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------- |
| before 0     | First page: the cabin in orbit                                                                 |
| 0 to 14.6    | The view, the first drag, glowing air                                                          |
| 14.6         | Something breaks: lamps fail, alarm, the ship rolls                                            |
| 23.6, 24.7   | Pod and crawler are let go, they land by themselves                                            |
| 23.6 to 27.2 | Cloud. At 25.7, in pure white, the picture changes from the painted planet to the real valley  |
| 30.5, 31.1   | First touch, impact, black                                                                     |
| 34 to 40.5   | Eyes open, stand up                                                                            |
| 40.5 to 43.9 | The hatch lets go and becomes the ramp. From 42 on the visitor walks                           |
| then         | Pod, the first scanned animal, crawler; twelve seconds after somebody takes the wheel: the end |

The visitor looks around the whole time. Enter or the button skips to the crash. Whoever has reached the pod once starts there from then on and finds the wreck where it lies, with the hatch open; "See the landing" on the first page plays it again. Kept in `localStorage` as `alien valley opening`. `?opening` asks for the landing, `?pod` for the start at the pod; a script (`?play`, `?bot`) starts at the pod.

## Why it is the way it is

- **Time only comes in through `update`.** No part looks at a clock or rolls dice without a seed: a script has to get the same picture twice.
- **The change of scene sits in the cloud.** Above it the ship stands still at the origin and the planet turns around it; below it flies along `FlightPath` through the valley that the visitor walks through a minute later. Nothing is loaded in between, and nobody sees the cut because `cloud` is exactly 1 there. Whoever moves `SWAP` has to move the plateau of that curve too.
- **The path ends exactly in `SHIP`,** place and turn, so that the flying ship and the wreck are the same object. A test holds it.
- **The cabin lies tilted,** so the walker of the game would slide through the floor. `CabinWalk` keeps the feet on the tilted plates, holds the walls and lets somebody out only through the hatch.
- **While the ship flies the game stays in its state `title`.** To other visitors in the same valley nobody is there yet. The storm waits, the scanner stays stowed until the pod is reached.
- **The cabin is not lit by the lights of three.** Its lamps were baked one by one (`tools/opening/bake.py`): nine groups, each a grey picture, mixed with a colour every frame. So a lamp can fail, turn red or come back without a new bake, and the light has every bounce in it. The sun is the one real light, with a shadow of its own.
- **Where panels run through each other, the light map must not show what lies behind the joint.** `seams.py` looks from 72 places in the room at every point of the map. Points nobody can see that are brighter than the surfaces beside them are left out by `pack.py`, edges a point wide are dimmed. Without it thin white lines stand at every joint as soon as the cabin is dark.
- **A cheek and a corner of the ceiling beside the hatch reach through the ship's skin.** `pack.py` cuts them at the skin and marks the outer part (fourth byte of `tag`), the vertex shader drops it as soon as the eye is outside.
- **Nothing in the cabin may lie twice in the same place.** `pack.py` takes twins out. Two coplanar plates show as dark combs when the camera moves.
- **Scan coordinates are moved by whole tiles for each loose piece by itself.** A wrap inside of a triangle squeezes the whole picture into it.

## Numbers in `plan.ts`

Metres. The ship's own frame has its origin on the cabin floor below the pilot's head, +X left, +Y up, +Z to the nose.

- `SHIP`: how the wreck lies, nose down and on its left side. The rotation order is YXZ.
- `ROOM.side`: outline of the room (x, y) from floor to ceiling. The hull stays outside of it by `thick`.
- `DOOR`: the leaf is hinged at the sill, falls outwards and becomes the ramp. `port` is the round pane in the leaf.
- `PANES`: corners of the three flat windshield panes, from below left on, against the clock as the pilot sees them. The side panes stand upright in the wall at x = 1.55, their tunnel leads out to x = 1.98.
- `TRENCH`: from where the ship first touched to where it lies. `half` is half its width, `berm` the height of the soil thrown up on both sides.
- `CRAWLER`: where the crawler came down on its own chute.

## Still open in the cabin

- After the crash a thin sunlit line stands on the front cheek of the hatch bay, along the ceiling (`x` 0.95 to 1.55, `y` 2.05, `z` 1.45). It is not in the baked light: the sun comes from behind on the left, and the distance that the shadow keeps from its caster reaches through the thin ceiling plate. A second plate 3 cm above that ceiling, only for the shadow pass (`casters` in `cabin/index.ts`), closes it.

## Making the cabin again

Blender 4.4, without a window. All of it writes into a work folder outside of the repository.

1. `ship.py` builds the ship from numbers, `props.py` and `decals.py` bring things and lettering.
2. `bake.py light <group>` bakes one group of lamps, `bake.py round <group>` what is mirrored, `bake.py calm` takes the grain out, `seams.py` finds the daylight behind the joints.
3. `export.py` writes the meshes, `pack.py mesh map round scan prop label` makes the files of `public/opening/cabin`.
4. `look.py` renders the same views with Cycles, to hold the game against. `tools/opening/cabin/` shows the cabin alone in the browser, `tools/opening/film.ts` the whole sequence at any second.

## Code

Strict TypeScript, no `any`, no comments, Prettier at 120 columns, imports with their `.ts` ending. What a reader has to know and cannot see in the code stands in this file.
