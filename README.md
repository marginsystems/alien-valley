# Alien valley: the animal test

Private. Animals that code grows from a seed and that walk properly on any number of legs, in one lit valley.
It answers one question before a game is built around it: can any random body look alive and heavy?

[CONTRACT.md](CONTRACT.md) says how animals, ground and skin meet. [CREDITS.md](CREDITS.md) lists the scans and their licences.

## How an animal comes about
1. `src/animal/genome.js`: a seed becomes a plan (form, size, legs, neck, tail, horns, mass). Forms: strider (2 legs), runner, grazer, crawler, giant (4), hexer, skink (6), strand, crab (8).
2. `src/animal/flesh.js`, `assemble.js`: the plan becomes a distance field, a mesh and skin weights, in a worker (`raise.js`).
3. `src/skin/`: hide, scales, eyes and horn, laid out per animal.
4. `src/animal/walker.js`: walks it. Stride, gait and lift follow from speed, leg length and gravity; feet that stand never move; each foot looks for its own ground.
5. `src/animal/pilot.js`: wanders, looks around, goes round boulders.

## Commands (all on a Mergestorm machine)
| What | Command |
| --- | --- |
| Foot slide, joint speed, belly height | `sh tools/measure2.sh first count logfile` |
| Skin that stretches too far | `node tools/stretch.mjs 24:grazer 3:skink` |
| Stills of motion | `sh tools/review.sh name fps1 fps2 width` with `tools/film/test1.json`, `test2.json` |
| The page used like a visitor | `sh tools/film/live.sh name` (graphics card) |
| The film | `sh tools/film/film.sh name fps width height ["shots"] [crf]` (graphics card), shots in `src/film/shots.js` |

`?seed=14` starts with another animal, `?quality=0..2` sets the detail of the ground. H hides the buttons.
