# The crawler (`src/ride/`)

A vehicle to climb into and drive: measures, driving, copies over the network, model, bones, paint, lamps, cabin,
sound, ruts and cameras. Interface and how it is used: [src/ride/README.md](../src/ride/README.md) and
[SECOND.md](../SECOND.md).

- The machine is CR-07 of our own game Caldera Run (MIT). See [CREDITS.md](../CREDITS.md).
- C stands for Caldera metres, the unit of its drawings. One C is `K` = .7 m here.
- Hull axes: Y up, Z forward, X to the left. The origin of the hull hangs `REST` (2.436 m) above flat ground.

## boarding.ts

The way of the eye up the ladder and into the cabin, and back.

- A cut on either side of the sealed hatch keeps the eye entirely outside the hull or at the seat. Only the traverse
  on the ladder is continuous.
- `BEGIN` .12, `TOP` 1.68, `END` 1.92: seconds. The eye is on the ladder from `BEGIN` to `TOP`, then at the seat, and
  at `END` the climb is over. The way out runs backwards.
- `away`: the camera stands further off on a narrow phone, so that both handrails fit into the picture.

## cabin.ts

The cabin as one sees it from inside: window posts, the nose in front of them, a worn dashboard, four seats.

- Lengths in C, hull axes. The floor is the bottom of the hull. The roof is about 1.5 m (real metres) above it, a
  little higher than the shell, so that a driver sees the sky (window top 2.17 C, roof 2.30 C).
- From outside none of this is drawn. From inside the shell of the hull around it is left out (`CABIN` in `model.ts`).
- `WINDOWS`: corners from below at the left on round. `wiped` is what lies behind the wipers.
- `pillow`: a padded body, a box with round edges, `n` steps around each edge, two on phones.
- `rail`: an outline of `[z, y]` drawn out along x.
- `beam`: a beam or a pipe from one point to another.
- The side windows reach down to the knees, so that one sees the wheel.
- The nose is lower than the real one, so that the ground is seen earlier.
- Sliders for the feet on the dashboard: two rows, one slider for each foot, front on top.
- `axis`: steering hub, spring bellows and the driver's two grips share one axis.
- The raised deck closes the open gap to the running boards.
- `ladders`: through full droop and steering the tracks stop at .74 C to either side of the middle, which leaves a
  clear lane to both hatches. The rungs meet the vertical hand rails.
- `film`: the panes from inside with the dust on them. `at` is the place in the pane in C, its z is 1 where the wipers
  have wiped.
- `wheel`, `needle`, `slider`: moving parts, each in the axes of its own bone.

## dials.ts

Enamel gauge faces for speed (mph) and load (percent), in one atlas of 2048 x 1024.

- The needles are live bones, see `rig.ts`.
- +X is left from the seat. A positive angle sweeps clockwise. The whole sweep is 4.4 rad.

## drive.ts

How the crawler drives. Numbers in, numbers out, no Three.js, so it runs in Node too. The README tells the principle.

- `STEP`: always 1/120 s. What is drawn lies between the last two steps.
- `IP` 13, `IR` 5: inertia over mass in m², pitch and roll. `STIFF` 5.2 is the spring, `W` its own beat, about 1.1 per
  second.
- `RIM`: where the outline of a tyre is sampled, `[way along it, how much lower the tread is there]`, in metres.
- `KEELS`: what hangs low between the feet, differentials and belly. They slide over what they touch.
- `S`: slots of a state that is drawn between two steps.
- `place`: first the plane through the four tyres, then 360 steps of the springs, so it stands still and settled.
- `world(x, y, z)`: a point of the hull (metres, hull axes) into `wx`, `wy`, `wz`.
- `reach`: how high the middle of a tyre, or the pivot of a belt, must be over the ground there. Fills `lean` for a
  belt.
- `springs(along, across, still)`: one step of the hull on its springs, with the pushes from driving along and across.
- In `springs` the swing axle carries the hub sideways as it drops.
- In `springs` a foot rides up on things with at most 6 m/s, it does not jump on them. What is higher at once is a
  wall, and `walls` pushes the machine out of it. A foot falls when the ground falls away and never goes below it.
- No spring gets shorter than its stop. There the hull is carried up with the foot. The bump stop carries position,
  but only part (.76) of the unsprung hub's upward impulse reaches the much heavier cabin above the damper.
- `parked`, `rub`: a swinging axle carries the tyre sideways. Over the edge of a stone that kicked the hull again and
  again, and a parked machine hopped for ever. A tyre that stands keeps its place on the ground, so .6 s after standing
  still the contact points are held and the swing is rubbed away. The rocking after braking stays.
- `stop`: something hard under the hull. It is lifted out and loses the speed with which it came down.
- `walls`: rocks that are too high. The outline of the machine is asked at a few points and pushed out where it is
  inside one. The differentials hang low in the middle, the bumpers high over the ground.
- `ground.solids`: what stands in the land and is no height, like the feet of the arch. Circles against the outline
  seen from above.
- The end of the world is a slope nobody gets up, 3 m inside `ground.half`.
- `ahead(dir, far)`: free way in metres, tyres and differential against what is too high for them.
- `shove`: tyres, arms and dampers take some of a hit. The machine stops within a few hundredths of a second, not at
  once.
- Steering takes a moment, comes back faster than it goes, and gives less lock the faster it drives (at most 5.4 m/s²
  sideways).
- The motors carry the slope as well, as far as their strength and the ground allow.
- What a tyre has to climb in the next .34 m costs speed, because hubs do not jump.
- A rock ahead that is too high: it is braked hard before it (24 m/s²) instead of stopping dead in it.
- At a crawl the belts help to turn by running against each other.
- `update(dt, want)`: any `dt`. Whole steps are done, the rest waits. After a long pause (over .1 s) it goes on where
  it was. Settled and without a wish it works nothing out.

## follow.ts

The crawler over a network. Only the way over the ground travels, springs and belts of a copy work on its own ground.

- The driver sends `pack` about ten times a second. Everybody else feeds what came to `Follow`.
- `LATE` .16: seconds a copy is drawn behind. `MOST` .55: seconds it goes on by itself when packets stay away.
- `pack`: ten whole numbers.

| Slot | Meaning                  | Unit                                 |
| ---- | ------------------------ | ------------------------------------ |
| 0    | time                     | ms                                   |
| 1, 2 | x, z                     | mm                                   |
| 3    | heading                  | 1/10000 rad                          |
| 4    | speed                    | mm/s                                 |
| 5    | slip to the side         | mm/s                                 |
| 6    | turning                  | 1/10000 rad/s                        |
| 7    | steering                 | 1/1000 of full                       |
| 8    | switches                 | 1 lamps, 2 brake, 4 boost, 8 blocked |
| 9    | how hard the motors work | percent                              |

- `REACH`: the largest value for each slot, for instance 1000 m for x and z. More than that is no packet of ours.
- `take(p)`: takes a packet once, however often it is called with it. True when the machine was put somewhere else.
- Clocks: the shortest way of any packet tells the two clocks apart. If all packets get slower, the estimate drifts
  along (.002 s per packet).
- `path`: where the packets say it is at a time. A curve through two of them, or on from the last one, slower and
  slower.
- `err`: what was foretold wrongly melts away without a jolt.

## hands.ts

The explorer's gloves on the rim, on the grab handles and on the ladder rails.

- The scanner's sewn glove fits them all. Keep its baked knuckles and palm on the grip and let the live explorer solve
  the elbows.
- The radius a glove wraps is 18 to 22 mm: rim .026 C, grab handle .029 C, ladder rail .0285 C. The two fixed grips
  use the same section.
- `atWheel`: turns the higher wrist inwards, so that the knuckles stay in line with the arm.
- `atBrace`: fixed grips of a passenger, with the same wrist solver as the driver.
- `onRails`: the climber locks one glove to the rail, reaches above it with the other, then transfers the weight. Both
  hands travel with a moving crawler.
- `makeGloves`: uses the same buffers for sleeve and glove as the scanner (`glove.bin`), but a draw range of its own.
  So switching the view cannot change the tool in the hand. In the cabin the sleeve is left off (`SLEEVE` in
  `src/tool/shape.ts`).
- The shared buffers belong to the scanner and are meant to be freed with it. `dispose` calls `g.dispose()` all the
  same, and Three.js then deletes them on the graphics card. They are uploaded again when the scanner is drawn next.
- `seal`: a pressure ring that closes the seam between the glove and the climbing sleeve or the animated forearm. Its
  axis is the actual wrist.

## index.ts

`createRides`: all machines, who sits where, climbing in and out.

- Way through the folder: `plan.ts` measures, `drive.ts` driving, `follow.ts` the same over a network, `model.ts`
  parts and bones, `rig.ts` from the drive to the bones, `paint.ts` materials, `trail.ts` ruts and dust, `lamps.ts`
  light, `view.ts` cameras, `sound.ts` sound.
- The valley's picture of bodies from below (`src/world/contact.ts`) needs only the coarse mesh. So `visible` of the
  others is a getter that answers false while the scene is drawn with an override material.
- `hot`: plain bodies where the machine gets warm, for the heat view. Never drawn otherwise.
- `gain`: how hard it speeds up or slows down, for the heads of those who sit in it.
- `heat`: motors warm up with a time constant of 14 s of work and cool with one of 110 s. Tyres follow the way they
  make, 40 s.
- `to`, `from`: between the world and hull axes in C, flat (x and z only).
- `near(p, taken)`: somebody beside it can climb in. `taken` are the seats that are not free.
- Getting out is on one's own side, unless a rock stands there.
- `keep`: one can stand under the hull, unless it hangs lower than 1.85 m over the feet.
- `tidy`: lamps, ruts and dust belong to all machines together and are updated once per frame.
- The far shape is used from 75 m, with 6 m of play so that it does not flicker.

## lamps.ts

The lamps of the crawler: two real lights, and glows in thick dust.

- The two real lights belong to whichever machine with its lamps on is nearest: the nose throws a beam, the bar on the
  roof floods what lies around.
- In thick dust each lamp also has a ball of light, laid over the storm like those of the pod ([pod.md](pod.md),
  `beacon.ts`).
- `BALLS`: place (C), radius in metres, which way it looks (1 front, -1 back, 0 the lit dust ahead, also seen from
  behind), red (1) or white (0).
- `BEAMS`: from, to (both C), half the width in metres at the far end.
- `ONE`: glows of one machine. `MOST`: only the 4 nearest machines glow.
- `lampsAhead`: one light more means new shaders for everything. So a page may ask for the lamps before it compiles
  anything, the crawler itself comes later.
- `update(rides, eye)`: `rides` is a list of `{group, shine, glow}`, `shine` 0 to 1 its lamps, `glow` 0 to 1 its brake
  lights. `eye` is where the picture is taken from.

## light.ts

Baked diffuse light for the moving cabin.

- Cycles integrates a unit sky with four diffuse bounces. Mean RGB and first moment are packed for each probe. The
  live light of the valley supplies exposure, direction and tint.
- `cabin.bin`: 15 x 10 x 22 probes of 8 bytes (RGBA, then the direction lobe), 26400 bytes. Both layers lie one behind
  the other along z in one 3D texture.
- The box of the probes starts at (-1.61, .22, 2.04) C and is (3.22, 1.97, 4.86) C large.
- `uPanel`: warm light from the instruments, -1 switches it off.
- `dress` also takes the spot lights out of the cabin's materials. It replaces text in `lights_fragment_begin`. If an
  update of Three.js changes that text, the replacement fails without a message.

## model.ts

The crawler as one body with stiff bones.

- Every part of the drawing (`public/ride`, packed by `tools/ride/pack.ts`) and what is made here goes into one mesh,
  so the whole machine is one draw.
- Three meshes share the bones: the near one, a lighter one for far away, and a coarse one that only throws the
  shadow. The glass is a fourth. It is left out for whoever sits inside.
- Everything is drawn in C in the axes of its part. A bone carries `K`, so what comes out is hull axes in metres.
- `KIND`: how a surface behaves, see `paint.ts`.
- `LOOKS`: colour (as on a colour chart), roughness, metalness, behaviour. The names are those of the drawing.
- `made`: entries are `[geometry, look, matrix, how open it lies]`, the last from 0 to 255.
- `block`: a box whose edges are cut, so that light finds them.
- `lamp`: a round lamp that looks along +Z.
- `arm`, `pole`, `coil`: `end` says to which of its two ends a point belongs. `pole` stands for the two legs of a belt
  in shadows and from afar. In `coil` every ring keeps its shape, only how far it lies between its two seats is
  stored.
- `plan`: where every part goes, `[part, bone, matrix in the axes of that bone, second bone for its far end, slot for
the press of a tyre]`.
- `join(parts, list, take, only)`: `take` says which list of faces of a part is used, or null to leave the part out.
- `CABIN`: the hull around the cabin, in C. From inside these faces are left out. Triangles are tested by their
  bounds. The longitudinal chassis members span the whole hull, and testing the centre of their triangles leaves half
  a steel beam across the deck.
- The view from inside uses the same points with fewer faces.
- `breath`: waits a moment between the steps, so that a page still draws while this is put together.

## paint.ts

What the crawler is made of: paint, steel, rubber and lamps, worn where hands, stones and sand get at it, with the
dust of the valley on it.

- Its light is the valley's own: `world.light`, the sun with its shadow, the sky as environment.
- `BONES`: two bones are enough here. Three.js would read four at every point.
- `body`: makes a material for each machine and one for its cabin. They share one program through the cache key and
  differ in uniforms such as the lamps.
- `bump`: the bump of skin, chips and dust, worked out from how it changes over the picture. Only near by, far off it
  would shimmer.
- `open`: how much of the sky reaches a point. That is the baked share, and the machine itself, which hangs over its
  own legs.
- `glass`: nearly black from outside, with the sky in it and dust over it.
- `film`: the same panes from inside, clear, with the dust that the wipers leave, bright against the sun.
- `swap`: throws when the Three.js shader does not hold the text it wants to replace.

## plan.ts

The measures of the crawler.

- `REST`: height of the hull origin over flat ground in metres.
- `AXLE`: the swing axle hangs from the differential under the belly and carries the hub on its end.
- `UNITS`: the order used everywhere is front left, front right, belts front left, front right, back left, back right,
  rear left, rear right.
- `STEER`: full lock in radians, front .50, rear -.30.
- `PACE`: metres a second, 12.6 top, 15.3 with boost, 5.2 back.
- `RANGES`: 0 stands for automatic, then 4.5, 8.5 and 12.6 m/s. A manual range limits the forward speed that is asked
  for. After a downshift the motors brake.
- `shift(range, key, speed)`: `key` is the code of the key. From automatic, seen from the range that fits `speed`, `]`
  selects the next range up, `[` always engages reduction.
- `BRACE`: centre of a passenger's two vertical grab handles, relative to the seat.
- `swing(y)`, `hubX(y)`: how far a hub at height y (C, in the hull) has swung, and where that puts it sideways.
- `SEATS`: eyes in the cabin (C, hull axes). The driver in front on the left, a second one beside, two behind.
- `DOOR`: where one stands who climbs in or out, to either side.
- `DIAL_MPS`: the end of the speedometer, 40 mph.

## rig.ts

Turns the state of a drive (`S` in `drive.ts`) into the bones: arms, struts, springs, belts and wheels, each from the
height of its hub alone, like the linkages of the drawing.

- `SINK`: .028 m that a tyre presses into the sand instead of going flat.
- The bones lie in one texture, as Three.js wants it, but are written straight into it. `skeleton.update` is therefore
  empty.
- `link(i, from, to, side)`: a frame that starts at `from` and looks along +Y to `to`. `side` turns it so that its
  pins lie along Z.
- `press`: these slots of the bone texture are no matrices. They hold up and squash, centre and radius, axis and half
  width of a tyre. Up is the direction in which the ground pushes, as the hull sees it.
- In the cabin: the steering wheel, the needles for speed and load, a slider for every foot.

## sound.ts

What one hears of the crawler.

- Recordings from Caldera Run (our own), played as loops that follow load and speed, and a deep hum made here.
  Everything goes through one place in the world.
- Each recording is decoded once per audio context.
- Compressed air and loose sand are noise from a seed, the same everywhere.
- Inside, the sound takes a way past the place in the world, muffled by a low pass at 900 Hz. There it comes from
  everywhere.
- Parked, the motors go quiet: after 4 s they fade out within 3 s.
- `door`: climbing in or out.

## trail.ts

Ruts in the sand and the dust the wheels throw up. Both are worked out by the graphics card from where and when they
were made, and lie in the valley's own light and haze.

- `ghost`: things that are not solid must not darken the ground in the valley's picture of bodies from below
  (`src/world/contact.ts`).
- `PIECE`: 1 m of rut in one piece. `LASTS`: 150 s until the wind has filled it.
- `most`: 1200, 4000 or 6000 pieces by quality, enough for about 200, 650 and 1000 m of way. The oldest pieces fade
  before their place is needed again.
- `add(x0, z0, x1, z1, h0, h1, s, half, f0, f1, seed)`: from one place to the next, the headings there, how far the
  machine had come, half the width (below 0 it is a belt), how deep it is pressed at both ends.
- `flush`: the renderer empties the list of ranges when it has read them. Until then nothing may be taken out of it.
  With more than 24 ranges the whole buffer is sent.
- `Trail`: what one machine gives off. Called every frame with where it is drawn.
- The front belts leave no rut, the rear ones roll in the same track.
- `end`: a wheel that leaves the ground lets its rut run out over one more piece.

## view.ts

Where the camera sits: on a seat, or on a soft arm behind the machine that goes around rocks and never into the
ground.

- `Soft`: a value that goes after another one like a weight on a damped spring. Neither its place nor its speed ever
  jumps.
- The head gives a little against every push. Fixed steps of .008 s, so it feels the same at any frame rate.
- The neck holds the head up: the eyes follow 72 % of roll and pitch.
- `need`: how far the arm must be lifted so that nothing stands between the machine and the lens. It looks .35 s
  ahead.
- The chase camera moves in fixed steps of 1/120 s between the last picture and this one. It trails by about .2 m at a
  walk and 2 m at full speed. That is what makes fast look fast.
- The clamp to the ground acts only if all else fails, and softly.
