# The wreck

The survey ship WREN from outside, the trench it ploughed, what broke off, scorched soil, smoke and sparks. What it hands over is described in `../README.md`, its place and all shared measures are in `../plan.ts`.

| File        | What it holds                                            |
| ----------- | -------------------------------------------------------- |
| `frames.ts` | Ship frame and trench frame, both to the world and back  |
| `trench.ts` | The change of the ground: cut, walls, heap at the nose   |
| `solids.ts` | Circles nobody walks through                             |
| `debris.ts` | Where each broken piece lies                             |
| `noise.ts`  | Smooth noise and seeded dice, the same on every computer |

## Frames

- Ship: origin on the cabin floor, +X left, +Y up, +Z to the nose. Three.js rotation order YXZ. `frames.ts` holds the same turn as plain numbers, so that ground and solids run in Node.
- Trench: `u` metres along it from the first touch, `v` metres to the ship's left. The ship's z is about `u - SHIP_ALONG` (35.14). The way out of the hatch is at `u` 34 to 38 with `v` above 1.6: nothing may lie there.

## Ground

- `shapeGround` has to run before the height textures are made. In the game that is inside `onLight` of `createWorld`.
- The two finest grids meet at x = 63, in the middle of the ship. The cut is laid out on the half metre grid, and the fine grid gets what the ground's own curve makes of those points. Anything finer on one side only would show as a step there. Measured: .0023 m before and after.
- The way out stays as the valley made it: the ground at the ramp's end lies .52 m below the sill without any digging.
- Inside the hull the ground is never raised, or it would stand in the cabin.
- The floor of the trench rises from u = 26 on, because the ship lies nose down: its tail would hang a metre in the air over a flat floor.
- Stones of the outer land that stood in the way get size 0, the others move with the soil. Stones of the middle (x below 64) come from a file that cannot be changed here. Small ones stay beside the hull: (59.45, -8.64), (59.77, -8.84), (61.31, -7.07), (59.13, -7.11), (59.76, -6.63).

## Files and how they are made

| File                                | What it holds                                               |
| ----------------------------------- | ----------------------------------------------------------- |
| `index.ts`                          | `createWreck`: loads, builds, says each frame what is shown |
| `load.ts`                           | Opens the packed meshes and pictures                        |
| `meshes.ts`                         | Hull meshes, all debris as one mesh, where the clods lie    |
| `surface.glsl.ts`, `paint.ts`       | The one material of hull and debris                         |
| `scorch.ts`                         | Burnt and ploughed soil, and the ship's shadow on it        |
| `clods.ts`, `smoke.ts`, `sparks.ts` | Lumps of soil, smoke and steam, embers and sparks           |

`tools/opening/wreck/` makes `public/opening/wreck/`:

1. `node tools/opening/wreck/soil.ts <work>/soil.bin` writes the heights around the ship. Only needed again when `trench.ts` changes.
2. Blender with `make.py -- bake <work> 4096 48`: models everything, lays it out on one picture, bakes, packs (80 s on an M4 Max). `make.py -- look <work> hatch,left` draws previews, `count` counts triangles.
3. `press.py <work> public/opening/wreck` compresses the baked pictures, `marks.py` draws the lettering, `surfaces.py` packs the three scans.

`tools/opening/wreck/shots.ts` takes pictures of the wreck in the real valley through `page.html`.

`parts.bin` is gzip: length of the head, a JSON head, then columns. Each column is stored as differences, low bytes before high bytes, because that packs to a third. Rivets come last in each mesh, `coarse` says where they begin, and they are left out from 16 m on.

## Light

- `light.avif` holds two numbers per point, stored as the power 1/2.4: how much open sky it sees (red), and how much light the ground in front of it throws at it (green). The sun is not in there, it moves. Their sum darkens the ambient light, their difference bends the direction it is read from.
- The game's sun shadow is only sharp near the eye and empty a few metres further, so the ship has a map of its own (12.2 m across). It is drawn again only when the sun has moved by .004 rad against the ship. While the ship flies, the matrix follows it and the map stays.
- The map is drawn once while the wreck is made, before anybody draws the hull: a shadow sampler without a depth texture makes the graphics card refuse the whole mesh.
- The hull asks the game's shadow 9 m nearer to the sun, or it would shade itself twice.
- In a scene without lights and without an environment (the ship high up, drawn in a scene of its own) the hull lights itself with the valley's sun and sky colours.
- `scorch.ts` multiplies what the ground has drawn. It knows the sun's and the sky's share, so it can put the ship's shadow on ground that is out of reach of the game's own shadow. The factor is written for the picture as it is at that moment: linear in a render target, display values straight on the screen.

## Traps

- A shape whose faces look inwards is not missing in the game, it shows its far inner side in black. `make.py` turns closed ones and lists open ones. `ring()` of `tools/opening/shapes.py` does this, `kit.py` turns it.
- Detail is read along the two strongest axes and mixed. Choosing one axis per pixel by noise is cheaper, and showed as a woven pattern on the nose.
- The ship's left side is open at the engine even while `broken` is false. It cannot be seen from the cabin.
- The cabin's wall comes closer to the skin beside the panes than anywhere else. `dent()` in `hull.py` bulges the skin there by up to .066 m.
- Faces of the hull deeper than .11 m in the soil are left out of `parts.bin`. If the ship or the trench moves, bake again.

## Measured

Triangles: hull 222,000, debris and crumbs 107,000, clods 20,000. Files 7.95 MB. Graphics memory about 150 MB: scans 67, baked light 45, own shadow 32, lettering and soil 5; a phone takes a quarter of that.

NVIDIA L4, 1920 x 1080, quality 1, milliseconds a frame without and with the wreck: from the ramp 6.3 and 7.7, left side 5.3 and 7.8, at .7 m from the paint 6.0 and 8.0, at the hole 5.8 and 8.9, from the pod 5.8 and 6.2.
