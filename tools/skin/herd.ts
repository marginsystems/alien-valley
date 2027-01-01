import { open } from '../film/browser.ts';
const [kinds = 'grazer,runner,hexer', width = 1920, height = 1080] = process.argv.slice(2),
  { page, errors, close } = await open('?play&quality=1', { width: +width, height: +height });
console.log(
  await page.evaluate(() => {
    const g = parts.renderer.getContext(),
      e = g.getExtension('WEBGL_debug_renderer_info');
    return e ? (g.getParameter(e.UNMASKED_RENDERER_WEBGL) as string) : '';
  }),
);
for (const f of kinds.split(','))
  console.log(
    f,
    await page.evaluate(async (f) => {
      const g = game(),
        { T, camera, renderer, scene, world } = parts,
        gl = renderer.getContext(),
        k = g.valley.species.find((s) => s.form === f)!,
        px = new Uint8Array(4);
      g.ready = true;
      g.begin();
      await g.body(k);
      g.empty();
      const eye = new T.Vector3(14, 0, 30);
      eye.y = world.ground.height(14, 30) + 1.68;
      const herd = Array.from({ length: 10 }, (_, i) => {
        const d = 3.5 + (i >> 1) * 2.6,
          s = (i % 2 ? 1 : -1) * (0.9 + d * 0.16) * (k.plan.height > 1.4 ? 1.4 : 1);
        return g.born(k, { x: 14 + s, z: 30 - d, heading: 1.2 + i * 0.7 })!;
      });
      for (const a of herd)
        for (let i = 0; i < 40; i++) {
          a.walker.want.speed = a.plan.walk;
          a.update(1 / 60, world);
        }
      camera.position.copy(eye);
      camera.fov = 64;
      camera.updateProjectionMatrix();
      camera.lookAt(14, eye.y - 0.5, 20);
      camera.updateMatrixWorld();
      const line = (2 * Math.tan((32 * Math.PI) / 180)) / renderer.domElement.height;
      for (const a of herd) {
        a.detail(eye, line, 1);
        for (const e of a.eyes) e.visible = true;
      }
      world.update(1 / 60, camera, herd[4].focus, 14);
      const time = (n: number) => {
        const t: number[] = [];
        for (let i = 0; i < n; i++) {
          const t0 = performance.now();
          renderer.render(scene, camera);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          t.push(performance.now() - t0);
        }
        t.sort((a, b) => a - b);
        return t[n >> 1];
      };
      const show = (on: boolean) => {
        for (const a of herd) a.group.visible = on;
      };
      time(20);
      const rounds: [number, number, number][] = [];
      for (let r = 0; r < 31; r++) {
        show(true);
        time(2);
        const a = time(9);
        const n = renderer.info.render.triangles;
        show(false);
        time(2);
        rounds.push([a, time(9), n]);
      }
      show(true);
      rounds.sort((a, b) => a[0] - a[1] - b[0] + b[1]);
      for (const a of herd) a.dispose();
      const m = rounds[15];
      return `with ${m[0].toFixed(2)} ms, without ${m[1].toFixed(2)} ms, ten animals ${(m[0] - m[1]).toFixed(2)} ms, ${(m[2] / 1e6).toFixed(2)} M triangles`;
    }, f),
  );
console.log('errors', errors.length, errors[0] ?? '');
await close();
process.exit(0);
