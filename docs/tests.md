# Tests

What the comments in `test/` knew: how things are measured, where the limits come from, what is made up and what is
real. Run them with `npm test`. No browser and no graphics card is needed.

## What the tests stand on

- Real ground: most tests read `public/world` from the disk, the same files the page loads. After a bake they check
  the new land.
- Made ground: `src/animal/rough.ts` has hills, ledges and round stones and needs no files. `test/pod/ground.ts` has
  `flat`, `slope` and the real `valley()`.
- `test/net/relay.ts` is a small copy of the relay (`marginsystems/owa-realtime`, `src/hub.ts`): the same messages,
  the same limits, delays, and a clock of its own. When the relay changes, change this too.
- Tools use some of the helpers: `tools/people/measure.ts` and `trace.ts` use `test/people/track.ts` and
  `test/pod/ground.ts`, `tools/film/sticks.ts` uses `rough.ts`.

## test/animal

### identity.test.ts

- The draws for the coat come before those for skull, horns, ridge, name and tail. A new draw in between changes every
  animal after it.
- Keep the eight hand-picked animals of the first valley recognisable when you add another marking.
- The check for doubles guards against near duplicates, not only against equal hex strings. It cannot judge the final
  colour, which also depends on light, haze and tone mapping. For that use `tools/skin/field.ts`.

### morphology.test.ts

`parts()` makes only the new surfaces, so that not every case has to grow a whole animal.

### nursery.test.ts

The workers are stand-ins that answer when the test says so.

## test/game

### crawler.test.ts

The real crawler in the real game without a picture: in, off, out at speed, through a storm, and two people at one
wheel. The driving is the real one; shape, sound and lamps are left out. Getting out waits until the crawler is slow.
Whoever gives power again before that stays in.

### far.test.ts

The land far from the pod has animals too, and nobody sees them come or go close by. Seen from 118 m away they have to
be there before one arrives. They stay around their own place and on the ground.

### round.test.ts

Whole visits: real ground, real animals, the real walls of the pod, a plain storm.

### settle.test.ts

How an animal comes to a stand. The last few strides matter as much as walking across level ground.

## test/net

### pack.test.ts

`free` are the places in a packet that hold what a machine says of itself. `open()` lets any number through there,
because `src/ride/follow.ts` checks them. Every other number has to be within its bounds, or the packet is refused.

### together.test.ts

Two and three people in the same valley, with real ground, real animals and a relay with delays.

- An animal that has just appeared for one of them may take six seconds to be in the same place for the other, no
  longer.
- Somebody who looks away gives the animals up too, and finds them again on coming back.

## test/people

### people.test.ts

The person that others see: boots that hold, a body that stays with its player, joints that never jump. It runs with
the public movement (`made`), and with the recorded one if the folder `private/people` is there.

`HOLDS` is what each kind of movement has to hold:

|          | made | recorded |                                                                                           |
| -------- | ---- | -------- | ----------------------------------------------------------------------------------------- |
| `middle` | .08  | .004     | slide of a boot over one step in metres, the middle one of all steps                      |
| `slide`  | .26  | .02      | the same, the worst step                                                                  |
| `off`    | .20  | .24      | metres from the player to the middle of hips and shoulders; the body leans ahead in a run |
| `turn`   | 75   | 40       | radians a second a joint may turn                                                         |

The made movement rolls over a round sole. That counts as sliding here, more so in a run, so the fast paths may have
twice the `middle`.

### track.ts

Plays an explorer through a list of wishes (`tools/people/paths.ts`) and measures the person others see: where the
boots are, how they slide, how far the body is from the player, how suddenly a joint turns, what a frame costs.
`record()` gives the player's own way frame by frame, as the network layer hands it over. The spot of a boot that is
on the ground must stay where it is.

## test/pod

### pod.test.ts

- `stuck()` says whether a round body is inside something solid. It works that out again from the plan and not with
  the code under test, so keep it apart from that code.
- `cut()` says whether the slab of the door cuts a body, a cylinder as tall as a man.
- The motor of the door needs a lever at the start: the line of the strut has to pass far enough from the hinge.

### shape.test.ts

What is drawn agrees with what is walked on, the baked light belongs to the shape, the scanner stands where it should.

- The room is checked a little away from the walls, because a body is wider than what stands out from them.
- .55 radians is as far as a pendulum goes in `src/pod/loose.ts`.

## test/ride

### drive.test.ts

Drives the crawler over the real ground and over made ones, badly and for long.

- `sunk()` is the lowest a tyre is under the ground it stands on, in metres, without its own squash.
- The limit of .65 is over the stop of the suspension: landing from a jump squeezes a foot that far for a moment. Of
  60 bad drives of 100 s, 6 went past .5 on the land of the first release and 8 on the land with the places, all below
  .59.
- Against a rock somebody tries: back, back with the wheels turned, forward with the wheels turned. One of these must
  help.
- The driver with open eyes looks seven ways ahead and takes the one with the lowest steps in it, never towards the
  end of the land.

### follow.test.ts

The same machine on two computers with a bad line between them. The limit for a jump in speed has .1 added, because a
packet holds millimetres and a tenth of a second. Measured: .776 m/s where the driver itself jumps by .697.

### index.test.ts

The whole machine without a picture: what the game asks it.

## test/storm

### front.test.ts

- In the thick of it it is dark, but light enough to see the ground outside the window.
- What stands before a bolt of lightning is dark against it. For a close one the dust at 14 m from it has to be 3.5
  times as bright as at 33 m.
- `sight` is the distance in metres at which 7 % of the light is left: 4 to 7 m in a gust, over 20 m in a lull.

## test/world

### against.test.ts

What stands in the wide land is in the way of feet, wheels, animals and of whatever is put down there.

- Steps start outside a circle and go up to 25 cm further in, more than anybody moves in one step.
- Pushing out once left people up to 14 cm too near. Now it goes round more than once. What is left is one gap in the
  bones that is 5 cm narrower than a person.
- The worst case for herds: one that is told to live in the middle of a place, and somebody who frightens it.
- A crawler that stands with a door against a stone still has a way out, also when the other door is blocked.
- Over the end of the land at full speed: it may stand on the far bank with its nose up, but there it rests. It cannot
  fall over, `Drive` leans by .64 radians at most. Then somebody drives home who only knows the direction, and goes
  back and round when it stands.

### clear.test.ts

Follows what reaches the graphics card, from the ranges that are marked for upload. No range marked means everything
is sent.

### days.test.ts

A photographer opens up as it gets darker. So what the sun strikes and the sky stay within half a stop from hour to
hour.

### ground.test.ts

- The page draws two triangles in every cell, split from the right top to the left bottom corner. `ground.height` has
  to split the same way.
- On the sides of a rock a hair sideways is a lot up and down. So only what faces up is compared.

### places.test.ts

There are enough places, a vehicle gets to every one, a herd can walk its round, and nothing stands in the way. Lines
are checked every quarter metre. From the first road one gets to all others. The quick answer to "how much room is
here" has to be the exact one near, far and in the middle of a circle. The middle of the valley has to be as it was.

### units.test.ts

The ground stays within 16 textures, see [Sixteen textures](world.md#sixteen-textures). It reads the finished shaders, adds
the three textures that Three.js binds by itself, and leaves out what stands behind an `#ifdef USE_...` that the ground does
not use. And wiping the prints leaves the pieces of the land alone, which lie in the same texture.

### wide.test.ts

The land around the middle: one surface with the middle, and the same numbers in the script and in the picture.

- The strip where the middle hands over may climb, but over six centimetres it is no rougher than what lies on both
  sides.
- The lines of `landHeight` in `src/world/glsl.ts` are repeated here in the arithmetic of a graphics card
  (`Math.fround`). Change both together.
- At its very rim a stone is a wall. What a foot stands on lies inside of that, so the rim is left out.
- Straight outwards from anywhere near the end there is a step or a bank that stops a walker before the last metre.
- `openOld` reads the middle as the first version did, from the finest grid alone, to show that it has not changed.
