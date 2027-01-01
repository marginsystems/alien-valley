# The voice and the noises of the opening

| File                     | What it holds                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `index.ts`               | `createSound`, the only thing the sequence needs                                                  |
| `lines.ts`, `lengths.ts` | What the ship says; the lengths are written by `tools/opening/sound/mix.py`                       |
| `table.ts`               | Every noise: where it sounds, how loud, how far it carries; what a level 0..1 means for each loop |
| `stage.ts`, `nodes.ts`   | The audio graph: cabin, world, voice, loops                                                       |
| `files.ts`               | Loading, decoding, loop seams                                                                     |
| `tones.ts`               | Everything with a note in it, written sample by sample                                            |
| `place.ts`, `queue.ts`   | Direction and distance; the line queue. No audio in either                                        |

## Use

```ts
import { createSound, prepare, LINES } from './sound/index.ts'

prepare()                                  // while the title is up: loads and decodes, needs no click and no context
const sound = createSound(ctx, out)        // out: where the game mixes its own sounds
await sound.load()                         // { missing: [...] }, never throws

sound.cue('bang', { level, pan, at: [x, y, z], late, rate })   // -> { secs, turn(level), stop(secs) }
sound.set('engine', 0.6, { over: 0.5 })    // hum engine wind shake alarm fire drip music inside
await sound.say('wake', { late, fresh })   // true when said to the end, false when cut or dropped
sound.voice                                // { id, from, until, left, busy }, seconds on sound.now
sound.phase                                // 0..1 through one round of the alarm, -1 while it is silent
sound.still(0.02)                          // everything that goes on stops, the voice and the music do not
sound.quiet(1)                             // all of it fades out, open promises end with false; usable again afterwards
sound.update(dt, { x, y, z, heading })     // every frame
sound.dispose()
```

- `createSound(null, null)` has no audio and keeps the same times from `dt`. The sequence can run on it with subtitles
  alone when the sound was switched off before the start and there is no context.
- `CueName`, `LevelName` and `LineId` are exported: a name that does not exist does not compile.
- `inside`: 1 sits in the cabin, 0 stands under the sky. It mixes the two sounds of the voice (loudspeaker in the cabin,
  radio at the ear), closes off the world and puts the cabin's own noises behind a wall once one is outside. Between
  the hatch opening and the first step 0.5 is right.
- `at` stands in the world. Side, dullness and loudness follow the listener every frame, and the noise starts later by
  its distance (340 m/s), so do not add that delay yourself. Without `at`, `pan` is -1 left to 1 right. `hiss` and `ramp`
  come from the door by themselves.
- `set('fire', v, { at })` moves the fire. Without `at` it burns in the torn engine (`FIRE_AT`, where the wreck's smoke
  starts).
- `music` is a pad of 40 s that swells and ends by itself. It starts when the level leaves 0, follows the level, and 0 lets
  it go within 4 s. Only 0 and up again starts it anew.
- `ring` also makes everything else dull for 4.6 s and the voice for 3.4 s. Called while `impact` still sounds, it waits for
  its end: the picture can go black at once and the crash goes on in the dark.
- `say` with `fresh: 1` is for hints such as "a little to your left": dropped if it cannot start within a second.
- The first tone of the alarm is at phase 0, the second at 0.5; each sounds for 0.22 s.
- Made to the clock of `story.ts`: the ramp lands 2.4 s after its start. The pressure of `hiss` is mostly gone after 1 s.
  `touch` is the belly finding the ground and belongs 0.6 s before `impact`. The impact hits at 0, 0.95 and 1.7 s and is
  cut off at 2.5 s, 0.4 s before the eyes open. `release` has its knocks at 0 and 0.3 s, so that it can
  sound twice, 1.1 s apart (`rate: 0.93` makes the second one heavier). `bang` rings for 4.6 s.

## What one has to know

- The game's mixer in `src/sound.ts` is not transparent. Its two compressors bring their own make-up gain: what goes in
  quietly comes out about 5 dB louder, and the sum is held below 0.72. Judge levels only behind it (`tools/opening/sound`
  does). Loudness behind it: voice -17 LUFS, flight -16 to -20, under the voice 8 dB less, impact -13, pad -30, the
  valley's wind -37, a footstep -31.
- Buses are forced to two channels (`stereo` in `nodes.ts`). Otherwise a bus turns mono when its last stereo source
  ends, the filters behind it start anew, and that clicks.
- A `ConvolverNode` refuses a buffer whose rate is not the context's own. The cabin echo is therefore made on the spot.
- Chrome reads one sample past the end of a loop when it interpolates. Loops keep their tail behind `loopEnd`; without it
  there is a click per round.
- mp3 coders add silence at both ends, and browsers cut it off differently. Loops lose 60 ms at each end before the seam
  is made; single noises do not care.
- Speech and the pad are decoded at 24 kHz to save memory. All buffers together take about 33 MB until `dispose`.
- When the player stands still although the game runs (a phone call on the iPhone), the queue goes on with `dt`. After half a
  second the running line is cut and nothing new is started, otherwise all of it would sound at once when the player
  goes on. The half second is there because a new context needs a moment to start: the first chime falls into it.
- Loops and the pad start as soon as their file is there. A single noise or a line whose file is still loading is lost.
- The voice is ElevenLabs "River", model v4, stability 0.8, style 0. Of the four voices tried it moves the least in
  pitch (7 to 11 semitones, the others 9 to 17). The model whispers "Walk softly" and "Slowly" by itself.

## Where it comes from

Speech and raw noises were generated with ElevenLabs on a paid plan. Deep blows, tones, echo and the pad are made in
code. The files in `public/opening/sound/` are part of this game only: the terms of the service do not allow passing the
noises on as single sounds or in a collection, so they are not covered by the MIT licence of this project.
