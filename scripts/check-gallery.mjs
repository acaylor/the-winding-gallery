// Browser regressions for the gallery. Run with the same Playwright and
// Chromium installation used by capture-site-shots.mjs. No user photos.
import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createGalleryServer } from '../server.js';

const demo = fileURLToPath(new URL('../public/assets/monet', import.meta.url));
const server = createGalleryServer(demo);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/GL_INVALID_|Shader Error/.test(message.text())) errors.push(message.text());
  });

  // Simulate WebGL 2 without floating-point colour attachments.
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const getExtension = proto.getExtension;
    proto.getExtension = function (name) {
      if (/^EXT_color_buffer_(half_)?float$/i.test(name)) return null;
      return getExtension.call(this, name);
    };
  });

  // Keep the first preview pending until the tour has already arrived.
  let preview;
  await page.route('**/monet/81545.webp', route => { preview = route; });
  await page.goto(`http://127.0.0.1:${server.address().port}/?demo&auto&tour&s=5.9`);
  await page.waitForFunction(() => window.__winding?.().tour.phase === 'dwell');
  const state = await page.evaluate(() => window.__winding());
  assert.equal(state.fx, false);
  assert.equal(state.tour.targetIdx, 0);
  assert.ok(state.garden && state.landmarks && state.photos.loaded > 0);
  await preview.fulfill({ status: 403, body: 'Forbidden' });
  // The failed stop must end well before the normal six-second dwell.
  await page.waitForFunction(() => window.__winding().panelHidden, null,
    { polling: 50, timeout: 3000 });
  await page.waitForFunction(() => window.__winding().tour.targetIdx === 1);
  await page.keyboard.press('t');
  await page.waitForFunction(() => window.__winding().mode === 'walk');

  const focused = () => page.evaluate(() => document.activeElement.id);
  await page.focus('#map-btn');
  await page.keyboard.press('Enter');
  assert.equal(await focused(), 'close-map');
  await page.keyboard.press('Escape');
  assert.equal(await focused(), 'map-btn');
  await page.keyboard.press('Enter');
  await page.press('#way-list [data-wing]', 'Enter');
  await page.waitForFunction(() => window.__winding().s > 80 && !document.getElementById('hud').inert);
  assert.equal(await focused(), 'map-btn');
  assert.equal(await page.evaluate(() => document.querySelector('#scene').getContext('webgl2').getError()), 0);
  assert.deepEqual(errors, []);
  console.log('Passed reduced graphics fallback, late photo failure and keyboard map navigation.');
} finally {
  await browser?.close();
  server.close();
}
