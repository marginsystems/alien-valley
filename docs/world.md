# The valley

`src/world/` makes the ground, rocks, sky, light, haze, dust and footprints from what `tools/world/` has baked. The
interface is in [CONTRACT.md](../CONTRACT.md), how to use it in [src/world/README.md](../src/world/README.md).
Hard-coded limits of the land are collected in [ARCHITECTURE.md](../ARCHITECTURE.md).

Draw order (`renderOrder`): water -10 (among the see-through things, so after everything solid), rocks, places and plants
-1, ground 0, sky 900, dust 950, storm grains and motes 960.

## contact.ts

- `createContact`: the sky an animal hides from the ground under it. Feet stand in a tight dark seam, a belly throws a
  wide soft one. Every frame the bodies near the focus are drawn once from straight below, and the ground looks around
  in that picture.
- `material`: red keeps the lowest point over every spot of ground, green the smallest of minus the height, so one
  `MinEquation` gives both the lowest and the highest point. Heights count from `focus.y`.
- `contactDefines(quality)`: how many ways to look (`CONTACT_WAYS`) and in how many steps (`CONTACT_STEPS`).
- `draw(renderer, scene, focus, radius, own)`: `own` are the valley's meshes, which are not to be drawn here.

## crossings.ts

- `CROSSINGS`: where the great worms come out of the sand and go back in, both ends on open sand. Within 8 m of an end
  the ground may not rise or fall a metre and no stone may lie there, `test/animal/worm.test.ts` checks it.
- `SPARE`: two more that stay free for a visitor that comes with the storm. Nothing tall grows on any of these ways.

## days.ts

- `createDays`: other hours of the same valley. Each hour has its own sky photo, sun and baked shade. How much open
  sky each place sees stays. An hour is fetched and unpacked long before it is needed. It is put in place in pieces,
  one per frame, while the dust of a storm hides everything it changes.
- `FILM`: how the late morning holds the glare around its sun, see `uFilm` in `glsl.ts`. A day file may bring its own
  `film`, `haze` and `grains`.
- `PIECE`: 2 MiB, the bytes handed to the graphics card in one frame.
- `unpack(file, one, other, side)`: all four channels; or the first alone (`one`); or the first of two pictures
  (`other`), woven together as two channels. `side` resizes it to a square.
- `unpack` goes to a worker as text (`${unpack}` in `hire`). It has to stand alone: no imports, no constants from
  outside, nothing a compiler would turn into a helper function.
- `unpacker`: works beside the page where a worker is allowed, in the page where not. `rest()` lets the worker go
  until the next picture, `close()` for good.
- `lightOf(info, soil, density)`: all light of an hour, from what was measured in its photo. `soil`: what the sun
  leaves of a mean patch of ground.
- `pieces(width, height, layers, most)`: rows of one layer, no more than `most` bytes each. Mipmaps are made with the
  last piece.
- `first`: the hour the valley was opened with. `turn(hour)` puts its numbers in place, everything that is not a large
  picture.
- `set(step, atOnce)`: true once the hour is there. `atOnce`: all in this frame, otherwise a piece per frame.
- The day does not go back by itself: an hour that has passed is let go and can be fetched again. The morning (0) is
  always kept.

## dust.ts

- `createDust`: dust thrown up by feet: low ragged shreds at the foot, a thin haze that hangs behind a run, a few
  grains that fall. Every speck is worked out in the shader from when and how it left the ground.
- `MOST`: 2400 specks, enough for four animals running at once. The oldest are overwritten.
- `add(x, y, z, heading, radius, force, loose, now)`: `radius` of the foot in metres, `force` 0..1, `loose` 0..1: how
  much there is to throw up.
- `splash(x, y, z, heading, radius, force, now)`: a foot in the water throws drops instead of dust.
- `amount`: a run or a great weight raises dust. A small animal that walks raises next to none.
- `thrown`: small, quick, gone within a second or so. `hanging`: wide and thin, strewn along the way, so the steps
  join up to one haze.
- `billow`: noise that tiles, made once.

## files.ts

- `FILES`: bytes of every file in `public/world` that the first hour needs. Written by `tools/world/sizes.ts` after a
  bake; do not edit it by hand.

## fine.ts

- `createFine`: sun and open sky of the land outside the middle, with the shade of its stones and ribs of rock. One
  dot is 12.5 cm (4096 dots over 512 m). At quality 0, or where textures end below 4096, it is 25 cm (2048 dots).
- One hour is loaded at a time, unpacked beside the page and handed over a square per frame. Then it fades in over 1.2
  s. Another hour goes the same way: out first (.4 s), then in.
- `ACROSS`: 4 squares along a side of the 512 m. A `land_*.bin` starts with 16 sizes (uint32), then come 16 WebP
  pictures.
- `texture.source.dataReady = false`: makes room on the graphics card without data. The squares fill it.
- A file that failed is asked for again, 5 s later.

## flora.ts

- `KINDS`: shapes one unit high, made from a seed: umbrella trees, sea fans, vases, reeds, cushions, dry tufts and
  crystals. `shapes`: how many different ones. `near`, `far`: metres at which the fine shape changes into the rough one,
  and at which a plant is no longer drawn.
- `Shape.point`: every point says what it is made of: colour, `thin` (light it lets through), `sway`, `glow`, `rough`,
  `open` (share of the sky it sees).
- `tube`: `lumps(t, a)` varies the radius along (`t`) and around (`a`). `blade`: a strip that narrows and bends down.
- `smooth(from)`: normals from the faces, for every point from `from` on, so ribs and folds catch the light.
- Crystal faces have points of their own and stay flat.
- `cupped` in `fan`: the lattice is hollow like a hand and turns on its way up. Flat, it looks like a pole from the side.

## glsl.ts

Shader pieces that ground, rocks, dust and sky share.

- `SKY`: the sky photo is smooth light times fine detail. Direction: x is cos, z is sin of the azimuth.
- `HAZE`: air between the eye and a point, denser near the ground. Far things fade into the colour of the sky behind
  them. Ground mist lies over it up to about ten metres high, none within the first steps.
- `rimLight`: against the light the edge of a rough thing shines.
- `WET`: 1 where the water soaks a point, 0 where it is dry. A noisy grain frays the edge.
- `HEIGHT`: reads the heights exactly like `ground.ts`. Grid borders, blends and curve weights stand in both files:
  change them together, or feet leave the picture. All heights are layers of `uLandHeights`, 1024 points across: the
  grids of .5, 2 and 8 m, then the finest one in four quarters (`middleOf`).
- `PIECES_AT`: which pieces of the middle's relief lie at a point: at most four, their shares, and what leads from
  here to there. They and the water nearby (`waterAt`) lie in `uLandTable`, in the last 16 rows under the prints:
  `pieceRow` finds point x, y of the 256 x 256 there.
- `LAND`: baked per point of the land: normal, sun, open sky; and what lies there (cover): sand, bare rock, pale
  crust. The first three layers of `uLandFar` are the light of the three wider grids, 3 to 5 their cover, 6 the
  cover of the middle, a point every 12.5 cm. Outside the middle the finer lean and
  cover come with the relief, and sun and sky come from `uLandFine` once that has loaded.
- `LAND_ROUGH`: the same for pebbles and dust, in a vertex shader: raw light and cover at a point.

## ground.ts

The ground as numbers. No page, no renderer, so it runs in Node.

- `openGround({top, info})`: four height grids lie inside each other, with .0625, .5, 2 and 8 m between points. The
  finest covers the middle, 128 m wide. Tiles of half a metre hold how far the scanned rocks stand above it, in steps
  of a millimetre.
- Outside, out to 250 m, the half metre grid is only the shape of the land. Its finer relief is laid from pieces of
  the middle's, 8 m wide and blended where they meet, chosen by `tools/world/far.py`.
- Heights use table lookups, sums and products only: the same number on every computer. The sines of the 64 angles in
  `openStones` are rounded to 1/32768, so that a last digit of `Math.cos` cannot differ.
- `unpack` undoes `rice` in `tools/world/bake.py`: values foretold from three neighbours (left, above, corner), in
  groups of 32. Each group starts with 4 bits for the length of the low part. A run of 20 ones means that 20 plain
  bits follow.
- `row` in `unpack` is the row above, overwritten as it goes.
- `MID` 63, `FAR` 250: metres from the middle where the finest grid and the laid relief end.
- `PIECES`: 64 pieces of 8 m along a side of the 512 m. `PIECE`, `RIM`: a piece, and half of the strip two of them
  share, in points of 1/16 m.
- `SHARE`: the share of the piece one is in: half at its edge, all of it a metre further in.
- `CURVE`: weights of a curve through four points, for the eight places between two of them.
- `shift`: what to add to a point to find its piece in the finest grid, in points of 1/16 m.
- `FINE`, `relief`: the relief of the middle beyond its own half metre shape, in quarter millimetres.
- `fine`: the finest grid as the page draws it: two flat triangles in every cell, split from (1,0) to (0,1), so a foot
  meets the picture exactly. `terrain.ts` has to split its cells the same way.
- `grid`, `base`: `fx > 0 ? ... : 0` and `ax + az < 1e3` also catch NaN.
- `laid(piece, i, j)`: `i`, `j` count sixteenths of a metre from -256 m.
- `base`: the soil without rocks, which is what the ground mesh draws. Near its rim each grid hands over to the next.
- `stone`: how far a scanned rock stands above the soil, 0 without one. `over` does it for a soil height already
  known.
- `normal(x, z, out, radius)`: the slope of the plane that fits a ring of eight points best. `radius` is at least .04
  m.
- `stands`: the circles of `solids` grouped by where they stand, so asking anywhere else costs nothing.
- `push(p, radius)`: `radius` of who asks. The circles overlap, so out of one is often into the next. It repeats until
  none is touched, 12 rounds at most.
- `free(p, radius)`: searches in rings of 25 cm out to 60 m. It returns false both when `p` was fine and when nothing
  was found.
- `stream(x, z, out)`: the nearest water of the river: level, metres to its edge (`away`, negative in it), which way and
  how fast it runs, how rough and how still it is. `null` further than about 16 m away. `deep(x, z)`: metres of water
  over the soil, pools included.
- `planted`: what grows, from `planting.ts`. Its large ones join `solids`, so feet, wheels and herds keep clear of them.
- `openStones`: each stone outside the middle is one of the scans in one of four ways to lie, turned by one of 64
  angles. A table for every scan and way to lie holds its top. Squares of 2 m know which stones reach into them.
- A stone takes 6 bytes, three uint16. First: x in its 8 m cell (10 bits), angle (6). Second: z (10), way to lie (2),
  scan (4). Third: size (8, each step 2.4 percent larger), how deep it sits (8).

## index.ts

- `HAZE_DENSITY`: share of light lost per metre at the valley floor. `SOIL`: what the sun leaves of a mean patch of
  soil, linear.
- `QUALITY`: 0 phones, 1 everyday computers, 2 film.

  | Key                 | Meaning                                                                                           |
  | ------------------- | ------------------------------------------------------------------------------------------------- |
  | `shadow`, `contact` | size of the live shadow map, and of the picture of the bodies from below                          |
  | `reach`             | metres the finest ring of ground goes, doubled per level: levels 0 to 3, level 4, levels 5 and up |
  | `slide`             | share of a ring at which it starts to change into the next                                        |
  | `side`, `shade`     | cells along a patch; cells of the land in the shadow map, over 128 m                              |
  | `error`             | how many pixels a stone may be off                                                                |
  | `litter`            | metres to which pebbles lie, 0 for none                                                           |
  | `texture`, `fine`   | widest side of a scan; how sharp scans stay at a flat angle (anisotropy)                          |

- `onProgress`: nine tenths are the bytes, the rest is unpacking and handing them to the graphics card.
- Tone mapping: without it everything towards the sun clips to white, so `createWorld` sets one if the page has none.
- `createEnvironment` is called before the files are there, so its shaders are made while they are on their way.
- `createTerrain` gets empty maps (`LAND_MAPS`) at first. The shader of the ground takes longest by far, so it is
  asked for before the pictures of the ground are open. The same uniform objects are filled later: do not replace
  them.
- `renderer.compile(scene, camera)` at the end starts the other shaders in the background, while the page grows its
  first animal.
- `mark`: performance marks `valley ...`, read by `tools/world/load.ts`.
- `world.touch(focus)`: draws what stands in the scene so far once, with its shadow and the darkening of the ground.
- `uDisc`: the disc keeps the sun's light but not its full glare (90 times `lamp`): nothing on screen gains from more.
- `prepareDay`: on a phone it only notes the hour and resolves at once. The hour is fetched when its storm is here and
  not before, because it takes 60 MB.
- `clear(keepHour)`: with `keepHour`, or while a storm is here, the hour stays.

## life.ts

- `createLife`: draws everything that grows in a few instanced calls. Every frame the plants in sight are copied into the
  buffer of the fine or the rough shape, and the two mix pixel by pixel on the way.
- `WIDE`: 11 numbers per plant: place and size, way it faces, its number, glow, lean and level. `CELL`: 16 m squares that
  are left out as a whole.
- A plant takes the sunlight of the ground that its ray would reach behind it.
- Light of its own is seen best where the sun does not reach. It is written into the alpha for `picture.ts`.
- Crystals cast with their back faces only, otherwise their flat sides get stripes.
- `casts`: all trees, fans, vases and crystals, wherever the eye is, for `stand.ts`.
- Motes: seeds and dust around the eye, bright against the sun. A few shine by themselves over the water. None on phones.

## litter.ts

- `createLitter`: pebbles close to the eye, most of them one to four centimetres, a few as large as an egg or more.
  Each is worked out from the place it lies at, so the same stone is always in the same spot. They shrink to nothing
  before they are left out.
- `onBeforeShadow`: pebbles are too small for the wide window of the shadow map, so they go only into the tight one.
  `window` in `update` is the camera of the tight half.

## load.ts

- `begin(at, tell)`: starts all downloads at once and calls `tell` with the share of bytes that have come in, 0..1.
  Its empty `catch` only keeps the browser quiet: whoever asks for the file with `bytes` gets the error.
- `bytes(url)`: a file from `begin` can be taken once. A second call fetches it again.
- `pixels(url, most)`: a picture as raw RGBA, exactly as stored: no colour management, no premultiplied alpha.
- `most`: a phone gets the scans at half their size. Layers lie one above the other, so only the width decides.
- `line`: set on a phone. One picture is unpacked after the other, to save memory.
- `canvas.width = canvas.height = 1` gives the canvas back now and not some time later.
- `layers`: square layers stacked in one picture become the layers of a texture array.
- `noiseMap`: 256 x 256 random values to read smooth noise from.

## picture.ts

- `createPicture`: the scene is drawn into a buffer of our own instead of the page, in the very colours the page would
  have, so no shader is made twice. `isXRRenderTarget` and `RGBA8` are what makes Three.js do that.
- Alpha says what glows: 1 is an ordinary surface, 0 sheds all its colour as light. Nothing else blooms, however bright,
  so the sky and pale rock stay clear.
- `grab()`: colour and depth drawn so far, for the water. It runs in the middle of a picture, so it goes past Three.js and
  copies the multisampled buffer itself. `uScreenSize.z` is 1 while the copy belongs to this picture.
- `hook()`: has to come after every other hook of the scene. During a storm `src/storm/air.ts` draws into a picture of
  its own, and only the glow is laid over it.
- Phones draw straight to the page: no glow, and water without what stands behind or beside it.

## places.ts

- `loadPlaces`: what stands in the wide land and is no scanned stone. Shapes made in code (`tools/world/places.py`),
  of the same rock the ground shows. Two coarse levels load with the valley, so every place is there from the first
  picture on. `more()` fetches the two fine ones, asked for once the first picture is there. Levels mix pixel by pixel
  like those of the stones.
- `box`: how far away a place is counts from its rim, not from its middle.
- `first draw`: a graphics card finishes a program when it first draws with it, and most places lie behind the first
  eye. So one triangle of rock and one of bone are drawn from the first picture on, wherever one looks, with every
  pixel thrown away (`part` .01). They go once the heat view, warmed up behind the title, has drawn them in its own
  way as well.
- `px`: what a metre of error is on screen, in allowed errors.

## planting.ts

- `plant(ground)`: what grows where, worked out from the land by every computer alike. Nothing about it is stored or sent,
  so a changed order of random calls moves plants for everybody. The loose `r()` before each reed is a number that lost
  its use; it stays so that every plant stays where it was looked at.
- `HEROES`: one picture for each place, set by hand and always with the low sun behind it: kind, x, z, height, and how far
  around it may look for room. They are placed first. In order: the pod's window, its door, the crater with a heart of
  crystals, the standing stones, the arch and its pools, one tree on the salt, the balanced rock and the fallen cliff, the
  bend of the dry river, the bones.
- `OPEN`: views in which only what is set by hand grows tall.
- `bare`: circles (x, z, radius) in which nothing stands at the end. They are taken out after everything is placed, so no
  other plant moves. The opening hands them in through `shape.bare`: its trench and the places where the crawlers land.
- `keepOut`: bits: 1 roads, 2 ways of the herds, 4 crossings of the worms and the way out for the two parked crawlers, 8
  open views.
- Two large plants stand so close that nobody fits between them, or more than .75 m apart. A gap in between would trap a
  visitor (`push` in `ground.ts`).
- `dry(x, z)`: the far side stays bare, only the wind lives there.
- `missed`: what found no room. The test allows two.

## prints.ts

- `PRINTS`: every half metre of ground remembers its last eight prints (`SLOTS`). The ground reads them while it is
  being shaded, so a print has the light, shadow and haze of its soil.
- `CELLS`: places 128 m apart share their memory. A print shows only where it was made.
- `LASTS`: seconds until wind has filled a print. It starts to fade after 36.
- `add`: without a word about the foot, one with a `radius` under 20 cm gets three toes, each two radii long. A larger
  one gets a pad.
- `deep`: in radii, by the logarithm of the mass: ten kilograms barely mark the dust, twenty tonnes sink in by more than a
  third of their foot. Soft sand gives more than gravel, mud by the water most, crust hardly. The shader decides that.
- Within 26 m one looks into a print: its floor lies deeper than the ground, so the near wall hides a part of it.
- `clear()` lists every row as an update range. Without that, a print added before the next picture would shrink the
  upload to its own cells, and the old prints would stay on the graphics card. `clear` in `dust.ts` does the same.
- Two texels per print: x, z, radius, heading; then time, depth, seed, and toes with the side in the sign. The
  fraction of the last is the length of the toes over 8, in radii.

## river.ts

- `createRiver`: the surface of the river, the pools and the lake in the gully. Course and heights come with the land
  (`tools/world/stream.py`): `ground.river` has a row of `[x, z, level, half width, ford]` every two metres.
- Under it is the picture drawn so far (`picture.ts`), bent by the waves and swallowed by the depth. What it mirrors is
  looked for in the same picture along the reflected ray, and is the sky where nothing stands in the way.
- `uSwallow`, `uBody`: what a metre of water takes from the light and what it gives back: dark jade.
- `carried`: waves move with the current as two copies that take turns, so nobody sees one start again.
- Nothing in the shader may use speed times time: the speed differs from corner to corner, so a pattern moved that way is
  torn more with every minute played. `carried` starts over instead. `lace` is the foam made of it.
- `pour` fills a pool from its lowest point and lowers the level until nothing runs out. Drawn as a circle it floated in
  the air where its rim falls away towards the river. `ground.within(pool, x, z, more)`: whether a point is in it, `more`
  rings of 20 cm wider; the drawing takes two of them, so the shore is always where the ground cuts the water.
- `CLOUD`, `stormOver` in `weather.ts`: the wall of a storm in the mirror of the water. The storm lies over the finished
  picture, so the water cannot find it there. The ray meets the same quarter of an ellipse as `inside` in
  `src/storm/front.ts`, lit by the same formulas as in `air.ts`, with three sizes of flat heaps instead of a walk
  through the cloud. Change the light of the wall in both. `w` is the share of what lies behind that is left. `uCloud.z` is 0 while there is no storm and the water skips it.
- Far cliffs in the mirror (`river.ts`): the walk along the ray ends after 90 m. Beyond, the picture is read where the
  ray points at endless distance, then once more with the distance found there. Two looks, and the whole ridge lies in
  the water.
- `ground.wet`: squares of a metre with water over them, 1 the river, 2 the lake. The river soaks outwards from its middle
  as far as the land is lower than its level, 14 m at most (`SPREAD`), and the lake goes on from there. The picture and
  `deep` read the same map, so nobody wades through dry air or walks on water.
- `ashore`, `ends`: a corner at the end of the water, over ground that is lower still, is pulled under the ground. So no
  water ends in the air, whatever the land does there.
- `behind` is a length along the eye's ray, in the `PLAIN` water of phones as well. Using the depth there puts foam on
  deep water.
- `water(out, n)`: heights and distances of the water for the ground, in the last two numbers of a point of the pieces.
- `onBeforeRender` leaves when the heat view has dressed the water in another material.

## rocks.ts

- `loadRocks`: each frame every rock picks its level of detail by how large its error would be on screen, `error`
  pixels at most (see `QUALITY`). Two levels mix pixel by pixel on the way. One draw per shape and level.
- The fourth level comes from `tools/world/farther.ts`.
- `placed.bin`: 32 bytes per stone of the middle: x, y, z, scale (float32), turn (four int16 / 32767), shape, sun at
  the foot, sun at the top, open sky (one byte each), radius (float32). Those of the middle come first in the table,
  then the others.
- `LIT`: stones of the middle know how much sun reaches their foot and their top. The others carry -1 and ask the
  ground: at the foot the ground right there, at the top the place where the ray that grazes it comes down.
- `SMALL`: .8 pixels, half the width of a stone that is no longer drawn. The smallest go pixel by pixel, not all at
  once.
- `FADE`: from this share of the allowed error on, two levels mix.
- `id`: the whole part is the stone, the fraction says how far a level is mixed: 0 alone, .01 to .49 the finer one,
  .51 to .99 the coarser one. `part` in `places.ts` uses the same numbers.
- `groups`: squares of 16 m, each in three sizes of stone, so what is out of sight or too small is left out as a
  whole.
- `casts`: eight lists per shape: near window levels 0 to 3, then wide window 0 to 3. A stone goes into the shadow map
  twice, once per window (`sun.ts`). The near window gets only stones whose shadow it can show. The wide one takes
  each as coarse as a dot of its map is large and leaves out stones with a radius under 1.2 dots. Far from the eye
  both take coarser ones, whose error is smaller on screen than that of the stones themselves.
- `casting`: only stones close to the animal, or between it and the sun, go into the shadow map.
- `materialWith`: the pebbles use the same stone, placed by other code.
- `renderOrder` -1: rocks hide ground, so they go first.

## sky.ts

- `moon`: low over the open end of the valley, most of its lit side towards us.
- `createDome`: drawn after everything solid, so only what is still empty gets drawn. `uRight`, `uUp`, `uAhead` also
  work for shifted frusta.
- `createEnvironment`: sky above, sunlit ground below, no sun, because the sun is a light of its own. Its shaders stay
  for the hours that follow. It is made once for nothing with a blank sky, so every shader for it is there when the
  sky arrives.

## stand.ts

- `createStand`: a shadow map of the whole valley for what stands still and tall. It is drawn once for every hour and then
  only read. The light of the land is baked without plants, and the live shadow map reaches only a few steps.
- The ground is the material with the most textures, 16: its fragment shader reads 14, and two more, `uLandHeights` and
  `uRelief`, are read by the vertex shader alone. See [Sixteen textures](#sixteen-textures) before you add one.

## Sixteen textures

- A graphics card promises 16 textures for a fragment shader, 16 for a vertex shader and 32 for both together. Above 16
  in one shader the material does not link.
- Three.js counts the textures of the linked program (`ACTIVE_UNIFORMS`) and compares them with the limit of the fragment
  shader alone. One that both shaders read, such as `uLandTable`, is one uniform and counts once. Above 16 it writes
  `WebGLTextures: Trying to use 17 texture units while this GPU supports only 16` once per texture too many and per draw,
  and then draws everything correctly all the same.
- Until Jan 1 2027 the ground had 19 (16, and 3 more in the vertex shader alone), which gave three warnings a picture,
  about 300 a second. Three maps went into others that were read in the same way: the finest heights into
  `uLandHeights`, the pieces into `uLandTable`, the cover of the middle into `uLandFar`. Every number in them stayed what
  it was.
- The warnings changed no pixel and cost 0.1 ms of a picture that takes 7 ms, measured in Chrome on an NVIDIA L4 under
  Windows with the developer tools closed. They filled the console, so nothing else in it could be found.
- At quality 2 the cover of the middle is now read with the 8 steps of `uLandFar` at a flat angle, where it had 4 of its
  own. In `tools/game/same.ts` that moves up to 0.2 % of the pixels, one of them by 16 of 255. At 0 and 1 the pictures are
  the same as before, within the one step of 255 by which two runs of one build differ.
- `tools/game/units.ts` counts the textures of every material while the game is played, `test/world/units.test.ts` those
  of the ground.
- A new map for the ground: put its numbers into a free channel or layer of a map that is there, as above.

## sun.ts

- `createSun`: two windows on the ground look along the sun's rays into one shadow map: a tight one where the eye
  looks at the ground close by, a wide one around whatever else must cast a shadow. Both keep their size and move by
  whole dots of their map, so no edge crawls while one walks. The tight one fades into the wide one, that into full
  sun.
- `PICK`: Three.js picks one of its two maps by how deep a point lies in the picture. Here the place decides. Each
  window has its own blur (`x`, in dots) and its own push along the normal (`w`, in metres).
- `TAKE`: Three.js turns its five looks around at every pixel. That hides that they are few but makes edges boil while
  one walks. Up to about two dots wide (under 2.2) five fixed looks cover everything, so there they stay as they are.
- The module changes `THREE.ShaderChunk.shadowmap_pars_fragment` when it is loaded, so it has to be imported before
  any material is compiled. It throws when a new Three.js has other text there. `withSun` does the same check.
- `withSun(code)`: for ground and stones. `code` runs where the light of the sun is known and its shadow is not.
- `BEHIND`: metres towards the sun from which things still cast.
- `seen`: where each window looks, along `right` and `up`, and how large a dot is.
- `aim(i, at, r, close)`: window `i` looks at `at`, `r` metres to each side. A small `close` is for windows where only
  stones and pebbles matter: their backs cast, so little push is needed and no sunlit gap opens between a stone and
  its shadow.
- `fit(view, foot, focus, radius)`: `focus`, `radius`: what must cast its shadow. `foot`: the ground under the eye. It
  returns the half width of the window around the focus. Sizes go in steps of 1.18, so the grain does not crawl while
  an animal breathes.
- `windows.apart`: false for a film of one animal, true for someone who walks (`radius` from 5.12 m, .8 of `CLOSE`).

## terrain.ts

- `createTerrain`: a tree of square patches, fine near the eye and near the animal, coarse far away. Every patch
  slides into the next coarser shape before it is swapped, so nothing pops. Light and look come per pixel from maps,
  not from the mesh, so they do not change with distance either.
- `PATCH`: metres along the smallest patch.
- `land` in `loadLand`: normal x and z, sun, open sky. The normal gets a little noise so eight bits do not band.
- `shades`: the shade under plants, drawn into the maps A, B and C. D is first seen 880 m out, and the outermost plant
  stands at 254 m.
- `sunNear`, `sunFar`: the sun alone, kept for the way back from a later hour.
- `uRelief`: the finer relief laid over the half metre shape outside the middle. A phone draws every second point, so
  it needs no more.
- `pieces` in `loadLand`: in metres, from a point of the land to its place in the middle. `prints.lay` puts them under the
  prints.
- `heights`: every grid goes to the graphics card straight from the array the feet walk on, so there is no second copy.
- `strata`: colours of the tilted layers, light and dark by turns: rust, sandstone, umber, ochre, a grey green.
- `SOIL`: what the ground is made of at a point: albedo, normal, roughness.
- `index`: cells are split from (1,0) to (0,1), as `ground.ts` reads them.
- `make(name, shape)`: the ground, or with `shape` something of the same rock that stands on it. Then light and lean
  come with its points: `light` holds the sun at the three hours and the open sky.
- `spans`: lowest and highest ground of a patch, looked up once. Beyond 20000 entries the oldest goes.
- `nearestFirst`: nearest patches first, so the card skips what they hide.
- `uFocus`: small feet need fine ground, large ones do not, unless somebody asks for it (`exact`).
- `createShade`: what hills and ledges keep in the shade reaches the animals through this: the land a hand (7 cm)
  lower than it is, drawn into the shadow map only. Lying below the ground, it never puts a shadow on the ground
  itself.
- The shade is a carpet of 8 x 8 squares of 16 m that travels with the eye. The square left furthest behind is laid
  again in front, one per picture.
- `follow(x, z, most)`: `most` is how many squares it may lay now. Whoever lands somewhere new gets all of them at
  once. It has some slack (.8 of a square), so nobody who turns on the spot makes it work.

## weather.ts

- `createWeather`: what a storm may change in the valley: sun, sky light, haze, wind, prints. Calm air is the photo as
  it was measured, and nothing here runs then. `src/storm` sets it every frame. `still()` puts every number back
  exactly.
- `PLACES`: 17 distances from the wall, 100 m apart, that know how dark it is there. The first is 1150 m ahead of the
  edge.
- `UNDER`: for ground and stones: each place has the sun and the sky that the wall leaves it, not those at the eye.
- `mixed`: the sky's light on things: a cube made from the photo's own, with less of the sky in it and the dust's glow
  instead.
- `set({sun, open, glow, air, wind, keep, front, under})`: `sun`: share of the sunlight left at the eye, per colour.
  `open`: share of the open sky left. `glow`: light from the dust around. `air`: how bright far haze is. `wind` in
  m/s. `keep` 0..1: how much is left of the prints made so far. `front`: `{x, z, distance}`. `under(i, out)`: what is
  left at the i-th distance: dust towards the sun, share of the sky.
- `level`: how strong the light is goes in every frame (`environmentIntensity`), its colour one mip level at a time.
- `day(hour)`: another hour. Whoever has made something of `full` sees by `full.hour` that it is new.
- `fill(seed, x, z)`: the storm has filled every print, new ones show again. From here on its own sand gathers.
- `drift(share)`: fresh sand against the stones, 0 to 1. It stays when the storm is over.
