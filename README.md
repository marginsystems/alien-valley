# Alien Valley

**[Play it on Open Web Arcade](https://openwebarcade.com/games/alien-valley)**, free, in the browser.

One valley, alone or with others: find eight kinds of animals nobody has seen, scan them, drive a crawler out to the far
herds, look for warmth in the dark, and be under a roof when the dust storm comes. Every animal grows from a seed in code and
walks properly on any number of legs. `index.html` is the game, `lab.html` the animal test it began with.

[GAME.md](GAME.md) is the design, [CONTRACT.md](CONTRACT.md) says how animals, ground and skin meet, [CREDITS.md](CREDITS.md)
lists the scans and their licences. The code is [MIT](LICENSE), the scans are CC0. The published game moves people
with recordings that are not part of this repository; without them they walk in code.

Run it: `npm install`, `npm run dev`, then http://localhost:5311. It is strict TypeScript, needs Node 22.18 or newer, and
`npm run check` runs types, lint, format check and tests. How to work on it: [AGENTS.md](AGENTS.md).

## How the game is put together

| Folder                                              | What                                                                                                             |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/game/game.ts`                                  | A round: herds, storms, scans, the pod. Time only comes in through `advance(dt, want)`, so a script can play it. |
| `src/opening/`                                      | What comes first: the ship falls, the wreck, the way to pod and crawler. Has a README                            |
| `src/game/herd.ts`, `player.ts`, `scan.ts`          | What an animal decides, how somebody walks, what the scanner can see                                             |
| `src/game/finds.ts`, `relics.ts`                    | Things in the sand: one from every kind, grown from its body plan, kept under the window                         |
| `src/game/bot.ts`                                   | Plays a round by itself (`?bot`)                                                                                 |
| `src/game/far.ts`                                   | Herds out in the land, there once somebody comes near                                                            |
| `src/game/profile.ts`, `explorer.ts`                | Name, suit and finds of a visitor, kept by the arcade's account; the panel to change them                        |
| `src/net/`                                          | Several people in one valley: one computer moves animals and storm, everybody moves themselves                   |
| `src/ride/`, `src/heat/`, `src/people/`             | Crawler, heat view with the see-through animals, the other explorers. Each has a README                          |
| `src/storm/`, `src/pod/`, `src/tool/`, `src/world/` | Dust storm, landing pod, hand scanner, ground and light                                                          |

| Check                                               | Command                                                                                            |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Types, lint, format, tests                          | `npm run check`                                                                                    |
| Tests                                               | `npm test`                                                                                         |
| A whole round with pictures                         | `node tools/game/play.ts out minutes width every`                                                  |
| The opening at any second                           | `node tools/opening/film.ts out "0 6 15 28 36 44" width height`                                    |
| The opening played to its end                       | `node tools/opening/play.ts out`                                                                   |
| A visitor with keyboard, mouse or fingers           | `node tools/game/real.ts out width height [phone]`                                                 |
| Frame times on a graphics card                      | `sh tools/nvidia.sh out "FREE=1 node tools/game/speed.ts out 1920 1080 175"`                       |
| The published game, from its arcade page            | `node tools/game/live.ts https://openwebarcade.com/games/alien-valley out`                         |
| Two visitors in one valley, over the real relay     | `node tools/game/pair.ts out`, with marginsystems/owa-realtime in `.relay/`                        |
| Title, own panel, crawler and heat view at one size | `node tools/game/panel.ts out wide:1720:967`                                                       |
| The things in the sand up close                     | `node tools/game/finds.ts out width`                                                               |
| The film                                            | `FFMPEG=module node tools/game/film.ts out "take take" fps width height`, then `tools/game/cut.ts` |

Address switches: `?valley=7` another valley, `?quality=0..2`, `?mute`, `?opening` starts with the landing, `?pod` at the pod, `?bot` plays itself, `?play` waits for a script. On localhost also
`?relay=ws://localhost:8798&name=Ada`.

## How an animal comes about

1. `src/animal/genome.ts`: a seed becomes a plan (form, size, legs, neck, tail, horns, mass). Forms: strider (2 legs), runner, grazer, crawler, giant (4), hexer, skink (6), strand, crab (8).
2. `src/animal/flesh.ts`, `assemble.ts`: the plan becomes a distance field, a mesh and skin weights, in a worker (`raise.ts`).
3. `src/skin/`: hide, scales, eyes and horn, laid out per animal.
4. `src/animal/walker.ts`: walks it. Stride, gait and lift follow from speed, leg length and gravity; feet that stand never move; each foot looks for its own ground.
5. `src/animal/pilot.ts`: wanders, looks around, goes round boulders.

## Commands

| What                                  | Command                                                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Foot slide, joint speed, belly height | `sh tools/measure2.sh first count logfile`                                                                  |
| Skin that stretches too far           | `node tools/stretch.ts 24:grazer 3:skink`                                                                   |
| Stills of motion                      | `sh tools/review.sh name fps1 fps2 width` with `tools/film/test1.json`, `test2.json`                        |
| The page used like a visitor          | `sh tools/film/live.sh name` (graphics card)                                                                |
| The film                              | `sh tools/film/film.sh name fps width height ["shots"] [crf]` (graphics card), shots in `src/film/shots.ts` |

In the lab, `?seed=14` starts with another animal, `?quality=0..2` sets the detail of the ground. H hides the buttons.
