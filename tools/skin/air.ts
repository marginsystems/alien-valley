import '../../src/main.ts';
import { createFlock } from '../../src/animal/flight.ts';

const { scene, camera, world, renderer, pod, heat, T } = window.parts;
game().empty();
pod.group.visible = false;
const flock = (window.flock = await createFlock({ scene, world, renderer, seed: 82 }));
window.flockPhoto = (seconds: number, near: boolean) => {
  flock.at(seconds);
  const a = flock.animals[0],
    forward = a.walker.head.dir;
  const right = new T.Vector3(forward.z, 0, -forward.x).normalize();
  const focus = a.focus.clone().addScaledVector(forward, near ? 0 : -4);
  camera.position
    .copy(focus)
    .addScaledVector(forward, near ? 3.9 : 17)
    .addScaledVector(right, near ? 2.2 : 9);
  camera.position.y += near ? 1.35 : seconds < 8 ? -4.5 : 6;
  camera.lookAt(focus);
  camera.fov = near ? 31 : 47;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  world.update(1 / 60, camera, a.focus, 14);
  if (heat) heat.render(1 / 60, { animals: flock.animals });
  else renderer.render(scene, camera);
};
if (new URLSearchParams(location.search).has('fly')) {
  let near = false;
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyF') near = !near;
    if (heat && e.code === 'KeyQ') heat.on = !heat.on;
  });
  const fly = (ms: number) => {
    flockPhoto(ms / 1000, near);
    requestAnimationFrame(fly);
  };
  requestAnimationFrame(fly);
}
