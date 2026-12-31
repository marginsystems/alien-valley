# Alien Valley Architecture Plan

Current structure, hard-coded world limits, highest-friction changes, and refactor sequence for `marginsystems/alien-valley` (`origin/main` at `a48d3e3`).

## 1. Real Import Graph and One-Frame Call Order

### Cross-folder imports (static, dynamic, and workers)
- `src/main.js` -> `src/parts.js`, `src/sound.js`, `src/animal/{creature,thrift,random}.js`, `src/game/{valley,game,input,ui,bot,voice,plate,profile,explorer}.js`, `src/net/{room,together}.js`.
- `src/parts.js` -> `import.meta.glob` loads `src/{world,skin,storm,pod,tool,ride,heat,people}/index.js` eagerly at module init via top-level `await` (not deferred until the exported factories are used), with stand-ins from `src/animal/standin.js` and `src/game/standin.js`.
- `src/game/game.js` -> `src/animal/{creature,wildlife,thrift,random}.js`, `src/sound.js`, plus direct bypass imports of `src/ride/{plan,boarding,hands}.js` and `src/pod/plan.js`.
- `src/game/` <-> `src/heat/` cycle: `src/game/valley.js` imports `src/heat/kinds.js` (`VEILED`), while `src/heat/stalker.js` imports `src/game/herd.js` (`Mind`).
- `src/game/explorer.js` -> `src/people/patches.js`. `src/net/together.js` -> `src/animal/random.js` and an unused import of `src/game/herd.js` (`Herd, Mind`).
- `src/animal/` -> `src/skin/{index,fit,maps}.js`, `src/world/{glsl,terrain}.js` (`sand.js`, `scree.js`). `wildlife.js` dynamically imports `flight.js` and `worm.js`, which bypass `parts.js` to import `skin/index.js`. Workers: `worker.js` (`Nursery`), `flight-worker.js`, `worm-worker.js`.
- `src/world/` -> `src/animal/thrift.js` only, plus a Blob worker in `days.js` (`unpacker`) shared with `fine.js`.
- `src/storm/` -> `src/world/{glsl,load}.js`. `air.js` wraps `scene.onBeforeRender` and `scene.onAfterRender`.
- `src/heat/` -> `src/world/{glsl,terrain}.js`, `src/animal/{genome,pilot,random}.js`, `src/game/herd.js`.
- `src/ride/` -> `src/world/{load,glsl}.js`, `src/pod/grain.js`, `src/tool/shape.js`, `src/animal/{random,thrift}.js`. `lamps.js` wraps `scene.onAfterRender`.
- `src/people/` -> `src/pod/grain.js`, `src/tool/shape.js`, plus an optional external motion glob.
- `src/tool/` -> `src/pod/{index,own,model,grain,paint,shape,sound}.js`. `src/pod/` -> `three` only. `src/skin/` -> `src/animal/thrift.js`. `src/net/room.js` -> none.

### One frame in call order (`src/main.js:187-201`)
1. `input.read()` (`main.js:190`); if `?bot` and active, `Bot.update(dt)` replaces `want`.
2. `game.advance(dt, want)` (`main.js:190`, skipped when `paused && !net.crowded`, where `hud.update(dt)` runs instead; steps 3 and 5 still run that frame):
   1. `wildlife.update(dt, net?.room)` (`game.js:147`): ticks `valleyClock`, updates `flock.at(t)` and `worms.at(t)` (bones, spray, scree).
   2. Deferred guide plate render: `keep(fresh)` or `show2(picked)` (`game.js:148`) calls `world.weather.still()` and `plate()` / `finds.page()`.
   3. Birth queue pops at most one deferred `born()` every 0.12 s (`game.js:150`).
   4. Climbing, vehicles, player (`game.js:153-163`): `climb.step(dt)`, `player.look`, `moveRides` (`ride.update` or remote `ride.follow` -> `Drive`/`Follow` -> `Ride.show` -> `Rig`, `Trail`, `lamps.update`, `ruts.flush`, `puffs.flush`), then `sit` if aboard else `player.update` + `ride.keep` + `pod.inside` + `world.step` (wrapped at `main.js:62` to call `heat.step` first) + footstep sounds.
   5. `weather(dt)` (`game.js:165`, `:338-390`): follower `heed()`, keeper countdown -> `sky` -> `storm.start` -> `rush()`, then `storm.update(dt, eye)` -> `world.weather.set`, culls fleeing `minds`, advances `world.day()`, swaps wave via `empty(true)` + `populate(w)` + `pass()`, updates `air`/faint, auto-shuts pod door.
   6. Discrete key hits (`E`, `Enter`, `Q`, `V`, `H`, `L`, gears, `X`, `Tab`, `G`, `Escape`) and `heat.zoom` (`game.js:166-193`).
   7. Herds and animals (`game.js:196-205`): rebuilds `crowd`; keeper runs `herd.update`, `far.update`, `mind.update`, `passers` heading; follower runs `net.follow` (`steer`) + `mind.voice`. Then `part(dt)` (rides push animals) and `creature.update(dt, world)` (`Walker.update` -> `world.step` -> `hear`) on all `minds` and `passers`.
   8. `net.update(dt)` (`game.js:206`): `decide(dt)` keeper election, remote `o.track.at` -> `o.one.update` (`people`), decays `marks`, sends `pack(...)` via `room.send` every `EVERY` (0.1 s, or 1 s alone).
   9. Scanner, relics, pod, HUD (`game.js:209-219`): `scanner.update` -> `find`, `finds.update`, `store`, `pod.update`, sets `storm.shelter`/`storm.room`, `board()` (every 10 frames -> `pod.board`), `show()` (`tool.show`, `tool.update`, `hud.*`, `label`, `hud.shade`, `hud.update`).
3. `profile.count(game.stats, dt)` and `self.update(dt)` (`main.js:190`, explorer stats and portrait).
4. Pointer-lock release and end-screen copy (`main.js:191`).
5. `game.draw(held ? 0 : dt)` (`main.js:192`, `game.js:530-548`):
   1. Syncs `camera.fov` from `heat.fov`, places camera via `ride.view` + `rider` or `player.aim` + `climb.pose`, runs `finds.draw`.
   2. Animal LOD (`a.detail`) and frustum/shadow visibility cull on `minds` and `passers`.
   3. `world.update(dt, camera, f, reach, exact)`: `days`, `fine`, `sun.fit`, `terrain.update`, `rocks.update`, `places.update`, `litter.update`, `shade.follow`, `contact.draw`, `dust.update`.
   4. `heat.render(dt, warmth())` (runs `veil.update`, `presence.update`, plain/heat passes) or `renderer.render(scene, camera)`. Storm `air.js` and `ride/lamps.js` run inside `scene.onBeforeRender`/`onAfterRender`.
6. Dynamic pixel-ratio scaler averages 90 frames and steps `sharp` by 0.85 via `size()` (`main.js:195-200`).

## 2. Hard-Coded World Sizes, Counts, and Distances

### Land extents, terrain grids, rocks, prints, and sky
- `public/world/top.json:1` & `tools/world/far.py:29-30`: `half: 224.0`, grids A (`2048` @ `0.0625 m`, 128 m), B (`1024` @ `0.5 m`, 512 m), C (`1024` @ `2 m`, 2048 m), D (`1024` @ `8 m`, 8192 m), `pieces.n: 64`, `stones.cells: 64`.
- `src/world/ground.js:38-40`: `MID = 63`, `FAR = 250`, `PIECES = 64`, `PIECE = 128`, `RIM = 16`.
- `src/world/ground.js:69-77,92-95`: 2048/1024/384 middle-in-outer relief offsets; `* 16 + 1024` fine lookup.
- `src/world/ground.js:119-126,136-140`: `* 16 + 4096` outer lattice; blend bands `230..248..250`, `920..1000`.
- `src/world/ground.js:148-149,158,163`: middle rock height clamp `±63.9` (`* 64 + 4096`), inner/outer stone split `±60`.
- `src/world/ground.js:248,250,256,259`: `free` search radius `60` / `half - 2`; `end` soft margin `10`; `hold` clamps to `±(half - margin)`.
- `src/world/ground.js:277,282,301-302`: outer stones origin `-256`, 2 m bucket grid `N = 256` over `±256 m`.
- `src/world/glsl.js:49,52,66,72,81,84`: `uPieces` `0..63`, `p * .125 + 32`, `heightNear`/`heightFar` (`1024`/`512`), `/ 128`.
- `src/world/glsl.js:96-103,126-167,179-206`: transitions `60..62.5`, `63`, `225..250`, `230`, `240..250`, `248`, `880..1000`, `920..1000`; UV extents `128`, `512`, `2048`, `8192`.
- `src/world/terrain.js:13-14,55,228,398,411`: `LEVELS = 10`, `PATCH = 2`, piece offset `+ 192`, `outside` `236..252`, quadtree `-4096..4096`, roving shade carpet `WIDE = 16`, `ACROSS = 8`, `cell = 128 / S`.
- `src/world/index.js:152`: `step()` early return outside `±250 m`.
- `src/world/rocks.js:27-28,60,62`: `uLandFar` `/ 512. + .5`; culling grid `64 x 64` of 16 m cells (`+ 32`).
- `src/world/litter.js:80`: pebble spawn cutoff `±246 m`.
- `src/world/fine.js:8`: `ACROSS = 4` tiles across the 512 m fine light map.
- `src/world/prints.js:5,41-42,92-95`: `CELLS = 256` (128 m wrapping torus), `SLOTS = 8`, draw cutoff `70 m`.
- `src/world/weather.js:5,13` & `src/storm/index.js:126`: `PLACES = 17` storm shadow stops at `100 m`, offset `+ 1150`.
- `src/storm/front.js:7,20,53,98,113`: `WALL` `295/200`, speed `1800 / warn`, trace `1600 m`, bolts `±420 m`, wind `-700..10 m`.
- `src/storm/air.js:17,79,344`: `VEIL` `1150/650/620`; hills map `uLow` `/ 8192 + .5` (GLSL and CPU).
- `src/people/mirror.js:12`: visor horizon raymarch `260..5200 m`.
- `src/main.js:23,27,66,110`: `HOME` `{3, 32}`, far clip `4000 m`, 2 `PARKED` crawlers, late skin dummy `{700, 700}`.

### Gameplay bounds, herds, wildlife, species, and vehicles
- `src/game/player.js:50`: walk clamp `ground.half - 1.5`.
- `src/ride/drive.js:118`: crawler clamp `(g.half ?? 60) - 3`. `src/ride/follow.js:16`: `REACH` `1e6` mm (`±1000 m`).
- `src/ride/index.js:69`, `src/ride/plan.js:43`, `src/game/game.js:262`: 4 seats per vehicle (`0..3`).
- `src/ride/lamps.js:10`: `MOST = 4` glowing vehicles in storm.
- `src/animal/pilot.js:9`: turns animals back inside `ground.half - 5 - w.z1`.
- `src/animal/burrow.js:6-13`: 6 sandworm crossings hard-coded as literal `[ax, az, bx, bz]` inside `±155 m`.
- `src/animal/flight.js:11`: flock ellipse `radius = Math.min(57, .56 * ground.half)`.
- `src/game/herd.js:22,30`: `nearWay` `> 48 m` fallback circle `r: 26`; wander clamp `ground.half - 14`.
- `src/game/far.js:4,8,10-11,16,31`: `AROUND = 43`, `COME = 140`, `LEAVE = 175`, `SUDDEN = 105`, `MOST = 36` total animals; `edge = ground.half - 58`, home exclusion `> 100`, fallback ring `130..175` (`edge < 100`), herd match `62`, middle keep `95`.
- `src/game/finds.js:30`: relic placement penalizes past `G.half - 8`.
- `src/game/game.js:58,64,75-76,92-93,107,324,361,378`: `freeId` mask `& 4095`; file path divisor `270`; wave cap `13` and `half - 14`; `rush` at `150` and `clamp(... + 75, 168, 212)`; whiteout cull `120`; `point()` ray `200 m`; storm cull `< -165` / `> 75`; passer cull `> 44 m`.
- Species count `8`: `src/game/game.js:343,464,474,502`, `src/game/valley.js:8-19,31`, `src/game/bot.js:25`, `src/main.js:152,191`, `src/pod/board.js:22,25` (4x2 cards), `src/heat/kinds.js:11` (`index: 8 + i`), `src/animal/genome.js:10-42` (8 `COATS`), `src/game/relics.js:51-59` (8 relic makers), `index.html:7,37`.

### Network wire limits
- `src/net/pack.js:9-10,26,29-34`: `WIDE = 16384` (animals fit `±327.68 m` at 4 cm), `SEAT = 512` (max 4 rides x 4 seats), `id` 0..4095, `kind` 0..15, no packet version number.
- `src/net/pack.js:52-54,57,59,64`: `sane.body` rejects `x, y, z` outside `±400 m`; `sane.sky` caps wave `0..2`, day `0..2`; `which < 4`, `many <= 12` ints per ride, `< 5` parked rides.
- `src/net/together.js:9,115-118,135`: `EVERY = 0.1 s`, `MANY = 60` animals (round-robin per packet: 40%, floor of 5 animals, capped at the count), point mark rejected at `>= 40000` (`±400 m`).
- `src/net/room.js:36`: drops outbound frames when `bufferedAmount > 16384`.
- `test/net/relay.js:1,3,14`: local test mirror of external `marginsystems/owa-realtime` (`src/hub.ts`) declares `most = 12` (unread in the test mirror), `stateMax = 240` ints, `eventBytes = 512`, and max frame `4096` bytes; the live 12-person room cap lives in `owa-realtime`, outside this repo.

## 3. Five Hardest Changes Today

1. **Bigger land (multi-kilometre valley)**: Terrain grid extents, shader UV divisors, rock/pebble cutoffs, storm table spans, rush/cull distances, and worm holes all assume 448 m / 512 m. Network limits are separate and smaller: animal positions fit ±327.68 m (`WIDE = 16384` at 4 cm, `src/net/pack.js:10`), visitor positions are rejected outside ±400 m (`sane.body`, `src/net/pack.js:52`), and point marks outside ±400 m are dropped (`src/net/together.js:135`). Each must be widened on its own.
   - Touches: `src/world/{ground,glsl,terrain,index,rocks,litter,fine,prints,weather,files}.js`, `src/storm/{front,air,index}.js`, `src/people/mirror.js`, `src/game/{game,far,player,herd,finds}.js`, `src/animal/{burrow,flight,pilot}.js`, `src/net/{pack,together}.js`, `src/ride/{drive,follow}.js`, `src/main.js`, `tools/world/{far,land,bake,places,shade,top}.py`, `tools/world/sizes.mjs`, `public/world/*`.
2. **A new vehicle**: `Game` imports crawler internals directly (`ride/plan.js`, `boarding.js`, `hands.js`) and hard-codes 4 seats, gears, lamps, ladder boarding, and cabin size; `pack.js` has no vehicle type and caps rides at 4.
   - Touches: `src/ride/{index,lamps}.js` + new vehicle modules, `src/parts.js`, `src/main.js` (`PARKED`, `park`, `rehearse`, `listen`), `src/game/game.js`, `src/game/ui.js` (`crawler`), `index.html`, `src/net/{pack,together}.js`, `src/people/index.js` (`sit`).
3. **A new timed spectacle or world event (like the sandworm, flock, herd rush, or another storm-like event)**: Today these are split across three mechanisms. The sandworm is the Orren wildlife animal (`src/animal/worm-form.js:19`, `src/animal/worm.js`, `src/animal/burrow.js`), dynamically loaded alongside the flock (`src/animal/flight.js`) by `src/animal/wildlife.js:26-27` on `valleyClock`; storm-driven events live in `src/storm/index.js` while herd rush (`src/game/game.js:91-99`) and window passers (`src/game/game.js:391-394`) live directly inside `Game`. There is no shared event lifecycle, clock contract, or warmth registration.
   - Touches: new event module/worker, `src/animal/wildlife.js` (for clock-driven wildlife spectacles) or `src/storm/index.js` (for weather-level events), `src/game/game.js` (`begin`, `empty`, `advance`, `warmth`, `weather`), `src/main.js` (warmup/audio if needed), plus `src/net/{pack,together}.js` if keeper-driven instead of clock-derived.
4. **A ninth species**: The count `8` is baked into guide UI, pod board 4x2 layout, `localStorage` validation, bot end check, coats, and veiled kind indices (`src/heat/kinds.js:11` starts at `8`, colliding with a 9th species on the wire).
   - Touches: `src/game/{valley,game,bot,finds,relics}.js`, `src/heat/kinds.js`, `src/animal/genome.js` (`COATS`, plus `FORMS`/`MOTIFS` if new body), `src/pod/board.js`, `src/main.js`, `index.html`.
5. **More than 12 people**: The 12-player room limit itself is enforced in the external `marginsystems/owa-realtime` hub (`src/hub.ts`), not in `src/`. `test/net/relay.js:3` holds only a copied `most = 12` value that is never read, so the local test relay does not enforce the cap. Inside this repo, scaling past 12 still hits architectural limits: one keeper broadcasts all animals globally with no spatial interest filtering, `room.js:36` drops sends above 16 KB (`test/net/relay.js:14` caps frames at 4 KB, `test/net/relay.js:3,16` cap state at 240 ints), vehicles cap at 4 (16 seats), and every remote visitor owns a live `SkinnedMesh`, `Motion`, and DOM tag.
   - Touches: external `marginsystems/owa-realtime` (`src/hub.ts`, plus `test/net/relay.js` mirror), `src/net/{room,together,pack}.js`, `src/people/index.js`, `src/game/{game,ui,far}.js`, `src/ride/lamps.js`.

## 4. Target Structure and Pull Request Order

Each PR ships alone on its own branch, preserves visuals/motion/audio, keeps `npm test` and `npx vite build` green, and respects active branch locks (`astra/storm` locks `src/storm/**`, `src/animal/{worm*,burrow,wildlife}.js`, `src/sound.js`, `src/game/{game,ui}.js`; another agent owns `src/skin/**` and `src/animal/genome.js` coats).

### Target layout
- `src/main.js`: tiny entrypoint calling `src/boot.js` (load order, shader warmup, `arrive`), `src/page.js` (DOM buttons, pause, audio switch, `elsewhere`), and `src/loop.js` (frame loop, dynamic pixel-ratio scaler).
- `src/world/size.js`: single source for `HALF`, fine/outer bounds, blend bands, and derived world limits read by world, gameplay, vehicles, and net.
- `src/net/pack.js` (v2): versioned packets with region-relative animal coordinates (4 cm precision across kilometres) and strict bounds checks.
- `src/game/game.js`: thin frame orchestrator calling `src/game/rides.js` (seats, boarding, cabin), `src/game/herds.js` (growth, queue, populate, cull), `src/game/storms.js` (schedule, `heed`/`hurry`, air/faint), and `src/game/sync.js` (keeper hand-over, `pose`/`course`, `crowd`). No event bus, no generic ECS.
- `src/game/events.js`: small interface (`canStart`, `at`/`update`, `animals`, `cost`, `dispose`) shared by sandworm, flock, and herd rush.

### Ship order
1. **PR 1 (this PR)**: `ARCHITECTURE.md` plan only. No code changes.
2. **PR 2 (Step 2A)**: Split `src/main.js` into `src/boot.js`, `src/page.js`, `src/loop.js`. Same load order, `window.parts`, query switches, and load marks. Safe before `astra/storm` lands.
3. **PR 3 (Step 2B)**: Add `src/world/size.js` and wire `src/world/*`, `src/game/{far,player,herd,finds}.js`, `src/animal/{pilot,flight}.js`, `src/ride/{drive,follow}.js`, and `src/net/{pack,together}.js`. Defer `src/storm/**`, `src/animal/burrow.js`, and `src/game/game.js` until `astra/storm` lands.
4. **PR 4 (Step 2C)**: Version `src/net/pack.js` (v2) with region-relative animal positions and bounds derived from `size.js`. Reject mismatched versions cleanly. Keep all bounds tests and add seeded fuzz tests. Safe before `astra/storm` lands.
5. **PR 5 (Step 2D, after `astra/storm`)**: Extract `src/game/{rides,herds,storms,sync}.js`, wire `game.js` and `storm/` to `src/world/size.js`, remove unused `together.js` import, and add unit tests per extracted module.
6. **PR 6 (Step 2E, after `astra/storm`)**: Introduce `src/game/events.js` and move sandworm, flock, and herd rush onto it with tests.
7. **PR 7 (Step 2F)**: Written design doc for tiled land streaming around the visitor (ground, rocks, shadows, prints, tile borders, phone memory, and `tools/world` outputs). No code changes.
