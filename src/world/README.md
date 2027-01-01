# The valley

`createWorld` builds everything in the `World` part of [CONTRACT.md](../../CONTRACT.md). What a page has to set itself:

```js
renderer.toneMapping = THREE.ACESFilmicToneMapping; // both are set by createWorld if the page has chosen none
renderer.toneMappingExposure = 0.85;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
new THREE.PerspectiveCamera(fov, aspect, 0.05, 12000); // the ranges stand up to 5 km away
```

- `createWorld({..., quality})`: 0 phones, 1 everyday computers, 2 film. Without it `?quality=2` in the address decides,
  then the pointer (coarse is 0), else 1. It changes the shadow map, how fine far ground and stones are, pebbles, and how
  often scans are looked up. The heights are the same in all three.
- Everything for the first picture loads at once, 23.8 MB. `onProgress` gets the share of bytes, then 1 when everything is built. By then the shaders are being made in the background: `await renderer.compileAsync(scene, camera)` before the first picture waits for the rest of them.
- Tried for a faster first load and left out. Heavy shader functions called once, in loops the Windows compiler cannot unroll: the ground linked in 1.4 s instead of 2.2 s, but nobody waits for that any more and every picture took .12 ms longer. Unpacking the pictures ahead: it takes the processor from the worker that grows the first animal, .3 s slower.
- `onLight(world)` is called as soon as the light and the heights are known, long before the rest. Storm, pod and
  scanner can be built from that object right away; the finished world is the same object.
- `tools/world/load.ts` shows where a first load goes and what happens after the button, `tools/world/creep.ts` finds things that jump from one picture to the next.
- `node tools/world/shoot.ts depths` compares the drawn depth with `ground.height` at thousands of points of every picture.
- Call `world.update(dt, camera, focus, radius)` once per frame before `renderer.render`. `focus` is the middle of the
  animal, `radius` has to hold the whole animal: the live shadow map is fitted to it.
- Live shadows (`sun.ts`) come from two windows in one map. With a `radius` over 5 m somebody is walking: a tight window (6 mm a dot at
  quality 1) lies on the ground in front of the eye, the wide one holds `focus` and `radius`. Under that the tight one is the
  animal's. Both move by whole dots, so edges stay still. The sun is Three.js's `SunLight`: a material that replaces parts of
  `lights_fragment_begin` finds `getSunLightInfo` and `getSunShadow` there, not the directional ones. Ground casts nothing, its shadows are baked.
- The ground is drawn at its finest, every 6 cm, within 6 m of the eye: there it and `ground.height` agree to a millimetre or two. Further off it is coarser and may
  miss a crack by a few centimetres. `world.update(dt, camera, focus, radius, 6)` draws it as finely within 6 m of `focus` too: for wheels seen from a chase camera.
- Pebbles show below 5 m over the ground, grow in over the last metres and cast shadows in the tight window only.
- **The day moves on** (`days.ts`). `await world.prepareDay(step)` fetches an hour (0 the low sun the game opens with, 1 the last golden
  light, 2 the next morning, higher and clearer; 2.7 MB each) and unpacks it in a worker. `world.day(step)` puts it in place and returns true, or false while it is not here yet: call it
  every frame while the dust is thick, then it never comes late in the open. In a storm the large pictures go over in pieces, one per frame, .4 s
  in all; in calm air everything is there when the call returns. `world.today` is the hour. Sun, `world.light`, `scene.environment`, haze and
  baked shade change together, always in the same objects; the storm goes over to the new light in about 4 s. `world.clear()` goes back to the
  first hour in calm air, in a storm it only wipes prints. An hour that has passed is let go and would be fetched again.
- A new hour: a line in `tools/world/days.json`, then `fetch.py skies`, `sky.py N` and, when its sun stands elsewhere, `bake.py`.
  `tools/storm/shots.sh d1_ d2_ m1_ m2_` shows them, `tools/storm/hours.ts` shows them in the game.
- **Water** (`river.ts`; its course and heights are carved by `tools/world/stream.py`). `ground.river` is a row of `[x, z, level, half width, ford]` every two
  metres, `ground.pools` are `[x, z, level, r]`. `ground.stream(x, z, out)` says how high, how far, which way and how fast it is there, `ground.deep(x, z)` how many metres
  stand over the ground (at most 1.2, so everybody can wade). `ground.height` is the bed. The surface is drawn after everything solid: it bends the picture drawn so far
  (`picture.ts`), takes light away by depth and mirrors what it finds in the same picture along the reflected ray, else the sky. `world.step` in water makes a ring instead of a print.
- **The picture** (`picture.ts`). The page is drawn into a target of our own with the shaders it had anyway. Alpha says what glows: 1 is an ordinary surface, lower shines, and only
  that gets a soft light around it. Whoever wants something to glow writes `gl_FragColor.a` in its last line and nothing else (`life.ts`, `src/skin/shader.ts`).
- **What grows** (`planting.ts` where, `flora.ts` what, `life.ts` how it looks and moves). Worked out from the land by every computer alike, nothing is stored. `HEROES` sets one picture by
  hand for each place. The big ones are in `ground.planted.big` with a radius; the far side (x and z large) stays bare. Three levels each, they change dot by dot.
- **Air.** `HAZE` and `MIST` in `glsl.ts`: far things fade into the colour of the sky behind them, and the ground mist lies up to about ten metres high. `rimLight` gives edges against the sun.
- **Prints** (`prints.ts`). `world.step({mass})`: how deep a foot sinks goes with the logarithm of the mass; soft sand gives more than gravel, mud by the water most, crust hardly.
- The ground reads 16 textures, its two shaders together, and that is where Three.js begins to warn, several times a picture. Put new numbers into a free channel or layer of a map it has ([Sixteen textures](../../docs/world.md#sixteen-textures)).
- `weather.fill(seed, x, z)` and `weather.drift(share)` lay fresh sand, on the lee side of stones and in tongues along the wind. `clear()` takes it away.
- **The wide land.** People and vehicles may go anywhere within `ground.half` (224 m) of the middle, in x and in z. It ends by itself: a dry gully
  or a step of rock, 4 to 5 m high, wanders along 200 to 221 m out. Down into the gully it goes gently, so a crawler that runs in lands on its wheels and
  drives home again; its far bank is steep. Few gaps are left, so whoever moves still asks at the end:
  `ground.hold(p, margin)` puts `p` back inside, in place, and says true if it had to. `ground.end(x, z, margin)` is 0 inside and rises to 1 over the last
  10 m: let engines fade and steering turn with it, then nobody meets a wall.
- `ground.height`, `base` and `stone` hold out there what they hold in the middle: what is drawn at the finest level and what they answer is the same
  surface, stones included, and every computer gets the same numbers (table lookups, sums and products only, no `Math.sin` and no graphics card).
  Out there `height` takes about .4 microseconds, in the middle .15.
- `ground.places` lists eight spots worth a drive, `[{name, x, z, r}]` (`tools/world/places.json`): each at least 100 m from the pod and at most 166 m out in x and in z. River, crater, salt pan and
  fallen cliff are part of the ground. The rock arch, the balanced rock, the standing stones and the bones are objects (`places.ts`), made in code by `tools/world/places.py` and
  lit by the same bake: `height` knows nothing of them. `ground.solids` lists circles that hold them, `[{x, z, r}]`; `ground.push(p, radius)` moves `p` out of them, in place, and
  says true if it had to. Under the arch one walks and drives through. `ground.room(x, z)` is how many metres are left to the nearest of them: below 0 inside, 20 at most, a tenth of a
  microsecond, so ask it first. `ground.free(p, radius)` is for whatever is put down (a herd, somebody climbing out): it moves `p` to the nearest spot with that much
  room around it. The player, the crawler and the animals ask these themselves (`player.ts`, `drive.ts`, `pilot.ts`, `herd.ts`; `test/world/against.test.ts`).
- `ground.roads` are ways between the places, arrays of `{x, z}` 4 m apart, wide enough for a vehicle of 5 m, no stone over 22 cm on them. The first point of road 0 is at the pod.
  `ground.roam(k)` is a closed round of about a kilometre through the whole land for herds, k 0..1 like `path`, no stone over 35 cm on it.
- How it is laid (`tools/world/far.py`): the half metre grid is the shape. Its fine relief, lean and cover come from the middle in 8 m pieces, chosen so
  that neighbours fit, and blended where they meet. About 72,000 stones are placed one by one, 6 bytes each. `ground.pieces` and `ground.stones`
  are what the shaders read.
- The fine light of the wide land (`fine.ts`: sun and open sky every 12.5 cm) loads after the first picture, 1 to 2 MB an hour, and comes in within a second.
  Until then the half metre light is there. `world.settled` says when it is in place. It is only light: nobody stands higher or lower because of it.
- Put animals on `world.ground.height`, or feet sink. In Node: `openGround({top, info})` with `public/world/top.bin`
  (ArrayBuffer) and `public/world/top.json` (parsed).
- `heading` turns around Y: 0 looks along +Z, so a step ahead is `x + sin(heading)`, `z + cos(heading)`.
- Light numbers are measured in the sky photo. `sunColor` is what the light of the sun gives: a matt surface shines back
  `albedo / PI * sunColor * dot(n, sun)`. `skyColor` and `groundColor` need no PI: `albedo * mix(groundColor, skyColor, up)`.
  `scene.environment` already holds both, so a `MeshStandardMaterial` needs neither.
- There is no `scene.fog`. Ground, rocks, sky and dust carry the haze themselves, brighter towards the sun. For an
  animal it is under 3 percent at 60 m: `exp(-hazeDensity * distance)`, towards `hazeColor`, before tone mapping.
- `world.step` takes the sole's radius, and if you have them `toes`, `toe` (length in metres) and `side`. Without them a foot
  under 20 cm gets three toes and a larger one a pad with nails. On a scanned rock it leaves no print and little dust. A
  print stays 90 seconds; `world.clear()` wipes prints and dust at once.

How it is made: `tools/world/fetch.py` (sources), `rocks.ts`, `surfaces.ts`, `sky.py` (packing), `land.py` and `bake.py`
(the middle: land, rocks, light), then `far.py` with `places.py` (everything around it; it starts from the middle's files in `tools/world/first/`) and `places.ts` (levels of detail for what stands there). Look at it: `npx vite`, then `/tools/world/view.html`. Pictures: `tools/world/shoot.ts`.
