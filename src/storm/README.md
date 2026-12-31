# The dust storm

`createStorm` keeps to the "Storm" part of [GAME.md](../../GAME.md).

```js
const storm = await createStorm({ renderer, scene, camera, world, quality });
storm.start({ from: 2.1 });                          // a heading, as everywhere: atan2(x, z)
// every frame
storm.shelter = pod.inside(eye) * (1 - pod.open);
storm.update(dt, eye); world.update(dt, camera, focus, radius); renderer.render(scene, camera);
```

- **Draw as always.** While there is a storm the scene goes into a texture with its depth, the dust is marched through at half
  size and laid over it. This hangs on `scene.onBeforeRender` and `scene.onAfterRender` and starts with every
  `renderer.render(scene, camera)` to the screen. So ground, animals, pod and hand all stand in the dust without knowing about
  it. If you set those two yourself, set them before `createStorm`. In calm air nothing of it runs.
- **Light.** `world.light`, `world.sun.light`, `scene.environment` and `scene.environmentIntensity` follow the storm at the eye, ground and stones
  have the light of the place they are at. After the storm every number is exactly what it was.
- **Order.** `storm.update` before `world.update`, with a `dt` that may be 0. Nothing else moves the storm: same steps, same storm.
- `storm.at(x, z)` is smooth and cheap (a few multiplications), ask it for every animal in every frame.
- Prints fill during the first ten seconds in the thick of it and are then wiped. Dust from feet blows away with the wind.
- `storm.sound(ctx, out)` may be called again for another context. For a film: an `OfflineAudioContext` that is
  suspended for every frame (`ctx.suspend(t).then(() => { storm.update(dt, eye); ctx.resume(); })`).

| File | |
| --- | --- |
| `front.js` | the storm as numbers: wall, thickness, light, wind. No page, tested in Node |
| `air.js` | the dust in the picture: billows, march, laying it over the scene, sand running over the ground |
| `grains.js` | sand flying past the eye |
| `sound.js` | rumble, wind, sand |
| `../world/weather.js` | what a storm may change in the valley |

Look at it: `npx vite`, then `/tools/storm/view.html` (Space starts a storm from where you look, H is the shelter, M the sound).
Stills: `sh tools/storm/shots.sh [names]`, everything before a merge: `sh tools/storm/check.sh seams`.
