# Film (`src/film/`)

The film is a list of shots, each with its animals, what they do and one camera. `src/lab.ts` plays it, and the scripts
in `tools/film/` turn it into pictures and a video.

## reel.ts

- `STEP`: everything runs on a fixed clock of 1/60 s. So any piece of a shot can be drawn on its own machine, and the
  pieces fit.
- `open`: each animal starts further back and walks for `warm` seconds (4, giants 6), so that it is in stride when the
  shot begins. The way back is speed times `warm` times `back` (.92), because it starts from standing.
- `drive`: an act is `[from second, pace, turn]`. Without a `turn` the animal holds the line of its lane.
- `move`: the camera follows from where the animals are. Values given as a pair run from the first to the second over
  the shot, softly, or evenly with `even`.
- `far` and `up` count in head lengths with `on: 'head'`, otherwise in sizes of the animal. `lift` and `lead` always
  count in sizes of the animal.
- `look`, `vel`: follow a travelling animal without falling behind. The camera knows the speed and only corrects slowly.
  `hold` sets how fast.
- `stand`: the camera is on a tripod at a fixed place, `y` metres above the ground.
- `seen`: nothing may stand between camera and animal. The camera rises until it sees a point halfway between the ground
  under the hind feet and the point it looks at, by at most .8 of its distance.
- `sway`: a hand holds the camera. The factor counts per metre of distance, 0 turns it off.

## shots.ts

- Places are metres in the valley, headings are radians, camera `side` is radians from the animal's way.
- `tools/film/lanes.ts` finds the lanes: open floor, the sun on the face, the striped cliffs behind.
- `herd`: a place in the herd: metres `ahead` of the first one and metres further from the camera (`deep`). The factors
  belong to the heading 1.1. `deep` runs roughly along the camera's line of sight, not at right angles to the heading.
- `presses`: one key press, one animal. The same lane and lens, cut on every press.
