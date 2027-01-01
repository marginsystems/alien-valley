import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';

export interface OpenOptions {
  width?: number;
  height?: number;
  root?: string;
  phone?: boolean;
}
export interface Opened {
  page: Page;
  browser: Browser;
  errors: string[];
  close(): Promise<void>;
}

const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
};
export async function open(
  query = '?film',
  { width = 960, height = 540, root = 'dist', phone = false }: OpenOptions = {},
): Promise<Opened> {
  const server = createServer(async (q, s) => {
    try {
      const p = normalize(decodeURIComponent(new URL(q.url!, 'http://x').pathname)).replaceAll('\\', '/');
      const f = join(root, p === '/' ? 'index.html' : p);
      s.setHeader('content-type', types[extname(f)] ?? 'application/octet-stream');
      s.end(await readFile(f));
    } catch {
      s.statusCode = 404;
      s.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, r));
  let browser: Browser | undefined;
  try {
    const box = process.env.MERGESTORM_BOX === '1',
      nvidia = process.platform === 'win32';
    browser = await chromium.launch({
      headless: !nvidia,
      channel: nvidia ? 'chrome' : undefined,
      args: [
        '--mute-audio',
        ...(process.env.FREE ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
        '--disable-dev-shm-usage',
        ...(box && !nvidia ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
      ],
    });
    const page = await browser.newPage({
      viewport: { width, height },
      ...(phone ? { hasTouch: true, isMobile: true } : {}),
    });
    const errors: string[] = [],
      said = new Map<string, number>();
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') {
        const text = m.text(),
          times = (said.get(text) ?? 0) + 1;
        said.set(text, times);
        errors.push(text);
        if (times < 3) console.log('page:', text.slice(0, 600));
      }
    });
    page.on('pageerror', (e) => {
      errors.push(String(e));
      console.log('page error:', String(e).slice(0, 600));
    });
    await page.goto(
      `http://localhost:${(server.address() as AddressInfo).port}/${query.startsWith('?film') ? 'lab.html' : ''}${query}`,
    );
    await page
      .waitForFunction('window.ready', null, { timeout: +(process.env.PATIENCE ?? 240000) })
      .catch(async (e: unknown) => {
        console.log('not ready, came as far as:', await page.evaluate(() => window.marks?.join(', ')));
        throw e;
      });
    return {
      page,
      browser,
      errors,
      async close() {
        await browser!.close();
        server.close();
      },
    };
  } catch (e) {
    await browser?.close();
    server.close();
    throw e;
  }
}
export async function snap(page: Page, path: string, quality = 88): Promise<void> {
  const { writeFile } = await import('node:fs/promises');
  const b = await page.evaluate(
    (q) => (window.film ?? window.parts).renderer.domElement.toDataURL('image/jpeg', q / 100),
    quality,
  );
  await writeFile(path, Buffer.from(b.split(',')[1], 'base64'));
}
