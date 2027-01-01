# Scanner in the hand (`src/tool/`)

The handheld scanner with glove and sleeve: shape, paint, display, how it is carried, sound. What it promises is in
[GAME.md](../GAME.md), how its light is baked in [src/pod/README.md](../src/pod/README.md).

- Frame of the scanner: metres, the middle of the display's plane is the origin, +z looks at the reader.
- It uses the toolkit, grain, own shadow map and `splitShadow` of `src/pod/`, see [pod.md](pod.md).

## build.ts

The scanner as the renderer sees it: housing, display, glove with sleeve, one draw each, and the small shadow map they
cast on themselves.

- The shadow map has 1024 points and a reach of .2 m, about .4 mm per point.
- `scanner.webp`: two grey pictures side by side, light from the sky left, from the ground right. The values are cube
  roots.
- `scanner.json`: `{size, rays, mark}`. A `mark` that differs from the shape gives a warning in the console.
- `glove.bin`, written by `tools/pod/bake.ts`, little endian. The parts follow each other without gaps:

| Part     | Type        | Meaning                                                   |
| -------- | ----------- | --------------------------------------------------------- |
| header   | 2 x uint32  | number of points n, number of indices f                   |
| position | n x 4 int16 | x, y, z, divided by 60000 gives metres                    |
| normal   | n x 4 int8  | x, y, z                                                   |
| tag      | n x 4 uint8 | rubber, strap, sky, ground (sky and ground as cube roots) |
| index    | f x uint32  | triangles                                                 |

- `shade`: here the scanner turns under the sun, not the sun around it. So the sun is taken into the scanner's own
  frame. The shadow is drawn again only when the sun has moved there by more than .002.

## index.ts

`createTool`: the scanner as a part of the picture.

- It follows `camera` by itself, also when the camera moves after `update` (it has its own `updateMatrixWorld`).
- It is drawn in front of everything, so it never sticks in a wall (`squeeze` in `paint.ts`).
- Its light is that of the place where it is held: the open sky, or window and lamp of a pod (`pods` in
  `src/pod/index.ts`).
- `stow(v, immediate)`: both hands are needed. The scanner goes down out of the picture, by .34 m.

## motion.ts

How the scanner is carried: springs with weight. It lags behind turns, sways with steps, comes up when it is raised.

- All in the frame of the eye: x right, y up, z back, metres and radians. Fixed steps of 1/240 s.
- `HELD`: where it is held is given in the picture. `x`, `y` are the middle of the display from the middle of the
  picture (1 is the edge), `far` is its distance in metres. So it stays at the same place of every screen. On a narrow
  one it moves in and away until it fits.
- `held(h, tall, aspect, out, room)`: where the origin has to be so that the middle of the display is there. `tall` is
  the tangent of half the view's height.
- `room`: leaves space for the thumb pads, beside the glass in landscape and below it in portrait. The rolled corner
  and the sway of a stride are allowed for.
- `fit(tall, aspect, room)`: the picture has another shape now. The scanner is there at once, because the picture
  itself has jumped too.
- `walk`: radians, two steps in one round.
- Turning leaves the scanner behind, the hand comes after. Turn speeds are limited to 6 and 5 rad/s for this.

## paint.ts

What scanner, glove and sleeve are made of, seen from half a metre: paint worn to primer at the corners, rubber, woven
cloth with seams, webbing.

- How much sky and ground each point sees is baked, for the housing in `scanner.webp`, for the glove in its own
  points. The sun casts the scanner's own sharp shadow. In the pod, window and lamp take the place of the sky.
- `readable`: the display has to be readable at every heading. Sun may brighten the sheet only up to a point, and what
  its window mirrors stays a hint of the sheet's own brightness. So the dark letters keep their contrast.
- `squeeze`: presses the depth into the front 8 % of the range, so the scanner is in front of every wall it might poke
  into.
- `splitShadow` of the pod is used with `uReach` 0: the valley's shadow map is asked right at the scanner.

## screen.ts

The small display: grey-green liquid crystal with dark segments, like a field meter, 384 x 256.

- Few words, and large. It is read at arm's length, and on a phone from a picture two fingers wide.
- The trace calms down as the scan fills up.
- `show`: draws at once when the whole percent or the mode changes, so that this readout and the one of the game
  agree. Distance and trace keep to the slower refresh of the instrument (.09 s).

## shape.ts

The scanner part by part, built with `Shop` of `src/pod/shape.ts`.

- `WRIST`: the ring between glove and sleeve, and the direction in which the arm goes.
- `SLEEVE`: 74 rows and 96 columns. The sleeve is the last strip of `glove.bin`, 6 x rows x columns indices long.
  `src/ride/hands.ts` leaves it off by this number.
- `W`, `H`: half sizes of the housing, .076 and .057 m.
- Two shells with rubber between them: the back shell towards the animal, the front shell towards the reader.
- The hood keeps the sun off the display. The display frame lies slightly below the face of the shell.
- Keys: two of rubber, one of them worn pale, one in signal colour, and a wheel at the right.
- Lens barrel and finder are on the far side and are seen from above when the arm hangs.
- The coiled lead hangs in a bow from the socket at the left to the sleeve.
- Glove and sleeve lock on the metal ring at `WRIST`.

## sound.ts

Scanner sounds: a relay that clicks, ticks, signals for done and warn.

- `tick(share)`: rises from 3400 to 5200 Hz with the scan. How quickly ticks follow each other is up to the caller.
- `done`: two tones, 880 and then 1174 Hz.
- `warn`: three beeps at 620 Hz.
