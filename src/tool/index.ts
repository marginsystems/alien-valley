import * as T from 'three';
import { createScreen } from './screen.ts';
import { createMotion } from './motion.ts';
import { createToolSound, type ToolSound } from './sound.ts';
import { buildHand } from './build.ts';
import { pods } from '../pod/index.ts';
import type { Scanner, ToolMode, ToolOptions } from './types.ts';

export async function createTool({
  renderer,
  scene,
  camera,
  world,
  quality: _quality = 1,
}: ToolOptions): Promise<Scanner> {
  const screen = createScreen({ anisotropy: Math.min(16, renderer?.capabilities.getMaxAnisotropy() ?? 1) }),
    motion = createMotion(),
    hand = await buildHand({ renderer, world, sheet: screen.texture }),
    { group } = hand,
    U = hand.uniforms;
  const hold = new T.Object3D(),
    local = new T.Matrix4(),
    eye = new T.Vector3(),
    win = new T.Color(),
    toWin = new T.Vector3(),
    room = new T.Color();
  group.name = 'scanner';
  group.matrixAutoUpdate = false;
  group.traverse((o) => {
    o.frustumCulled = false;
    o.renderOrder = -10;
  });
  const own = group.updateMatrixWorld;
  group.updateMatrixWorld = function (force) {
    if (camera.parent === null) camera.updateMatrixWorld();
    group.matrix.multiplyMatrices(camera.matrixWorld, local);
    group.matrixWorldNeedsUpdate = true;
    own.call(group, force);
  };
  scene.add(group);
  let sound: ToolSound | null = null,
    now = 0,
    lamp = 0.3,
    away = false,
    low = 0,
    vLow = 0;
  const tool: Scanner = {
    group,
    glove: hand.glove,
    triangles: hand.triangles,
    update(dt, state = {}) {
      now += dt;
      if (camera.isPerspectiveCamera)
        motion.fit(Math.tan((camera.fov * Math.PI) / 360) / camera.zoom, camera.aspect, state.room);
      motion.update(dt, state);
      screen.update(dt, U.uLit.value < 0.1 ? 2 : U.uLit.value < 0.7 ? 1 : 0);
      const a = motion.at;
      const steps = Math.max(1, Math.ceil(dt * 90)),
        h = dt / steps;
      for (let i = 0; i < steps; i++) {
        vLow += (120 * ((away ? 1 : 0) - low) - 20 * vLow) * h;
        low += vLow * h;
      }
      group.visible = low < 0.97;
      hold.position.set(a.x, a.y - 0.34 * low, a.z);
      hold.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
      hold.updateMatrix();
      local.copy(hold.matrix);
      group.updateMatrixWorld(true);
      eye.setFromMatrixPosition(group.matrixWorld);
      U.uLit.value = 1;
      U.uWin.value.setRGB(0, 0, 0);
      U.uRoom.value.setRGB(0, 0, 0);
      U.uBulbIn.value.setRGB(0, 0, 0);
      for (const pod of pods) {
        if (!pod.glow(eye, win, toWin, room, U.uBulbIn.value, U.uBulbAt.value)) continue;
        U.uLit.value = pod.lit(eye);
        U.uWin.value.copy(win);
        U.uWinAt.value.copy(toWin);
        U.uRoom.value.copy(room);
      }
      const beat =
        (
          { warn: Math.sin(now * 12.6) > 0 ? 3.2 : 0.15, scan: 0.6 + 0.5 * Math.sin(now * 9), done: 1.6 } as Partial<
            Record<ToolMode, number>
          >
        )[screen.mode] ?? 0.12;
      lamp += (beat - lamp) * (1 - Math.exp(-dt * 22));
      U.uLampK.value = lamp;
      U.uDust.value += ((state.storm ?? 0) - U.uDust.value) * (1 - Math.exp(-dt * 0.15));
      hand.shade(world.light.sunDirection.value);
    },
    stow(v, immediate = false) {
      away = v;
      if (v && immediate) {
        low = 1;
        vLow = 0;
        group.visible = false;
      }
    },
    show(d) {
      screen.show(d);
    },
    sound(ctx, out) {
      sound?.dispose();
      sound = createToolSound(ctx, out);
    },
    click() {
      sound?.click();
    },
    tick(share) {
      sound?.tick(share);
    },
    done() {
      sound?.done();
    },
    warn() {
      sound?.warn();
    },
    dispose() {
      scene.remove(group);
      hand.dispose();
      screen.dispose();
      sound?.dispose();
      sound = null;
    },
  };
  tool.update(0, {});
  return tool;
}
