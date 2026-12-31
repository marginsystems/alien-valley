# Landing pod and scanner

`createPod` and `createTool` keep to [GAME.md](../../GAME.md). Beyond that:

- `pod.slam()` shuts the door at once, for a moment nobody sees. `pod.door(on)` takes 2.4 s and may turn back at any time.
- `pod.lamps` is `[{position, colour}]`: the lamp on the mast and the one over the door, `colour` is live.
- `pod.lit(p)` is how much of the open sky a place gets, `pod.glow(...)` what window and lamp give there. The scanner asks both.
- `pod.step(p, force)` plays a footstep on the ramp or the floor and answers `true` where the ground is metal.
- `tool.show({storm})` in seconds puts the time to the storm on the display. Where the scanner is held is given in the picture
  (`HELD` in `src/tool/motion.js`), so it is in the same place on every screen and fits on narrow ones.

**Shape.** Everything is built from numbers when the page loads (`shape.js` is the toolkit, `model.js` the pod,
`../tool/shape.js` the scanner): plates with bevels, bolts where forces are. `plan.js` holds the measures that shape, door,
walls and tests share. Change them there.

**Light.** `public/pod/light.webp` holds, for every point of the surface, which share of its light comes from the sky, the
ground and the lamp over the door, or indoors through the window, through the doorway, from the ceiling lamp and from the
floor. The colours are the valley's own (`world.light`), so the pod follows sun and storm. After a change of the shape bake
again, a test tells when it is due:

```sh
mergestorm run --size full --wait 1800 --fetch 'public/pod/**' -- "sh tools/pod/bake.sh 110"        # the pod, 9 minutes
mergestorm run --size full --wait 1800 --fetch 'public/pod/**' -- "sh tools/pod/bake.sh 200 tool"   # scanner and glove
```

**In a storm** two bulbs, a tag and two straps swing as pendulums, dust falls from the joints (`loose.js`), and the lamps shine
through the dust (`beacon.js`). That is drawn after `scene.onAfterRender`, on top of what the storm has laid over the picture.

**Looking at it.** `npx vite`, then `/tools/pod/index.html` (W A S D, drag, E door, R raise, T storm). Stills of the places
in `tools/pod/views.js`: `mergestorm run --fetch 'shots/**' -- "sh tools/pod/setup.sh && node tools/pod/shots.mjs door stand gale"`.
Frame times on a real card: `mergestorm run --size nvidia -- "node tools/pod/shots.mjs time=1 w=1920 h=1080 raised turn"`.
In the real game: `tools/pod/game.mjs` lets the bot play and draws scan, way home, storm and after at 1720x967, 390x844 and 844x390.
