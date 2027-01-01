# Tools

Everything in `tools/`: scripts that measure, take pictures, film and bake. None of it is part of the game. This page
is the only usage text; the scripts check little and print no help.

## How to read the commands

- `[x=5]` is an argument that may be left out, with its default. Arguments without a name count by position, so to set
  the third one the first two have to be there. `w=960` style options may stand anywhere.
- Run everything from the root of the repository. Pictures and logs go to `shots/`, which git ignores.
- `mergestorm run [--size full|nvidia] [--wait s] [--timeout s] [--fetch glob] [--no-setup] -- "command"` runs a
  command on a remote test machine and brings the files that match back. The plain machine has no graphics card,
  `full` has 8 processors, `nvidia` has a graphics card and runs Windows.
- On a test machine `MERGESTORM_BOX=1` is set. Chromium then gets
  `--use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist`. On Windows (`process.platform === 'win32'`) the scripts
  open the real Chrome with a window.
- Chromium for the pictures goes to `/tmp/pw` (`PLAYWRIGHT_BROWSERS_PATH=/tmp/pw`).
- Tools that open the page through `tools/film/browser.ts` need a build first (`npx vite build`, output in `dist/`).
  `tools/box.sh` and `tools/nvidia.sh` do that. The benches (`shots.ts`, `shoot.ts`, `view.html`) use vite and no
  build.
- Browsers are started muted. The people and pod benches never make a sound.
- `FREE=1` switches off vsync and the frame limit (browser.ts). Use it to measure frame times.
- `FFMPEG=module` uses `@ffmpeg-installer/ffmpeg`. It is not a dependency: `npm i --no-save @ffmpeg-installer/ffmpeg`.
- Scripts that end with exit code 1 saw a page error or a failed check.
- Fixed ports, so two of the same port cannot run at once on one machine: 5311 `skin/shoot` (also `npm run dev`), 5397
  `heat/shots`, `pod/shots`, `ride/shots`, `storm/time`, 5398 `people/shots`, `storm/shots`, `world/creep`, 5399
  `world/shoot`, `world/time`, 8798 the relay of `game/pair`.

## tools

### box.sh

Builds the page on a test machine and runs a script against it. Brings back everything under the first argument.

```sh
sh tools/box.sh shots/name "node tools/game/around.ts shots/name 0 0"
```

### nvidia.sh

The same on a machine with a graphics card.

```sh
sh tools/nvidia.sh shots/name "node tools/game/speed.ts shots/name"
```

### measure.ts

Drives many animals over rough ground and measures what makes motion look wrong. No browser.

```sh
node tools/measure.ts [first seed=1] [how many=4] [only this form]
GROUND=valley node tools/measure.ts 1 4 crab
```

- `GROUND=valley` walks on the real ground, round its boulders, in place of the made one.
- Each animal goes through: stand, walk, turn, trot, run, curve at speed, stop, turn on the spot.
- Limits, as shares of the height of the animal: slide .001, give .12, sunk .03, float .02. `snap` is 9 radians per
  natural time unit of the animal (about 1.4 turns): a joint that turns faster snaps. What is over is printed as OUT
  OF RANGE.
- For upright forms it also says how far a knee comes above the back. It should stay below. There is no limit for it.

### measure.sh

All nine kinds side by side. Lines that are in range are left out.

```sh
sh tools/measure.sh [first seed=1] [how many=2]
```

### measure2.sh

Made ground and the real valley, one after the other, on one test machine. The log file is needed.

```sh
sh tools/measure2.sh first count logfile
```

### low.sh

The low animals (crawler, skink, crab, hexer) over the valley's ridges, which is the hardest ground there is. Seeds 1
to 4.

```sh
sh tools/low.sh
```

### jump.ts

The frames round the fastest joint of one animal in the valley: 12 before and 3 after. Use it when `measure.ts` says
`snap`.

```sh
node tools/jump.ts seed form
node tools/jump.ts 2 hexer
```

### stretch.ts

Does the skin stay with the bones? Lists the edges that stretch most while the animal runs in a curve. An edge is
listed when it grows by more than .012 of the animal's height.

```sh
node tools/stretch.ts 24:grazer 3:skink
```

### tailskin.ts

Does the skin of the tail stay a curve while the animal runs? Follows the middles of rings of skin along the tail and
says how far each lies from the line between its neighbours, in tail thicknesses. Animals without a tail are skipped.

```sh
node tools/tailskin.ts 5:runner 24:grazer
```

### shots.sh

Pictures of animals (`film/shapes.ts`) from a test machine. The list is split in two halves that run side by side.

```sh
sh tools/shots.sh name "seed:form:pace ..." [mode=plain] [views=side,front,head]
```

### strips.sh

The same for strips of motion (`film/strip.ts`).

```sh
sh tools/strips.sh name "seed:form:pace ..." [mode=plain] [frames=8]
```

### sheets.sh

Contact sheets `shots/name-1.jpg ...` from the pictures in `shots/name`, one row per animal. `PYTHON` picks another
Python; it needs Pillow.

```sh
sh tools/sheets.sh name "side front head" [animals per sheet=4]
```

### review.sh

Pictures of motion for review. Draws `tools/film/test1.json` at `fps1` and `test2.json` at `fps2` side by side on a
test machine, then puts each shot on a sheet `shots/name-shot.jpg`, four pictures wide. `PYTHON` as above.

```sh
sh tools/review.sh name fps1 fps2 [width=560]
```

## tools/film

The film of the lab page (`lab.html`), and pictures of single animals.

### browser.ts

Shared by most tools. `open(query = '?film', {width = 960, height = 540, root = 'dist', phone = false})` serves the
built page on a free port and opens it in a quiet Chromium. A query that starts with `?film` opens `lab.html`, any
other the game. It waits up to 240 s for `window.ready`. `snap(page, path, quality = 88)` writes a JPEG.

### shapes.ts

Pictures of many animals, 960 x 600, one for each view.

```sh
node tools/film/shapes.ts [out=shots/shapes] ["9:grazer 6:strider:walk"] [mode=plain] [views=side,front,head]
```

The form and the pace may be left out. Views: `side front head back foot`.

### strip.ts

Motion as a strip: the same animal at even steps of time, the camera travelling beside it.

```sh
node tools/film/strip.ts [out=shots/strips] ["9:grazer:walk 6:strider:top"] [mode=plain] [frames=8]
```

### sticks.ts, sticks.py

A quick look at motion without a renderer. The first writes the joints of one animal over time as JSON, the second
draws them. Left legs have one colour, right legs the other, pale means in the air.

```sh
node tools/film/sticks.ts seed form [pace=walk] [turn=0] [bumps=1] [out=sticks.json] [from=4] [frames=12] [gap=.1]
python3 tools/film/sticks.py out.png sticks.json [more.json ...]
```

`-` as form takes whatever the seed gives. Pace: `still walk trot top`. `bumps` 0 is flat ground. `from` and `gap` are
seconds.

### sheet.py

Puts pictures side by side. Needs Pillow.

```sh
python3 tools/film/sheet.py out.jpg columns width file...
```

### lanes.ts

Finds open lanes in the valley for a shot. Prints the best six that lie at least 9 m apart.

```sh
node tools/film/lanes.ts heading side length width cameraDistance [want=0]
```

Angles in radians, lengths in metres. `want` is how rough the lane should be, 0 for the smoothest.

### reel.ts

Draws shots of the film as pictures, or as films.

```sh
node tools/film/reel.ts [out=shots/reel] ["name name"] [fps=12] [width=480] [height=270] [part/parts=0/1] [mode=real]
```

- An empty list takes all shots of `src/film/shots.ts`. A name that ends in `.json` is a file with shots written out,
  such as `tools/film/test1.json`.
- With fewer shots than parts, the frames of each shot are split between the parts.
- `FFMPEG=module` makes one film per shot on the machine that draws, so only films travel. The sound of the steps goes
  with the pictures. It also writes `wind.pcm`, 100 s of wind, which `cut.ts` needs.

### cut.ts

Joins the shots into the film.

```sh
node tools/film/cut.ts folder out.mp4 "shot shot ..." [crf=18]
```

Needs `wind.pcm` in the folder: one wind lies under every shot, so that no cut is heard in it. Captions come from
`captions/lines.json` and the PNGs beside it and stay for 4.2 s at most.

### captions.py

Draws the captions as transparent PNGs. Needs Pillow and the font Avenir Next that comes with macOS, so it runs on a
Mac only.

```sh
python3 tools/film/captions.py
```

### film.sh

The whole film on a machine with a graphics card, two halves at once, then the cut. Without a list it takes the order
of `src/film/shots.ts`.

```sh
sh tools/film/film.sh name [fps=30] [width=1280] [height=720] ["shot shot"] [crf=20]
```

### live.ts, live.sh

Uses the lab page as a visitor does, with keys and drag. The shell script does it on a machine with a graphics card,
wide (1720 x 968) and at the size of a phone (390 x 844).

```sh
node tools/film/live.ts [out=shots/live] [width=1720] [height=968]
sh tools/film/live.sh name
```

## tools/game

The real game, always from the build.

### around.ts

What somebody on foot sees, 1.68 m above the ground: eight ways from each place.

```sh
node tools/game/around.ts out x z [x z ...]
```

### stand.ts

Fixed views of the running game. Angles in radians.

```sh
node tools/game/stand.ts [out=shots/stand] [width=1280] "name:x,z,heading,pitch[,seconds=.2]" ...
```

### close.ts

Every kind close up at eye height in its poses, 1600 x 900.

```sh
node tools/game/close.ts [out=shots/close] [kinds, by comma] [poses=low,look,call]
```

More poses: `warn face walk`.

### coats.ts

All eight kinds of some valleys, each at a distance where its colours have to tell it apart.

```sh
node tools/game/coats.ts [out=shots/coats] ["1 2"] [width=640] ["numbers of coats"]
```

### slopes.ts

The guide's pictures of every kind on flat ground and on two slopes. The slopes are the steepest on which a small
animal still stands, 0.8 to 1.3 m of height over 2 m: one faces up, one lies across.

```sh
node tools/game/slopes.ts [out=shots/slopes] [valley=1]
```

### finds.ts

The things in the sand: up close with the eye 45 cm away, on the ledge, and on paper in the guide.

```sh
node tools/game/finds.ts [out=shots/finds] [width=960] [valley=1]
```

### voices.ts

The calls of every kind as WAV files. In each file: talk at 0 and 1.8 s, alarm at 3.4 s, warning at 6.6 s.

```sh
node tools/game/voices.ts [out=shots/voices]
```

### count.ts

What a picture is made of: triangles by mesh and by pass.

```sh
node tools/game/count.ts [quality=1]
```

### sizes.ts

The page at three window sizes with the game's own clock stopped: 1720 x 900, a phone (390 x 844) and a phone on its
side (844 x 390). Title, a walk with the words on, the guide half full, the pause and the end. Prints what does not
fit and which boxes scroll.

```sh
node tools/game/sizes.ts [out=shots/sizes]
```

### pages.ts

The menus and words at any size: title, start, scan, found, guide, storm, pause, full guide.

```sh
node tools/game/pages.ts [out=shots/pages] [name:width:height[:phone]] ...
```

Without sizes: `wide:1720:967 tall:390:844:phone flat:844:390:phone`.

### panel.ts

The title, the panel about oneself and the view from the crawler at one size. The last word takes only that part.

```sh
node tools/game/panel.ts [out=shots/panel] [name:width:height[:phone]=wide:1720:967] [panel|ride]
```

### play.ts

Lets the bot play the whole game. Prints what happens and keeps pictures.

```sh
node tools/game/play.ts [out=shots/play] [minutes=4] [width=960] [every=10] [valley=1] [query]
```

`every` is seconds between pictures. `FROM=120` takes none before that second. `QUALITY=1` sets the quality.

### visit.ts

A whole visit without a browser and without pictures, told as a table.

```sh
node tools/game/visit.ts [valleys, by comma=1] [minutes=15]
```

### real.ts

The page as a visitor meets it, with its own clock, keyboard and mouse. Checks that a click starts it, keys walk, the
mouse looks, sound comes out, Tab opens the guide, and leaving the window pauses.

```sh
node tools/game/real.ts [out=shots/real] [width=1280] [height=720] [phone]
```

### live.ts

The published game from its arcade page, muted, as a visitor meets it.

```sh
node tools/game/live.ts address [out=shots/live] [width=1440] [height=900] [phone]
```

### onward.ts

Presses "Another valley" like a player, several times in one page. Prints for each valley its kinds, the hour, what is
counted and what the graphics card holds, and keeps a picture of each.

```sh
node tools/game/onward.ts [out=shots/onward] [times=3] [width=960]
```

### trip.ts

By crawler to a far herd, then a storm out there. Prints `ok` or `BAD`.

```sh
node tools/game/trip.ts [out=shots/trip] [place=4] [width=960] [height=540]
```

### pair.ts

Two people in one valley over a real copy of the relay. Prints `ok` or `BAD` for everything it checks.

```sh
node tools/game/pair.ts [out=shots/pair] [width=960] [height=540]
```

- The relay, `marginsystems/owa-realtime`, has to lie in `.relay/`. The script starts `node src/main.ts` there on port
  8798 with `OWA_RT_DEV=1` and `OWA_RT_CONFIG=config/dev.json`. `RELAY` names another file to start.
- The second page loads 12 s after the first, so that the first one is in the room first.
- Both clocks go on a few frames at a time and in step with the real one, because the relay sends ten times a second.

### speed.ts

Frame times of the real page while the bot plays. For a machine with a graphics card. Everything above 15 ms is
printed with its name (single draws above 12 ms).

```sh
node tools/game/speed.ts [out=shots/speed] [width=1920] [height=1080] [seconds=60] [query]
sh tools/nvidia.sh out "FREE=1 node tools/game/speed.ts out 1920 1080 175"
```

### steps.ts

Which step of the game takes long, and what it does. The bot plays without drawing, except for one draw per batch of
300 steps, which falls inside the profiled window.

```sh
npx vite build --minify false
node tools/game/steps.ts [seconds=170] [valley=1] [limit in ms=40] [query]
```

With a minified build the names say nothing.

### hitch.ts

Why the first picture of an animal takes long: which shaders are built and who takes the time.

```sh
node tools/game/hitch.ts
```

### shaders.ts

Shaders that are only built while somebody plays. Each of them is a hitch. `QUALITY` sets the quality.

```sh
node tools/game/shaders.ts [seconds=420] [valley=1] [query]
```

### units.ts

How many textures every material binds while the bot plays, then in the heat view and in a storm. Names the textures of
those above 16 and ends with exit code 1 if there is one, see [Sixteen textures](world.md#sixteen-textures).

```sh
node tools/game/units.ts [seconds=45] [quality=1] [query]
```

### same.ts

Do two builds draw the same? Eleven places in three lights, with prints, the heat view and a storm, drawn by both with the
same steps. Every picture is compared pixel by pixel. The first build runs twice, which shows what differs by itself. It
also times 120 pictures of every place. `rounds` above 1 times both builds again, by turns.

```sh
node tools/game/same.ts [out=shots/same] [before=dist-before] [after=dist] [quality=1] [width=1280] [rounds=1]
```

### film.ts

Films takes of the real game, with its words and its sound.

```sh
node tools/game/film.ts [out=shots/game] ["take take"=out] [fps=12] [width=640] [height=360] [part/parts=0/1] [query]
```

- `flight:2-9,12-16` plays the whole take but draws only those seconds. The film keeps its length and stands still in
  between.
- `FFMPEG=module` makes one film per take on the machine.

### takes.ts

The takes, loaded into the page by `film.ts`. Every take is the real game, played by a script that only presses what a
person can press.

- A take is `{secs, ready(g, a), play(a, g, t, dt)}`: `ready` sets the scene, `play` says what is pressed.
- Hours of the day: 0 morning, 1 after the first storm, 2 after the second.
- `see()` looks at a place calmly, the way somebody holds a camera. `go()` walks without turning the head.
- `cast(g, [[form, x, z], ...])` puts herds in place of those that are there.
- `view()` finds a place from which one sees down to the ground at a point, with the sun as near to the wished angle
  as the rocks allow (radians, counted from behind the point). `also` lists more places that must be seen.
- `roll(fps, only)` is one pass: the sound card waits at every picture until it was taken, so sound and picture agree
  at any drawing speed. `only` lists the spans of seconds that are wanted.

### cut.ts

Joins takes into one film. Prints the loudness.

```sh
node tools/game/cut.ts folder out.mp4 "take:from-to take:from-to*gain ..." [crf=18] [height]
```

Times are seconds inside the take. The sound of every take runs .25 s into the next one. `FFMPEG` may be the path of
an ffmpeg; empty or `module` takes the npm package.

### film.sh

Films takes at Full HD on an 8 processor machine, two at a time, and brings back one film per take.

```sh
sh tools/game/film.sh shots/name "take:from-to take" [fps=60]
```

## tools/heat

### shots.ts, shots.sh

Pictures of the heat view and the see-through animals into `shots/heat/`. Names pick shots from `shots.json` by how
they begin.

```sh
sh tools/heat/shots.sh [names] [w=960] [h=540] [q=1] [time=name] [plans=form,from,to,height]
```

- `time=name` measures that shot, plain and in heat. `plans=skink,1,40,.5` lists the body plans of seeds 1 to 40.
- With `time` or `plans` pictures are only taken for names that are given.
- A shot: `{eye, yaw, pitch, up, day, mode, zoom, strong, storm: {plan, t}, animals: [...], people: [...]}`. Modes:
  `plain`, `heat`, `both`, `strip`, `page`, `walk`.
- An animal: `form` or `veiled` (0 or 1), `at` metres ahead, `off` metres to the right, `turn` heading against the
  view, `walk` speed, `seed`, `height`, `before`, `gaze`. One that walks starts `before` seconds earlier (6), so that
  it has left prints behind it when the picture is taken.
- A person: `{at, off, turn, walk, scan, look, leaves, crouch, before}`. `leaves` fades out while the pictures are
  taken. People look at the camera once a frame, so the frame counter also has to go on while nothing is drawn.

### view.ts

The page of these pictures, `/tools/heat/view.html` under `npx vite`. With `?play` one can use it: drag looks, W A S D
walk, H switches the view, the wheel zooms from 1 to 6. `?quality=0..2`.

### game.ts

The heat view inside the game itself: they come, you turn, look, scan. After `npx vite build`.

```sh
node tools/heat/game.ts [out=shots/heat/game]
```

## tools/people

### shape.ts

The suit as distances, part by part. Metres, in the bind pose of `src/people/plan.ts`. `bake.ts` makes the mesh from
it.

- A part: `{name, mat, lo, hi, step, tris: [near, middle, far], d(x, y, z, o), bones(x, y, z), twin}`. `d` is the
  distance. It may leave in `o`: `paint`, metres to the middle of the stripe in the trim colour, with a sign (`band`
  is half its width); `seam`, metres to the next seam, with a sign that changes there; `mat`, another material.
- Several seams are one number that is continuous and zero exactly on each of them.
- Folds of cloth are rings that wander and break, deeper on the side where the joint closes.
- The cloth goes in under the hem of the chest plate and swells out below it. Under the hem it moves with the plate,
  or a bent back would push it out over the plate.
- The knee is padded behind the plate, because a bent knee opens the plate.
- The pack moves away from the back when the back bends. So its shade must not stay on the back: `least` is the least
  light a point gets there.
- The right glove holds the scanner, the left one hangs loose: fingers a little curled, palm towards the thigh.
- `hides` marks what covers others for good in every pose. Under these parts nothing is drawn.

### bake.ts, bake.sh

Makes `public/people/suit.bin`: a mesh through every part, simplified in three steps, with what the paint needs at
each point (shade, edges, seams, trim) and the bones that carry it. About a minute on a test machine.

```sh
mergestorm run --wait 1800 --fetch 'public/people/**' -- "sh tools/people/bake.sh [quick]"
```

- `quick` takes steps that are 1.6 times as wide, for a draft.
- meshoptimizer 1.0.1 (MIT) makes the lighter versions. It is installed into `/tmp/meshopt`, is used only here and
  never in the game. `MESHOPT` names the file of its simplifier; `bake.sh` sets it.
- The file: 4 bytes length, a line of JSON, then all points, then all lists of corners.
- How sharp an edge is gets fitted to the triangles that are left. Otherwise a corner would drag its worn paint across
  a whole plate.
- Where two parts meet, a point may lie just inside the other one. Its light is taken from right above.

### paths.ts

Ways to move, as a player would press the keys: `[seconds, {x, z, run, crouch, jump}, {turn, pitch, scan, seat}]`,
`turn` in radians a second. Names: `stand look walk run pace bend sharp sides crouch jump scan stops`.

### measure.ts

Numbers of every path on flat and on the real ground: slide of the boots, distance from the player, sinking, floating,
how fast a joint turns, jumps. It takes the public movement (`made`) and the recorded one (`recorded`) if
`private/people` is there.

```sh
node tools/people/measure.ts [path ...]
```

### trace.ts

Where a path goes wrong, frame by frame. `from` and `to` in seconds.

```sh
node tools/people/trace.ts made|recorded path from to [heading=1]
```

### page.ts

The people bench: explorers in the real valley, moved by a real player's wishes. `npx vite`, then
`/tools/people/index.html`. W A S D, Shift, C, Space and R move one of them, Q and E turn it, dragging the mouse turns
the camera. `?plain` takes the public movement. Also `?quality` and `?start`.

### shots.ts

Pictures of the people bench into `shots/people`.

```sh
mergestorm run --wait 1800 --fetch 'shots/**' -- "sh tools/pod/setup.sh; node tools/people/shots.ts q=0 four walk run"
```

Options: `[names from views.ts] [q=1] [hour=0..2] [ask=plain] [out=shots/people] [lanes=2] [cost=1]`. `ask` goes into
the address of the page. `lanes` is how many pages run side by side. `cost=1` prints milliseconds of script per
person.

### views.ts

Every picture of the bench. `round` goes around the person in degrees, 0 looks into the visor. `middle` is seen
through a long lens from where the light versions and the strides from the table are in use.

## tools/pod

### setup.sh

Once per test machine: puts Chromium into `/tmp/pw`.

### bake.ts, bake.sh

Bakes how light reaches every point of the pod, or of the scanner and its glove.

```sh
mergestorm run --fetch 'public/pod/**' -- "sh tools/pod/bake.sh 96"
mergestorm run --fetch 'public/pod/**' -- "sh tools/pod/bake.sh 200 tool [step of the glove in metres=.0019]"
```

- The first writes `public/pod/light.webp` and its JSON, the second `scanner.webp` and `glove.bin`.
- The number is rays per point (24 if left out, good for a draft). It is rounded to a square: 96 gives 100. Indoors
  the root is .7 as large, so 96 gives 49.
- Rays bounce, five times at most, until they reach the sky, the ground, the window, the doorway or a lamp. The
  picture holds which of them they reach. Colours come in later from the valley's own light, see `src/pod/paint.ts`.
- Window, doorway and lamp are small as seen from most places. Each point asks them directly instead of hoping to hit.
- Bolts, words and loose things throw no shadow. The ground under the pod is dimmer.
- One grey picture for each way light comes in, side by side: 2 x 2 for the pod, 2 x 1 for the scanner. Stored as cube
  root. Noise is calmed among neighbours on the same surface.
- webp near lossless at 80, which is at most one step off. A smaller file shows its blocks in the soft shade indoors.
- `glove.bin`: counts of points and corners (uint32), places in 1/60 mm (int16), normals (int8), then bytes for
  rubber, strap, sky and ground, then triangles (uint32).
- `sharp` is installed into `/tmp/sharp`, outside the project. Node gets 5000 MB.

### glove.ts

The glove that holds the scanner and the sleeve behind it, made of distances (capsules melted into each other).
`bake.ts` calls it. Points are given along the grip (down), to the right, and forward (away from the reader).

### game.ts

The pod and the scanner in the real game: the bot plays, and the moments that matter are drawn for a desk (1720 x
967), an upright phone (390 x 844) and one on its side (844 x 390).

```sh
mergestorm run --size full --wait 1800 --fetch 'shots/**' -- "npx vite build && node tools/pod/game.ts shots/game 5"
```

Arguments: `[out=shots/game] [minutes=5]`.

### page.ts

The pod bench: the real valley, the pod on it and the scanner in the hand. `npx vite`, then `/tools/pod/index.html`. W
A S D walk, Shift is quicker (6 m/s), drag looks, E door, R raise, T storm on the pod. `?quality ?start ?heading`. The
storm comes from the side of the window.

### shots.ts

Stills of the pod bench.

```sh
mergestorm run --wait 1800 --fetch 'shots/**' -- \
  "sh tools/pod/setup.sh && node tools/pod/shots.ts w=1280 h=720 far door room"
```

Options: `[names from views.ts] [w=1280] [h=720] [q=1] [out=shots] [lanes=2] [ask=] [time=1]`. Without names it takes
all. `time=1` takes no pictures: it says what the valley costs alone, with the pod, and with the scanner.

### views.ts

Where the pictures are taken from, in the pod's frame: door +Z, left +X. With `soil` y counts from the ground there.
`sun0` to `sun315` are the scanner's display at eight headings to the sun, 0 looks towards it.

## tools/ride

### pack.ts, pack.sh

Packs the crawler CR-07 of our own game Caldera Run (MIT) into `public/ride`: `crawler.bin` with every part,
`crawler.json`, `shade.webp`, `shade-low.webp` and seven sounds. On a test machine, never on a laptop.

```sh
sh tools/ride/pack.sh
node tools/ride/pack.ts caldera-run-folder out
```

- `pack.sh` takes `marginsystems/caldera-run` at commit `d6d161bdd21b40dd14eafbe836c37f1e58114244` into
  `/tmp/caldera-run` and installs what `tools/ride/package.json` asks for.
- A part keeps its own axes and its size in Caldera metres, Y up, Z forward.
- Per point: place, normal, place in the shade picture, and a tag: material, how much sky it sees (cast here, 40
  rays), and whether it is a chamfer or another thin face, where paint goes first.
- Three lists of corners: everything, the same shape with fewer faces, and a coarse one for shadows.
- `PARTS` rows: name, file, node, width below which a face is thin, share of faces kept for the middle version, and
  for the shadow. `FULL` thins parts that come finer than anybody can see.
- Edges flatter than 38 degrees are smoothed where the source has no normals.
- The last 12 pixels of the 2048 wide shade picture are white, for parts without a picture.

### cabin.ts, bounce.py

Bakes the light inside the cabin into `public/ride/cabin.bin`. Both in the same checkout, one after the other; the
second needs Blender (Cycles).

```sh
node tools/ride/cabin.ts
blender -b -t 6 --python-exit-code 1 -P tools/ride/bounce.py
```

- `cabin.ts` exports exactly the fixed interior, with upholstery and steering column, without needles and steering
  wheel.
- 15 x 10 x 22 probes in Caldera's axes. Each has six squares that face outwards, with 3 x 3 texels of its own, hidden
  from the rays of all other probes.
- Stored: mean colour, mean strength, and the direction light comes from. What the open sky gives is kept apart from
  that, so the vehicle can cross the shadow of a cloud without counting baked light twice.
- Direct sun and the valley's live sky come in at runtime.

### feel.ts

How a drive with open eyes feels, in numbers: for every start how fast it goes and what takes its speed (push, rise,
ground ahead, walls, keel).

```sh
node tools/ride/feel.ts
```

### shots.ts, shots.sh

Pictures of the crawler in the valley into `shots/ride/`. `shots.sh` empties that folder on the test machine first.

```sh
sh tools/ride/shots.sh near chase w=960 h=540
```

Options: `[names] [w=960] [h=540] [q=1] [fw=384] [fh=216] [sound]`. A name that ends in `*` takes all that begin so.
Without names it takes all but `film*`. `fw` and `fh` are the size of one picture on a film sheet. `sound` prints how
loud a drive is, in dB for every half second.

- A shot: `start, at, heading, day, drive: [[seconds, want], ...], cam, person: [x, z], pod: [x, z], storm, lamps`,
  `find, reach, fps, wide, tall`. `person` stands in the machine's axes and is 1.8 m tall, to show the size.
- `cam`: `{az, high, dist, look: [x, y, z]}` around the machine, `{seat, yaw, pitch}`, or `{chase: true, yaw, pitch}`.
- `find: {stone}` looks for a place where one front wheel stands on a stone of about that height, `{steep}` for ground
  about that steep.
- Film sheets are five pictures wide, so that one sees the movement.

### view.ts

The page of these pictures, `/tools/ride/view.html`. W A S D drive, Shift is quicker, Space brakes, L lamps, V seat or
chase, drag looks. `?storm`, `?quality`.

## tools/skin

### shoot.ts

Stills of the skin bench, on a test machine. Uses port 5311, so not beside `npm run dev`.

```sh
node tools/skin/shoot.ts --size 960x540 'elephant:flank@.6/60 eye@.2/60' 'croc:back@1.5/90'
node tools/skin/shoot.ts '9.giant:flank@.3/60 whole@0/90 knee@1/60w1.2 side@0/40r1'
node tools/skin/shoot.ts 'eyes:elephant/50 monitor/120y.5p.2g.3'
```

Options: `[--size 960x540] [--out shots] [--type jpeg|png] [--page address] [--workers 2] [--valley]`. `--valley` puts
the bench in the real place; its files begin with `v`.

- A shot is `look:place@metres/degrees`. The degrees are to the sun: 0 behind the camera, 90 from the side, 180 into
  the sun.
- Places: `flank back shoulder knee foot belly head eye ear horn throat whole front`.
- `b.5` bends the legs, `j.05` shakes the soft parts.
- `eyes:look/degrees` shows an eye alone: `y` and `p` turn it, `g` moves the ball between its lids, `s` is the seed.
- `9`, `9.giant`, `9.crab.scales` are grown animals: seed, form, and another skin. For them metres count from the
  surface, and 0 fits the whole animal in. `w1.2` walks and `r1.2` runs for so many seconds, `c` counts what crawls
  when the camera moves by parts of a pixel, `j` checks whether the shadow wobbles with the flesh.

### check.sh

Tests, timings and stills in one go, on a test machine. The arguments go to `shoot.ts`. It deletes `shots` first.

```sh
TIMES=1 SIZE=960x540 sh tools/skin/check.sh 'elephant:flank@.6/60'
```

`TIMES` also runs `time.ts` with a profile and prints the twelve functions that take longest.

### page.ts

The skin bench, `/tools/skin/index.html?look=&at=&far=&sun=`: one animal, a low sun, sky light from a photographed sky
and a dusty plane.

- The sun is taken out of the photograph and becomes a lamp of the same strength, so it is not counted twice.
- The counts of `c` are taken against a plain grey skin, so outlines and shadows do not count. For `j` the body is not
  drawn, so every pixel that changes is shadow.
- In `eye()`, `gaze` moves the ball between the lids; `look` is the skin.
- `sky.hdr` is Syferfontein 18d Clear (Pure Sky), 1k, from Poly Haven, CC0.

### body.ts, looks.ts

Stand-ins for the bench. `body.ts` is an animal of melted capsules, meshed with surface nets, with every attribute the
contract asks for. `eyeStudy` is one eye between its lids with 8 cm of head around it. Real animals grow in
`src/animal/`. `looks.ts` has skins in the colours of real animals:
`elephant okapi monitor shingle croc toad salamander`.

### near.ts

Animals from three metres, part by part, on the built page. Without kinds it takes all eight of the valley.

```sh
node tools/skin/near.ts [out=shots/near] [kinds] [views=side,head,chest,hip,foot] [valley=1] [width=1920] [height=1080]
```

More views: `eye back`.

### walk.ts

Every kind walking past at 12 m and at 3 m, at two hours of the day.

```sh
node tools/skin/walk.ts [out=shots/walk] [kinds] [hours=0,2] [valley=1] [width=1280] [height=720]
```

### field.ts

Matched field pictures on the built page: the whole body, the face at 1 to 3 m, and a 1:1 crop of the 1920 x 1080 game
camera at 20, 40 or 60 m, not zoomed and not resampled. The last word on whether two coats can be told apart.

```sh
node tools/skin/field.ts [out=shots/field] [valleys=1234] [hours=012] [width=1280] [root=dist] [sample|all]
```

- `sample` takes each kind once per valley and changes distance and light in turn. `all` takes every combination.
- One page is used for everything: a fresh one would rehearse every herd again.
- The pod is hidden, so that it does not stand in the 40 and 60 m sight lines.

### clay.ts

A body in plain clay, drawn without a graphics card, to judge its shape. One picture per view, side by side.

```sh
node tools/skin/clay.ts [out=clay.ppm] [form=grazer] [views=head,chest,hip] [valley=1] [size=700]
```

Views: `head front eye side chest neck hip foot`.

### cost.ts

What the skins cost. After a build.

```sh
node tools/skin/cost.ts [out=shots/cost] [both|body|frames|software|encounter|encounter-software] [root=dist]
```

- `frames` needs an NVIDIA machine that nobody else uses, at 1920 x 1080, and stops without one. The software modes
  check the route and the draw cost on Linux.
- `encounter` faces the first breach of the sandworm. The 13 walkers have to stay in view as well.
- The herd is seen from the side, small animals in front and the giant behind. The hand scanner is left out, because
  it would cover the front row.
- Bodies are asked from the nursery directly, past the game's cache of bodies.
- llvmpipe can queue seconds of work while `requestAnimationFrame` keeps ticking. So the software modes read a pixel
  after each frame to wait for it.
- Writes `report.json` and `herd.jpg`.

### herd.ts

What ten animals cost, on a machine with a graphics card. Draws the same picture many times, with the herd and without
it in short turns, and waits for the card each time.

```sh
node tools/skin/herd.ts [kinds=grazer,runner,hexer] [width=1920] [height=1080]
```

### grow.ts

How long the eight bodies of a valley take to grow, best of three.

```sh
node tools/skin/grow.ts [valley=1]
```

### time.ts

How long the layout of a grown body takes and how much memory its tables use. `--cpu-prof` tells where the time goes.

```sh
node [--cpu-prof] tools/skin/time.ts
```

### flight.ts, air.ts

A separate, muted bench for the flying animals. `air.ts` is its entry; the game keeps its own.

```sh
node tools/skin/flight.ts [out=shots/flight] [build]
```

`build` only builds and leaves a preview in `shots/flight-dist`: open it with `?mute&play&fly`. There F goes near and
Q switches the heat view. `flight.ts` puts `/tools/skin/air.ts` in the place of the game's entry in the HTML.

### wildlife.ts

The flock in the regular build, entered like a player: first the view out of the door, then the same flock in
daylight, close, and through the heat visor.

```sh
node tools/skin/wildlife.ts [out=shots/sky] [root=dist] [valley=1] [size=1280] [quality=1]
```

### sandworms.ts

The sandworm. The door and heat views use the game camera. For each hour the same crossing, the eye and the jaw are
also taken with a field camera.

```sh
node tools/skin/sandworms.ts [out=shots/sandworms] [root=dist] [valley=1] [size=1280] [quality=1]
```

Pictures that end in `-before` are only made for valley 1.

## tools/storm

### rover.ts

Replay the storm in the crawler's chase camera at 30 simulation steps per second. The eight pictures include all
three breaches, the height field beyond the pod at the salt pan, and the clearing. The replay checks that the storm
uses the same height maps as the terrain, the third Orren surfaces on each wave, and the storm pass ends.

```sh
node tools/storm/rover.ts [out=shots/storm] [root=dist] [valley=1] [width=1344] [quality=1]
```

Use quality 0 for a touch viewport. Valleys 1, 2 and 3 start in the first, second and third hours respectively.

### blue.ts

Makes `src/storm/blue.ts`: 64 x 64 thresholds without clumps or lattice, by the method "void and cluster". The
tightest cluster moves into the widest void until nothing moves any more. Always the same result.

```sh
node tools/storm/blue.ts
```

### shots.ts, shots.sh

Stills of the storm at chosen seconds into `shots/storm/`, on a test machine.

```sh
sh tools/storm/shots.sh [names] [w=1280] [h=720] [q=1] [run=g_42,41,42,30] [hear=g_42,48] [list=file.json] [lanes=2] \
  [replay=g_42,56,56.2+w_65,93,93.2] [seams] [out=shots/storm]
```

- Names pick shots from `tools/storm/shots.json` by how they begin. `list` takes another file. `lanes=2` draws two at
  a time.
- `run=g_42,41,42,30` draws the seconds 41 to 42 of a shot at 30 pictures a second.
- `hear=g_42,48` writes its sound, with the ear in the pod from second 48. It says how loud every four seconds are in
  four bands (below 100 Hz, to 400, to 2000, above), the highest sample and the largest step between samples. The
  storm starts at second 2 of the sound; the printed seconds count from its start.
- `replay=...` draws the same pictures that the check for jumps sees, several spans joined with `+`.
- `seams` compares pictures round the edges of a storm, see `view.ts`.
- With `run`, `hear` or `replay` and no names, no other stills are taken.
- A shot: `{t, storm: {from, warn, hold}, at: [x, z], heading, pitch, fov, wind, ...}`.
  - `t` is the second of the storm. Shots with the same storm and place go on from each other, so keep them in order
    of time.
  - `day` 0, 1 or 2. `moves` is the hour that comes while the storm is thickest, as in the game.
  - `flash: [seconds ago, strength, metres ahead, metres to the right]`.
  - `giant: [metres ahead, metres to the side]`, `posts`, `cabin`: things for the dust to hide, see `view.ts`.
  - `shelter` 0 to 1, `room`, `ease` (`storm.ease(6)` is called that many seconds before `t`), `calm` and `sown` (sand
    without a storm).

### check.sh

Tests, the build and stills in one go on a test machine. Takes what `shots.ts` takes.

```sh
sh tools/storm/check.sh [what shots.ts takes]
```

### hours.ts

The three hours in the game itself: the way out of the pod, the pod from outside, its inside, the nearest animals.

```sh
sh tools/box.sh shots/hours "node tools/storm/hours.ts hours=0,1,2 width=1280 q=1"
```

The three options and their values are the defaults. The pictures always go to `shots/hours`.

### time.ts

What the storm costs on a real graphics card, second by second, at 1920 x 1080: each view with the storm and in calm
air.

```sh
mergestorm run --size nvidia --wait 1800 -- "node tools/storm/time.ts"
```

Options: `[names|none] [walk] [jumps] [hours] [creep] [q=1,...] [at=1280]`.

- `walk` also walks four metres and looks for edges and stones that jump. `at` is the width of these pictures.
- `jumps` looks for jumps in the light of the storm, three times, because the wind goes on and every storm is another
  one.
- `hours` goes through storms in which the day moves on: what a picture takes just then, and whether anything jumps.
- `creep` walks half a millimetre a picture. Then the ground hardly changes and only shadow edges that jump are left.
- `none walk at=640` only walks, small enough for a machine without a card.

### view.ts

The storm on its own, `/tools/storm/view.html` under `npx vite`. Drag looks, W A S D walk, Shift is quicker, Space
starts a storm from where you look, M turns the sound on and off, H stands in the shelter. `?quality=1`, `?warn=60`
and `?hold=40` are seconds of the storm.

- For the dust to hide: grey posts of 2 m at 4, 8, 16, 32 and 64 m, a plain cabin to look out of, and a stand-in for
  the giant that walks past the window, 6 m high.
- `window.still` runs the storm up to `t` and takes one picture. Shadows are asked for within 24 m, as in the game.
- `window.time`: milliseconds a picture takes at `t`, and what is left without the storm.
- `window.seams`: three things that must not show. The first picture of a storm, the last one, and any trace of it
  afterwards. Largest step of a pixel (0 to 255) and how many values (red, green, blue and alpha of each pixel) are more
  than two steps off. A storm that ends by itself leaves its sand; `clear()` takes that away too.
- `window.jumps`: goes through a whole storm and watches 16 x 9 fields: the largest change of the mean brightness of a
  field from one picture to the next, and when. Lightning is left out, it has a test of its own.
- `window.hear`: the storm as sound, drawn into a buffer. Mono, 32 bit, base64.
- `window.walk`: walks at 1.5 m/s and 60 pictures a second. In tiles of 16 dots: how much a picture usually differs
  from the last, and what changes more than just before and just after. That is a stone or an edge that pops.

## tools/typescript

The scripts of the move from JavaScript to TypeScript.

### convert.ts

`node tools/typescript/convert.ts <checkout>` turns every `.js` and `.mjs` file of a checkout into `.ts`: new references,
no comments, formatted, `// @ts-nocheck` on top. It works on the files Git knows and leaves the result staged. The packages it
needs come from the checkout it is started from, the other one needs no `npm ci`.

- Comments are found between the tokens of the TypeScript scanner, so text in strings, templates and patterns stays.
  Lines that name a licence stay too.
- A reference changes only when it leads to a file that is renamed. In `src/` other strings are never touched, they ship.
- `f(a < b, c > (d))` means something else in TypeScript than in JavaScript. No file had it; after a conversion compare
  the build.

### bring.sh

`sh tools/typescript/bring.sh <branch> [new name]` brings a branch from before the move over: it converts the merge base with
`origin/main` and the branch, and puts the difference as one commit on a new branch (`<branch>-ts`) from `origin/main`. The old
branch stays as it is. Conflicts show up as in any `git cherry-pick`.

### compare.ts

`node tools/typescript/compare.ts <older dist> [dist]` compares two builds byte for byte. The hashes in file names count as
equal, and so do the endings in the keys of `import.meta.glob` (`./world/index.js`, `./world/index.ts`), which are names
of source files. Exit code 1 when something differs.

## tools/world

The valley: sources, bakes, measurements. The page itself needs none of it. The packing scripts need `npm install` in
`tools/world` (meshoptimizer and sharp).

### Order of a whole bake

1. `python3 tools/world/fetch.py` gets the sources into `tools/world/cache` (git ignores it).
2. `sky.py 0 1 2` packs the skies. The bakes read where the sun stands from `sky.json`, `day1.json` and `day2.json`.
3. `node tools/world/rocks.ts`, then once `node tools/world/farther.ts`.
4. `node tools/world/surfaces.ts`.
5. `bake.py`: the middle of the valley, about two minutes.
6. Copy `top.*`, `placed.bin`, `cover.webp` and `day?_stones.bin` from `public/world` to `tools/world/first`.
7. `far.py`: the land around the middle.
8. `node tools/world/places.ts`: levels of detail for what stands out there.
9. `node tools/world/starts.ts`: open places with room to run, into `top.json`. Run it, and step 10, whenever plants move.
10. `node tools/world/sizes.ts`: the list of files for the start screen.

On a test machine `bash tools/world/all.sh` does steps 5, 6, 7 and 9. Step 8 is only needed when `places.py` changes. The first hour in `days.json` is the one the middle is baked
with, hours 1 and 2 follow it.

A new hour of the day is a line in `days.json`, then `fetch.py skies`, `sky.py N` and, if its sun stands elsewhere,
`bake.py` and what follows it.

### stream.py

The river: a course through fixed points, fords and narrows, a bed carved into the land, banks that hold it, pools beside it
and the lake in the gully. `bake.py` and `far.py` both import it, so the middle and the land around agree. Water never
runs uphill, `test/world/water.test.ts` checks it. At z -201 the river falls over a short rapid into the lake, which is level
(`LAKE`) and nowhere deeper than `WADE`: nobody can swim, and the water has no underside.

### setup.sh, box.sh

To be sourced on a test machine. `setup.sh` sets `$PY`: Python through uv with numpy, scipy, numba, pillow and
scikit-image. `box.sh` puts Chromium into `/tmp/pw`.

### fetch.py

Gets the CC0 sources from Poly Haven: four ground surfaces, seven scans of rocks, the skies of `days.json`. Every file
is checked against the size and MD5 of the provider. Standard library only.

```sh
python3 tools/world/fetch.py [skies]
```

### sky.py

Packs the photographed skies, one for each hour in `days.json`.

```sh
uv run --with numpy --with scipy --with pillow python tools/world/sky.py [0] [1] [2]
```

- Without a number it packs 0, the late morning, which is the photo as it was measured.
- The photo is seen from inside: x = cos(phi), z = sin(phi). Below the horizon it is mirrored, so that half is not
  used.
- The disc of the sun and the lens flare are taken out: within 2.6 degrees the light goes on as it falls off outside.
- With `elevation` in `days.json` the rows are taken from a little further down, most at the sun, none at the zenith.
- The colour of the horizon for the haze is the mean of 1 to 5 degrees up, by direction.

### hdr.py

Reads Radiance pictures (RGBE). Only the newer run-length form.

### rocks.ts

Turns the scanned rocks into one small binary: every rock separate, three levels of detail each. Also one picture per
map with a layer per scan. Writes `rocks.bin`, `rocks.json`, `rocks_colour.webp`, `rocks_relief.avif`.

```sh
node tools/world/rocks.ts
```

- Triangles at the closest level go by how large the rock is in life, 12000 down to 1300.
- A rock is centred in x and z with its foot at y 0.
- The scan's own occlusion is laid gently into the colour. Relief holds the normal's x and y and the roughness.

### farther.ts

Adds a fourth level of detail to every rock, for stones that are a few pixels wide: the land around the middle shows
tens of thousands at once. The other three stay as they are, byte for byte. Run once after `rocks.ts`; it stops if the
level is there.

```sh
node tools/world/farther.ts
```

Seams of the picture may close at this level. At that size nobody sees them.

### surfaces.ts

Four scanned ground surfaces, 2048 x 2048 each, stacked into two pictures.

```sh
node tools/world/surfaces.ts
```

- `ground_colour.avif`: the photo, with large blotches levelled so that the tiles do not show from afar. The blur for
  that wraps around, so the tile still closes.
- `ground_relief.avif`: red and green are the normal's x and y, blue is the height of the surface.

### land.py

The shape of the valley as four height grids inside each other. Used by `bake.py`.

- `DIP` is the way the layers of rock go down (x, z), at -38 degrees. `AXIS` is the way the valley runs.
- The noise is turned a little every octave, so that no direction shows.
- Hogbacks are long plates that stand out of the slopes, a scarp to one side and a bare back to the other. A few large
  breaks in the crest, not a row of teeth. Layers of the plate step back a little down its face.
- `BLADES`: where, how long, how high, how many side by side. `WASHES`: points, half width, depth. `LANES`: straight
  runs, from and to.
- Some plates of the ribs are gone and their place is filled with sand.
- The middle of the valley stands at height 0.
- The walk stays rough but never steps up more than an animal of .3 m can take.
- At the end the fine heights are handed back to the coarser grids, so that all four agree wherever they meet.

### bake.py

Bakes the middle: heights, placed rocks, light, what lies on the ground.

```sh
mergestorm run --no-setup --fetch 'public/world/**' --fetch 'shots/**' -- \
  ". tools/world/setup.sh; \$PY tools/world/bake.py"
```

- `\$PY` needs its backslash, or the own shell puts nothing in its place before the command travels.
- The land is kept in a cache under the hash of `land.py`, so it is only grown again when that file changes.
- A rock stands on the lowest ground under its rim, so that no edge hangs in the air. What has broken off lies around
  the large ones. Sand has drifted against them (`WIND`).
- Where the finest grid ends, it lies exactly on the next one.
- After the heights are rounded for the file, everything goes on with the rounded ones. So light and rocks belong to
  what the page sees.
- `FINE`, 1/64 m, is what a foot stands on. Rocks are stored only for the half metre blocks that hold one, 16 x 16
  samples each.
- The light takes several looks per point and a soft edge. Otherwise crests that the sun just grazes get a dotted
  edge.
- `cover`: red is sand that has gathered, green is bare rock, blue is pale crust near by and hard blades far away.
- Each placed rock stores how much sun its foot and its top get.

### top.py

Reads and writes `public/world/top.bin`.

### far.py

The land around the middle, out to 256 m. Runs after `bake.py`.

```sh
mergestorm run --size full --no-setup --fetch 'public/world/**' --fetch 'tools/world/baked.json' --fetch 'shots/**' -- \
  ". tools/world/setup.sh; \$PY tools/world/far.py [quick]"
```

- `quick` makes heights and stones only, no light.
- It writes the raw shapes of the places to `tools/world/cache/places_raw.*`, which this command does not bring back.
  `places.ts` needs them: run it in the same command, or add `--fetch 'tools/world/cache/places_raw.*'`.
- Start nothing else in the worktree meanwhile: a second run sends the old files over the new ones.
- `HALF` 224 m is where one can go. The finest lattice covers all of it, x = i / 16 - 256. A piece is 128 points wide,
  64 pieces along a side.
- The end of the land comes in by up to 20 m and never lies further out than 221 m.
- Where it ends there is a gully or a step. The gully is at most 21 degrees steep on the way down, so that a vehicle
  also gets up again. It has a flat sandy bed, and its far bank is as steep as earth stands. Whoever drives out turns
  round in it, and nobody falls. The step is a wall of layers towards the valley with ledges in it and a long back
  outwards.
- The shape has a point every half metre, so it holds no sharper edge and is smoothed for that.
- The pieces of fine relief do not come from the washes of the middle, its smoothed walk and its largest rocks. A
  piece is never laid beside itself.
- Stones have four ways to lie (`TILT`: how much, which way). A table of tops covers -1.45 to 1.45 of a rock's own
  size.
- A stone comes with the piece of the middle it was made for, so it lies in its hollow or behind its drift, with
  another shape and turned another way. Large ones have settled .12 deeper. Nothing stays lying on a wall.
- What belongs to a place lies around it: boulders under the fallen cliff, the largest rolled furthest, what the
  crater threw out, gravel in the river, rubble at every foot and along the end of the land.
- `free` asks the circle whose middle is nearest, and a larger one beside it can reach further. Stones in such a
  circle are left out at the very end, so that every other stone keeps its place. The land in `public/world` was baked
  before that: 660 of its 85330 stones still reach into the foot of a place, where they look like blocks that lean on
  it. The next bake leaves them out and moves no other.
- Light has a point every 12.5 cm and lies in 16 squares that load after the first picture. The edge of a shadow is
  stored wide and drawn sharp.
- Stones out there take sun and sky from the half metre grid alone. So that grid is baked without them, or each would
  stand in its own shade.
- `cover` as in `bake.py`. Over .65 of blue the page draws salt.
- `baked.json` holds the hashes of the ground and its light. A test compares them, so that no old light stays behind.

### places.py

What `far.py` lays into the land and what stands on it.

- River: at the outside of a bend the bank breaks off. The last water kept to a narrow run.
- Crater: to the south-east the rim has slumped. There one can walk in.
- `DOORS`: where a road reaches a place, at its edge and with the best view.
- Rock is worn along the tilted layers (`q_of` is the height across them). Some of the standing stones still carry the
  hard layer that kept them. Beside the arch stands what is left of the wall it was once part of.
- Bones: vertebrae sunk by turns, some ribs fallen. The skull is 7 m long, lies on its lower jaw and is turned over by
  9 degrees. Its points are given along from the back of the head, up, and to the side.
- `circles` says where the shapes are in the way.
- The light of the sky comes from 32 directions, as many in each part of the sky as it gives light to flat ground.

### preview.py

The shapes of `places.py` on flat ground in plain clay, within a minute, as `shots/see_*.jpg`. Without a name it draws
all.

```sh
. tools/world/setup.sh; $PY tools/world/preview.py [bones] [stones] [arch] [needle]
```

### shade.py

Hill shading of the packed heights as `shots/shade_*.jpg`, to judge the land without a browser.

```sh
. tools/world/setup.sh; $PY tools/world/shade.py
```

### places.ts

Turns the raw shapes of the places into levels of detail. The two coarse ones load with the valley (`places.bin`), the
two fine ones after the first picture (`land_places.bin`).

```sh
node tools/world/places.ts
```

Triangles at the finest level go by what there is to see from close by: 15000 for the balanced rock, 52000 for the
bones. The edge of a baked shadow counts when faces are dropped, because it is worth a triangle too.

### sizes.ts

Writes `src/world/files.ts`: the bytes of every file the first hour needs, so that the start screen can tell how far
it is. Run it after every bake.

```sh
node tools/world/sizes.ts
```

### profile.ts

Heights along a line, to check a shape without a picture.

```sh
node tools/world/profile.ts x0 z0 x1 z1 [step=1]
```

### weigh.ts

What the stones in a picture cost in triangles, without a picture. Shots from `far.json`. `error` is how many pixels a
level may be off.

```sh
node tools/world/weigh.ts [error=1.8] shot shot
```

### shoot.ts

Pictures of the valley into `shots/`.

```sh
mergestorm run --fetch 'shots/**' -- ". tools/world/box.sh; node tools/world/shoot.ts [names]"
```

Options: `[names] [w=960] [h=540] [q=2] [day=0] [reach=] [depths] [spent] [drive]`.

- Names pick shots from `shots.json` and `far.json` (`f_` land, `p_` places) by how they begin.
- `q` 0 to 2 is the quality, `day` 0 to 2 the hour.
- `reach` is metres around the focus in which things cast live shadows. The game asks for 24, the shots for 3.
- `depths` takes no pictures. It compares what is drawn with `ground.height`, in millimetres.
- `spent` says which things cost the most triangles.
- `drive` measures what the page itself does per picture at 14 m/s, in milliseconds, without drawing.
- A shot:
  `{from: [x, height above ground, z], to: [same], fov, exposure, tone, props: [x, z], radius, steps, wait, exact}`.

### view.ts

The page of these pictures, `/tools/world/view.html?quality=2`: the valley with a grey ball (.5 m), a chrome ball and
a post (2 m) for scale. Drag looks, W A S D move, Shift is quicker. No sound.

- Pictures are only taken once the fine light of the wide land is there. The same after a change of the hour.
- `window.creep` compares every picture with the one before, tile by tile. A steady move changes a tile steadily. A
  pop is one picture in which a tile changes far more than just before and just after.
- `window.drive` gives the mean, the value that 98 % stay below, and the worst.
- `window.depths` turns the depth of random points back into places of the land. Pebbles, which nobody feels, and dust
  are left out. So are points where a hair sideways is a lot up and down: the rim of a stone and the brink of a crack
  are walls. `close` is within 6 m of the eye, or of the focus if the shot has `exact`.

### animals.ts

The animals in the valley: do they stand on it, do they raise dust. Needs a build.

```sh
npx vite build && node tools/world/animals.ts [names] [w=960] [h=540] [q=2]
```

In the list, `side` is degrees from the tail (180 is the face), `far` is in sizes of the animal, `high` and `look` are
metres above the ground in hip heights. The `trail_` shots look from behind down onto fresh prints.

### creep.ts

Does anything pop while the camera travels? Eight metres at four centimetres a picture, which is a walk at 2.4 m/s and
60 pictures a second. For a real graphics card.

```sh
mergestorm run --size nvidia -- "node tools/world/creep.ts q=2 w=960 h=540 reach=24 [ways]"
```

Options: `[ways] [q=1] [w=960] [h=540] [reach=2] [show=way:from-to]`.

- The game has `reach` 24. The default here is 2.
- Ways: `low eye high follow drive wide wide_eye arch pillars bones fall seam`. `drive` and `seam` go at 23 cm a
  picture, which is 14 m/s, the speed of the crawler. `wide` is as slow as the middle, so that the numbers compare.
  `arch` to `fall` go towards what stands in the land, so that its levels change.
- `show=high:2-5` saves those pictures of a way into `shots/` instead, to look at a jump.

### time.ts

What a picture costs on a real graphics card, part by part, at 1440 x 900 and all three qualities. The `_bare` views
are the same as those with prints, but without them.

```sh
mergestorm run --size nvidia -- "node tools/world/time.ts"
```

### load.ts

Where the time goes from opening the page to the first picture, in a fresh Chrome profile whose driver knows none of
the shaders.

```sh
mergestorm run --size nvidia --wait 1800 -- "node tools/world/load.ts"
```

- Options: `[q=1] [rounds=2] [profile] [trace] [phone] [still]`.
- `profile`: what the page itself does. `trace`: what the graphics process does, D3D's compiler above all.
- At the end it presses the button at once and watches 30 seconds: when the herds are there, which frames take over 34
  ms. Not with `still`.
- Other versions can lie in `tools/world/variants/<name>/src`. They are built and measured on the same machine, turn
  by turn. `src` is overwritten for that and put back.
- Every run adds another tiny number to each picture shader, so that the driver cannot take it from its own cache.
- The first picture counts as there when a pixel of it can be read, not when it was asked for.

### memory.ts

What a first visit costs: bytes over the line, and the highest memory until the first picture, a minute later, and
through a storm. Linux only, because it reads `/proc`.

```sh
mergestorm run --wait 900 -- "node tools/world/memory.ts [q=0] [width=844] [height=390] [sharp=3] [storm]"
```

- `sharp` is the device pixel ratio.
- Process of the page: resident memory of the browser process that holds the page, its workers and its unpacked
  pictures. An empty page with a picture of the same size is measured first. That is the browser's own share of every
  number.
- Graphics: every texture, buffer and target the page has asked for and not given back, by format. An unknown format
  counts as four bytes a dot and is named.
- Bytes over the line are given twice: as the files lie on the server, and with scripts, styles and JSON packed by it.
  Pictures and `.bin` files go as they are.
- `storm` starts the first storm at once and not after three minutes. A machine without a graphics card draws one
  picture in two seconds, so the script moves the game's clock on by itself, slowly while the new hour and the new
  herds are on their way.
- The list of arrays names every buffer once, under the first way that leads to it.
