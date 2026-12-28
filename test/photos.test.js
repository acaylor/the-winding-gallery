import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { photoCache } from '../public/photos.js';

function mockGallery(t, width, height) {
  t.mock.method(globalThis, 'fetch', async () => new Response('image'));
  globalThis.createImageBitmap = t.mock.fn(async (_, options) => ({
    width: options.resizeWidth ?? width,
    height: options.resizeHeight ?? height,
    close: t.mock.fn(),
  }));
  t.after(() => { delete globalThis.createImageBitmap; });
  return photoCache({ maxTextureSize: 8192, getMaxAnisotropy: () => 16 });
}

test('repeated plates share a preview and only the selected one keeps 4K detail', async t => {
  const hang = mockGallery(t, 3000, 6000);
  let first, second;
  const a = hang('same', texture => { first = texture; });
  const b = hang('same', texture => { second = texture; });
  await Promise.all([a.ready, b.ready]);
  assert.equal(first, second);
  assert.equal(first.image.height, 1536);
  assert.deepEqual(first.userData, { width: 3000, height: 6000 });
  a.focus(true);
  a.focus(true);
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(first.image.width, 2048);
  assert.equal(first.image.height, 4096);
  assert.equal(second.image.height, 1536);
  const detail = first.image;
  a.focus(false);
  assert.equal(first, second);
  assert.equal(detail.close.mock.callCount(), 1);
  a.dispose();
  assert.equal(second.image.close.mock.callCount(), 0);
  b.dispose();
  await setImmediate();
  assert.equal(second.image.close.mock.callCount(), 1);
});

test('small originals are never enlarged or requested twice', async t => {
  const hang = mockGallery(t, 1200, 800);
  const display = t.mock.fn();
  const plate = hang('small', display);
  plate.focus(true);
  await plate.ready;
  assert.equal(display.mock.calls[0].arguments[0].image.width, 1200);
  assert.equal(fetch.mock.callCount(), 1);
  plate.dispose();
});

test('leaving a segment during decode closes the bitmap and skips display', async t => {
  const hang = mockGallery(t, 3000, 2000);
  const started = Promise.withResolvers();
  const pending = Promise.withResolvers();
  const close = t.mock.fn();
  createImageBitmap.mock.mockImplementationOnce(() => {
    started.resolve();
    return pending.promise;
  });
  const display = t.mock.fn();
  const plate = hang('late', display);
  await started.promise;
  plate.dispose();
  pending.resolve({ width: 3000, height: 2000, close });
  await plate.ready;
  assert.equal(close.mock.callCount(), 1);
  assert.equal(display.mock.callCount(), 0);
});
