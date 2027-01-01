import { mkdir, writeFile } from 'node:fs/promises';
import { open, snap } from '../../film/browser.ts';

const [out, mode = 'pictures'] = process.argv.slice(2);
const measure = mode === 'time';
await mkdir(out, { recursive: true });
const proof = mode === 'proof';
const { page, errors, close } = await open('?play&opening&mute&quality=1&valley=7', {
  width: proof ? 960 : 1920,
  height: proof ? 540 : 1080,
});

try {
  const device = await page.evaluate(() => {
    window.game().ready = true;
    const gl = window.parts.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      gpu: info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '',
      size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      samples: Number(gl.getParameter(gl.SAMPLES)),
    };
  });
  console.log(device);
  if (measure && !device.gpu.includes('NVIDIA')) throw new Error('A dedicated graphics card is required');
  const advance = async (time: number): Promise<void> => {
    console.log(
      await page.evaluate(
        ({ time, proof }) => {
          const { opening } = window.parts;
          const game = window.game();
          const want = { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] };
          if (time && opening.phase === 'title') opening.start();
          for (let i = Math.round(opening.time * 60); i < time * 60; i++) {
            game.advance(1 / 60, opening.update(1 / 60, want));
            if (i % 6 === 5 && (!proof || i >= time * 60 - 18 || i % 60 === 59 || (i >= 870 && i < 930)))
              game.draw(0.1);
          }
          if (!time) window.step(1 / 60, want);
          return [opening.phase, opening.time.toFixed(3)];
        },
        { time, proof },
      ),
    );
  };
  if (measure) {
    await advance(8);
    const report = await page.evaluate(async () => {
      const { renderer, opening } = window.parts;
      const game = window.game();
      const { info } = renderer;
      const samples: number[] = [];
      info.autoReset = false;
      let last = 0;
      for (let i = 0; i <= 660; i++) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        if (i > 180) samples.push(now - last);
        last = now;
        info.reset();
        game.draw(0);
      }
      samples.sort((a, b) => a - b);
      const gl = renderer.getContext();
      const pixel = new Uint8Array(4);
      const drain = (): void => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const batches: number[] = [];
      drain();
      for (let i = 0; i < 11; i++) {
        const start = performance.now();
        for (let j = 0; j < 30; j++) {
          info.reset();
          game.draw(0);
        }
        drain();
        batches.push((performance.now() - start) / 30);
      }
      batches.sort((a, b) => a - b);
      return {
        ms50: samples[240],
        ms95: samples[456],
        drainedMs: batches[5],
        batches,
        ...info.render,
        at: opening.time,
        samples,
      };
    });
    const { samples, ...short } = report;
    console.log(short, samples.length, 'frames');
    await snap(page, out + '/seat.jpg', 95);
    await writeFile(out + '/time.json', JSON.stringify({ device, report, errors }));
  } else if (mode === 'motion') {
    await advance(14);
    for (let frame = 0; frame <= 108; frame++) {
      await page.evaluate((frame) => {
        const { opening } = window.parts;
        const angle = Math.min(1, frame / 84);
        Object.assign(opening.head.look, { yaw: -0.47 - angle * 0.33, pitch: 0.75 - angle * 0.22 });
        window.step(1 / 60, { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] });
      }, frame);
      if (frame % 6 === 0) await snap(page, out + '/' + String(frame).padStart(3, '0') + '.jpg', 95);
    }
  } else {
    const views: [string, number, number][] = [
      ['left', 1.27, -0.18],
      ['right', -1.27, -0.18],
      ['up', 0, 1.09],
      ['down', 0, -1.01],
      ['back', 2.46, -0.11],
      ['berth', -2.46, -0.11],
    ];
    for (const time of [0, 8, 20, 29, 36, 39, 44]) {
      await advance(time);
      await snap(page, out + '/' + time + '-seat.jpg', 95);
      if (![8, 20, 36].includes(time)) continue;
      const old = await page.evaluate(() => ({ ...window.parts.opening.head.look }));
      for (const [name, yaw, pitch] of [...views, ['restore', old.yaw, old.pitch]] as typeof views) {
        await page.evaluate(
          ([yaw, pitch]) => {
            Object.assign(window.parts.opening.head.look, { yaw, pitch });
            window.game().draw(0);
          },
          [yaw, pitch],
        );
        if (name !== 'restore') await snap(page, out + '/' + time + '-' + name + '.jpg', 95);
      }
    }
  }
  if (errors.length) {
    await writeFile(out + '/diagnostics.json', JSON.stringify(errors));
    const unexpected = errors.filter((line) => {
      const shader = line.startsWith('THREE.WebGLProgram: Program Info Log:') && !/error/i.test(line);
      const baseline = /^THREE\.WebGLTextures: Trying to use (17|18|19) texture units while this GPU supports only 16$/;
      return !baseline.test(line) && !(shader && /warning X(3595|4122):/.test(line));
    });
    console.log('Saved diagnostics', errors.length, 'unexpected', unexpected.length);
    if (unexpected.length) throw new Error(unexpected.slice(0, 4).join('\n'));
  }
} finally {
  await close();
}
