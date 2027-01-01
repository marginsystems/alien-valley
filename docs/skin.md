# Skin

`src/skin/` makes the material for animals grown by code, their eyes and their shadow material. It also works out,
once per body, how folds and scales lie on it. What a geometry and `plan.skin` have to bring is in the "Skin" part of
[CONTRACT.md](../CONTRACT.md).

Everything is laid out in the rest pose, in metres, in the frame of the animal: x left, y up, z forward.

## index.ts

- `createSkin({plan, light, renderer, laid, twin})`: `light` is `world.light`. There are three kinds: hide, scales,
  smooth.
- `skin.fit(geometry)` is optional. It does the layout now instead of in the first frame.
- `laid` is optional: the layout from `layOut(plan, body)` in `fit.ts`, made in a worker. It is only used if
  `laid.vertices` equals the vertex count of the geometry. Otherwise the page lays the body out itself, which takes
  seconds.
- `twin` is another skin of the same body. The new skin shares its layout and keeps only its own colours and wobble.
  It also takes over `twin.laid`, or the page would work out for seconds what the worker already did.
- A skin made with `twin` does not dispose the shared layout textures. The first skin owns them, so it has to live
  longest.
- `skin.update(dt, {jiggle})`: `jiggle` is in metres, in the axes of the animal (left, up, forward).
- `skin.ready(geometry)` hands the layout of a body to the graphics card before anybody looks at it.
- `createSkin.ahead({renderer})` asks for the shaders of the relief maps all skins share. Call it before anything else
  is there.
- `depth`: every mesh gets its own depth material (`customDepthMaterial`), so its shadow wobbles along with the flesh.
- `fits` is keyed by the position attribute. Lighter versions of a body share that attribute object and so share the
  layout.
- `plainNumbers`: attributes may be packed into normalized bytes or shorts, the layout wants plain 0..1.
- `FOLDS`: per kind the length of a fold and its depth, both in units of `plan.skin.grain`, and how much of it shows
  on open skin away from joints. The last one grows by up to 1.4 for hip heights from 1.5 to 5 m: big animals carry
  more loose skin.
- `skinStyle`: runs from cobbled like a rhino to finely wrinkled like an elephant, chosen by the seed.
- `skinLegs`: x is how dark the lower leg is, y how much joints and toes harden. The arched legs of a crab are nearly
  armour (1).

## eye.ts

- `createEye`: the material for an eyeball on a unit sphere, pupil towards +Z. The cornea is the sphere itself and
  mirrors sky and ground. Behind it the view is bent as in water (`ior` 1.376) and meets the iris on a flat disc
  deeper in the eye.
- `eyeShape`: the shape of the pupil belongs to the species, so it comes from `skin.eyeSeed`. The iris is different
  for each herd mate and comes from `skin.seed`. Shapes: 0 round, 1 upright slit, 2 bar. A sandworm always has the
  slit.

## face.ts

- `faceUniforms(plan).set({frame, orbits, nose})` marks the face of the actual rest pose. `plan.head` alone is not
  enough: eye placement moves to clear the bridge of a narrow skull, and a bill has its nostrils on top.
- These few values ride with the body, so they are there on a phone with little memory as well.
- `faceMarks`: all lengths are in units of one skull (`skinHead.x`). Both sides share the large markings, single
  follicles break their edges. Edges fade across a pixel instead of aliasing.

## fit.ts

No Three.js and no DOM, so it runs in a worker and in Node. It has two results:

1. `along`: metres travelled along the grain, one number per vertex. Its slope follows the grain as well as a single
   number can, so folds, stripes and the rings of a horn run across the body wherever it bends.
2. Scales: every scale has its own place on the surface. They grow outwards from the back in rows that follow the
   grain, change size with the place on the body and settle against their neighbours. The shader finds them through a
   perfect hash: a small cell of space knows the scales in it, at most eight.

Preparing the mesh:

- `weld`: vertices in the same place (within 1/20000 m) count as one, so a split seam does not cut the body.
- `link`: head, muzzle, eyes and feet are finer pieces of mesh that overlap the rest without touching it. Every vertex
  on such an edge is tied to the nearest vertex of another piece, so the way along the body goes on there. It returns
  pairs of vertices. A piece whose edge finds a partner for 80 percent or less, like a sail that only stands on the
  skin, is not tied.
- `turn` in `link` finds edges: around a vertex inside the skin every neighbour is once the next and once the last, so
  the sum cancels out. At an edge it does not.
- `measure`: least squares for `along`, by conjugate gradients, started from a walk over the mesh.
- `horns`: 0 where a horn or claw leaves the skin, 1 at its tip.
- `limbs`: 1 at the toes, 0 where the leg meets the body, measured over the skin to the nearest toe.
- `loosen`: skin is loose around a joint, not only in it, so the creases are evened out over the flesh around them.
  Every cell counts once, however fine the mesh is there.
- `legLength`: an arched leg is much longer than its hip is high, so the lengths of its bones count, not `plan.leg`.
- `face` in `fitBody`: what lies within about a head's length of the nose. The nose is the foremost point near the
  middle plane.

Placing the scales (`placeScales`):

- Sizes come first, and never more scales than the tables hold (`most`, 60000; ids are 16 bits and 65535 means none).
  A giant gets larger scales instead (`grow`).
- `scaleKind` returns the size as a multiple of `plan.skin.grain`, and the look: overlap, keel, squareness.
- `stride` walks over the surface from a triangle in a direction and turns with the surface. It returns false at an
  open edge.
- `beyond`, `mixed`: each bin remembers its largest scale and the cube of space it holds, so a bin too far away is
  skipped. Several cubes can share a bin. Such a bin is `mixed` and always looked through.
- `taken` is a cheap test before the walk: is there a scale right where this one would go?
- `WAYS`: the six neighbours of a scale: beside it, and in the rows before and behind it, half a scale over.
- Order: start on the middle of the back; then wherever that growth did not reach; settle for four rounds; merge two
  that ended in one place and fill holes that opened; let small ones (`shrink` .6) settle in the gaps where rows meet
  and where large scales border on small ones; last, let scales grow by up to 1.3 where rows drifted apart, until they
  touch again.
- `pack` lays what is asked for every pair of neighbours side by side in memory, bin after bin, in the order of the
  lists.
- `styleOf`: small beads as on a monitor lizard, pointed keeled shingles, or broad plates as on a crocodile.
- `shapeOf(lap)`: how far a scale reaches from its middle, in its own size, to the front, to the back edge and to the
  side. The same numbers stand in `skScales` in `shader.ts`.

Data for the graphics card:

- `layOut(plan, body)` is for a worker: everything `createSkin` would work out in the first frame. The result may be
  posted. Its big arrays are listed in `buffers`, for the transfer list.
- `data`, four floats per vertex: `along`; horn tip, or limb where there is no horn; scale size or looseness; face.
- `spots`, one RGBA32UI texel per scale, `SPOTS` (256) to a row. x: place x and y, 16 bits each. y: place z and size,
  16 bits each. z: turn, overlap, keel, squareness, 8 bits each. w: chance, how far up the back, chance, chance, 8
  bits each.
- `lists`, one texel per cell slot, `CELLS` (1024) to a row: up to eight scale ids of 16 bits.
- `hash` is hash and displace: every cell gets a slot of its own, found with two reads (`shift`, then `lists`).
- `SPOTS`, `CELLS` and `mix32` have copies in the shader text of `shader.ts`. Change them together.
- `scalesAt` and `scale` do the same lookup as the shader. They are for tests.

## maps.ts

- `reliefMap`: relief maps that tile without a seam, drawn on the graphics card when a kind of skin is first needed,
  1024 dots a side. They are kept per renderer and never disposed with a skin.
- Channels of a relief map: red and green are slope, blue is height, alpha is slope squared. Because of alpha the
  small mip copies still know how rough the surface was.
- `reliefs.hide`, elephant and rhino: a net of narrow grooves around flat cushions, finer nets on the cushions, and
  long wrinkles that wander across. Many borders are missing on purpose, so the net never looks like a honeycomb.
  Scales use this map as well.
- `reliefs.smooth`, toad: warts of many sizes, each with a pore, on skin of fine grains with thin lines between them.
- `across` (`TILE`): the width of a tile in grains. `steep` (`STEEP`): the slope that full red or green stands for.
- `askReliefs` has the two shaders of each map made in the background, long before they are needed.
- `noiseBlock`: a block of noise that tiles, 48 dots a side, for everything soft: pigment, dust, the edges of a
  pattern. Red and green are two soft clouds, blue is the distance to the nearest cell point (for spots), alpha is a
  finer cloud. There is one block for the page; a `size` given after the first call is ignored.

## shader.ts

- `vRest` keeps the place of a point in the rest pose however the bones move. The slope found there is turned into the
  picture by `vTurn`, the same matrix that turns the normal.
- `jiggle`: soft flesh stays behind. `skinJiggle` is given in the frame of the animal, which is the frame of the rest
  pose, so it has to go in before the bones.
- `worldPars`: light from the world, shared by skin and eyes.
- `skyPars`: the part of the sky a surface sees comes from the environment map, the part of the ground from the sunlit
  ground (`groundColor`), never both.
- `skinSurface` replaces `<color_fragment>`. It works out colour, slope, roughness and occlusion in one go.
- `skinSky` replaces `<lights_fragment_maps>`.
- `skinScan`: the sheet of light of the scanner. It travels along the body at rest, from tail to head, and leaves thin
  rings that fade behind it. x: where it is (rest z), y: how bright, z: metres between rings, w: metres until a ring
  is gone.
- `splitShadow`: Three.js multiplies the shadow into the colour of the light. Here the shadow is handed over by itself
  (`skShade`), so its edge can turn red. It is looked up a little towards the sun where the skin faces away
  (`skReach`): light crosses an ear or the rim of a limb, not a whole animal.
- `splitShadow` replaces exact text in the Three.js chunks `lights_fragment_begin` and `shadowmap_pars_fragment`, and
  throws when it is not found. The second chunk may already be changed by `src/world/sun.ts`; the text must match in
  both cases.

## surface.ts

- `surfaces`: the layout is either loose skin or rows of overlapping scales, and a coat can use either. Which coat it
  is (`fur`, `feathers`, `shell`) is a uniform (`skinMapSize.z`), not a define, so the valley still needs only three
  skin programs.
