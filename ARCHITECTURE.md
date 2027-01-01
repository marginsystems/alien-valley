# Alien Valley Architecture Plan

Current structure, hard-coded world limits, highest-friction changes, and refactor sequence for `marginsystems/alien-valley` (`origin/main` at `a48d3e3`).

The files have moved to TypeScript since. Names here carry the new `.ts` ending, line numbers are still those of `a48d3e3`, where
the same files ended in `.js` or `.mjs`: `git show a48d3e3:src/main.js`.

## 1. Real Import Graph and One-Frame Call Order

### Cross-folder imports (static, dynamic, and workers)

- `src/main.ts` -> `src/parts.ts`, `src/sound.ts`, `src/animal/{creature,thrift,random}.ts`, `src/game/{valley,game,input,ui,bot,voice,plate,profile,explorer}.ts`, `src/net/{room,together}.ts`.
- `src/parts.ts` -> `import.meta.glob` loads `src/{world,skin,storm,pod,tool,ride,heat,people}/index.ts` eagerly at module init via top-level `await` (not deferred until the exported factories are used), with stand-ins from `src/animal/standin.ts` and `src/game/standin.ts`.
- `src/game/game.ts` -> `src/animal/{creature,wildlife,thrift,random}.ts`, `src/sound.ts`, plus direct bypass imports of `src/ride/{plan,boarding,hands}.ts` and `src/pod/plan.ts`.
- `src/game/` <-> `src/heat/` cycle: `src/game/valley.ts` imports `src/heat/kinds.ts` (`VEILED`), while `src/heat/stalker.ts` imports `src/game/herd.ts` (`Mind`).
- `src/game/explorer.ts` -> `src/people/patches.ts`. `src/net/together.ts` -> `src/animal/random.ts` and an unused import of `src/game/herd.ts` (`Herd, Mind`).
- `src/animal/` -> `src/skin/{index,fit,maps}.ts`, `src/world/{glsl,terrain}.ts` (`sand.ts`, `scree.ts`). `wildlife.ts` dynamically imports `flight.ts` and `worm.ts`, which bypass `parts.ts` to import `skin/index.ts`. Workers: `worker.ts` (`Nursery`), `flight-worker.ts`, `worm-worker.ts`.
- `src/world/` -> `src/animal/thrift.ts` only, plus a Blob worker in `days.ts` (`unpacker`) shared with `fine.ts`.
- `src/storm/` -> `src/world/{glsl,load}.ts`. `air.ts` wraps `scene.onBeforeRender` and `scene.onAfterRender`.
- `src/heat/` -> `src/world/{glsl,terrain}.ts`, `src/animal/{genome,pilot,random}.ts`, `src/game/herd.ts`.
- `src/ride/` -> `src/world/{load,glsl}.ts`, `src/pod/grain.ts`, `src/tool/shape.ts`, `src/animal/{random,thrift}.ts`. `lamps.ts` wraps `scene.onAfterRender`.
- `src/people/` -> `src/pod/grain.ts`, `src/tool/shape.ts`, plus an optional external motion glob.
- `src/tool/` -> `src/pod/{index,own,model,grain,paint,shape,sound}.ts`. `src/pod/` -> `three` only. `src/skin/` -> `src/animal/thrift.ts`. `src/net/room.ts` -> none.

### One frame in call order (`src/main.ts:187-201`)

1. `input.read()` (`main.ts:190`); if `?bot` and active, `Bot.update(dt)` replaces `want`.
2. `game.advance(dt, want)` (`main.ts:190`, skipped when `paused && !net.crowded`, where `hud.update(dt)` runs instead; steps 3 and 5 still run that frame):
   1. `wildlife.update(dt, net?.room)` (`game.ts:147`): ticks `valleyClock`, updates `flock.at(t)` and `worms.at(t)` (bones, spray, scree).
   2. Deferred guide plate render: `keep(fresh)` or `show2(picked)` (`game.ts:148`) calls `world.weather.still()` and `plate()` / `finds.page()`.
   3. Birth queue pops at most one deferred `born()` every 0.12 s (`game.ts:150`).
   4. Climbing, vehicles, player (`game.ts:153-163`): `climb.step(dt)`, `player.look`, `moveRides` (`ride.update` or remote `ride.follow` -> `Drive`/`Follow` -> `Ride.show` -> `Rig`, `Trail`, `lamps.update`, `ruts.flush`, `puffs.flush`), then `sit` if aboard else `player.update` + `ride.keep` + `pod.inside` + `world.step` (wrapped at `main.ts:62` to call `heat.step` first) + footstep sounds.
   5. `weather(dt)` (`game.ts:165`, `:338-390`): follower `heed()`, keeper countdown -> `sky` -> `storm.start` -> `rush()`, then `storm.update(dt, eye)` -> `world.weather.set`, culls fleeing `minds`, advances `world.day()`, swaps wave via `empty(true)` + `populate(w)` + `pass()`, updates `air`/faint, auto-shuts pod door.
   6. Discrete key hits (`E`, `Enter`, `Q`, `V`, `H`, `L`, gears, `X`, `Tab`, `G`, `Escape`) and `heat.zoom` (`game.ts:166-193`).
   7. Herds and animals (`game.ts:196-205`): rebuilds `crowd`; keeper runs `herd.update`, `far.update`, `mind.update`, `passers` heading; follower runs `net.follow` (`steer`) + `mind.voice`. Then `part(dt)` (rides push animals) and `creature.update(dt, world)` (`Walker.update` -> `world.step` -> `hear`) on all `minds` and `passers`.
   8. `net.update(dt)` (`game.ts:206`): `decide(dt)` keeper election, remote `o.track.at` -> `o.one.update` (`people`), decays `marks`, sends `pack(...)` via `room.send` every `EVERY` (0.1 s, or 1 s alone).
   9. Scanner, relics, pod, HUD (`game.ts:209-219`): `scanner.update` -> `find`, `finds.update`, `store`, `pod.update`, sets `storm.shelter`/`storm.room`, `board()` (every 10 frames -> `pod.board`), `show()` (`tool.show`, `tool.update`, `hud.*`, `label`, `hud.shade`, `hud.update`).
3. `profile.count(game.stats, dt)` and `self.update(dt)` (`main.ts:190`, explorer stats and portrait).
4. Pointer-lock release and end-screen copy (`main.ts:191`).
5. `game.draw(held ? 0 : dt)` (`main.ts:192`, `game.ts:530-548`):
   1. Syncs `camera.fov` from `heat.fov`, places camera via `ride.view` + `rider` or `player.aim` + `climb.pose`, runs `finds.draw`.
   2. Animal LOD (`a.detail`) and frustum/shadow visibility cull on `minds` and `passers`.
   3. `world.update(dt, camera, f, reach, exact)`: `days`, `fine`, `sun.fit`, `terrain.update`, `rocks.update`, `places.update`, `litter.update`, `shade.follow`, `contact.draw`, `dust.update`.
   4. `heat.render(dt, warmth())` (runs `veil.update`, `presence.update`, plain/heat passes) or `renderer.render(scene, camera)`. Storm `air.ts` and `ride/lamps.ts` run inside `scene.onBeforeRender`/`onAfterRender`.
6. Dynamic pixel-ratio scaler averages 90 frames and steps `sharp` by 0.85 via `size()` (`main.ts:195-200`).

## 2. Hard-Coded World Sizes, Counts, and Distances

### Land extents, terrain grids, rocks, prints, and sky

- `public/world/top.json:1` & `tools/world/far.py:29-30`: `half: 224.0`, grids A (`2048` @ `0.0625 m`, 128 m), B (`1024` @ `0.5 m`, 512 m), C (`1024` @ `2 m`, 2048 m), D (`1024` @ `8 m`, 8192 m), `pieces.n: 64`, `stones.cells: 64`.
- `src/world/ground.ts:38-40`: `MID = 63`, `FAR = 250`, `PIECES = 64`, `PIECE = 128`, `RIM = 16`.
- `src/world/ground.ts:69-77,92-95`: 2048/1024/384 middle-in-outer relief offsets; `* 16 + 1024` fine lookup.
- `src/world/ground.ts:119-126,136-140`: `* 16 + 4096` outer lattice; blend bands `230..248..250`, `920..1000`.
- `src/world/ground.ts:148-149,158,163`: middle rock height clamp `±63.9` (`* 64 + 4096`), inner/outer stone split `±60`.
- `src/world/ground.ts:248,250,256,259`: `free` search radius `60` / `half - 2`; `end` soft margin `10`; `hold` clamps to `±(half - margin)`.
- `src/world/ground.ts:277,282,301-302`: outer stones origin `-256`, 2 m bucket grid `N = 256` over `±256 m`.
- `src/world/glsl.ts:49,52,66,72,81,84`: `uPieces` `0..63`, `p * .125 + 32`, `heightNear`/`heightFar` (`1024`/`512`), `/ 128`.
- `src/world/glsl.ts:96-103,126-167,179-206`: transitions `60..62.5`, `63`, `225..250`, `230`, `240..250`, `248`, `880..1000`, `920..1000`; UV extents `128`, `512`, `2048`, `8192`.
- `src/world/terrain.ts:13-14,55,228,398,411`: `LEVELS = 10`, `PATCH = 2`, piece offset `+ 192`, `outside` `236..252`, quadtree `-4096..4096`, roving shade carpet `WIDE = 16`, `ACROSS = 8`, `cell = 128 / S`.
- `src/world/index.ts:152`: `step()` early return outside `±250 m`.
- `src/world/rocks.ts:27-28,60,62`: `uLandFar` `/ 512. + .5`; culling grid `64 x 64` of 16 m cells (`+ 32`).
- `src/world/litter.ts:80`: pebble spawn cutoff `±246 m`.
- `src/world/fine.ts:8`: `ACROSS = 4` tiles across the 512 m fine light map.
- `src/world/prints.ts:5,41-42,92-95`: `CELLS = 256` (128 m wrapping torus), `SLOTS = 8`, draw cutoff `70 m`.
- `src/world/weather.ts:5,13` & `src/storm/index.ts:126`: `PLACES = 17` storm shadow stops at `100 m`, offset `+ 1150`.
- `src/storm/front.ts:7,20,53,98,113`: `WALL` `295/200`, speed `1800 / warn`, trace `1600 m`, bolts `±420 m`, wind `-700..10 m`.
- `src/storm/air.ts:17,79,344`: `VEIL` `1150/650/620`; hills map `uLow` `/ 8192 + .5` (GLSL and CPU).
- `src/people/mirror.ts:12`: visor horizon raymarch `260..5200 m`.
- `src/main.ts:23,27,66,110`: `HOME` `{3, 32}`, far clip `4000 m`, 2 `PARKED` crawlers, late skin dummy `{700, 700}`.

### Gameplay bounds, herds, wildlife, species, and vehicles

- `src/game/player.ts:50`: walk clamp `ground.half - 1.5`.
- `src/ride/drive.ts:118`: crawler clamp `(g.half ?? 60) - 3`. `src/ride/follow.ts:16`: `REACH` `1e6` mm (`±1000 m`).
- `src/ride/index.ts:69`, `src/ride/plan.ts:43`, `src/game/game.ts:262`: 4 seats per vehicle (`0..3`).
- `src/ride/lamps.ts:10`: `MOST = 4` glowing vehicles in storm.
- `src/animal/pilot.ts:9`: turns animals back inside `ground.half - 5 - w.z1`.
- `src/animal/burrow.ts:6-13`: 6 sandworm crossings hard-coded as literal `[ax, az, bx, bz]` inside `±155 m`.
- `src/animal/flight.ts:11`: flock ellipse `radius = Math.min(57, .56 * ground.half)`.
- `src/game/herd.ts:22,30`: `nearWay` `> 48 m` fallback circle `r: 26`; wander clamp `ground.half - 14`.
- `src/game/far.ts:4,8,10-11,16,31`: `AROUND = 43`, `COME = 140`, `LEAVE = 175`, `SUDDEN = 105`, `MOST = 36` total animals; `edge = ground.half - 58`, home exclusion `> 100`, fallback ring `130..175` (`edge < 100`), herd match `62`, middle keep `95`.
- `src/game/finds.ts:30`: relic placement penalizes past `G.half - 8`.
- `src/game/game.ts:58,64,75-76,92-93,107,324,361,378`: `freeId` mask `& 4095`; file path divisor `270`; wave cap `13` and `half - 14`; `rush` at `150` and `clamp(... + 75, 168, 212)`; whiteout cull `120`; `point()` ray `200 m`; storm cull `< -165` / `> 75`; passer cull `> 44 m`.
- Species count `8`: `src/game/game.ts:343,464,474,502`, `src/game/valley.ts:8-19,31`, `src/game/bot.ts:25`, `src/main.ts:152,191`, `src/pod/board.ts:22,25` (4x2 cards), `src/heat/kinds.ts:11` (`index: 8 + i`), `src/animal/genome.ts:10-42` (8 `COATS`), `src/game/relics.ts:51-59` (8 relic makers), `index.html:7,37`.

### Network wire limits

- `src/net/pack.ts:9-10,26,29-34`: `WIDE = 16384` (animals fit `±327.68 m` at 4 cm), `SEAT = 512` (max 4 rides x 4 seats), `id` 0..4095, `kind` 0..15, no packet version number.
- `src/net/pack.ts:52-54,57,59,64`: `sane.body` rejects `x, y, z` outside `±400 m`; `sane.sky` caps wave `0..2`, day `0..2`; `which < 4`, `many <= 12` ints per ride, `< 5` parked rides.
- `src/net/together.ts:9,115-118,135`: `EVERY = 0.1 s`, `MANY = 60` animals (round-robin per packet: 40%, floor of 5 animals, capped at the count), point mark rejected at `>= 40000` (`±400 m`).
- `src/net/room.ts:36`: drops outbound frames when `bufferedAmount > 16384`.
- `test/net/relay.ts:1,3,14`: local test mirror of external `marginsystems/owa-realtime` (`src/hub.ts`) declares `most = 12` (unread in the test mirror), `stateMax = 240` ints, `eventBytes = 512`, and max frame `4096` bytes; the live 12-person room cap lives in `owa-realtime`, outside this repo.

## 3. Five Hardest Changes Today

1. **Bigger land (multi-kilometre valley)**: Terrain grid extents, shader UV divisors, rock/pebble cutoffs, storm table spans, rush/cull distances, and worm holes all assume 448 m / 512 m. Network limits are separate and smaller: animal positions fit ±327.68 m (`WIDE = 16384` at 4 cm, `src/net/pack.ts:10`), visitor positions are rejected outside ±400 m (`sane.body`, `src/net/pack.ts:52`), and point marks outside ±400 m are dropped (`src/net/together.ts:135`). Each must be widened on its own.
   - Touches: `src/world/{ground,glsl,terrain,index,rocks,litter,fine,prints,weather,files}.ts`, `src/storm/{front,air,index}.ts`, `src/people/mirror.ts`, `src/game/{game,far,player,herd,finds}.ts`, `src/animal/{burrow,flight,pilot}.ts`, `src/net/{pack,together}.ts`, `src/ride/{drive,follow}.ts`, `src/main.ts`, `tools/world/{far,land,bake,places,shade,top}.py`, `tools/world/sizes.ts`, `public/world/*`.
2. **A new vehicle**: `Game` imports crawler internals directly (`ride/plan.ts`, `boarding.ts`, `hands.ts`) and hard-codes 4 seats, gears, lamps, ladder boarding, and cabin size; `pack.ts` has no vehicle type and caps rides at 4.
   - Touches: `src/ride/{index,lamps}.ts` + new vehicle modules, `src/parts.ts`, `src/main.ts` (`PARKED`, `park`, `rehearse`, `listen`), `src/game/game.ts`, `src/game/ui.ts` (`crawler`), `index.html`, `src/net/{pack,together}.ts`, `src/people/index.ts` (`sit`).
3. **A new timed spectacle or world event (like the sandworm, flock, herd rush, or another storm-like event)**: Today these are split across three mechanisms. The sandworm is the Orren wildlife animal (`src/animal/worm-form.ts:19`, `src/animal/worm.ts`, `src/animal/burrow.ts`), dynamically loaded alongside the flock (`src/animal/flight.ts`) by `src/animal/wildlife.ts:26-27` on `valleyClock`; storm-driven events live in `src/storm/index.ts` while herd rush (`src/game/game.ts:91-99`) and window passers (`src/game/game.ts:391-394`) live directly inside `Game`. There is no shared event lifecycle, clock contract, or warmth registration.
   - Touches: new event module/worker, `src/animal/wildlife.ts` (for clock-driven wildlife spectacles) or `src/storm/index.ts` (for weather-level events), `src/game/game.ts` (`begin`, `empty`, `advance`, `warmth`, `weather`), `src/main.ts` (warmup/audio if needed), plus `src/net/{pack,together}.ts` if keeper-driven instead of clock-derived.
4. **A ninth species**: The count `8` is baked into guide UI, pod board 4x2 layout, `localStorage` validation, bot end check, coats, and veiled kind indices (`src/heat/kinds.ts:11` starts at `8`, colliding with a 9th species on the wire).
   - Touches: `src/game/{valley,game,bot,finds,relics}.ts`, `src/heat/kinds.ts`, `src/animal/genome.ts` (`COATS`, plus `FORMS`/`MOTIFS` if new body), `src/pod/board.ts`, `src/main.ts`, `index.html`.
5. **More than 12 people**: The 12-player room limit itself is enforced in the external `marginsystems/owa-realtime` hub (`src/hub.ts`), not in `src/`. `test/net/relay.ts:3` holds only a copied `most = 12` value that is never read, so the local test relay does not enforce the cap. Inside this repo, scaling past 12 still hits architectural limits: one keeper broadcasts all animals globally with no spatial interest filtering, `room.ts:36` drops sends above 16 KB (`test/net/relay.ts:14` caps frames at 4 KB, `test/net/relay.ts:3,16` cap state at 240 ints), vehicles cap at 4 (16 seats), and every remote visitor owns a live `SkinnedMesh`, `Motion`, and DOM tag.
   - Touches: external `marginsystems/owa-realtime` (`src/hub.ts`, plus `test/net/relay.ts` mirror), `src/net/{room,together,pack}.ts`, `src/people/index.ts`, `src/game/{game,ui,far}.ts`, `src/ride/lamps.ts`.

## 4. Target Structure and Pull Request Order

Each PR ships alone on its own branch, preserves visuals/motion/audio, keeps `npm test` and `npx vite build` green, and respects active branch locks (`astra/storm` locks `src/storm/**`, `src/animal/{worm*,burrow,wildlife}.ts`, `src/sound.ts`, `src/game/{game,ui}.ts`; another agent owns `src/skin/**` and `src/animal/genome.ts` coats).

### Target layout

- `src/main.ts`: tiny entrypoint calling `src/boot.ts` (load order, shader warmup, `arrive`), `src/page.ts` (DOM buttons, pause, audio switch, `elsewhere`), and `src/loop.ts` (frame loop, dynamic pixel-ratio scaler).
- `src/world/size.ts`: single source for `HALF`, fine/outer bounds, blend bands, and derived world limits read by world, gameplay, vehicles, and net.
- `src/net/pack.ts` (v2): versioned packets with region-relative animal coordinates (4 cm precision across kilometres) and strict bounds checks.
- `src/game/game.ts`: thin frame orchestrator calling `src/game/rides.ts` (seats, boarding, cabin), `src/game/herds.ts` (growth, queue, populate, cull), `src/game/storms.ts` (schedule, `heed`/`hurry`, air/faint), and `src/game/sync.ts` (keeper hand-over, `pose`/`course`, `crowd`). No event bus, no generic ECS.
- `src/game/events.ts`: small interface (`canStart`, `at`/`update`, `animals`, `cost`, `dispose`) shared by sandworm, flock, and herd rush.

### Ship order

1. **PR 1 (this PR)**: `ARCHITECTURE.md` plan only. No code changes.
2. **PR 2 (Step 2A)**: Split `src/main.ts` into `src/boot.ts`, `src/page.ts`, `src/loop.ts`. Same load order, `window.parts`, query switches, and load marks. Safe before `astra/storm` lands.
3. **PR 3 (Step 2B)**: Add `src/world/size.ts` and wire `src/world/*`, `src/game/{far,player,herd,finds}.ts`, `src/animal/{pilot,flight}.ts`, `src/ride/{drive,follow}.ts`, and `src/net/{pack,together}.ts`. Defer `src/storm/**`, `src/animal/burrow.ts`, and `src/game/game.ts` until `astra/storm` lands.
4. **PR 4 (Step 2C)**: Version `src/net/pack.ts` (v2) with region-relative animal positions and bounds derived from `size.ts`. Reject mismatched versions cleanly. Keep all bounds tests and add seeded fuzz tests. Safe before `astra/storm` lands.
5. **PR 5 (Step 2D, after `astra/storm`)**: Extract `src/game/{rides,herds,storms,sync}.ts`, wire `game.ts` and `storm/` to `src/world/size.ts`, remove unused `together.ts` import, and add unit tests per extracted module.
6. **PR 6 (Step 2E, after `astra/storm`)**: Introduce `src/game/events.ts` and move sandworm, flock, and herd rush onto it with tests.
7. **PR 7 (Step 2F)**: Written design doc for tiled land streaming around the visitor (ground, rocks, shadows, prints, tile borders, phone memory, and `tools/world` outputs). No code changes.
