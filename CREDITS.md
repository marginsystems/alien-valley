# Credits

Everything here is CC0, made in code, or from our other projects (MIT). The recorded movement named below is in the published game only.

| What | Where | Source |
| --- | --- | --- |
| Syferfontein 18d Clear (Pure Sky), 1k | `tools/skin/sky.hdr`, only on the skin bench | [Poly Haven](https://polyhaven.com/a/syferfontein_18d_clear_puresky), CC0, Greg Zaal and Jarod Guest |
| Skin, scales, warts, horn and eyes | `src/skin/` | made in code, no pictures |
| Animals: bodies, skeletons, walk, coats, fur, feathers, armour, faces and lashes, the burrowing Orren with banks of sand and airborne dust, and the flying Seyra with their plumage and flight | `src/animal/`, `src/skin/` | made in code, no pictures, no recordings |
| Landmarks: rock arch, balanced rock, standing stones, giant skeleton | `tools/world/places.py`, `public/world/places.*`, `public/world/land_places.bin` | made in code, no scans of them; their surface uses the ground scans listed below |
| Landing pod: shape, paint, words, dials, map, baked light | `src/pod/`, `public/pod/light.*` | made in code (`tools/pod/bake.mjs`), no pictures |
| Scanner, glove and sleeve | `src/tool/`, `public/pod/scanner.*`, `public/pod/glove.bin` | made in code (`tools/pod/glove.mjs`), no pictures, no body model |
| Heat view, see-through animals and their sound | `src/heat/` | made in code, no pictures, no recordings |
| Space suit of the other explorers, its paint and emblems | `src/people/`, `tools/people/shape.mjs`, `public/people/suit.bin` | made in code (`tools/people/bake.mjs`), no pictures, no body model. `suit.bin` holds only the shape, its paint marks and which bone carries each point |
| Rest pose and names of the skeleton under the suit | `src/people/bones.js` | [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html), CC0, Quaternius. Only lengths, directions and names, no animation |
| Walk and run of the other explorers without recordings | `src/people/walk/` | [marginsystems/threejs-game-rendering](https://github.com/marginsystems/threejs-game-rendering), our own, MIT (licence in the folder) |
| Recorded walk and run of the other explorers, only in the published game (`assets/people-*.js`) | not in this repository | our own, from [Game Dev Kits](https://gamedevkits.com). Not covered by the MIT licence of this project: all rights reserved |
| Crawler: shape of hull, wheels, axles, belts and struts, baked shade | `public/ride/crawler.*`, `public/ride/shade*.webp` | CR-07 of [Caldera Run](https://github.com/marginsystems/caldera-run), our own, MIT, packed by `tools/ride/pack.mjs` |
| Crawler cabin, gauges, climbing grips, lamps, springs, paint, driving, ruts and dust | `src/ride/`, `public/ride/cabin.bin` | our MIT code and explorer gloves. Blender Cycles transfer baked with `tools/ride/cabin.mjs` and `tools/ride/bounce.py` |
| Crawler: sounds | `public/ride/*.wav` | our own from Caldera Run (MIT), generated there with ElevenLabs; the hum of the motors and the sand are made in code |

## World

From [Poly Haven](https://polyhaven.com) ([CC0](https://polyhaven.com/license)):

| Asset | By | Used for |
| --- | --- | --- |
| [Qwantani Late Afternoon (Pure Sky)](https://polyhaven.com/a/qwantani_late_afternoon_puresky) | Greg Zaal, Jarod Guest | sky, sun, all light |
| [Quarry 01 (Pure Sky)](https://polyhaven.com/a/quarry_01_puresky) | Jarod Guest, Sergej Majboroda | the low afternoon sun after the first storm |
| [Syferfontein 6d Clear (Pure Sky)](https://polyhaven.com/a/syferfontein_6d_clear_puresky) | Greg Zaal, Jarod Guest | the last light after the second storm |
| [Gravelly Sand](https://polyhaven.com/a/gravelly_sand) | Dario Barresi | open ground |
| [Sandy Gravel 02](https://polyhaven.com/a/sandy_gravel_02) | Dario Barresi | gathered sand |
| [Cliff Side](https://polyhaven.com/a/cliff_side) | James Ray Cock, Jenelle van Heerden, Dario Barresi | bare rock |
| [Namaqualand Boulder 03](https://polyhaven.com/a/namaqualand_boulder_03), [04](https://polyhaven.com/a/namaqualand_boulder_04), [05](https://polyhaven.com/a/namaqualand_boulder_05), [06](https://polyhaven.com/a/namaqualand_boulder_06) | Dario Barresi, Greg Zaal, Jenelle van Heerden | boulders |
| [Namaqualand Boulders 01](https://polyhaven.com/a/namaqualand_boulders_01), [Rocks 01](https://polyhaven.com/a/namaqualand_rocks_01), [Stones 01](https://polyhaven.com/a/namaqualand_stones_01) | Dario Barresi, Greg Zaal, Jenelle van Heerden | stones |

Changes: rocks cut to four levels of detail and repacked, textures levelled and repacked, the sun taken out of the sky
photos and drawn as a disc again, the two later skies turned, balanced and exposed to belong to the same day.

Made in code: the land, its light, the colours of the layers, dust, footprints, the rock arch, the balanced rock, the standing stones and the bones of the wide land.
