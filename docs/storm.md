# The dust storm

`src/storm/` makes the dust storm: its numbers, the dust in the picture, sand in the air, and its sound. The interface
is in [GAME.md](../GAME.md), how to use and look at it in [src/storm/README.md](../src/storm/README.md).

Lengths along the way of the wall: `s` is metres behind its leading edge (minus is ahead of it), `h` is metres above
the ground.

## air.ts

- `createAir`: while there is a storm the scene is drawn into a texture that keeps its depth. Then the dust is marched
  through in a smaller picture and laid over it, so ground, animals, pod and hand stand in it alike.
- `QUALITY`: `steps` along a ray; `share` is the divisor for the size of the dust's picture (a third at quality 0,
  half at 1 and 2); `blob` is the number of cells along the billow block.
- `VEIL`: the part of the wall whose light is tabled, in metres: 1150 ahead of the edge, 650 behind it, 620 high. The
  names in the code are turned: `back` is the part with negative `s`. The first distance in `src/world/weather.ts` is
  the same 1150 m.
- `BLOBS`: billows that tile: heaps with sharp creases between them at three sizes (red, green, blue), and a soft
  noise (alpha). They are drawn slice by slice into a 3D texture. Mipmaps are made with the last slice only.
- One GPU pass after the last slice packs loose sand, fine ribbons, lift and drift into a repeating 512 × 512
  wind texture, 256 × 256 at quality 0. The full-resolution composite samples two moving scales of this field
  through up to 2.7 m of air above the bed. It needs the relief and placement maps beyond the central 63 m.
  Clamp height at the bed or a negative sample can turn the exponential falloff into a solid sheet of sand.
- The chase camera sees less dust along the first 8 m of its boom. The two breaks in the storm increase the
  length of each step in clear air, so even the phone's 34 samples reach the next bank of dust.
- `BODY`: where the dust is and what it shines with.
- `TABLE`: the dust between each place in the wall and the sun, and the sky, at full thickness. It is smooth, so a
  table of 144 x 48 is enough. It is drawn again when the height of the wall changes.
- `turned()`: call it when the sun stands elsewhere. What lies between the sun and the dust is then worked out anew.
- `askHeaps`: asks for the shader that heaps up the dust long before the storm is built, so nobody waits for it.
- `hills`, `low(x, z)`: the coarsest height grid averaged to 256 x 256 points over 8192 m, without stones. The foot of
  the wall follows it.
- `pass`: draws one full picture through a material and leaves the renderer as it was found (`autoClear`,
  `info.autoReset`).
- `smooth`: the scene texture gets as many samples as the page's own picture, at most 4. It is read while the render
  target is `null`, because `gl.SAMPLES` belongs to the bound framebuffer.
- `picture.isXRRenderTarget = true` with `internalFormat = 'RGBA8'`: Three.js then uses the same programs as for the
  page (tone mapped, in sRGB). Without it every material of the scene would be compiled anew when the storm starts.
  The small targets in `warm` need the same flag for the same reason.
- `warm(mesh, camera)`: every shader is made and used once, into a picture of 4 x 4 pixels, so the first storm starts
  as smoothly as the second. Compiling alone is not enough.

## blue.ts

- `BLUE`: 64 x 64 thresholds without clumps or lattice (blue noise), one byte each, as base64. Written by
  `tools/storm/blue.ts`; do not edit it by hand.

## front.ts

The storm as numbers. No page, no renderer, no clock of its own: everything follows from a plan and the seconds since
it began.

- `CLEARING`: seconds until the air is clean again.
- `WALL`: `high` is as high as the cliffs (295 m), `deep` is the metres until it has its full height.
- `DUST`: light lost per metre. `aloft`: in the wall. `low`: more at the ground, over a `layer` of 13 m. `veil`: ahead
  of it.
- `REDDEN`: dust takes blue before red. The same three numbers stand in `UNDER` in `src/world/weather.ts`.
- `SWALLOW`: what many bounces inside the cloud cost, per colour.
- `VEER`: radians. Behind the edge the wind veers and blows across the way the wall came.
- `BREEZE`: the light air of a calm evening, m/s.
- `surgeAt` starts the first Orren breach 18 seconds before the front reaches the valley centre. The next two
  follow at 21.25 second intervals, each with a short opening in the dust. The shared storm clock gives each
  visitor the same three seconds of warning and leaves 18 seconds for the tail. A short storm skips any breach
  that would run past the clearing. The openings affect sight and light. Exposure and shelter stay the same.
- `stateAt(p, t)`: everything that depends on time alone. `front` is metres from the middle of the valley to the
  leading edge. The storm rises behind the ridge in 3.2 s, not out of nothing. It thins so that sight opens at an even
  pace.
- `inside`: metres inside the smooth body of the wall, minus outside. The lobes are added only in the shader.
- `thin`: fine dust, already far ahead of the wall.
- `columns(st, s, h, sun)`: how much dust lies between a point and the sun, and between it and the sky straight above,
  at full thickness. `sun` is [towards the storm's side, up], two parts of the direction to the sun. Steps are finer
  near the point, because the layer at the ground is thin.
- `glow(up, c, deep)`: light that has bounced about in the cloud: bright gold under a little dust, dull red and then
  next to nothing under a lot. `up`: dust between here and the open sky. `deep`: the same, or more where the wall
  keeps the sun off its face.
- `depth(sun, up, lean)`: a low sun's rays cross more dust, but the bounced light comes in from everywhere. So their
  way counts as long as in the late morning. `lean` is the height (y) of the sun's direction over that of the late
  morning, at most 1.
- `thickAt`: how thick the dust is at a place, 0 to 1.
- `drift`: smooth chance that depends on time alone, -1 to 1.
- `lullAt`: gusts and lulls in the thick of it, 0 to 1. A lull comes about every seven seconds.
- `closed(lull)`: how much thicker than usual the dust is around the eye, 2.6 in a gust down to .56 in a lull.
- `flicker`, `LASTING`: lightning lights the cloud from inside: up within .08 s, then three more strokes, dark after
  .75 s.
- `boltsOf`: the lightning a storm brings by itself: a few deep in the wall while it comes, a few around the eye while
  it is here. `t` in seconds, `ahead` from the leading edge into the dust, `across` along the wall, `up` height, all
  in metres. For bolts with `here` set, `ahead` counts from the eye and not from the edge.
- `reachOf(distance)`, `boltAt(r, reach)`: the light of a bolt at `r` metres, before it is told which way one looks. A
  far bolt lights a whole flank of the wall (reach 85 m). One close by lights only the dust around it (15 m), so what
  stands in front of it is dark against it.
- `windAt(p, st, t, s, out, since)`: wind in the open, m/s. It freshens well before the wall is there, from 700 m
  ahead: the cold air under the wall runs ahead. `t`: seconds for the gusts. `since`: seconds since the storm began.
- `FRONT`: the same formulas in GLSL. Keep both in step. `uWall`: distance of the leading edge, height, depth,
  thickness.

## grains.ts

- `createGrains`: sand close to the eye: streaks as long as a grain flies while a picture is taken (.011 s). They live
  in a `BOX` around the eye and come in again on the other side. All of it is worked out in the shader. The depth test
  hides them behind whatever stands before them.

## index.ts

- `room`, `lull`, `ease` and `clear` are described in the README.
- `flash(strength, x, z, y)`: strength 1 lights what is within about 80 m, less when the bolt is close to the eye.
- `falling`: all light that comes down on the valley, which is what the dust has to hand on. When `world.day` moves on
  during a storm, `turn` takes the light in the dust over to the new hour slowly (time constant 1.1 s).
- `first`, `given`: in the thick of it every hour is as bright as the first, so a low sun does not make night of it.
  The new light shows as it clears.
- `bright`: a lull lets one see further and is lighter, a gust closes everything.
- `sun`, `shine`, `haze`: light at the eye: the sun through the dust, what the dust itself hands on, and how bright
  far haze is.
- `lum(open, b, deep)`: how bright the sky over a place is, dust and all, against the open sky.
- `under(i, out)`: distance `i` is at `s = i * 100 - 1150` m. `UNDER` in `src/world/weather.ts` reads it the same way.
- `keep`: prints fill while sand streams over them and are wiped (`weather.fill`) only when none can be seen any more.
  The sand of the last storm goes with them, that of this one gathers while the air is thick.
- `createStorm.ahead`: the one shader the storm needs while it is built. Call it before anything else is there.

## sound.ts

- All sounds are made from noise: a far rumble one feels more than hears, wind that rises with the gusts, and sand: a
  dry hiss with single hits in it, on the visor outside, on metal inside the pod.
- `make`: the noise is the same every time (fixed seed). The end runs into the beginning over .25 s, so the loop has
  no seam. `end` is the `loopEnd`: the last quarter second of the buffer must not be played.
- `hits(rate, ring)`: single grains: short decaying clicks of every strength, many small ones and few large ones.
- `quiet` in `update`: in calm air everything has been told to fade after a few calls, so later calls do nothing.
- `near`: the rumble is heard from the first second, long before the wind.
- `master.gain` is .52 at most: the loudest gust with thunder then stays below 1.
- `thunder(strength, metres, n)`: late by its distance (340 m/s), a crack when it is near, a long roll when it is far.
  It rolls in several waves.
