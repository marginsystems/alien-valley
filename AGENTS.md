# Alien Valley: how to work in this repository

A first person game in the browser: one valley, alone or with others. Find eight kinds of animals that grow from a seed
in code, scan them, drive a crawler to the far herds, look for warmth in the dark, and be under a roof when the dust storm
comes. It is live on [Open Web Arcade](https://openwebarcade.com/games/alien-valley). Three.js 0.187.0 and nothing else at
run time, strict TypeScript, built with Vite.

Read first: [CONTRACT.md](CONTRACT.md) (how ground, skin and animals meet), [GAME.md](GAME.md) and [SECOND.md](SECOND.md)
(design and interfaces), [ARCHITECTURE.md](ARCHITECTURE.md) (import graph, one frame, hard limits). Before you change a
folder read its file in `docs/`: it holds the measured numbers, the traps and the reasons that the code cannot say itself.

## Folders

| Folder                                            | What                                                                 | Notes                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/main.ts`, `src/parts.ts`, `src/game/`        | the page, the frame loop, one round of the game                      | [game](docs/game.md)                                                                 |
| `src/opening/`                                    | the first minutes: descent, crash, wreck, the way to pod and crawler | [opening](src/opening/README.md)                                                     |
| `src/lab.ts`, `src/film/`                         | the animal test page (`lab.html`) and its film                       | [game](docs/game.md), [film](docs/film.md)                                           |
| `src/animal/`, `src/skin/`                        | from a seed to a body, its walk and its coat, partly in workers      | [animal](docs/animal.md), [skin](docs/skin.md)                                       |
| `src/world/`, `src/storm/`                        | ground, light, hours of the day, the dust storm                      | [world](docs/world.md), [storm](docs/storm.md)                                       |
| `src/pod/`, `src/tool/`, `src/ride/`, `src/heat/` | landing pod, scanner, crawler, heat view                             | [pod](docs/pod.md), [tool](docs/tool.md), [ride](docs/ride.md), [heat](docs/heat.md) |
| `src/people/`, `src/people/walk/`                 | the other explorers and how they walk                                | [people](docs/people.md), [walk](docs/walk.md)                                       |
| `src/net/`                                        | several people in one valley                                         | [net](docs/net.md)                                                                   |
| `src/drone/`                                      | the wardens: patrol, sight, blue scan, cloak                         | [drone](docs/drone.md)                                                               |
| `test/`                                           | tests, same folders as `src/`                                        | [tests](docs/tests.md)                                                               |
| `tools/`                                          | bakes, pictures, films, measurements; nothing of it ships            | [tools](docs/tools.md)                                                               |
| `public/`                                         | baked files the page loads, written by `tools/`                      | never edit by hand                                                                   |

## Commands

| What                              | Command                                                             |
| --------------------------------- | ------------------------------------------------------------------- |
| Everything that has to pass       | `npm run check` (types, lint, format, tests)                        |
| One of them                       | `npm run types`, `npm run lint`, `npm run format:check`, `npm test` |
| Format                            | `npm run format`                                                    |
| Play it                           | `npm run dev`, then http://localhost:5311/?mute                     |
| Build                             | `npm run build`                                                     |
| Compare a build with an older one | `node tools/typescript/compare.ts <older dist> dist`                |

Node 22.18 or newer. It strips the types itself, so tests and tools run without a build step.

## Testing

- Always muted. Open pages with `?mute`, start browsers with `--mute-audio`, before anything can make a sound.
- `?play` stops the clock until a script calls `game().advance(dt, want)`; `?bot` plays by itself; `?valley=7` picks the
  valley, `?quality=0..2` the detail. Time comes in through `advance` and chance from a seed, so a run can be repeated.
- `tools/film/browser.ts` serves `dist` and opens it in a quiet Chromium, most tools use it.
- Look at pictures, near and far, before you call something finished. Passing tests are not enough.

## What must not change by accident

- A change that is not meant to alter the game leaves the build byte for byte the same. Check it with `compare.ts`.
- Animals, herds, ground and drives come out of seeds. Another order of random calls is another valley, and people in one
  valley would no longer see the same things.
- `src/net/pack.ts` is a wire format without a version number.
- The function `unpack` in `src/world/days.ts` is sent to a worker as text. It may not use anything from outside itself.
- Several materials look for exact lines in the shaders of Three.js and stop with an error when they are gone. An update of
  Three.js needs a look at `src/world/sun.ts`, `src/skin/shader.ts`, `src/pod/paint.ts` and `src/ride/paint.ts`.
- `src/main.ts` finds meshes and materials by name for the warm up, see [docs/game.md](docs/game.md).
- `private/people/index.js` is not in this repository and keeps that name. A build without it walks people in code.
- `index.html`, `lab.html` and `src/page.css` are not formatted by Prettier, because it would change the built files.
- Some error texts still name a file with its old `.js` ending. They are part of the build and were left alone.

## Rules

- Strict TypeScript only, no plain JavaScript. No `any`, no `@ts-ignore`, no `@ts-nocheck`, no lint exceptions. Types
  that Node can strip: no enums, no namespaces, no parameter properties. Imports carry the `.ts` ending.
- Type a class field with `declare name: Type`. A bare `name: Type` adds a field at run time. Only a field that gets its
  value in the class body is written `name: Type = value`.
- Shapes that several folders share are in the `types.ts` of the folder that owns them, what the game puts on `window` in
  `src/globals.d.ts`. A page in `tools/` with names of its own there has an interface for its window next to it
  (`WorldPage` in `tools/world/view.ts`). Import types with `import type`. An exported function writes its parameter and return types.
- `as unknown as` only where a type of a package is wrong or data comes from outside (JSON, a worker message).
- No comments. Names, types and tests carry the meaning. A measured number, a trap or a reason goes into `docs/`. Licence
  and attribution notices stay.
- A test file is named after the file it tests: `src/ride/drive.ts`, `test/ride/drive.test.ts`.
- New source files stay under 1,000 lines.
- No browser-default controls: buttons, fields and dialogs are drawn in the look of the game.
- Units are metres, seconds and radians, Y is up, heading 0 looks along +Z, left is +X.
- Only assets made in code, our own work, or CC0. Write each one into [CREDITS.md](CREDITS.md). Never MakeHuman.
- Every change through a pull request, never push to `main`. No GitHub workflows.
- Delete with `rm` and the full literal path, never with a variable in it.
- The repository is public: no keys, no private data, no numbers about players, no email addresses.

## Branches from before the move to TypeScript

`sh tools/typescript/bring.sh <branch>` converts the merge base and the branch with the same script and puts the difference
on top of `main` as a new branch. It conflicts where the branch changed a line that has types now. New files of the branch
arrive with `// @ts-nocheck` on top, which ESLint refuses: give them types and take that line out.
