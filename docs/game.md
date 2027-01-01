# Game notes: src/game and the files directly in src

`src/game/` holds one visit to a valley: herds, scanner, storms, pod, crawler seats, guide and words on the screen.
The files directly in `src/` are the two pages (`main.ts` the game, `lab.ts` the animal test) and what both share.

The design is in [GAME.md](../GAME.md) and [SECOND.md](../SECOND.md), units and axes are in
[CONTRACT.md](../CONTRACT.md), the frame order and the list of hard-coded sizes are in
[ARCHITECTURE.md](../ARCHITECTURE.md), the network is in [net.md](net.md). Here is only what those do not say.

Speeds that several files rely on: walking 2.3 m/s, running 5.4 m/s, crouched 1.15 m/s (`player.ts`). Everything above
3.6 m/s counts as running (`herd.ts`, `Game.who`).

## bot.ts

- `Bot` plays like a careful visitor. Tests, the film and `?bot` use it. It may only press what a person can press.
- `Bot.face` turns the head like a hand on a mouse: quick at first, then settling (a critically damped spring).
- `Bot.walk`: when the straight way passes within 3.7 m of the pod, it goes round the pod on the nearer side.
- `Bot.update`: a thing in the sand within 13 m comes before animals. It gives up on one after 15 s (`spent`) and
  remembers it in `passed`.
- The next goal is the nearest animal of a kind not scanned yet. See-through kinds are left out.

## explorer.ts

- `Explorer` is the panel about oneself: the figure as others see it, suit colours, arcade name, what one has done.
- `Explorer.row` is a radio group: exactly one entry is worn, arrow keys move along it.
- `Explorer.emblems`: the emblem sheet from `src/people/patches.ts` holds masks, not colours. Red is the light parts,
  green the parts in the trim colour, blue the whole emblem. What is neither red nor green is cloth.
- `Explorer.who(arcade)`: `arcade` means the page runs on Open Web Arcade, so there is something to sign in to.
- `Explorer.paint` draws the figure with the valley's own light into the main canvas and copies it out. It must run
  before the real picture of the same frame, which then covers it. See `plate.ts`.

## far.ts

- `Far` keeps herds out in the land, each on a round of its own. A herd appears when somebody comes near and goes when
  everybody has left. Only the computer that moves the animals runs `Far.update`.
- `AROUND` 43 m: radius of a herd's round.
- `COME` 140 m: a herd is there from this distance on. `LEAVE` 175 m: beyond it the herd is removed, but only animals
  nobody here can see.
- `SUDDEN` 105 m: farther than this a herd may appear in plain view. Nearer, only where nobody looks.
- `MOST` 36: animals in the whole valley, the birth queue included. When it is full, the herd farthest from everybody
  makes room.
- `Far.spots` are the entries of `ground.places` more than 100 m from the pod. With fewer than 4 of them it is a ring
  of 7 spots, 130 to 175 m from the middle.
- `Far.update(dt, game)` uses `minds`, `herds`, `crowd`, `queue`, `grown`, `wave`, `storms`, `kindsOf`, `keyOf`,
  `settle`, `unseen` and `lose` of `game`.
- `herd.round = s` is set again on every pass, because another computer may have moved that herd until now.
- Every spot gets another kind, and another one after every storm. Crabs never live out there.
- A herd starts on the rim of its round, not at the spot itself: what stands in the middle belongs to the land.

## finds.ts

- `Finds` is one thing per kind, lying in the sand. The states are `none`, `lying`, `carried`, `kept`.
- `Finds.has(kind)` makes the scanner read that kind twice as fast. Carried is enough, it need not be in the pod yet.
- `Finds.lay(wave)` puts out what belongs to the kinds of that wave: on open sand and apart from each other. The first
  one of wave 0 lies 9.5 to 15 m in front of the door.
- `Finds.put` lays a thing on its side along the slope and sinks it by a share of its height, so that the sand holds
  it: eggs 30 %, shells and scales 24 %, the rest 36 %.
- `Finds.dirt` paints clinging sand and missing light into the vertex colours near the ground. `f.clean` is the
  untouched copy, so painting twice does not add up.
- `Finds.update`: `take` means pressed in this frame. The scanner ticks from 13 m on, every 1.5 s far away and every
  0.16 s at 1.5 m. `near` can be taken (`REACH` 2.7 m), `seen` is only noticed (`NOTICE` 15 m).
- `Finds.keep` waits until a thing was carried for 1.7 s, because the way into the bag ends at 1.6 s.
- `LEDGE` is the ledge under the window in the pod's own frame, in metres. Negative z is the window side.
- `Finds.set`: shells and scales lean against the glass, the others stand on their broken end.
- `Finds.lose`: whoever faints outside loses what was carried. It lies again where it lay.
- `Finds.draw` moves a carried thing up to the eye for a look, then down into the bag at the hip. A kept thing is set
  down by hand once somebody is within 1.75 m of its place, or without a show when nobody looks there.

## game.ts

Time and callers

- `Game.advance(dt, want)` is the only way time comes in, so a film or a test can play a visit. It ignores `dt` of
  1e-5 or less: a browser's first frame can have no length at all.
- The constructor's `make` is `{skin({plan, laid, twin}), grow(seed, wish)}`. Pictures are optional, tests run without
  a renderer. `rides`, `heat` and `people` are what `createRides`, `createHeat` and `createPeople` give, each may be
  null.
- Constants in seconds: `FIRST` 170 until the first storm, `REST` 180 between storms, `KNOW` 7 between the moment the
  herds know and `storm.start`, `WARN` 56 until it arrives, `HOLD` 32, `AIR` 15.

Animals

- `Game.ground` is the ground as the animals know it: pod and machines count as boulders 5 m high. `Game.solid` is the
  plain ground.
- `Game.body` grows a kind once. All skins of a kind share what the first one worked out (`twin`).
- `Game.meet` compiles a kind's shader in the background, long before anybody sees it. `g.trial` must be kept: Three.js
  throws away a program nobody uses, and it would be built again.
- `Game.queue`: new bodies are born one at a time, at most one every 0.12 s, so that nothing stutters.
- `Game.populate`: in wave 0 the grazers stand in front of the window and the striders at the door. Later herds came
  with the storm and are spread along `ground.path`.
- `Game.haunt` settles the see-through kinds where nobody looks, once their bodies are grown.
- `Game.rush` is the big herd from beyond the ridge. It starts where the storm comes from, 75 m farther out than anybody
  in that direction (kept between 168 and 212 m), runs through and is gone.
- `Game.empty(true)` and `Game.depart`: when the herds change, an animal somebody watches is not removed. It keeps
  walking out of the valley.
- `Game.unseenAnimal`: the crawler can stand beside a giant while the pod is in a whiteout, so the storm at the pod
  proves nothing. An animal in the frustum counts as unseen only during `here`, with the heat view off, more than 120 m
  plus twice its size away, with dust above 0.95 both at the camera and at the animal.
- `Game.unseen(x, z, size)` asks whether somebody at this computer would see a thing of that size come or go there.
  It does not know what other players see.
- `Game.inSight`: the scanner can be pointed at a see-through animal only while the heat view is more than half on.
- `Game.who` picks the visitor an animal minds most: the nearest, runners count as nearer (0.6), and so does the one
  it already minds (0.8), so it does not switch all the time.
- `Game.bodies` are the circles nobody walks through: the trunk of small animals, the feet of the giant.

Pod and walls

- `Game.wall(e, f)` tells whether the pod's walls stand between two points. From inside one sees out through the window
  and the open door, from outside over the roof and past the sides.
- `storm.room` is the room the dust stays out of: the pod, or the cabin of the crawler while one sits in it.

Crawler

- `Game.leaving`: the driver who wants to get out brakes first and climbs out at 0.4 m/s. Driving on cancels it.
- `Game.sit`: at the wheel the head turns back to the way ahead after 1.2 s without looking around, above 1.5 m/s and
  not in the heat view. If two people take the wheel at the same moment, the one with the lower `order` keeps it.
- `Game.nose` moves the point animals react to up to 3.6 m forward: the front of the machine comes at them, not the
  driver.
- `Game.part`: a machine drives through nobody. An animal that has not made room is pushed aside and runs.
- `Game.beside` gives the machine close enough to climb into as `{ride, place}`, or null.
- `Game.chase` switches with one cut. A camera moving in a straight line between the two positions would go through
  seat, rear wall and engine.
- `Game.rider` puts the local figure into the same frame as the steering bones. Call it after `ride.view`.

Storm

- When everything out there is scanned, there is no reason to wait: the next storm is moved up to 20 s from now. Only
  when alone, and after 70 s.
- `rushIn` stands still on a follower while the keeper is silent. Whoever takes over then still owes the rush.
- Herds are swapped and the day moves on only in thick dust (above 0.85 at the player). In company the swap also
  happens 14 s after arrival. Every storm leaves a lower sun behind, up to day 2.
- `Game.pass` sends shapes past the window. `storm.flash` lights the dust behind one, so that for a moment it is a
  black shape.
- `Game.air` runs out in 15 s at full exposure and comes back in 5 s.
- The pod door shuts by itself for whoever is inside when the storm arrives, but not while another player on foot is
  within 11 m.

Several people

- `Game.arrive` brings in an animal that another computer moves. `Game.inherit(sky)` is the opposite: from now on this
  computer moves them, from where they stand. `sky` says how far the storm is, or is null.
- `Game.pose` is where I am, `Game.course` how the storm stands, both for the others.
- `Game.heed(sky, age, dt)` follows the keeper's storm. `age` is seconds since they said so. If theirs is over and ours
  goes on for more than 6 s, something was lost on the way and ours is cleared.
- `Game.point` marks what the player looks at, up to 200 m away.

Pictures

- `Game.find` only remembers the animal in `fresh`. Its page is drawn at the start of the next `advance`, in calm light
  (`weather.still`), because the storm changes the light later in the step. Things from the sand do the same with
  `picked`.
- `Game.draw`: the sharp shadow is a wide patch in front of the eye (`reach`), not a circle around the player.
- `Game.draw`: each newcomer is drawn once at a time of its own, even out of sight (`a.met`, one per frame). Otherwise
  the graphics card would prepare it at the moment it comes into view.
- `world.update` gets 6 m as its last argument while somebody sits in a crawler: the ground under the wheels must be as
  fine as the wheels feel it, also seen from behind.

## herd.ts

- `new Herd(kind, ground, at, seed)`: `kind` is an entry of `valley().species`, `at` where it lives now. `ground.free`
  moves the place out of rocks.
- `Herd.adopt`: these animals were somebody else's until now. Grown ones come first, and home is where they stand.
- `Herd.go(k, p)` is the herd's way, `k` from 0 to 1: `ground.path` in the middle, a round of its own far from it.
- `Herd.update`: now and then the whole herd goes to another place. Kinds with `file` are always on their way.
- A visitor, as a `Mind` notices one, is `{x, y, z, vx, vz, speed, crouch, hidden}`. `y` is the height of the eye.
- `Mind.speak(what)`: `'talk'`, `'alarm'` or `'warn'`.
- `Mind.notice` sets `fear`, 0 to 1.6. Above 0.55 the animal acts. Coming straight at it is worse than passing by.
- `Mind.update(dt, you, sky, others)`: `sky` is null in calm air, `{x, z}` as the unit vector towards where the storm
  comes from, or `{stay: true}` while the animals keep their heads down until it is over.
- Before a storm one head comes up first, then all of them. They look to where the storm is, then run away from it.
  `late` spreads this out, `Game.weather` gives the first animal of a herd a fifth of it. They part around a visitor
  in their way.
- Animals in `file` aim at the animal in front and leave room behind its tail. Chasing a spot behind a turning tail
  sent the whole file in circles.
- Even a lazy kind changes its patch now and then. Every member gets its own time to set off. The giant is always under
  way, slowly.
- A calf keeps to the side of its mother that is away from the visitor.
- `corner` slows an animal in a tight turn. At full walking pace it would overshoot the goal before the shoulders came
  around.
- `Mind.pickSpot` prefers a patch a few strides ahead with room for the whole animal. It checks the way too, so that a
  rock does not keep a forager circling its food.
- `Mind.charge`: bold kinds turn to face you, lower the head and call. Whoever stays is run at. It pulls up if you give
  way.
- `Mind.keepOut`: steering avoids rocks, but fright, a mother or a corner can still press an animal into one. Nose,
  middle and rump are then pushed out, at most at its own speed plus 1.5 m/s, so it slides along and does not jump.

## input.ts

- `Input` turns keyboard and mouse, or two thumbs, into `want`. It knows nothing of the game.
- `Input.lock` asks for raw mouse movement (`unadjustedMovement`) and asks again without it when that is refused. Some
  frames forbid pointer lock altogether, then dragging turns the head.
- Touch: a finger that lands in the left 42 % of the screen walks, others look. Two looking fingers zoom.
- `Input.read` returns the same object every time.

## plate.ts

- `plate` draws the guide's page: one animal from the side, on paper, in the valley's own light. Everything else is
  hidden for one picture. Nobody sees it because the real picture is drawn over it in the same frame, so call it before
  the real one.
- The camera stands on the side the sun lights, a little to the front.
- It aims at the middle of the whole animal, tail included, not of the trunk. The floor is the mean of all feet: a
  single foot may stand far down a ledge.
- On a slope legs or head would leave the page. Up to twice the camera shifts and moves back (`ends`).
- `w.tail[0]` is left out of `ends`: without a tail nobody sets it, and it lies at the origin of the world.
- A see-through animal wears its plain skin on paper.
- `onPaper({only, foot, ...})` draws `only` and nothing else. `only` has to be a direct child of the scene. `foot` is
  the height of the soft shade, 0 top to 1 bottom.
- `onPaper` replaces `scene.onBeforeRender` and `scene.onAfterRender` for this picture, because the storm draws itself
  there.

## player.ts

- `Player` is somebody on foot in a heavy suit who never ends up inside a rock or a wall.
- `Player.stand` averages points around the boot, so that a single stone does not throw the eye about.
- `Player.free`: a step up of more than 0.42 m (`STEP`) stops, everything else is stepped over.
- `Player.update(dt, want)`: `want` is `{x: right, z: forward, run, crouch, jump}`, x and z from -1 to 1.
- `Player.tick`: velocity follows with a delay, a body in a suit takes a moment to start and stop. When the straight way
  is blocked it takes the first free direction to either side and slides along.
- `ground.push` handles what stands in the land but is not part of the height.
- `edge` is the border of the valley, told to the player as the reach of the suit's air.
- The eye never goes under water, also crouching: the water has no underside.
- `Player.y` follows the feet on a spring. The boots go over stones, the picture does not.

## profile.ts

- `Profile` keeps look, walked and driven metres, storms and see-through kinds under `alien valley explorer` in
  `localStorage`. The arcade keeps `localStorage` per account for whoever is signed in, else it belongs to the browser.
- Storage may be missing, blocked or hold something else. Every access is guarded.
- `Profile.read(ticket)`: the middle part of the ticket is base64url JSON. `sub` starting with `u:` is a signed-in
  person, everything else a guest. The page does not check the signature, that is the server's job. Tickets of a test
  server have another form and are ignored.
- `Profile.count` adds what a visit has added since the last call and sets the counters back. A step counts 0.75 m.

## relics.ts

- What animals leave behind, grown from the body plan and in the colours of its kind. Metres. The root or the broken end
  is at the origin, the thing grows along +Y.
- The vertex attribute `feel` is three numbers for the surface: streaks along it, speckles, gloss.
- `Sheet.weave(first, rows, across, flip)` joins rows of equal length. `flip` turns the outside in.
- `Sheet.done(seam)`: where a tube closes, both edges have to share one normal, else the seam shows.
- `tube`: `bend` in radians over the length, `r(t, a)` the thickness. The broken end dips in and shows the inside.
- `dome` is a shell or plate with an inside, a keel, ribs and knobs along the rim.
- `egg` is hatched: open at the top with a jagged edge. The rim between outside and inside is closed by extra faces.
- `relicOf` lists what a kind may leave, best first. As long as there is a choice, no two kinds of a valley leave the
  same.
- `surface` is one material for all of them. Pores are deep enough to catch the sun, `rFade` hides detail finer than a
  pixel.

## scan.ts

- `reachOf`: 9 m plus 2.4 times the size, from 12 to 36 m. Small animals only from near, a giant from across the valley
  floor.
- `Scanner.clearView` needs one free line of sight out of four: to the spot aimed at, the middle, the back, the belly.
  `wall(eye, point)` is given by the game.
- `Scanner.find`: dust cuts the view from 70 m to 15 m on the ground and 26 m from the pod (`mast`). Big animals stay
  visible longer.
- The current target keeps the scanner a little longer (1.6 times the angle, 0.35 s after losing it), because legs and
  tails are wide.
- `Scanner.update`: `mast` is the pod's antenna, dust then takes 15 % of the reach instead of 60 %. `known` is the set
  of kinds already found. It returns the mind whose scan is finished now, or null.
- A scan takes 3.2 s from near and 9 s at the limit of the reach.
- The light on the skin runs from tail to head and starts again, faster than the scan itself.

## standin.ts

- Plain storm, pod and scanner, so that the game runs before the real ones exist and in tests without pictures.

## tremor.ts

- Wildlife reads the surge after the storm has advanced. A late join sees the current breach without repeating a
  rumble that has already happened.
- The bearing points to the ground where the mouth will rise. Once the player faces the breach, the label clears
  just before the sand breaks. While scanning, climbing or reading the guide the label stays hidden.
- In the opening nothing is felt or heard as long as the ship flies, and no label shows before the pod is reached.
- The pod pin sits at its centre. The bearing has two lines above its anchor, up to 52 pixels tall. When the two
  overlap, the bearing moves above home or below it if the drive controls are in the way.

## ui.ts

- `Show` is something that is there or not and moves a little when it comes and goes. All springs run on the game's
  clock.
- `leaf` puts the thing from the sand on the animal's page, in the corner where it covers least of the animal. The paper
  around the thing is made transparent first, so that it never cuts into the animal.
- `Words`: the old words leave, then the new ones come.
- `Hud.padRoom` is the room the touch buttons leave for the scanner. `right` and `bottom` are in half-screen units, -1
  to 1. It uses `offsetLeft` and `offsetTop` because the buttons may still be sliding in by transform.
- `Hud.aim`: `{name, line, share, close}` plus `key` and `quiet`, or null. The percentage under the ring shows only
  while the button is held, after that the space belongs to instructions.
- `Hud.book`: a page with an animal shows the found thing in the picture, a further line would not fit on a small
  screen.
- `Hud.names`: `{id, name, line, x, y, on, faint}`, x and y from 0 to 1 of the picture.

## valley.ts

- Everything about a valley follows from its number. The seeds of valley 1 were picked by hand (`FIRST`).
- `TEMPERS.wave`: 0 is there from the start, 1 comes with the first storm, 2 with the second.
- `TEMPERS.calm`, `slow`, `fast` are the metres at which a kind minds a visitor. `slow` is for walking, `fast` for
  running. `calm` is for crouching without moving, 1.5 times that for crouching along. Standing upright counts as 0.75
  times `slow`.
- Eight kinds get eight coats, so no two kinds of a valley wear the same.
- `valley().kinds` is all that live here, also the see-through ones the guide does not ask for. `species` is only the
  eight of the guide.

## voice.ts

- `Voices` makes animal sounds without recordings: a buzzing source, a throat that shapes it, breath in between. Big
  animals are low and slow, small ones high and short.
- `Voices.call`: `what` is `'talk'`, `'alarm'` or `'warn'`, `far` in metres (silent beyond 110), `pan` -1 to 1, `young`
  for a calf. Sound needs its time to arrive (340 m/s).
- Kinds with the stance `arch` have no throat, they make a row of clicks with their joints.
- `Voices.throat`: two sawtooth strings a hair apart (-7 and +9 cents) and a rattle, 34 Hz for small and 13 Hz for big
  animals. That is what makes it flesh and not a flute.

## src/camera.ts

- `Chase` is the lab's camera: a nature film's long lens, low, smooth, never through the ground.
- `Chase.greet(way, sun, giant)` shows a new animal from the front, on the side where the low sun models it. `sun` is
  the heading the light comes from.
- `led` means somebody steers the animal: the camera then moves behind it.
- It rises over mounds and boulders that would hide the animal, down to its feet.

## src/lab.ts

- The first animal grows while the valley loads. `start` was chosen so that it has the low sun on its flank and the
  striped cliffs behind it.
- `meeting` finds a place for the next animal a little further on and outside the picture. The camera travels to it,
  nothing pops.
- `stock` holds one of each form, grown ahead while nothing else has to grow. Touch devices only keep one of any form.
- `meet` waits for `renderer.compileAsync` before it shows the animal, so that no picture has to wait for its materials.
- `tidy`: animals met before wander on and are let go once nobody sees them. With more than 6 the oldest goes anyway.
- `say`: the old words leave first, then the new ones come. The page is quiet until somebody asks for sound.
- `window.film` (with `?film`) makes pictures on demand: the clock only moves when a script moves it.

## src/main.ts

Loading order

- With `?play` a script plays: the clock only moves when it says so. The stored profile is not read, and nothing is
  written to storage.
- The room is asked for first and answers while the valley loads. `?relay=ws://...` is for our own tests and works only
  on localhost.
- `thrift.on` (quality 0, phones) has to be set before anything is built: one thing after the other, one body at a time,
  and no array stays in the page once the graphics card has it.
- With `thrift` on the page reloads on `webglcontextrestored`. A phone may take the graphics card away from a page in
  the background, and there are no arrays left to fill it again.
- The first animals grow while the valley loads. With 4 processors or fewer only 2 grow at once until the first picture
  is there, because the graphics driver needs the processors more.
- `ORDER`: the grazers are seen through the window, the striders stand before the door, the crabs are out of view of
  both.
- Shaders are asked for as early as possible, the driver builds a few at a time beside the page. So the small ones
  somebody waits for come first, and `build` starts only after the ground's shader was asked for (`lit`).
- `world.step` is wrapped: every foot that presses the ground also warms it for the heat view.
- `arrive`: the first picture waits for the herd one sees in it, the start button for the one before the door
  (`g.met`). With `?play` everything waits for all.
- `arrive`: if somebody is out there already, their animals are in place before the curtain goes up.
- `follow`: a herd that is not grown yet settles later, at the place it would have had, while nobody looks there.

Warming up the graphics card

- `rehearse` and `meet` draw everything once behind the veil. A graphics card prepares a thing when it sees it for the
  first time, and that must not happen while somebody plays.
- `dummy` is one triangle in one kind of skin, so that the animals' shaders are finished before the animals are. Keep
  the dummies in `skins`, or their shaders are thrown away.
- `later` prepares the skins of later herds while the title is up and draws them far behind the mountains, at 700, 700.
- `rehearse` finds stones and pebbles by the name of their parent (`rocks`, `pebbles`), and the pod and relics by
  material names that begin with `pod` or `relic`. Renaming those ends their warm-up without an error.

While it runs

- Sound starts with the first step out of the door, unless it was switched off before.
- What was found in all valleys is kept in `localStorage` under `alien valley`, as valley number to count. Storage may
  refuse.
- The picture gets softer when the average of 90 frames is above 21.5 ms twice in a row (0.85 times the dots). It never
  goes below one dot a point on a computer, 0.65 on touch. Frames of 0.2 s or more do not count. After 12 calm rounds
  below 18.5 ms it is tried sharp again, until the third step down.
- `?bot` lets the page play by itself, for measuring.

## src/parts.ts

- World, skin, storm, pod and scanner are built apart. A missing one is replaced by a plain stand-in, also on request
  with `?bare=` and the folder names.
- `createRides`, `createHeat` and `createPeople` are null when missing. Then one walks, sees plain light and is alone.

## src/sound.ts

- `Sound.tremor` reuses wind noise through three falling filters and the existing compressor and mute control. It
  pans toward the rising sand. The pod and crawler reduce its level to 60 percent.

- Footfalls and wind are made from noise. What a step sounds like follows from the weight on it.
- `Grain` gives the same hiss every time. The samples do not depend on an `AudioContext`, so they can be made before
  there is one.
- `Grain.fill(n, ms)` makes up to `n` samples. With `ms` it stops after about that time and says whether it is done.
- `ahead` makes the samples in bites of 3 ms while the title is up, so that the first click does not wait for them.
- `Sound` ends in a second compressor (threshold -4 dB, ratio 20) that works as a limiter.
- `Sound.step`: `mass` is kg on that foot, `force` 0 to 1, `far` metres to the ear, `pan` -1 to 1.
- Running herds melt together: above 9 feet in a short time each one gets quieter, above 16 the far ones are skipped.
- `heard(a, e, camera, eye)` turns a step event into what `Sound.step` needs.
- `mix(events, secs)` renders a film's sound in one go and gives interleaved stereo 16-bit samples. There, many feet of
  up to 2000 kg within 0.15 s melt into one rustle: the more there are, the quieter each.
