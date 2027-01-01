# Landing pod (`src/pod/`)

The pod the explorers land in: shape, paint, baked light, door, legs, storm effects, sound and the walls a body meets.
Interface, baking and viewing are in [src/pod/README.md](../src/pod/README.md) and [GAME.md](../GAME.md).

- Pod frame, used everywhere here: metres, the door faces +Z, left is +X, Y is up, 0 is level ground.

## beacon.ts

Soft balls of light at the mast lamp, the door lamp and the open doorway, for thick dust.

- The storm is laid over the finished picture and swallows every lamp after a few metres. So these glows are drawn
  over the storm with a reach of their own: clear at 10 m, a hint at 25 m, gone at 40 m. In clean air nothing is drawn
  (starts at storm .3, full at .85).
- `list`: `at` place, `wide` radius of the ball in metres (it grows by 3 % per metre of distance), `back` how it looks
  from behind (1 not seen, 0 the same from all sides), `k` strength.
- `after`: hung on `scene.onAfterRender` only when the first storm comes, so that it runs after the storm's own hook.
  It calls the hook it found first. It skips cameras that are not perspective and pictures drawn into a render target,
  and puts `autoClear` and `info.autoReset` back.

## board.ts

The pod's one screen: a paper-like panel with a weak light behind it, 1024 x 640.

- Two sheets, so that a change fades over.
- Left: eight cards, four by two. Right: the weather and what is stored.
- The dial is seen from above, north up. The wedge shows where the storm comes from (`from`, radians).
- `update(dt, near)`: draws at most every .25 s, only while somebody can read it and only when the last fade is over.

## build.ts

The pod as the renderer sees it: few draws, baked light, glass, lamps, moving parts.

- `fine`: bolts and screws (`bin.small`) as a mesh of their own that shares the attributes of the part. Drawn within
  22 m, in the cabin within 9 m, at quality 0 at .55 of that. The whole cabin is hidden beyond 60 m.
- `gather`: several copies of a part as one mesh. A mirrored matrix needs its triangles turned round.
- `readLight`: `light.webp` holds four grey pictures, two by two, one for each way light comes in. As colour channels
  of one picture they would spoil each other.
- `light.json` is `{size, rays, mark}`. `mark` must equal the mark of the model (`pack` in `shape.ts`), otherwise the
  console warns that the light is older than the shape.
- The stored values are cube roots, the shader cubes them. The picture is decoded without colour conversion and
  without premultiplied alpha, because these are numbers and no colours. Quality 0 reads it at half size. If the file
  is missing, a single point stands in.
- `cabin.castShadow` is false, because the shell already throws the cabin's shadow on the valley. `cabin.userData.own`
  keeps the cabin in the pod's own shadow map.
- `both`: the two struts always lean alike, so both sleeves are one draw and both rods another.
- Ramp, leg rods and pads are one draw: each leg as long as its ground asks, each pad flat on what is under it.
- `update`: lamps follow the daylight. In a storm the supply dips now and then for .08 to .24 s. The lamp over the
  door grows brighter in dark and storm, it leads home. The bulb at the window (`uBulbK.y`) matters when it is dark
  outside.
- The own shadow map is drawn again when the door has moved by more than .0018 rad (a tenth of a degree) or the sun
  direction by more than .001.

## door.ts

The door as a heavy thing on a motor.

- It breaks its seal slowly, swings, brakes before the stop and gives a little there. Closing ends with a slow pull
  into the rubber. It may turn back at any moment, but never at once.
- `x` runs from 0 (shut) to 1 (open). `UP` .545 and `DOWN` .523 are speeds per second, `PULL` 1.9 per s² the
  acceleration, `SEAL` the first .02 of the travel, `CREEP` .085 per second the speed in it, `STEP` 1/240 s.
- `top`: fast in the open, slow in the seal, and only as fast as it can still brake.
- `sag`: the slab is not quite stiff in its hinges. It lags when the motor pulls and rings out at the stop (spring
  420, damping 9).
- `angle`: radians as the hinge shows them, sag included.
- Events for the sound: `open`, `free`, `up`, `close`, `seal`, `shut`.

## glass.ts

Window, porthole and the glass over the screen.

- `material` is black, so only its mirror and its dirt are seen. Both are added over what lies behind (blending One,
  OneMinusSrcAlpha).
- In a storm new sand runs across the glass. Fine dust on it glows when one looks towards the sun.
- `createScreen`: the sheet of the board behind a dull glass, with a weak light of its own.

## grain.ts

One tiling picture of grain, 512 x 512, made once in code. Pod, scanner and crawler share it.

- Channels: R broad blotches, G fine noise, B scratches, A pits and flecks.
- The result is cached, so the anisotropy given by the first caller counts for all.
- `layer`: value noise that repeats, so the picture tiles.
- Scratches are slightly bent lines that fade at both ends.

## index.ts

`createPod`: puts the parts together. The interface is in the README and in GAME.md.

- `pods`: all pods there are. The scanner asks them how dark it is where it is held.
- `lit(p)`: 0 to 1, share of the sky's light at a point. 1 outdoors, .04 in the closed pod, .38 with the door open.
- `glow(p, win, toWin, room, bulb, toBulb)`: fills in what lights somebody in the cabin: colour and direction of the
  window, the light of the room, colour and direction of the bulb. Returns how far inside the point is.
- `step(p, force)`: true where the ground is metal, so that the game leaves out its own footfall there.
- `slam`: shuts at once. Only for a moment when the game's screen is black. It also kicks the pendulums.
- Gusts push the body with the square of the storm. The legs give a few millimetres (at most about 3.6 mm).

## level.ts

How the pod stands on rough ground: the body stays level, each leg slides out as far as the ground needs, the ramp
turns about the sill until its toe lies on the ground.

- `under`: the highest ground under a pad carries it. Asked at the middle and at eight points on a ring. The ring is
  counted 3 cm lower.
- `y`: as low as the body may sit. Not below the mean ground, no leg pushed in further than `LEG.in`, and the ground
  under the belly at most .26 m above the zero of the pod.
- A pad lies flat on what is under it. The slope is limited to .38.
- The toe of the ramp comes down on the highest point under it, asked at .8, .9 and 1 of its length, with 12 mm to
  spare.

## loose.ts

What moves in the cabin when the storm pushes: two bulbs on cords, a tag at the window, two hand straps, dust from the
joints. Everything comes from `dt`, in steps of 1/120 s.

- `pendulum(long, calm)`: a pendulum in two directions. Weight pulls it back, air and cord calm it, the shaking hull
  pushes it. It stops at .55 rad.
- `events`: what clinks just now, `{of, level}`. `of` 1 is the tag, 2 and 3 the buckles of the straps, `level` is 0 to
  1. At most one every .16 s. `index.ts` plays and empties the list.
- `dust`: 460 grains. Each falls from its own place, spreads and is gone before it starts again. Four of five places are
  in the joints of the ceiling, the fifth is in a row at y 2.75, z 1.21. About one grain in five, by chance, is a small
  cloud.

## marks.ts

The words on the pod, stencilled and printed, on one sheet of 1024 x 2048.

- Fields of 512 x 128, two across, sixteen down, numbered row by row. 0 to 17 are used. `write` in `model.ts` places
  them by number.
- `cut`: the bridges a stencil needs.
- Field 16 is a drawn map of the valley, pinned to the locker.
- The texture has no colour space and is not premultiplied. The shader divides by alpha and squares the colour itself.

## model.ts

The pod part by part, as somebody would build it.

- Order: a skin of plates on a frame, a door on two hinges with a strut on each side, legs with sleeve and rod, a
  cabin with seat, store, desk and window.
- `M`: material numbers. `LOOKS` in `paint.ts` gives each its look, in the same order.
- `LOOSE`: what hangs loose, by the point it hangs from. `long` is the length of the cord. `bulb2` hangs in the upper
  corner of the view out of the window.
- `SHEET`: 2048 points along one side of the baked light.
- `on`: puts something small at a place of the hull, its z axis out of the wall.
- Frames of the walls. Outside left (+X): x runs to -Z, y up, z out of the wall. Outside right (-X): x runs to +Z, z
  out of the wall. Cabin left (+X): x runs to +Z, z into the room. Cabin right (-X): x runs to -Z, z into the room.
- The frame under the plates is seen only in the joints. Behind everything in the cabin lies a closed skin, so that no
  light comes through a joint.
- The heavy band below takes the legs. The corner of a leg looks out at 45 degrees. The window frame is bolted like a
  pressure window.
- Origins of the moving parts: `foot` about the ball joint, the rod points back up the leg. `ramp` about its hinge at
  the sill, lying along +Z. `sleeve` from the hull upwards, `rod` from the door downwards. `door` about its hinge,
  hanging down along -Y, z points out.
- Trim around the window: its hole is the frame's own hole and the two reach into each other. Points within 12 mm of
  the hole are moved 4 mm outward, so the trim lies hidden behind the frame instead of z-fighting with it. This
  happens after building, so that the baked light still fits.
- Trim around door and window is soft where a head might meet it.
- Words lie .2 to .3 mm above the paint, 1.2 mm on the lower band.
- `cushion`: a plate that swells in the middle, with a seam around it. It lies in x and z, y is up.
- `quilt`: a sheet sewn down in squares of about .15 m, soft in between.
- `belt`: webbing along points, flat side to +z.
- The scanner's cradle is at the left end of the desk.
- What is where. Left (+X) outside: service hatch, two gas bottles, cable duct. Right outside: radiator, ladder. Left
  inside: folding seat, net box, locker with the supply box behind it. Right inside: the store. Front corners:
  extinguisher left of the door, control box and first aid right of it.

## own.ts

The pod's own shadow map: only the pod, seen from the sun.

- One point is 3.8 mm at 2048 points (reach 3.9 m), 7.6 mm at quality 0 (1024 points).
- Drawn again when the door or the sun has moved, not every frame (see `build.ts`).
- Meshes that do not cast a shadow are hidden for it, unless `userData.own` is set.
- The scanner uses the same code for its own shadow.

## paint.ts

What the pod is made of, as one material for all of it, and how light reaches it.

- Paint is worn at the edges down to primer and metal. Dust lies where dust would lie.
- Baked per point, how much of the light comes from where. Outside: r open sky, g open ground, b lamp over the door.
  Inside: r through the window, g through the open door, b ceiling lamp, a from the floor, which shines where the sun
  falls in.
- None of these is a colour. The colours are the valley's own (`world.light`).
- `LOOKS`: colour (as on a colour chart), roughness, metalness, how easily the edge wears. The metalness column does
  not reach the shader, which sets metal by kind.
- `splitShadow(fragment, chunk)`: the live shadow map of the valley holds the pod too, but far too coarse for its own
  plates. So it is asked `uReach` (5.5 m) towards the sun, behind the pod, and only what stands beyond shades it
  there. The pod's own shadow comes from `own.ts`.
- `splitShadow` patches the text of the Three.js chunks `lights_fragment_begin` and `shadowmap_pars_fragment`. It
  throws "This Three.js lights in another way, look at splitShadow" when an update has changed them.
- `material.shadowSide` is `DoubleSide`, because the shell is one sheet with a window in it.
- `words`: the same surface for what is written on it, with the define `MARKS` and a polygon offset.
- Strut rods get a minimum of baked light (.34 and .30), because they slide out of dark sleeves.
- Belts are only a few points wide on the baked sheet, so their mip level is fixed.

## plan.ts

Every measure of the pod. Picture, walls, door travel and tests read these numbers.

- `CEILING`: 3.0 m. `FLOOR`: .80 m.
- `ROOM`: what is free to stand in between the seat (left), the store (right) and the desk (under the window).
- `DOOR.half`, `low`, `high`: the opening, .52 m to either side, from .80 to 2.76 m.
- `DOOR.hinge`, `angle`: hung at the top (y 2.86, z 1.46), swings out and up by 1.745 rad, which is 100 degrees.
- `DOOR.leaf`: the slab. `drop` 2.09 m it hangs down, `out` .10 m it stands out, `plug` .08 m it reaches in.
- `DOOR.strut`: from the wall (`foot`) to an ear on the slab (`along` and `out` in the frame of the slab).
- `LEG`: a sleeve fixed to the frame, a rod that slides in it, a pad on a ball joint. The rod goes `in` .30 m and
  `out` .46 m from its rest. `pad` .24 m is the radius of the pad, `ball` .13 m the height of the joint.
- `strut(angle, out)`: where the two ends of a strut are, how long it is and how it leans when the door stands at
  `angle`.

## shape.ts

The toolkit: plates with rounded edges, turned parts, bent tubes, bolts. Runs in Node as well, because
`tools/pod/bake.ts` bakes the light from exactly what the page draws.

- With each part it makes the normals, the distance to the nearest edge (paint wears off there) and a flat layout on
  one sheet for the baked light.
- Outlines are lists of `[x, y]`, counterclockwise.
- `rounded(points, r, n)`: a polygon with round corners. `r` is one radius or one per corner.
- `hullSheet`: the hull as a sheet. `s` runs around it from the middle of the door to the left, `v` up the wall and
  over the shoulder, `d` out of it. Directions: along the wall (nz, 0, -nx), up the wall (-nx sf, cf, -nz sf), out of
  it (nx cf, sf, nz cf).
- `Shop.at(x, y, z, rx, ry, rz)`: nested frames, turned about Y, then X, then Z. Each needs its `done()`.
- `Shop.face`: a frame whose z axis points along the given normal.
- `Shop.tri`: a triangle is always seen from the side its normals point to, whatever the order of its points.
- `Shop.slab`: a plate with its outline in x and y, thick along z, edges rounded by `bevel`. Holes run through.
  `sheet` bends it onto the hull.
- `Shop.box`: x, y, z are its middle.
- `Shop.lathe`: a turned part around y, `[radius, height]` from one end to the other. Corners sharper than a bevel are
  broken by it. Long faces get extra rings, so that wear stays near the edge.
- `Shop.tube`: a bent tube through points. `bend` is the radius of its elbows.
- `Shop.dot`: a fastener has one spot of the baked light for all of it. It is far smaller than the edge of a shadow.
- `tag`: material, distance to the edge, tone, inside.
- `Shop.pack`: lays all parts out on one square sheet and returns plain arrays. Sizes are rounded to 1e-5, so that
  every browser packs alike. Every part lies on the sheet the way it was made, none is turned.
- In `pack` every part gets its own offset in the grain. Fasteners go last, as an index of their own (`small`),
  because from afar nobody misses them.
- `mark`: a fingerprint of the shape. Baked light with another mark is out of date. Any change of the packing changes
  it and calls for a new bake.
- `normals`: the outward normal at each corner of a loop, and how much longer the way out is there.

## sound.ts

Motor, seal, latches, metal in the storm, steps on plates, a low hum. All made here from noise and oscillators.
Nothing plays until `createPodSound` is given a context.

- Motor: the whine of a worm gear over the rumble of a pump.
- `ring`: struck metal. A few partials that do not fit together (1, 2.32, 3.87, 5.21), each dying at its own speed.
- `set({speed, open, far, inside, storm})`: every frame. Speed of the door, distance of the ear, how far inside it is,
  how hard the storm shakes.
- Event `open`: first the latch, then air.
- `creak`: metal under load, a scrape that sticks and slips and sinks in pitch.
- `clink(level, of)`: `of` 1 is the tag at the window (2650 Hz), anything else a buckle (1480 Hz).
- `hiss` is also used by the scanner.

## walk.ts

What a body meets, seen from above, in the pod frame: walls, desk, seat, store, rails, legs and the moving door.

- `reach(angle, r)`: how far in the slab reaches at the height of a body with its feet on the floor (up to 1.8 m). It
  is the furthest out the middle of a body of radius `r` may stand.
- `sweep(angle, r, feet)`: which stretch of z the door leaves to nobody's middle, `{lo, hi}` or null. It opens up from
  nothing before the slab comes down to a head and grows no faster than somebody can step aside, so nobody is thrown.
- `HURRY`: 4.3 m per radian of the door, about 4 m/s at its fastest.
- `aside`: pushed in by the door, a body slides along the slab, past the corner of the doorway.
- Deep in a wall a body goes to the nearest free place: room, doorway or outdoors.
- `solve(q, r = .3)`: moves `q` in place out of everything solid. Returns the height to stand on, or null.
- `height`: beside the ramp and past its toe the step is taken gradually over .25 m, as a foot does.
