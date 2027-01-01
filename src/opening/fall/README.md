# The fall

What is outside the ship's panes before the valley is in sight: space and the planet, the glowing air, the cloud tops, the inside of the cloud. It is drawn over the whole screen, before the ship.

```ts
const fall = await createFall({ renderer, quality })
fall.warm()
fall.update(dt, { high, heading, pitch, roll, heat, cloud, sun })
fall.render(camera)
fall.light(out)
```

## Using it

- `update` moves time and the place above the ground, `render` only draws. Nothing looks at a clock, chance comes from a seed: the same calls give the same picture.
- `render` writes colour only and leaves render target and `autoClear` as they were. Draw the ship after it with `autoClear = false` and `clearDepth()`, a second colour clear would wipe the sky.
- It takes the direction and the projection of the camera, never its place. On the screen it uses the renderer's tone mapping and adds a grain of one step against banding. Into a render target it writes linear light without grain.
- `warm` compiles both programs and the stars and sends the pictures to the graphics card. Call it under the tone mapping and the render target of the game, three.js builds another program for every other combination.
- The sun must not wander during the fall. The map turns itself so that the sun in its photographs stands where `sun` stands, a wandering sun would turn the land.
- At 120 km the horizon lies 15 degrees below level, the sill of the windshield 8 degrees below the nose. With a pitch of 20 to 22 degrees nose down the planet fills the lower half of the pane, level flight shows only space.
- At `cloud` 1 the picture is nothing but white (232 of 255, plus and minus 8). From .5 on hardly anything of the outside is left. This is the moment to swap in the valley.
- The place starts 60 km behind the middle of the map and moves along `heading`, 5.2 km a second at the top and .35 in the clouds. The fall covers about 55 km. The map is sharp within about 150 km of its middle.

## `light`

- `sky`: mean light from the half space in front of the nose, without the glowing air.
- `glow`: the same for the glowing air, smooth in time.
- `flicker`: how much brighter or darker than `glow` the fire is right now, about .5 to 1.6, and 1 while nothing burns. The shader uses the same flicker. The light of the fire at this moment is `glow * flicker`. Multiply nothing else by it.
- `sun`: what the sun sends through the panes. White cloth in it shines with `sun / PI` in three.js when `sun` is the colour of a directional light of intensity 1.

All of it is worked out without the graphics card (`light.ts`) and was fitted to the mean of the real pictures. `tools/opening/fall/measure.ts` flies the course and prints both side by side. After a change to the shaders run that again and correct `OUTSIDE`, `IN_CLOUD`, `BURNING` and the exponents. Single moments of the fire differ by up to a third, because the flames in sight change. The heights below 20 km are the middle between that course and the one of the game, which looks at other clouds. Below 8 km the table ends.

`glow` and `sky` are brightness, not irradiance: a surface that sees only the pane gets `PI` times that, times the share of its view that the pane fills.

## Files

| File                      | What it is                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                | `createFall`: uniforms, the two passes, `warm`                                                                      |
| `light.ts`                | Light for the cabin and the flicker of the fire, no three.js                                                        |
| `textures.ts`, `stars.ts` | Pictures to textures, the stars                                                                                     |
| `shaders/air.ts`          | The planet's sphere, its air, the sun through it                                                                    |
| `shaders/scene.ts`        | The map, where clouds stand                                                                                         |
| `shaders/heaps.ts`        | First pass, smaller than the screen: the clouds we fall into                                                        |
| `shaders/outside.ts`      | Second pass: land, far clouds, first pass, glowing air, inside of the cloud                                         |
| `shaders/plasma.ts`       | The glowing air                                                                                                     |
| `public/opening/fall/`    | `ground.webp` (2560 x 2560), `clouds.webp` (2048 x 2048), `billows.webp` (a 96 x 96 x 96 block of noise as a sheet) |

`quality` 0 is a phone: half the steps through the clouds, 7 instead of 8 through the air (5 left a hard edge and a yellow-green line at the horizon), maps of 1280, the first pass at a third of the size. 1 is the usual computer, 2 has more steps.

## What it costs

Measured on 1 January 2027 at 1920 x 1080 on an NVIDIA A10G with Windows and Chrome, whole frames with the processor's share. That card is several times faster than an everyday laptop.

|             | Space       | Fire         | Cloud tops    | Inside the cloud | Most for a first frame | `warm` | Graphics memory |
| ----------- | ----------- | ------------ | ------------- | ---------------- | ---------------------- | ------ | --------------- |
| `quality` 0 | .3 to .4 ms | .5 to .8 ms  | .65 to .8 ms  | .2 ms            | 2.9 ms                 | .93 s  | 17 MB           |
| `quality` 1 | .3 to .5 ms | .7 to 1.1 ms | .85 to 1.1 ms | .1 ms            | 4.9 ms                 | 1.2 s  | 48 MB           |
| `quality` 2 | .4 to .5 ms | 1.2 to 2 ms  | 1.6 to 2 ms   | .2 ms            | 5.4 ms                 | 1 s    | 53 MB           |

The very first frame after `warm` took 48 ms once, in the first run on a fresh machine, and about 2 ms in the other runs. Draw one frame before the title shows.

The cloud march is most of it: `heapShare` and `heapSteps` in `index.ts` are the two numbers to lower first.

## How it works, and what bites

- **Distances.** All lengths are kilometres, the planet has a radius of 3400. The ray meets the sphere with `c = (high - a) * (2 * radius + high + a)`. The usual form with the difference of two squares loses everything in 32 bits and the horizon starts to tremble.
- **The map.** One picture covers 2000 km and still has 180 m to a dot in the middle: `m / sqrt(230^2 + m^2)` squeezes the far land. The derivatives for the textures are taken before any branch, otherwise the horizon gets a seam.
- **The air** has .62 of the blue scattering of the Earth. With the full amount the ochre land turned mauve. `day` lifts a low sun, as a camera would be set, and `lens` takes back a part of it when the sun stands higher.
- **The clouds.** Above 66 km they are a photograph on one shell at 6.5 km. Between 66 and 34 km they become solid heaps with the same outline, behind the fire. A march through the heaps starts at a different depth in every dot, and the first hit is put back onto the surface between the last two steps: without that the grain shows as a lattice. A flat ray can use up its steps before it meets a cloud. It then gets the cloud it was heading for in one piece (`unreached`): without that the phone setting showed bare land below the horizon where the computer shows a closed cover.
- **The glowing air** is three tubes of noise around the wind, which comes from below the nose (`WIND` in the ship's frame). Noise drawn along a tube makes rings where the tube closes, so a noise without direction takes over there. Young fire shows only around the wind and spreads aft as `heat` rises. Where the background is bluer than it is red, the fire turns it into warm grey first: orange over the blue rim of the air would be purple, and dimming each channel for itself made a rainbow out of the rim.
- **The noise** is held in 16 bit floats. Some renderers filter 8 bit pictures in 8 bits, and the edges of the shreds stretch that difference by seven: they showed brush strokes.
- **Flicker.** The whole picture never changes by more than about 14 of 255 steps between two frames of a 24 frame film. Keep it there: strong flashes several times a second make some people ill.
- **Grain** is taken from the place on the screen, never from time, so it stands still.
- `#include <common>` has to come before `shaders/air.ts`, which needs its `PI`.
- `Math.hypot` in `scene.ts` scales the map so that its edge lies at 1040 km. `tools/opening/fall/planet.py` holds the same two numbers (230 and 1040).

## Pictures and checks

```
mergestorm run --fetch 'shots/a/**' -- "npx playwright install --with-deps chromium-headless-shell && npx vite build --config tools/opening/fall/vite.config.ts && node tools/opening/fall/shots.ts shots/a '0.1,0,0 10,0,0 15.8,-60,10,b' 1280 720 '&sun=35'"
```

Each picture is `seconds,degrees to the left,degrees down`, then `b` for no dark frame and `p` for a PNG. Times have to rise. `&quality=0`, `&ratio=2` and `&sun=` (degrees above level, 19.1 is the valley's) go at the end. `course.ts` is the fall used for this, not the one of the game. `measure.ts` prints the light, `bench.ts` the time per frame and needs a real graphics card (`--size nvidia`).

## Where the planet comes from

`fetch.sh` loads the photographs, `planet.py` makes the two maps out of them, `billows.py` makes the noise. The two maps are packed with `cwebp -m 6 -sharp_yuv -q 92` (ground) and `cwebp -m 6 -q 84 -resize 2048 2048` (clouds). All photographs are from NASA EOSDIS GIBS (https://gibs.earthdata.nasa.gov), public domain: deserts and cloud fields over open sea from VIIRS on NOAA-20 and Suomi NPP, and fine relief from Landsat WELD. They are mirrored, bent, mixed and coloured anew, and everything with water, a coast or green is left out.
