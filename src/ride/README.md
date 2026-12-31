# The crawler

`createRides` keeps to the interface in [SECOND.md](../../SECOND.md). The machine is CR-07 of our own game
[Caldera Run](https://github.com/marginsystems/caldera-run) at 0.7 of its size (10.6 m long, the roof 4 m over the ground).
Turret, drill, jacks and patrols stayed there.

Beyond the interface:

- Create the rides **before** the scene is compiled: they bring two spot lights (one on phones), and a light more or less means
  new shaders for everything. Their number never changes afterwards, they only go dark.
- `ride.near(p, taken)` leaves out the seats in the list `taken`.
- `ride.leave()` when the one who looked out of it steps out: hull, panes and lamps are drawn from outside again.
- `ride.remove()` takes one away, `rides.clear()` wipes ruts and dust (another valley, another day).
- `ride.drive.place(x, z, heading)` puts it somewhere, standing.
- `at` is where the files lie, `./ride/` unless told otherwise.

**Driving** (`drive.js`, no Three.js, runs in Node). Steps of 1/120 s whatever `dt` is, drawn between the last two. Eight feet, four
tyres and four belts, look for the ground under their own outline; springs and dampers carry a hull with height, pitch and roll.
In the plane it is a car whose rear wheels steer against the front ones. Steps up to about 0.8 m are climbed, slowly; what is higher
stops it. Half a second before that it brakes by itself. Parked and settled it costs nothing.

**Over the network** (`follow.js`). Ten whole numbers a packet. A copy is drawn 0.16 s late along a curve through the packets and goes on
for half a second when they stay away; what it foretold wrongly melts away without a jolt. Only the way over the ground travels, the
springs of a copy work on its own ground. Whoever takes the wheel calls `update` instead of `follow`, and it goes on from there.

**The model** (`model.js`, `rig.js`, `cabin.js`). All parts are one skinned mesh with some 300 bones, so a machine is a handful of draws.
The bones are written straight from the state of the drive. Tyres go flat where they stand. A second mesh with an eighth of the faces throws
the shadow, a third is drawn from 75 m on. From the seat a cabin made in code takes the place of the shell around it.

**Looking at it.** `npx vite`, then `/tools/ride/view.html` (W A S D, Shift, Space, L lamps, V seat or chase, drag to look).
Pictures: `sh tools/ride/shots.sh near seat film_chase`, places in `tools/ride/shots.json`. How a drive feels in numbers:
`node tools/ride/feel.mjs`. The files in `public/ride` come from `sh tools/ride/pack.sh`.
