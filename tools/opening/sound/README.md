# Making and checking the sounds of the opening

`<work>` is a folder outside the repository for raw takes. The key is read from the environment only.

```sh
ELEVENLABS_API_KEY=... node tools/opening/sound/voice.ts <work> [try | line ...]   # three takes of each line; try: four voices, two lines
ELEVENLABS_API_KEY=... node tools/opening/sound/make.ts <work> [name ...]          # raw noises, several takes each
uv run --with numpy --with scipy python tools/opening/sound/mix.py <work> [name ...]   # cuts, layers, levels, writes public/opening/sound
node tools/opening/sound/check.ts shots/sound [name ...]                           # needs Playwright's headless Chromium
```

- Existing takes are kept: a second run costs nothing. Takes are not reproducible, the chosen ones are named in `mix.py`.
- `mix.py` picks the calmest of the three takes of a line: smallest range of pitch, closest to 200 Hz. Speech gets one fixed
  gain to -18 LUFS, no compressor.
- `check.ts` plays the real module in an `OfflineAudioContext`, frame by frame, through the game's own mixer. It writes each
  sound alone (`solo/`), the whole sequence (`all`), the same before the mixer (`raw`), only the voice, only the rest
  (with the same ducking: the voice files are left out, the queue runs), and a preview of 40 s. It fails when a file is
  missing or silent, when a line without its file never ends, or when `quiet`, `dispose` or the crash leave something behind.
- `timeline.ts` takes the flight from `src/opening/story.ts`: cues, lines and levels are the real ones. The walk after it is
  a made-up visitor, because there the player decides.
- `game-wind`, `game-steps` and `game-door` in `solo/` are sounds the game already had, to compare levels with.
