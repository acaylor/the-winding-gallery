// Generate the Pages and README images from the local exhibition. Requires
// Playwright and Chromium for capture only. No user photo folder is involved.
// node scripts/capture-site-shots.mjs [--out=_site/screenshots] [--port=4790] [--shot=name]
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createGalleryServer } from '../server.js';

const MONET = fileURLToPath(new URL('../public/assets/monet', import.meta.url));
const arg = (name, dflt) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : dflt;
};
const OUT = path.resolve(arg('out', '_site/screenshots'));
const PORT = Number(arg('port', 4790));
const ONLY_SHOT = arg('shot', '');
const SETTLE = Number(arg('settle', 2500));

// Only the gate and map need folders. The other views use the catalogue's
// display order, titles and dates. Gardens begins at the gate at 32 m.
const WINGS = {
  Coast: [14620, 20545],
  Gardens: [16568, 4783],
  Light: [81545, 16584],
};
const SHOTS = [
  { name: 'the-path', q: 'auto&s=10' },
  { name: 'hero-far', q: 'auto' },
  { name: 'vista', q: 'auto&s=24' },
  { name: 'lantern', q: 'auto&s=2&yaw=35' },
  { name: 'stacks-of-wheat', q: 'auto&s=4&yaw=-27' },
  { name: 'cliff-walk', q: 'auto&s=36&yaw=-28' },
  { name: 'behold', q: 'auto&s=24&behold&capture=inspect', inspect: true },
  { name: 'keepers-tour', q: 'auto&s=48&tour&capture=tour', inspect: true },
  { name: 'veil', q: '' },
  { name: 'waygate', q: 'auto&s=25', wings: true },
  { name: 'wayfarers-map', q: 'auto&s=60&yaw=35', wings: true, key: 'KeyM' },
];
const selected = SHOTS.filter(shot => !ONLY_SHOT || shot.name === ONLY_SHOT);
if (!selected.length) throw new Error(`Unknown screenshot: ${ONLY_SHOT}`);

async function capture(browser, shot) {
  const viewport = { width: 1920, height: 1080 };
  const deviceScaleFactor = 2;
  const page = await browser.newPage({ viewport, deviceScaleFactor, reducedMotion: 'reduce' });
  const start = Date.now();
  try {
    const query = shot.wings ? shot.q : ['demo', shot.q].filter(Boolean).join('&');
    await page.goto(`http://127.0.0.1:${PORT}/?${query}`, {
      waitUntil: 'domcontentloaded', timeout: 180000,
    });
    // Slow software GL can paint a frame before the full scan has decoded.
    // Refuse to publish placeholders or a low-resolution close-up.
    const ready = await page.waitForFunction(inspect => {
      const state = window.__winding?.();
      if (!state?.plates || !state.landmarks || !state.garden || state.sky !== 'panorama') return false;
      if (inspect && state.mode !== 'inspect') return false;
      const { loaded, requested, detail } = state.photos;
      return loaded === requested && detail >= 3000 && state.frame;
    }, !!shot.inspect, { timeout: 180000 });
    // Decode can finish between renders. Wait for a frame using those maps.
    await page.waitForFunction(frame => window.__winding().frame > frame,
      await ready.jsonValue(), { timeout: 180000 });
    const [width, height] = await page.locator('#scene').evaluate(canvas => [canvas.width, canvas.height]);
    if (width !== viewport.width * deviceScaleFactor || height !== viewport.height * deviceScaleFactor) {
      throw new Error(`Expected a 4K canvas for ${shot.name}, got ${width} × ${height}`);
    }
    await page.evaluate(() => document.fonts.ready);
    if (shot.key) {
      await page.keyboard.press(shot.key);
      await page.waitForFunction(() => window.__winding().mapOpen);
    }
    await page.waitForTimeout(SETTLE);
    if (shot.inspect) {
      const state = await page.evaluate(() => window.__winding());
      if (state.mode !== 'inspect' || state.panelHidden || state.photos.detail < 3000) {
        throw new Error(`Lost the full-detail close-up for ${shot.name}`);
      }
    }

    // Use an explicit device-scale clip. A bare CDP capture returns CSS pixels.
    const cdp = await page.context().newCDPSession(page);
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg', quality: 94, fromSurface: true,
      clip: { x: 0, y: 0, ...viewport, scale: deviceScaleFactor },
    });
    await cdp.detach();
    await writeFile(path.join(OUT, `${shot.name}.jpg`), data, 'base64');
    console.log(`  ✦ ${shot.name}.jpg  (${((Date.now() - start) / 1000).toFixed(1)}s)`);
  } finally {
    // SwiftShader can take a minute to release a page. Let the next one
    // start while it closes. The browser is closed after the last shot.
    void page.close().catch(() => {});
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const wingsDir = await mkdtemp(path.join(tmpdir(), 'winding-wings-'));
  const server = createGalleryServer(wingsDir);
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(PORT, '127.0.0.1', resolve);
    });
    if (selected.some(shot => shot.wings)) {
      const { photos } = await (await fetch(`http://127.0.0.1:${PORT}/api/photos?demo`)).json();
      for (const [wing, ids] of Object.entries(WINGS)) {
        await mkdir(path.join(wingsDir, wing));
        for (const id of ids) {
          const photo = photos.find(p => p.src.endsWith(`/${id}.webp`));
          await cp(path.join(MONET, `${id}.webp`), path.join(wingsDir, wing, `${photo.name}.webp`));
        }
      }
    }
    browser = await chromium.launch({
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    for (const shot of selected) await capture(browser, shot);
  } finally {
    await browser?.close();
    server.close();
    await rm(wingsDir, { recursive: true, force: true });
  }
}

await main();
