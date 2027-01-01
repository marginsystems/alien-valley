# Animals (`src/animal/`)

A seed becomes a body plan, a skinned mesh and a way of moving. The folder also holds the two kinds of wildlife that
do not walk: the Seyra (a flock in the air) and the Orren (sandworms).

- Axes, units and the meaning of `tone`, `part`, `grain` and `plan.skin` are in [CONTRACT.md](../CONTRACT.md).
- Way of a walking animal: `genome.ts` (plan), `walker.ts` (joints), `flesh.ts` + `relief.ts` (surface),
  `mould.ts` (last corrections), `assemble.ts` (mesh), `lighter.ts` (far versions), `creature.ts` (in the scene).
- H is the hip height `plan.height`, D the trunk depth `plan.depth`, L the head length, all in metres.
- The body is built as the left half only (+X), in the rest pose, and then mirrored.

## assemble.ts

From flesh to a mesh that can be drawn: normals, occlusion, tones, bone weights and the hard parts.

- `Row`: numbers one after the other in a typed array. A plain list would take twice the room and leave a copy behind
  whenever it grows.
- `thick`: how thick the flesh is around each bone. It scales the distances used for the weights.
- `around`: caches, per cube of space, the shapes that matter there, so that shading does not ask all of them. `near`
  is for the surface itself. `about` also knows what stands a hand's width away and is used for the shade.
- `data[q * 14 + 9]`: 14 is `KEY` in `flesh.ts`, 9 is the melt radius of a shape. Change them together.
- `SHADE`, `SHARE`: baked open sky. How much flesh stands in the way along the normal at .018, .05, .12 and .22 H, and
  the weight of each sample.
- `ln`: bones as plain numbers, nine each: bone, start (3), way (3), thickness, kind. Kind -1 is spine, neck and head,
  1 a left leg, 2 a right leg, 0 the rest. Bones of kind -1 run forwards, so the grain is taken against them.
- `side0`, `side1`: the middle of the body belongs to the spine. Otherwise left and right legs tear it apart.
- `tails`: past its root a tail belongs to its own bones alone. Hips that pull at it make it a zigzag.
- `part` x (horn) is decided by the nearest shape: horn where that shape is horn.
- Weight smoothing (8 passes): neighbours even out the weights, so skin stretches instead of creasing. `giver` lists
  who hands on to whom once, in the order of the triangles. `knows` leaves out bones that nobody around a point knows.
- `still`, `fixed`: the head and everything with jaw or lid weight is not smoothed. Lids and lips must stay sharp.
- `ride`: parts along the back ride on the bones of the spine and the tail (and the neck), up to four each.
- `x.ridge === 'sail'`: a skin sail on long spines.
- `x.ears`: rolled up like a tube where they grow out of the head, then they open forwards.
- Swept horns are the first use of the random source seeded with `plan.seed ^ 0x1234`. `sleeve` in `flesh.ts` draws the
  same numbers in the same order for the skin around the horn. Keep both in step.
- `face`: a compact rest frame for the markings of the head (`frame`, `orbits`, `nose`, in head lengths). It is
  measured on the finished skull, because the sockets and nostrils moved since the plan was drawn.
- `tubes`: tubes for claws, horns and spines. `points` is the way, `rad(t)` the thickness, `flat` squeezes one axis.

## burrow.ts

An adult and a young Orren alternate on clear days. A third surfaces three times during a storm.

- `crossings`: `[ax, az, bx, bz]` in valley metres. Both ends lie on open sand, clear of boulders, the pod and the
  circuit of the Seyra. The first one runs across the pan beyond the pod.
- `passage` starts with a tilted arch. A sideways wave travels back along the moving body. Its displacement and
  slope both fall to zero at the holes, so the rims stay put and the tail can slip cleanly below ground.
- `bend` fits the wave to a fixed length, 3.5% longer than the arch. For each of 224 intervals, the squared distance is
  the original squared distance plus the squared sideways step times the squared amplitude. Solve for that last
  factor once per pose and reuse the distance table for all 65 bones. No integration history is needed on a late join.
- Across 2,048 seeds sampled every 1.4 s through 14 s, peak lateral displacement ranged from 4.34 to 8.26 m.
  The largest sampled change in distance between adjacent spine joints was 1.82 mm. The western storm path ends
  three quarters of the way across the spare stretch of sand to keep the young animal clear.
- `arc`: half angle in radians, 1.27 for high passages up to 1.306 for a lift of 23 m. The lower passages need a
  steeper lip to keep the flanks clear of the rim.
- `skew`: a longer climb than fall. The crest is just beyond the midpoint.
- `follow`: outside the arch the way goes on underground along the tangent, so nothing pops at either end.
- `sandPaths`: events alternate adult and young. The adult comes back to the pan in the fifth event and may cross it
  the other way.
- `read`: the head breaks the surface 11 s after the start of an event, because the first billow of sand comes before
  the mouth.

## creature.ts

One animal in the scene: skin over bones that follow its walker.

- `wardrobe`: what all animals of one kind and age share: the body at rest in up to four versions, from full to light.
- With `thrift.on`, `wardrobe` empties `grown.body`. The same `grown` cannot be dressed again after its last user was
  disposed. `wear.keep` prevents that disposal.
- `shade`: shadows and the darkening of the ground come from a lighter body that the eye never sees.
- `contact`: true for the material named `valley contact`, the picture from below that darkens the ground (see
  `src/world/contact.ts`). The draw ranges in `onBeforeRender` let `shade` into that pass and keep `mesh` out of it.
  `onBeforeShadow` has to open the range of `shade` again.
- `mesh.boundingSphere`, `shade.boundingSphere`: must be set by hand. Otherwise Three.js bends the whole body once on
  the processor just to know how far away it is.
- `detail`: picks the version that looks the same from here. `line` is metres per line of the picture at one metre
  distance. The way back to a finer version happens a little late (factor .92), so it never flickers. Its cube sizes
  repeat `steps` in `lighter.ts` and must match them.
- `follow`: `focus` is the middle of the body, for the camera and the shadow.
- `Nursery`: grows animals in workers beside the picture, so that a key press never waits. Up to four workers, and one
  processor stays free for the page. All share one queue: whoever is done takes the next body.
- `fresh`: a new worker for every body, because one that has grown a body keeps hundreds of megabytes.
- `limit`: how many may work at once, for the seconds in which the page and the graphics driver need the processors.
- `worker.onerror`: where a page may not start a worker, the page itself does the work, also what was already asked for.

## flesh.ts

Muscles are round cones and ellipsoids that melt into one another. The skin is the surface of that field: one skin,
finer at the head and the feet, with its own data for shading and weights.

Shapes:

- `KEY` (14 numbers per shape): kind, a (3), b (3), radius at a, radius at b, melt radius, sideways squeeze `sx`,
  `near1`, two unused.
- Kinds: 0 round cone from a to b, squeezed sideways by `sx`. 1 ellipsoid. 2 trunk. 3 a chain of points.
- `near1`: a flattened shape is nearer than its field says. This factor corrects the distance before culling.
- `slope`: smooth through the `marks` of the trunk without overshoot.
- Trunk in `one`: flat flanks, a little squarer than an ellipse (exponents 2.25 and 2.1).
- Hind leg, in the order of the code: thigh, glutes, hamstrings down to the back of the shin, front of the thigh, the
  fold from the knee to the belly, shin, calf, tendon and heel, kneecap.
- Front leg, in order: shoulder blade, upper arm, triceps, forearm, muscle on the front of the forearm, breast, wrist
  (not on pillars).
- Foot bone (`chain` from ankle to ball): deeper than wide and thinnest in the middle.
- Toes fan out, press flat and end in claws. Each toe has a knuckle and the skin the claw grows from.
- `g.hoof`: a cloven hoof is two horn shoes, parts of their own, below a pastern with its two small claws behind.
- `column`: a pad under a pillar and a row of nails round its front.
- Neck: one chain along the bones and one above it, the muscle along the nape.
- `P(x, y, z)`: the head's own frame: x left, y up, z to the nose, all in head lengths.
- Head, in order: skull, muzzle, broad mouths, nose pad, lower jaw, jaw muscle, cheek, cheekbone, brow, beak.
- `top(z)`: height of the bridge of the nose.
- `x.horns === 'crest'`: a casque, a keel that rises from the nose and leans back.
- `sleeve`: horns and ears grow out of the skull, so bone and skin rise around them.
- `x.ridge === 'knobs'`: on two legs the body is thin behind the hips. There the knobs follow it down. `i` counts from
  the tail.
- `tip` of the tail: `field` rounds the midline by `soft` = .012 H. Even a flattened tail must stay several samples wide
  where the rays of the fan attach, so the least radius is .026 H for striders and .022 H for sprawling animals.

Field:

- `one`, `dist1`: between two joints of a chain the way is measured from the planes that halve their bends, so no joint
  shows as a ring. Both functions must give the same distance. `dist1` is the fast one.
- `narrow`, `listed`: the field is asked millions of times. A list names a shape together with the pieces of its chain
  that can be the nearest one there: three numbers each (shape, first piece, end). What a shape needs again and again
  is worked out once, in `C` and `S`.
- `detail`: details cut into the union: mouth, lips, the cleft from nose to lip, nostrils and their rim, lids, ribs,
  spine, neck folds. What stands on the back grows from a low ridge (`crest`).
- `far`, `wide`: details reach no farther than `far` from the plain shape, and lids no farther than `wide` eye radii
  from the eye. A large eye (radius above .06 H) sits deeper, so both grow for it.
- `mouthLine`: in front the line of the mouth rises to a cleft under the nose and falls to the sides.
- The opening of the eye is an almond that lies along the head. The lids have an edge.
- `nostril`: must lie in the skin. From in front of the nose (or above a bill) a ray goes in until it meets it.
- `full`: the field with details and flat soles (below .02 H).
- `eyes`: set where the skin of the bare skull is. On a narrow skull the eye slides down the side, at most 8 tries,
  until both sockets have room.

Surface:

- `boxes`: finer patches. The opening of the eye and the muzzle are finer than the head they sit in. Head cells are
  .009 L, which is about a third of the body cell for most forms (.17 to .6 of it overall).
- `rank`: patches may overlap, as the boxes of neighbouring feet can. The box with the lower rank wins.
- `covers`, `border`: the finer patch owns the interior. One sample moves any of its eight neighbouring cell vertices,
  so `visit` leaves one more cell inside the border that `keep` uses.
- `above`, `below`: how far details may stand out or go in. Blocks farther from the surface are skipped.
- `visit`: coarse blocks of 40 samples first, then 20, 10 and 5, each with only the shapes that reach them.
- The triangles come from surface nets. Four corners of a cell are new, the other four belonged to the cell before.
  Nearly all cells are wholly in or out, and `now + next` skips them early.

## flight-form.ts

The body of a Seyra. Closed rings run from root to tip with a single vertex at each pole. All parts share the same six
bones and one material.

- Bone numbers in `loft`: 0 body, 1 left shoulder, 2 left wrist, 3 right shoulder, 4 right wrist, 5 tail. `rig` in
  `flight.ts` must add them in this order.
- `loft`: `s` is the wing side, 1 or -1, or 0 on the body. The arm carries the wrist. Looking along +Z, the sine goes
  to the animal's left.
- `plumage`: one plumage per valley, four in turn by seed. Colours: flank, back, belly, display, eye.
- `lining`: a dark wrist and a matching band across the flight feathers interrupt the pale lining. Only the lower
  surface gets it, the mantle stays as it is.
- `plan.walk`, `plan.top`: the bird does not walk. `src/heat/veil.ts` uses them as its two speed thresholds.
- Wing: a cambered airfoil. A thick rounded leading edge falls to a scalloped membrane.
- Secondaries (7) emerge from inside the arm. Each has a convex upper surface, and the neighbouring quill covers its
  leading side.
- Primaries (5) are slotted. A pair of streamers has spoon-shaped tips.

## flight-worker.ts

- One body and one set of skin coordinates (`layOut`) serve the entire flock.

## flight.ts

A flight of five Seyra, without any ground gait.

- `flightPath`: `pose(t, i, out)` samples the shared valley clock directly. A late arrival sees the same turn, down to
  the wrist of the last bird.
- `start`: the first crossing is in front of the open pod. A circuit then takes 32 to 37 s at the full radius of 57 m.
- `floor`: clears the highest outcrop on the entire circuit instead of following every bump. The corridor is measured
  12 m to each side, to include the outer wings.
- `rank`, `delay`: V formation. Outer birds trail their leader and catch up on the straight.
- `dx`, `dz`, `ddx`, `ddz`: the path differentiated with respect to the angle `a`, including the changing spacing of
  the outer birds (`spread`, `bend`). `pace` converts tangent and turn to seconds, once.
- `sweep`: folds and feathers the hand during recovery and leaves the leading edge out in the air on the power stroke.
- `tail`: the tail fans trim each bank.
- `createSkin({twin: base})`: the birds share the fit, but each has its own scan and movement uniforms.
- `walker.head`: the heat pass reads the head in world space.

## genome.ts

A seed becomes a body plan: how many legs, how they fold, how long, how heavy, what grows on it. Every number has a
reason in a real animal. Free random numbers grow toys.

- `COATS`: eight families: fox and copper, turquoise, yellow ochre, leaf and olive, carmine, kingfisher, ivory and bone,
  soot with the warning colours of a salamander. Six sRGB colours each: flank, back, belly, markings, horn, and the
  display colour of throat and crest.
- Coats are as muted as real hides, about two thirds of a pure pigment. The low sun and the film curve make any colour
  stronger: a pure green turns to neon at the water. The display colours and the light organs stay strong, so they are what
  catches the eye. `test/animal/identity.test.ts` keeps the families apart.
- A valley deals out families without replacement (`wish.coat`). The seed only chooses the variation within the family,
  so near neighbours never differ by a tint alone.
- `own`: a single draw. Its fraction picks the variation, independent of the family. A second draw would shift all later
  dice and change every known animal.
- `MOTIFS`, `PATTERN`: `skin.pattern` keeps the broad pattern for consumers of `plan.skin`. `skin.motif` describes its
  edge and fill.
- `FORMS`: strider: two legs, tail or neck as the counterweight. runner: light, long legs, gallops. grazer: deep chest,
  trots. crawler: legs out to the side, the back bends with each step. hexer: six legs under the body. strand: eight
  legs under a long back. crab: eight arched legs, knees above the back.
- `grownUp`: hip height in metres. Small ones are common, big ones are rare.
- `wish.young`: below 1 grows the calf of the same animal. All dice fall the same way. What depends on size (`big`,
  `stout`, head, eyes) shifts with it, so a calf can lose the brow horns of the adult.
- `girdles[].bone`: thigh, shin, foot bone. Heavy animals keep them straight, runners stand on long foot bones. Front
  legs carry straighter (factor .945).
- `girdles`: the places where a pair of legs joins the spine, from the back to the front.
- `footOut`: with three or four pairs, neighbours walk in different lanes. `footZ`: arched and sprawling legs fan out so
  that neighbours have room.
- Head, neck and tail balance each other.
- `neck.rise` is in radians above level, `head.tilt` in radians of the nose below level, `head.eyes` counts pairs.
- `skin.eyeSeed`: a herd shares its pupils even when the game varies `skin.seed` for an individual's markings.
- `skin.surface`: must match the layout made in the worker (`src/skin/fit.ts`). Fur lies along the grain of loose hide,
  feathers overlap like scales, plates grow in rows or cover a rigid back.
- `F`: five kinds of skull. `profile` lifts the bridge of the nose, `gape` is where the mouth ends.
- `room(e)`: brow horns and eyes share little room. It is the distance from the foot of the horn to the middle of eye
  `e`, in radii of that eye. Below 1.6 the root of the horn covers the rim of the eye, so the horns go. Below .9 for the
  rear pair, that pair goes.
- `extras.dewlap`: a flap at the throat hangs from the neck and does not hide it. Lizards may wear more, giants none.
- `speed`: speeds follow from size. Animals of any size move alike when the Froude number v² / (g · leg) is alike.
- `name`: endings nobody can say get a vowel: Ithx becomes Ithax, Nokk Nokak.

## lashes.ts

- In a desert the upper lid carries a short fringe. The actual rim is searched in the sculpted half mesh.
- `follow`: a bristle takes the weights of its root, so it follows the lid through the entire blink.
- `out.sheets`: each bristle starts a sheet of its own, so that it is not joined to the lid when `lighter.ts` simplifies
  the far mesh. Bristles thinner than one cell collapse to a line and disappear by themselves.

## lighter.ts

Lighter versions of a body for animals further away and for shadows.

- `lighter`: the vertices stay as they are, only the list of triangles gets shorter. All vertices in a small cube are
  drawn together to the one nearest their middle.
- `sheets`: vertex numbers where a new sheet starts, in rising order. A fan or frill ends in two coincident rims with
  opposite normals. Its faces must never borrow a vertex from each other or from the head.
- `steps`: cube edge in metres for each version. A picture of 1080 lines at 65 degrees shows 1.2 mm per metre of
  distance.

## morphology.ts

A different silhouette for each family. The new surfaces belong to the existing skinned mesh, so the far views, the
shadow and the heat image have them too.

- `panel`: grows from a root (u = 0) to a rim (u = 1), with v across. The normal follows the actual folds. A membrane
  has two faces that meet at its thin edge.
- `shell` (crab, strand): one overlapping scute per vertebra. The lip of each slides over the next as the back bends.
  Its ends and sides disappear into the flesh.
- `frill` (hexer, skink): the rays bend back behind the ears and clear even the rear pair of eyes.
- `tail` of a crawler: a forked paddle, each lobe flattened across the bend.
- `tail` of a strider: a cupped fan. On a short hanging tail the rays open more upwards. Such a tail can hang almost
  vertically, so the fan turns back at the last link (`angle`) and even the middle ray rises away from the floor.
- Giant: a ringed feeding trunk that hangs from the lower jaw and curls up to a damp tip. Keep it behind the nose.
  `src/skin/fit.ts` finds the face from the foremost point near the midline that is not horn. The tip is at z = 1.09 in
  the frame of the head and stays behind only because giants tilt the head down by at least .2 rad.
- Grazers have feelers around the muzzle. Runners have backswept vanes on the cheeks.

## mould.ts

The last hand on the shape: the finished skin is pushed and pulled a little before it is mirrored.

- What stands on one place of the body alone is made here (three or four pairs of shoulders, a crest on the skull, the
  skin that climbs up a horn), so the flesh stays the same for all animals. Left half only, metres in the rest pose.
- `masses`: muscles seen from the side: a way in y and z, how wide, how high.
- `room`: an eye right beside the horn keeps its lids. The less room there is, the lower the cuff of skin.
- `at(x, y, z, o)`: `o[0..2]` is the way of a point, `o[3]` how much sky a groove takes, `o[4]` how thin the skin is.
- `under`, `slim`: from one pair of legs to the next a loin that is drawn in, then ribs that hang. The belly hangs, the
  legs stay where they stand (`leg`).
- Crest: thick where it leaves the skull, a blade at the rim, with folds that fan out from the base.
- Horn: the skin climbs up in a cuff with a few rings, to the same height all round.
- `run`: moves every point and turns its normal along.
- `outline`: where the crest ends (`rim`) and where the skull below it ends (`skull`), seen from the side, as 64 rays
  from inside the head. Corners are rounded off (`round`). Behind its back tip the crest hangs over the neck. There the
  outline is held, so nothing jumps from one ray to the next.
- `browHorn`: place, way and thickness of a brow horn where it leaves the skin, in head lengths. It repeats numbers of
  the brow horn in `assemble.ts`.

## pilot.ts

Lets an animal go about its day: it follows the open ground, stops, looks, trots off again.

- `clear`: which way round a boulder or a ledge. Small stones are for the feet, big ones for the head (from .2 H, fully
  from .55 H). What is close ahead also slows the animal (`w.near`).
- The edge of the valley floor turns it back, unless `w.free` says that it is on its way out.
- `ledge`: how far the ground jumps within .6 H. It counts from a jump of .42 H and fully from .72 H.
- `w.dodge`: the side once chosen is kept until the obstacle is past.
- `towards`: steers to a point. `update` keeps a point on `ground.path` that stays ahead of the animal.

## raise.ts

- `raise`: from a number to a body with its skin laid out. Runs in a worker, or in the page where workers are not
  allowed.

## random.ts

- `seeded`: the same seed always grows the same animal. The order of the draws is part of every animal.
- `bell`: the mean of three draws. It leans towards the middle, like most measures in nature.

## relief.ts

What lies under the skin and shows through: ridges of bone, hollows, edges of muscles, sinews, folds. Each is a line on
the surface that lifts or sinks it. The body itself stays as `flesh.ts` made it.

- `KEY` (12 numbers per piece): a (3), b - a (3), 1 / length², 1 / width², height at a, height at b, group, kind.
- `line`: `high` above 0 lifts, below 0 sinks. It runs out at both ends (`from`, `to`). `fold` makes a sharp crease
  between two soft lips. `gain` sets how much shows, per part of the body.
- A line that jumps to another limb ends there. Lines are cut into short pieces, so that one that fades still has its
  full height in the middle.
- `at`: how far the skin is lifted at a point. Only the nearest piece of a group counts, groups add up.
- `relief` takes `field(x, y, z)`, the bare flesh, and `P(x, y, z)`, a place in the head (left, up, to the nose, in head
  lengths).
- `skin(p, way, far)`: from `far` outside along `way` until the skin is met. Null where the line would only graze it.
- Hind leg, in the order of the code: crest of the hip bone, its corner, hollow of the flank, two grooves between the
  muscles of the thigh, sit bone, three folds in the groin.
- Front leg, in order: spine of the shoulder blade, the hollow behind it, the hollow in front of it, point of the
  shoulder, groove between the heads of the upper arm, elbow, folds behind the elbow.
- Sinews: a groove on each side between the bone and the cord behind it. Heavy legs crease around the joint.
- Sprawling animals: the skin of the flank hangs in long folds from leg to leg. Sprawling and arched legs have cords
  along all three bones.
- Trunk: the arch of the last ribs, where the chest ends and the belly begins. On two legs the edge of the breastbone
  and the hollow behind the ribs.
- `ring(t, a)`: a point round the neck. `a` is 0 at the side and rises to the nape. Folds lie round the base of the
  neck, open towards the nape, and under the jaw.
- `rim(k, a, b)`: arcs round the opening of the eye. Angle 0 points to the nose, a quarter turn up to the brow.
- `calm`: large eyes fill their sockets, so the hollows around them are weaker.
- Head, in order: the bone above the eye, temple, where tears run, folds of the lids, crow's feet, cheek bone from the
  ear to the nose, the hollow below it, front edge of the jaw muscle, its back edge, hollow of the brow, nose bones,
  between the branches of the jaw, corner of the mouth (a pit and the skin that bunches behind it), wing of the nostril
  and the wrinkles behind it, upright creases in the lips.

## rig.ts

Bones from the joints of a walker.

- Every bone is a frame: Y along the bone, X across it (the animal's left). The head has its own axes: X left, Y up,
  Z towards the nose.
- `update`: writes the world matrix of every bone for the pose the walker is in.
- `shut`: the lids are closed when `blink` is in the middle of its way (.5) and open at both ends.
- `l.load > 1`: loaded muscle bulges a little, at most 5 percent.
- `segments`: the start and end of each bone in the pose it is in now, for the flesh and the skin weights.

## sand-spray.ts

- `spray`: seeds the whole burst once. A late observer sees the same sand already falling as everyone else.
- `origin` is x, distance along the passage, time of birth, hole. Hole 0 is the rise, 1 the dive, 2 to 7 a place
  on the ledges of the body.
- `speed` is x, up, along, life in seconds. `look` is radius, alpha, kind (0 dust, 1 clod), random.
- Birth times count from the mouth crossing the surface, in local coordinates with +Z along the line between the holes.
- Order of the bursts: seams of sand shift before the animal is visible, then the main burst, a second lower cloud that
  the displaced air pushes out over the ground, a few clods against the sky with a finer curtain falling back, and small
  streams off both sides of the emerging armour.
- The last puffs ride up the flanks of the tail. Each ledge starts shedding only when the shoulders have reached it.

## sand.ts

Two bursts in a single draw.

- The fine dust catches light from the same sky, bounced ground light and low sun as the animal. Clods fall under
  gravity (4.905 is half of 9.81). Fine spray loses momentum and follows the wind.
- `ledges` holds six places along the spine sampled at seven release times, 0.8 s apart in the local clock. Interpolate
  at the instant each clod breaks free. After that it falls independently of the moving armour.
- `pace`: birth times above 0 are stretched to the time the body needs to pass. They were made for 7.3 s.
- `mesh.visible`: only the trailing dust survives the tail, for at most another 4.2 s. The numbers -2.86, 7.32 and 4.2
  are the first birth, the last birth and the longest late life in `sand-spray.ts`. Keep them in step.
- `mesh.onBeforeRender`: draws only with its own material, not in passes that replace it.

## scree.ts

- Sand pushed out of a hole banks up around the animal, then slumps into the opening and settles.
- It matches the height grid, scans, light and haze of the land without writing to it. The colliders under the herds do
  not change.
- `uPile`: seconds since the mouth crossed, radius in metres, strength 0 to 1.
- The rim trembles 30 times per passage, once for each of the 30 plates (`count` in `worm-form.ts`).

## shared.ts

- `growShared`: a single shared body for a group. The `new Worker(new URL(...))` must stay at each call site, so that
  the bundler can see the literal script name.
- `sharedBody`: winged and burrowing animals have one surface in full detail. The shadow and the contact pass of the
  ground need an independent draw range, so they get a second geometry with the same attributes.

## standin.ts

- Plain ground and plain skin, for looking at shape and motion alone (`?plain`). `src/parts.ts` also falls back to it.

## thrift.ts

- `thrift.on`: on a phone nothing stays in memory twice. Once the graphics card has an array, the page lets go of its
  own copy.
- The page must switch it on before anything is built (quality 0). After the upload an attribute or a picture must not
  change any more.
- `gone`: like `sent`, but uploads at once, so that the page does not carry the picture while it builds everything else.

## walker.ts

How an animal of any build moves. A foot that stands is a fixed point in the world and never moves until it lifts.
Everything above it follows from physics that hold for a mouse and a dinosaur alike:

- Stride, cadence and the share of time a foot stands (`duty`) come from the Froude number v² / (g · leg).
- The push of each standing leg follows Alexander's force curve: two humps walking, one hump running (`q` in `feel`).
  The trunk above each pair of legs is a mass on that push, so weight is computed and not drawn.
- Times scale with `T` = sqrt(leg / g). That is why a giant looks slow and a small one busy.

Input and feet:

- `want`: `gaze` is a point it looks at, `low` 0 to 1 brings the nose to the ground, `call` 0 to 1 opens the mouth.
- `near`: something big close ahead, set by `clear` in `pilot.ts`. It takes up to 85 percent of the speed.
- `spine`: points from the root of the tail to the root of the neck.
- `neutral`: where a foot belongs. At speed the hind feet pass outside the front ones.
- `footing`: height and tilt of the ground under a foot. The foot rests at the height of its middle. The return value
  is how uneven the ground is (highest minus lowest of five points).
- `chooseSpot`: real animals look where they step. Nine places around the wanted one, the flat and free one wins. Only
  where all are too far down or up, at the edge of a ledge, does it look at up to 21.
- `ahead(t)`: where the body will be in `t` seconds with the speed it is about to have.
- `offsetOf`: how much later than the left hind foot this foot lands, in strides. Each pair follows the pair behind it:
  .25 later when walking with two pairs (.4 sprawling), .34 with three, .28 with four, half a stride when running.
  Pillars always keep .25. The gallop has its own four numbers.
- `l.error`: the flat patch chosen beside a rock is the intended landing. At rest the offset `aside` must count as
  right, or the animal lifts the same foot forever.
- `shift`: a new gait is taken up in the air. A standing foot may only be told to leave earlier, never to wait.
- `fly`: leaves gently, crosses fast, is at rest over the ground when it lands. `l.peak` lifts it over stones.

Trunk (`carry`):

- `half`: legs swing wide at speed, so the trunk rides a little lower.
- The belly clears what lies under it and what is coming, not only the ground between its own two feet. The trunk also
  bends for a low landing before it comes.
- `force` is limited to -1.8 g: legs push and cannot pull, so nothing comes down much faster than it falls. `over`: a
  leg is only so long.
- `shift`: over the standing foot, and into the curve.
- `arch`: hind feet forward and front feet back curl the back. Stretched out, it opens.
- `at`, `lateral`: curves through the pairs of legs. `lateral` is the sideways offset: the curve of the path, the sway,
  and the S of a crawling back.
- `rise`: the back at rest, withers a little up, croup a little down.
- `slide`: the shoulder blade slides on the ribs, the hip hardly.

Neck, head and tail:

- `settleHead`: the neck at rest goes up from the shoulders, then over. The rest shape is then bent until it reaches the
  head. The head stays level through the bounce of the body, because the eyes need a steady picture.
- `low`: nose to the ground means as far down as the neck reaches.
- `hangTail`: each piece wants its place in the rest curve and is late for it, the tip most of all. `side` points left
  and the tail points back, so a positive turn about it lifts the tail.
- `most`: a tail is a curve and never a zigzag. Each piece may leave the bend it has at rest only by so much, counted
  from the piece before. The first one turns deep inside the rump, where lagging would show as a step, so it goes with
  the body.
- `live`: breath, blinks, glances, and flesh that arrives a moment later than the bones (`jiggle`). With a `gaze` the
  eyes reach it first, and the head follows as far as the neck goes.

Bones of the legs:

- `follow`: a joint has mass below it. It follows its goal on a stiff spring and never turns faster than a tendon can
  pull.
- `air`: how much of the swing is felt in the lower leg, 0 on the ground at both ends, 1 in between.
- `alpha`: the foot bone. The heel is low when the foot lands, rises as the body passes over and folds in the air.
- Arched legs stand on their tips, the last bone steep, the knee above the back.
- `kink`: straightens the foot bone towards the hip, early and little by little.
- `eff`: close to straight the knee would snap. From 95 percent of the length on it approaches instead, and the hip
  gives the rest.
- `P`: the side the knee bends to is the leg turned by a quarter, so it can never flip when the leg folds up.
- `toe`: toes lie on the ground and trail in the air.

## wildlife.ts

Above and below the walking herds. The heat camera sees the same bodies as the daylight camera. These animals have no
scanner, guide or herd slot.

- `valleyClock`: runs free between snapshots. It nudges the phase to absorb ordinary relay jitter, but takes the shared
  time at once on joining or after a suspension (error above .65 s).
- `startWildlife`: no work on the path to the first frame. Each worker can finish on its own, also when a player has
  already moved to another valley. A blocked worker must leave the walking herds playable.

## worm-form.ts

The body of an Orren: one seamless skin from the dark of the throat, over the lip, to the tail. Rigid cutting plates
hinge from the first ring. All lengths are metres at the scale of the adult. The young one is scaled by .79.

- `loft`: one vertex at each pole. The grain follows the actual curve of each blade. The body has two weights per
  vertex, the mandibles one.
- `fit` (4 numbers per vertex, read as `skinFit`): metres along the body, horn tip, seam, softness. Soft eyelids pass a
  negative `tip` and so have no shell plates.
- `mouth`: pairs of radius and z. The first rows turn out over a rolled lip.
- `plate`: rows of along, radius, occlusion, glaze. They trace an overlapping rim, a dark flexible joint and the start
  of the next plate.
- `alongBody`: the joints are closer at the neck and tail. The same smooth function serves the rings and the spurs, so
  the roots of the blades stay seated.
- `blade`: runs forward in the plane of one spoke. The coordinate across it turns the edge down or sweeps it back.
- Two side cutters project beyond the four scoops. Each of the six opens on its own hinge (`joints`). The smaller teeth
  inside the throat stay with the lip.
- Eyes: two hooded eyes on either flank. The lids turn over the actual ball at different heights above and below it,
  then run back into the skull.
- `close`: the corners of the eye stay still. The two lips of the socket rotate around the ball and blend back to the
  fixed brow at the outer edge.
- Dorsal armour lifts into two swept keels over the shoulders and shrinks to blunt teeth on the narrow tail. A shorter
  row of backward hooks protects the exposed flanks.

## worm.ts

Orren move by pushing successive rings of armour through two fixed holes. Nothing persists in the terrain, so the motion
can be sampled in any order. Two animals use the regular crossings. A third uses the two spare crossings prepared with
the river and a clock relative to the approaching front. All three share the same geometry, with separate skeletons.
Separate banks and spray let a regular breach finish even when a storm crossing starts.

- `wormRig`: the arch supplies the world frames directly. The inverse of each bone takes a point back to its ring
  centre, or to the pivot of a jaw, in the rest pose.
- Order of the bones: 65 spine rings, 6 jaws, then two lids per eye. `worm-form.ts` counts on it.
- The armour banks into the turn. Project the sideways axis perpendicular to each tangent before adding the roll.
- `open`: the lids close against the sand before diving and open as the dust clears.
- `dispose`: unwinds whatever was built, so a failed build leaves nothing in the scene. `bodies.push(mesh)` comes before
  `scene.add(mesh)`, because an `added` listener can throw after Three.js has already parented the mesh.
- `compileAsync`: after the door opens, the quiet seconds before the first eruption compile the two sand shaders. It
  must never hold up the entry or a late join, so the worm does not wait for it and errors are ignored. Only the sand
  stays out of sight until then: drawn too early it stops the picture for 0.3 s, measured on an NVIDIA card.
