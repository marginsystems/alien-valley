# Animal test: who builds what, and how the parts meet

A private test page. Each key press grows a new alien animal from a seed. It walks, runs and turns on
rough ground, with two to eight legs, plus one giant. The look is realistic: a nature film, not a toy.
No neon, no purple, no low poly, no cartoon.

The game built on it, and who owns which folder now: [GAME.md](GAME.md).

Units are metres, seconds and radians. Y is up. An animal faces +Z in its own frame and its left is +X.
Three.js 0.187.0, WebGLRenderer, Vite, no other runtime dependencies. The code is strict TypeScript, and only that: no plain
JavaScript, no comments, imports with the `.ts` ending. Node strips the types itself. The rules are in [AGENTS.md](AGENTS.md).

## Folders and owners

| Folder                                                                                     | Owner   |
| ------------------------------------------------------------------------------------------ | ------- |
| `src/animal/`, `src/main.ts`, `src/camera.ts`, `index.html`, `tools/film/`, `test/animal/` | animals |
| `src/world/`, `public/world/`, `tools/world/`, `test/world/`                               | world   |
| `src/skin/`, `public/skin/`, `tools/skin/`, `test/skin/`                                   | skin    |

Stay in your own folders. To change this file, say so in the pull request.

## World

```js
// src/world/ground.ts: no DOM, no renderer, also runs in Node.
export function openGround(buffers)      // {top: ArrayBuffer, info: object} -> ground
ground.height(x, z)                      // what a foot stands on, scanned rocks included
ground.normal(x, z, out, radius)         // unit normal averaged over `radius`, out is a Vector3
ground.half                              // playable square is -half..half in x and z, at least 60
ground.starts                            // [{x, z, heading}] open places with room to run
ground.stream(x, z, out), ground.deep(x, z) // the river near a point; metres of water over the ground, 0 where it is dry
ground.path(k)                           // {x, z}: a closed loop of rough but passable ground, k in 0..1

// src/world/index.ts
export async function createWorld({renderer, scene, camera, onProgress, quality}) // quality: 0 phone, 1 normal, 2 film
world.ground
world.sun                                // {direction (towards the sun), color, intensity, light}
world.light                              // uniforms the skin reads, see below
world.update(dt, camera, focus, radius)  // focus Vector3 and radius: where the live shadow must be sharp
world.step({x, y, z, normal, heading, radius, force})
    // A foot lands. radius in metres (0.02 to 0.8), force 0..1. Makes dust and leaves a print.
    // Optional, for the shape of the print: toes (count), toe (their length in metres), side (1 left, -1 right),
    // and mass (kilograms of the whole animal): how deep it sinks in. In water a ring goes out instead.
world.clear()                            // wipes all prints and dust, for the next animal on the same ground
world.dispose()
```

`height` is called several thousand times a second: bilinear lookup in a typed array, no allocation.
The mesh you draw has to pass through the same heights near the camera, or feet float and sink.

`world.light` is an object of Three.js uniforms: `sunDirection` (vec3), `sunColor` (vec3, linear, already
multiplied by intensity), `skyColor` (vec3, light from straight up), `groundColor` (vec3, sunlit ground
bouncing up), `hazeColor` (vec3), `hazeDensity` (float). The scene environment map is the same sky.

## Skin

Every animal is one `SkinnedMesh`. Its geometry carries, besides `position`, `normal`, `skinIndex` and
`skinWeight` in the rest pose:

| Attribute | Type       | Meaning                                                                                                                                                 |
| --------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tone`    | vec4, 0..1 | x open sky (baked occlusion, 1 is open), y belly 0 to back 1, z crease (joints, folds), w 0 at the foot to 1 at the hip and on the body                 |
| `part`    | vec4, 0..1 | x horn (claws, horns, plates, beak), y wet (nostril, lip, eye rim), z thin (ear, frill, sail: light shines through), w soft (belly, dewlap: may wobble) |
| `grain`   | vec3, unit | the way scales and folds run along the body, in the rest pose                                                                                           |

```js
// src/skin/index.ts
export function createSkin({plan, light, renderer})
skin.material                 // for the SkinnedMesh: cast and received shadows, fog, morph free
skin.eye                      // material for an eyeball: unit sphere, pupil towards +Z, scaled by the mesh
skin.update(dt, {jiggle})     // jiggle: Vector3 in metres, how far soft flesh lags behind
skin.dispose()
```

`plan.skin.lamps` (0 to 1) lights single scales along the flanks in the shade; without it grazers and giants have them.

`plan.skin` holds what the seed chose:

```js
{ kind: 'hide' | 'scales' | 'smooth', // thick wrinkled hide, reptile scales, damp amphibian skin
  base: '#hex', back: '#hex', belly: '#hex', mark: '#hex', horn: '#hex', eye: '#hex',
  pattern: 'plain' | 'patches' | 'stripes' | 'spots' | 'saddle', patternScale: metres, contrast: 0..1,
  grain: metres,                      // size of one scale or one wrinkle
  dust: 0..1, seed: integer }
plan.height                           // hip height in metres, 0.3 to 7
```

Details are laid out in the rest pose, so nothing swims when the animal moves. Patterns are made in the
shader or from tiling maps built in code. There are no UVs.

## Rules for everybody

- Strict TypeScript, as [AGENTS.md](AGENTS.md) says. `npm run check` passes before a pull request.
- Never push to main. Work on a branch and open a pull request.
- Never use MakeHuman or anything made with it.
- Only CC0 assets (Poly Haven) or things made in code. Write each one into `CREDITS.md`.
- Pages start muted.
- Delete with `rm` and the full literal path. Never build an `rm` path from a variable.
- No GitHub Actions.
- Look at rendered pictures before calling anything finished. Passing numbers are not enough.
