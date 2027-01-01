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
- `createStorm.ahead({ renderer, quality })`, called first of all, saves waiting for a shader later. It may be left out.
- **Light.** `world.light`, `world.sun.light`, `scene.environment` and `scene.environmentIntensity` follow the storm at the eye, ground and stones
  have the light of the place they are at. After the storm every number is exactly what it was,
  or what `world.day(step)` made of it meanwhile: the light in the dust goes over to another hour in about 4 s. In the thick of it every hour is as
  bright as the first: light that bounces about in the cloud does not ask how low the sun stands. The new hour shows as it clears.
- **Order.** `storm.update` before `world.update`, with a `dt` that may be 0. Nothing else moves the storm: same steps, same storm.
- `storm.at(x, z)` is smooth and cheap (a few multiplications), ask it for every animal in every frame.
- Prints fill during the first ten seconds in the thick of it and are then wiped. Dust from feet blows away with the wind.
- Then fresh sand gathers against the stones and in tongues along the wind, in another pattern after every storm. It stays when the
  storm ends by itself; the next one takes it away and leaves its own. `clear()` puts everything back as it was, sand included.
- **The pod.** `storm.room = { x, z, heading, width: 3.5, depth: 3.5 }` tells where its walls stand. No grain flies in
  it then, its door open or closed, and they stream by right behind the glass. Dust comes in as far as `storm.shelter` lets it. Without `room` the storm begins 3.4 m from the eye.
- **Gusts and lulls.** In the thick of it one sees 5 m in a gust and 24 m in a lull, a lull comes about every seven seconds.
  `storm.lull` says how open it is, 0 to 1. `storm.ease(seconds)` asks for one: open after 1.5 s, held that long, and a
  little clearer than those that come by themselves.
- **Lightning.** `storm.flash(strength = 1, x, z, y)` lights the dust around a place from inside, up in .08 s, gone in .75 s.
  Within 60 m of the eye it is small and strong, so an animal between it and the window stands dark against it: put it 15 to
  25 m behind the animal and call `storm.ease(5)` two seconds before. The thunder is late by its distance. A storm brings its
  own as well, from its seed: `start({ seed, lightning })`, `lightning` 1 by default, 0 for none.
- `storm.sound(ctx, out)` may be called again for another context. For a film: an `OfflineAudioContext` that is
  suspended for every frame (`ctx.suspend(t).then(() => { storm.update(dt, eye); ctx.resume(); })`).

| File                  |                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------- |
| `front.ts`            | the storm as numbers: wall, thickness, light, wind. No page, tested in Node                     |
| `air.ts`              | the dust in the picture: billows, march, laying it over the scene, sand running over the ground |
| `grains.ts`           | sand flying past the eye                                                                        |
| `sound.ts`            | rumble, wind, sand                                                                              |
| `../world/weather.ts` | what a storm may change in the valley                                                           |

Look at it: `npx vite`, then `/tools/storm/view.html` (Space starts a storm from where you look, H is the shelter, M the sound).
Stills: `sh tools/storm/shots.sh [names]`, everything before a merge: `sh tools/storm/check.sh seams`.
