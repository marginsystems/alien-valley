# People: the other explorers

`src/people` draws and moves the other players: one skinned suit for everybody, a pose made of joint turns, and what
is laid on top of a stride. Usage, inputs, file overview and tools are in [its README](../src/people/README.md). The
walking engine in `src/people/walk` has [its own page](walk.md).

## body.ts

- `Body`: a pose as numbers. `p` is where the pelvis is, `q` how each of the 22 joints is turned against the T pose of
  `bones.ts`. All turns are in the world, not relative to the parent. So nothing depends on the axes of a bone, and
  poses from different sources can be mixed.
- `REST`: where the joints are in the T pose. Metres, feet near y 0, facing +Z, left is +X.
- `Body.mix(a, b, t)` writes into the body it is called on. That body may be `a`, but not `b`: `slerpQuaternions` of
  Three.js copies `a` into the target first and would lose the turns of `b`.
- `Body.place(P)` fills an array of 22 vectors with the places of the joints. `spots()` makes such an array.
- `Body.turn(i, q)` turns joint `i` and everything that hangs on it.
- `frame(long, hinge, out)`: the turn that brings `long` to +Y and `hinge` close to +X.
- `LIMBS`: the two-bone limbs. The hinge axis at rest is X for the legs and Y for the arms.
- `reach(body, P, name, to, pole, k, soft)` puts the end of a limb at `to`.
  - `pole` is the way the knee or the elbow points.
  - What cannot be reached is not reached. The return value says how many metres are missing.
  - `k` mixes with the pose that is there. The hand or foot keeps its own turn.
  - `soft` is the last share of the limb's length over which the reach eases out.
  - Both elbows bend round the axis that is up in the T pose. That is why the hinge is negated for `arm_l` only.

## bones.ts

- `BONES`: rest pose of the Quaternius Universal skeleton (CC0, see [CREDITS](../CREDITS.md)). Each entry is name,
  parent, place in the parent, turn in the parent. A T pose that faces +Z.
- Places are in metres before `SCALE`.
- Only names and measures are theirs. No mesh and no motion was taken.

## cycles.ts

- Whole strides as tables, for people far away. They are recorded once at the start from whatever engine moves the
  near ones. In use they cost a look-up and two mixes.
- `take(engine, {v, dip, way})` records one kind of step, relative to where the person is. `v` is metres a second
  along `way` (radians), `dip` is how deep in the knees (metres). It is a generator, so that it can be spread over
  frames.
- The last quarter of a table is partly mixed with the end of the stride before it, so that the end runs into the
  start.
- The speeds in `record` and `Far.update` are the ones of `src/game/player.ts`: walk 2.3, run 5.4, crouched 1.15,
  backwards about 1.7 m/s. The dips are `DIP` and `SNEAK` of `motion.ts`. Change them together.

## hold.ts

- How the glove holds the scanner. The glove of `src/tool` is made around the scanner's grip, in the scanner's own
  frame. The same shape goes onto the hand of the T pose. This file is the turn and the place between the two.
- `HAND`: `tool = HAND * hand`. It turns what is known of the right hand in the T pose into the scanner's frame.
- `WRIST_AT`: the wrist joint itself, in the scanner's frame. It lies 34 mm inside the glove, measured from the ring
  at `WRIST.at`.

## index.ts

- `making` and `around`: the strides for far people and the mountains for the visors are generators. They advance by
  one piece a frame, first the strides, then the mountains.
- The paint is compiled with a mesh nobody sees before the first person comes, so that it is ready by then.
- `add({close})`: for a portrait. Always in the finest shape and always there.
- `one.sit(input, inside, reading)`: for our own rider. They have already cleared the hatch, so the pose is solved
  directly at this frame's steering angle, without blending through a walking pose.
- `move`: people within 12 m are updated all the time, so that nobody wakes up only when the head turns. Those further
  away are updated only while they are in the picture.

## mirror.ts

- What a visor mirrors besides the sky: the ranges around the valley. They are looked up once along the ground from
  the first start place and kept as slopes and distances. The light on them is worked out in the paint, so they follow
  the hour.
- `WIDE`, `HIGH`: columns all around, rows upwards. The rows go from `LOW` to `LOW + SPAN` radians above the horizon.
- `survey(ground, {x, z}, data)` fills `data` column by column and yields after every few, so that no picture waits
  for it.
  - Nothing nearer than 260 m counts. A boulder would stand there for everybody, wherever they are.
  - Bytes of a texel: x and z of the ground's normal, `log2(distance) / 13`, and how much of the texel is land.
  - Only the topmost edge of a column is soft, because it stands against the sky. Edges between ranges are hard.
  - The normals are smoothed at the end. A visor is small: broad slopes read as mountains, single ledges as noise.
- `ppLand(r)` in the shader: the light that comes back from direction `r`, and in `w` how much of it is land.

## motion.ts

- `Motion`: one explorer in motion. A stride (recorded or made) carries hips and legs over the ground. On top of it,
  in this order: jump (`fly`), crouch (`bow`), where the eyes go (`gaze`), the arm with the scanner (`arms`), the seat
  (`ride`).
- `DIP`, `SNEAK`: how far the hips go down in a crouch, standing and on the way, metres. `LEAN`: how far the back
  bends then, radians. `STAND`: how much taller somebody stands who waits, metres.
- `LOOK`: per joint, how much of a look it has taken over: share to the side, share up and down. The shares add up
  along the spine, each entry includes the ones below it.
- `place` puts somebody down at once, for the first picture and after a jump in the network.
- `level` decides whether the boots are on the ground of the valley or on a floor somebody built on it.
- `update(dt, i, {cycles, calm})`: with `cycles` the pose comes from the tables of `cycles.ts`. `calm` leaves the pose
  as it was, for somebody nobody can see.
  - `crouch` and `dip` are springs. `dip` is what the knees take of a landing.
  - `tempo`: backwards the recordings only go slowly. Above 1.2 m/s the legs go faster (up to 1.45 times) instead of
    sliding.
  - `wake`: when somebody comes near, the live stride first runs along unseen until it has found its feet. It takes
    over between 0.55 and 0.85 seconds.
- `fly`: the stride goes on underneath a jump, so the boots are where they belong when they come down.
- `bow`: the back bends when the knees do, and the arms go with it.
- `gaze`: chest, neck and head share the way from the hips to where the player looks. The head joint then closes 88%
  of what is left, so the helmet ends up very near the look, but not exactly on it.
- `arms`: the right hand carries the scanner in front of the belly and lifts it before the visor to scan. The
  scanner's frame looks back at who reads it, hence the half turn (`Math.PI`) in its yaw.
- `ride`: in the crawler the seat says where the head is. The rest of the body is placed from the eyes, in the seat's
  frame.

## paint.ts

- One material for everybody. What differs between people travels with the bones, so that all share one program and
  one set of values. The matrix after the last bone (`COUNT`) holds it, column by column: suit colour and fading, trim
  colour and number of the emblem, visor colour.
- `LOOKS`: by material number, the same numbers as `M` in `tools/people/shape.ts`. Each entry is colour, roughness,
  metal, how easily paint comes off.
- Vertex attributes, made in `suit.ts`:
  - `mark`: material number, edge (128 is flat, above is an edge, below is a fold), half the width of the trim stripe
    in units of 0.2 mm.
  - `shade`: share of open sky, then the place on the emblem, where the full range is -4 to 4 radii.
  - `line`: metres to the middle of the stripe and to the next seam, in units of 0.25 m.
- `surface`, by material:
  - Cloth takes the suit's colour, greyer and darker, with the trim on the sleeves.
  - Painted parts are rubbed at the edges down to primer and metal.
  - The emblem is sewn onto painted parts.
  - The dust of the valley lies up to the knees, on everything that looks up, and in every fold.
- `depth`: the shadow thins out together with its person. It discards the same pattern of pixels as the material
  (`thin`).

## patches.ts

- `patches()`: eight emblems of the expedition's teams, drawn once in code. A dark round cloth, a border in the trim
  colour, a sign. The texture holds no colours: red is the light parts, green the parts in the trim colour, blue where
  the emblem is.
- `signs`, by number: 0 hills and a sun, 1 somebody on long legs, 2 a compass, 3 a shell, 4 dunes, 5 a leaf, 6 a track
  in the dust, 7 two moons on their way.

## plain.ts

- Movement without recordings: the public walk and run of `marginsystems/threejs-game-rendering` (MIT, in `walk/`).
  That code knows only flat floors. This file lays it onto rough ground.
- `FIX`: the way from the T pose to the pose in which `walk/` counts from zero, arms and legs straight down.
- `Stride.read`:
  - The hips ride on a smoothed floor (mean of five points), each boot looks for its own.
  - A boot in the air clears what lies between its last place and the next one.
  - The hips sink for bent knees, and further to give room to the leg that has to reach down.

## plan.ts

- Measures of the suit that shape, movement and tests share. Metres, in the T pose of `body.ts`, left side.
- `SOLE`: the outline of a boot's sole. Each point is: out to the side of the ankle, height in the T pose, ahead of
  the ankle, share of the toes (0 to 1). The sole lies at -0.022, so in the T pose the floor is 22 mm below y 0.
- `bindPose`: the pose the suit is made in. The arms hang a little away from the body, elbows and knees are slightly
  bent, so that cloth has the shortest way to every other pose.
- `HALF`: extra bones at half the angle, where a sleeve or a trouser leg bends. `BONE` numbers the bones of the skin:
  the 22 joints, the half bones, then the scanner.
- `drape(body, P, out, held)`: what each bone does to the suit in a pose, as a list of matrices. With `held` below 1
  the scanner is shrunk away.

## stand.ts

- `stand()`: the skeleton as Three.js bones in the T pose, with plain boots on it. Recorded movement needs it to
  measure a body. The boots are only the outline of the soles, bound to foot and toes.

## steer.ts

- `Steer`: which way the hips face, from where somebody looks and where they go. Nobody runs sideways like a crab. The
  hips turn towards the way as far as chest and neck can make up for it (1.02 radians).
- Going back, the hips stay square (within 0.55 radians) and the legs step backwards.
- Standing, head and chest turn first. The feet follow when that gets uncomfortable (0.9 radians), or after a moment
  (more than 0.35 radians for 1.4 seconds).

## suit.ts

- `unpack(buffer)` turns `public/people/suit.bin` (made by `tools/people/bake.ts`) into one geometry for everybody:
  all points, and three lists of corners behind each other: near, middle, far. It runs in Node as well.
- Format of `suit.bin`, little endian:
  - A uint32 with the length of the JSON that follows. The JSON is padded with spaces to a multiple of 4 bytes.
  - The JSON: `points`, `corners`, `parts`. A part has `name`, `at` (first point), `points`, `twin`, `band` (half the
    width of the stripe, metres) and `lods` (three pairs of first corner and count).
  - Then the arrays: position uint16 x3, normal int16 x3, line int16 x2, corners uint16, mark uint8 x3, bone uint8 x4,
    weight uint8 x4.
  - Positions span 2.1 m over 65535 steps. x and z start at -0.7 m, y starts 1500 steps below 0.
  - A `twin` part is stored for the left side only. Loading mirrors x, swaps the left and right bones and turns the
    corners round.
- `lapParts`, `sleeveParts`: our own explorer in a seat is drawn from the eyes without ever looking into the helmet.
  In the near list come first the legs, then the left sleeve, then the right one, then all the rest. The order
  matters: `seated` holds how far to draw, and the right sleeve is last so that it can be left out while the scanner
  takes the right arm.
- `PATCH`: radius of the emblem in metres, `arm` (.034) on the shoulders and `back` (.074) on the pack.
- The place on the emblem is in units of its radius, 4 is far off. It sits on both shoulders and on the back of the
  pack. On faces of the pack that do not look back, a point is sent off to its own side. Otherwise a slice of the
  emblem shows at the corner.
