# Wardens

Five floating machines guard the valley. They fly a fixed round, stop at set places and sweep a blue cone of light over the
ground. Whoever they find is held in red light, and a lock that lasts takes the newest scan that is not in the pod yet.
Nobody is hurt and nothing can be shot.

## How it plays

- All numbers that decide the balance are in `src/drone/tuning.ts`. `suspicion` runs from 0 to 1. Light on you, your pace
  and the distance fill it. Running fills it about ten times as fast as standing still, crouching halves it, a crawler
  counts as large.
- States of a warden: `patrol`, `stare` (it noticed something and turns to it), `lock` (red, it follows), `search` (it
  lost you and looks around), then back to the round.
- Cover is real: the ground, rocks, the pod, the crawler and large animals all stand in the way of its sight
  (`src/drone/cover.ts`). One of several points of the body has to be in sight.
- The cloak (R, or the button on a phone) hides from the press on, 6 seconds, then 24 seconds to fill. The picture of the
  hand closes more slowly than it hides, so that the change is never one frame. It does not hide a crawler, and animals
  still see you.
- A lock of 6 seconds takes the newest scan that is not stored. 35 seconds of peace follow, so it cannot happen twice in
  a row.
- During the opening (`visit.opening.landing`, from the fall to the first drive) the wardens fly their round but neither see
  nor hear the visitor, and the cloak is not offered yet.
- Dust: above `BLIND_DUST` a warden sees nothing and holds still against the wind, below it the reach of its light shrinks.
- Animals: an alarm frightens the ones nearby, except the giants. A herd that flees draws a warden to it.
- Several people in one valley: the round comes from the shared valley clock, so everybody sees a warden in the same
  place. Each page decides only about its own player and tells the others with `{ r: [warden, 0 or 1] }`.
- How often it finds people, per 25 minutes, valleys 1 to 4, people who ignore it (`node tools/drone/odds.ts`): walking
  through the middle 2 to 7 locks, running there 23 to 26, walking the wide ring 0 to 3, standing about 0. A warden is
  within 45 m for 62 to 80 percent of the time in the middle and 16 to 38 percent on the ring.

## How it moves

- A turn is a gesture, never one flat rate. `src/drone/turning.ts` runs it in three parts: it winds up against the
  direction for about a quarter of a second, whips round several times faster than it ever drifts, shoots a little past
  the mark and springs back. Then it hovers and passes its light slowly over the ground.
- The eye and the body each have their own turn with their own numbers (`MOTION` in `src/drone/tuning.ts`). The eye
  arrives first, the heavier body follows a beat later. `snap` is the stiffness of the whip, `bounce` the damping (1 would
  not overshoot), `coil` how far it winds up. Very large turns get a little more damping, or they would swing too far.
- Changes of less than 24 degrees (`WHIP_FROM`) are only followed. Otherwise a slow pass of the light would twitch.
- The body pays for each turn: it sinks and dips its nose while it winds up, hops when it lets go, banks into the turn
  and throws its thrusters round. Noticing, locking and searching each give it a start of their own (`startle`).
- Between two stops it darts, brakes, looks aside and darts on (`dartAt` in `src/drone/patrol.ts`). The round stays a
  pure function of the valley clock, the springs only live in each page.
- All springs run in steps of at most 1/120 s, so that a turn is the same at 30 and at 144 pictures a second.
- `node tools/drone/turns.ts 30` prints angle, turn speed, bank and pace for 30 seconds of a round.

## The light

- The scan is electric blue with a pale line that sweeps through it, and red while it holds somebody. This is the one
  exception to the look of a nature film, by decision of the owner. The colours are in `src/drone/scan-light.ts` and feed
  the cone, the patch on the ground, the eye and the edge of the visor.
- The change from blue to red goes through a short pale flash, because mixing the two directly passes through purple. Below
  an alarm of 0.5 the light stays blue: a warden that stares (0.22) or searches (0.45) would hold the pale middle and look
  white.
- Light that is only added to sunlit sand ends up white, whatever its colour. Cone and patch therefore also cover what is
  behind them (premultiplied alpha), that is what keeps them blue at noon.
- There is no Three.js light in it. The ground already reads 16 textures ([Sixteen textures](world.md#sixteen-textures)),
  one more shadow map would bring the warnings of Three.js back. The cone is marched in its own shader and finds the
  ground through a height map.
- `src/drone/height-window.ts` samples 192 x 192 heights of 0.28 m around the two nearest beams, a few hundred per frame.
  A beam stays dark until its window is full, about 50 drawn frames on a computer and 90 on a phone. A script that
  advances the clock without drawing never sees a beam.
- The eye casts shadows through a fan of horizon angles (`FAN`), which is why a rock leaves a dark strip behind it.
- The warm up before the round starts draws the whole valley twice: once with a near, a medium and a far body, once with the
  beams from inside and outside. Each draw costs a computer without a graphics card about 7 seconds.
- Depth passes set `scene.overrideMaterial`. The beams hide from them, or they would count as solid.

## The machine

- `tools/drone/cad.py` is the drawing, in millimetres, made with build123d: Z up, the eye looks along -Y. The page has
  metres, Y up and the eye along +Z.
- Parts that move against each other: `frame` (outer ring, four arms), `yoke` (inner ring, turns about the vertical),
  `ball` (the body, tilts in the yoke from -52 to 18 degrees), `iris` (blades in front of the lens), four `pod`s
  (thrusters, swing 38 degrees) and a `fan` in each.
- `cad.py` walks all of these through their range and measures the smallest gap between the solids: at least 1.2 mm, 0.5
  mm in the bearings. It stops when a solid is not valid, when parts come too close or when a window of the shell is
  closed. `--quick` leaves out the walk, which takes about 45 seconds on eight cores. Its workers start fresh, because a
  copy of a running CAD kernel waits for a lock for ever.
- The shell is a turned sphere. Its seam must not run through a window, or the kernel silently leaves the window closed.
- `tools/drone/pack.ts` welds the parts, makes three levels of detail (about 45,000, 12,000 and 2,200 faces for a whole
  machine) and bakes wear, dirt and gaps into the corners. Normals are made again after the simplifier, otherwise the
  rings show facets.
- Nothing is textured. Paint, bare metal, copper and dust come from `src/drone/body-shader.ts`.

## Sound

- Eight files in `public/drone`, made with ElevenLabs and chosen from several takes by level, length and spectrum: hum and
  scan are loops, the rest play once. `tools/drone/sounds.ts` holds the prompts.
- The hum gets lower with distance and behind walls, and the scan rises with the alarm.

## Tools

| What                               | Command                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| Draw, check and pack the machine   | `sh tools/drone/cad.sh`                                                                     |
| Pictures and films of one warden   | `sh tools/drone/shots.sh`, scenes in `tools/drone/shots.json`                               |
| Play the built game up to an alarm | `node tools/drone/play.ts desktop 1720 968`, `node tools/drone/play.ts phone 844 390 phone` |
| How often people are found         | `node tools/drone/odds.ts`                                                                  |
| Make the sounds again              | `sh tools/drone/voice.sh`                                                                   |
