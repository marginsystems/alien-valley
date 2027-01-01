# Heat view and see-through animals (`src/heat/`)

The valley as a wildlife camera at night sees it, and the animals that only this view shows as they are. Use, way of
working and tools are in [src/heat/README.md](../src/heat/README.md), the interface is in [SECOND.md](../SECOND.md).

## body.ts

How warm an animal is, point by point.

- The core glows, legs lose warmth on the way down, horn has none. Thin skin shows the blood behind it. The head is
  hot around eyes and mouth. It reads `tone` and `part`, see [CONTRACT.md](../CONTRACT.md).
- `BODY_VERTEX`: skin over bones, for the heat view and for the see-through look alike.
- One material for each animal, all with the same shader.
- `spare`: the materials of the first animal that leaves are kept. With the last material the browser throws the
  shader away.
- `update(animals, camera, lines)`: call it before a picture. It finds where each head is and how many dots an animal
  gets.

## cold.ts

Everything that is not an animal: ground and stone in greys, what the sun has warmed a little lighter, machines and
lamps with a warmth of their own.

- Each material is asked for its own vertex shader. It may place stones, slide patches of land or push a tool out of a
  wall. Only the last step, the colour, is replaced, so a change over there arrives here by itself.
- `kindOf` decides by the name of the material: `valley ground`, `valley rocks`, `valley rock`, `valley bones`,
  `valley sky`, `scanner display`, `people`. `glove` counts as .56 warm, `scanner` as .10. Renaming a material breaks
  its look here.
- `PLACE`: what stands in the wide land, of rock or bone. Light and lean come with its points, the sheets are those of
  the cliffs.
- `THING`: made by hand. Shapes only, a little of the sun, and as warm as it is said to be.
- `PERSON`: another explorer. A suit lets little through: the air behind the visor most, then gloves, chest and the
  places that bend. Plates, metal and boots next to nothing. The numbers of the materials and the way somebody fades
  come with the bones, see `src/people/paint.ts`.
- `KEEP`: what has a picture of its own to show, like the display of the scanner, stays what it is, in grey.
- A clone of a Three.js material forgets `defines`. They are copied by hand.
- `made`: our material for each material of the game, by kind and warmth.
- `of(m, who)`: `who` is what the material belongs to, when that has a warmth of its own.
- A shader of another sort keeps its shape and is lit by nothing.

## glsl.ts

Shader pieces and numbers shared by the heat view and the see-through animals. The upper part runs in Node as well.

- `FIRE`: the colours of warmth from nothing to the hottest, deep red, orange, white. Rows are `[warmth, r, g, b]`, 0
  to 1, as a screen shows them.
- `humData(side)`: soft noise that tiles. r and g coarse (4 cells), b finer (8), a finest (16).
- `hum`: reads that noise with a smooth curve between the points, otherwise its cells show as boxes.
- `between(a, up)`: what a lens and a sensor do in the third of a second between the two views. `a` runs from 0 to 1
  and back. The old picture loses focus and light, hot spots come first and out of focus, the cold ground last. `live`
  says which of the two is drawn anew, never both.
- `CLEAR` 1/2400, `DUST` .0205: share of sight lost per metre. In calm air next to nothing. In dust half of it every
  34 m, where the eye has 5 m. Warmth fades at .72 of that, half every 47 m.
- `dustyWay(eye, at, {x, z, front})`: metres of the way from `eye` to `at` that lie in the dust. The edge of the storm
  lies `front` metres along (x, z).
- `fuller(tall, lines)`: an animal further off than the picture can show grows by so many dots all round, so that legs
  do not fall between them. `tall` is its height in dots (starts below 26), `lines` the lines of the picture.
- `beacon(tall)`: how strongly it glows beyond its outline. 0 near (40 dots), 1 where it is 5 dots high.

## index.ts

`createHeat`: one pass with materials of our own into a picture of three numbers a dot, a second pass for the colours.

- `SWITCH`: .34 s from one view to the other.
- The hottest spots, and small things far off, spread a little light around them (`PICK`).
- `fit`: the pictures are as large as the part of the canvas the game draws into.
- `pass`: one full picture through one material. The renderer is left as it was found.
- The explorers in their suits are known by their paint. Anybody else in the list `people` is simply warm.
- `weather`: where the storm stands. Its edge comes over the valley. Once it was thick here (above .9), it clears
  everywhere at once.
- `fov(base)`: degrees from top to bottom. `base` is that of the game's own camera.
- `advance(dt)`: time passes without a picture, for a game that draws none.
- The pictures are kept for 8 s after switching off, somebody may look again at once.
- `look`: draws the heat picture without showing it.
- `draw(c, animals)`: one picture in heat colours through any camera, for a page of the guide. The caller hides what
  is not wanted.
- `warm`: every shader made and used once. Call it with one animal of each sort in the scene. Hidden things take part
  too, since the renderer makes shaders for them as they are dressed at that moment.

## kinds.ts

The two see-through kinds, in the shape of the entries of `valley().species`.

- None of the eight known kinds is built like them.
- `KINDS`: the seeds were chosen from pictures (`tools/heat`). Both give smooth skin, which `test/heat` checks: light
  goes through skin, not through scales.

## sound.ts

How a see-through animal is noticed by ear: next to nothing. A thin breath, a little to one side, and under it a tone
one feels more than hears.

- `presence(d, ahead)`: 0 to 1 for an animal `d` metres away. `ahead` is 1 in front of the ear and -1 behind it. It
  begins at 22 m and is full at 5 m. It is loudest close behind you, so that you turn round. In front of you 12 %
  remains.
- The end of the breath loop runs into its beginning.
- Two low tones a hair apart, 58 and 58.7 Hz, swell against each other.
- The breath follows the lungs of the animal.
- `dispose`: `stop` throws on a source that was never started. That error is swallowed on purpose.

## stalker.ts

What a see-through animal does, in the shape of `Mind` (`src/game/herd.ts`), so the game treats it like any other
animal.

- It has come to look at you. It keeps its distance, wanders round towards your back, stands still when you look its
  way, and slips off when you run at it. If you stand still and use the heat view, it dares to come close once in a
  while. It never harms anybody.
- Of the visitor it knows two things more than the others: `yaw`, where they look, and `heat`, whether the heat view
  is on. Without them it goes by where they walk and never comes for a visit.
- `NEAR` 12, `FAR` 25: metres, the ring it keeps around you.
- `SEES` 75: metres from which it takes an interest. It loses it at 1.3 times that.
- `LOOKS` .50, `LEAVES` .64: half angles in radians, inside which you look at it and outside which it feels unseen
  again.
- `react`: it takes .14 to .32 s until it notices your look. `hold`: how long it stays still after it.
- A visit needs 3.4 s of quiet. One dares at a time. After it no other comes for 14 s, and the visitor itself stays
  shy for 40 to 75 s.
- When you stare for 9 to 16 s, it takes a few steps on.
- Slipping off goes past you, not only away.
- `stalk(dt, you, d, out, storm, sky, others)`: `out` is the way from you to it.
- It goes round you at its distance, the shorter way to your back, and waits there. Outside the ring it turns inward,
  inside outward.
- `drift`: nobody is there, it wanders like the others, only alone.
- `stand`: when you are further round than its neck reaches, it turns with small steps.

## trail.ts

Warm prints. A foot leaves some of its warmth where it stood. It spreads, gets blurred and is gone after some twenty
seconds.

- All prints (up to 1024) are drawn from above into one small picture that ground and stones look up.
- `COOLS` 6.5: time constant in seconds. `LASTS` 26: seconds, the last 4 of them fade out.
- `windowFor`: the square of ground the picture covers, 60 m wide at zoom 1. It lies ahead of the eye, further and
  wider the closer one zooms in.
- While nobody looks nothing is sent to the graphics card. After more than 96 steps the whole list goes at once.
- `draw(now, eye, yaw, zoom, even)`: `even` draws also when there is no print, so that the shader is there before the
  first one.
- `clear`: for a new round, or when the day has jumped on.

## veil.ts

A see-through animal in the plain picture. Nothing of it is painted. What lies behind it is looked up a little to the
side, as through a body of clear jelly.

- Standing still it is a slight bend along its outline. Moving, the bend flows. Close by one finds legs, head and a
  wet glint.
- It is drawn after everything solid and after the sky, so the copy of the picture it looks into holds all of that and
  never itself.
- `LOOK`: how strong each part is. The page of `tools/heat` tries others with `amount`.

| `LOOK`  | Value      | Meaning                                                               |
| ------- | ---------- | --------------------------------------------------------------------- |
| `bend`  | .060       | metres of shift at the rim of a body one metre high that stands still |
| `stir`  | .17        | the same, added when it runs                                          |
| `rim`   | .18        | light lost along the outline                                          |
| `sky`   | .34        | sky mirrored at a flat angle                                          |
| `wet`   | .50        | the glint of the sun                                                  |
| `milk`  | .12        | how much of a body there is from close by                             |
| `near`  | 3.2 to 7.5 | metres between which `milk` comes                                     |
| `still` | .52        | what is left of outline and body further off, gone at 34 m            |

- `stirred`: 0 at rest, 1 in a run. A body that breathes is never quite still.
- Eyes stay the last thing one finds: a darker drop in the head, from a few metres on.
- `take`: copies the picture so far, once for each picture and only while such an animal is in it. A picture with
  several samples per dot cannot be copied, only resolved. The copy is freed 12 s after the last animal was in sight.
- `depth`: a shadow with holes in a pattern of two by two dots. The soft lookup of the shadow map makes an even part
  shade of it, about half at the rim and a quarter where the body faces the sun. It is denser at the rim, like glass.
- `shade`: nothing of the animal darkens the ground in the picture from below (`src/world/contact.ts`), so its draw
  range is 0 there.
- `spare`: the materials of the first animal that leaves stay, and with them the shader.
- `Game.born` keeps such an animal out of sight until its shader is ready. Without that the first one stops the picture for
  0.3 s, in the opening right when the clouds part.
- `dispose`: back to the animal as it was, with its own materials, shadows and callbacks, and without a veil.
