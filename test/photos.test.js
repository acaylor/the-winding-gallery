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

test('a dropped connection or server error retries until every plate has its photo', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const warn = t.mock.method(console, 'warn', () => {});
  const hang = mockGallery(t, 3000, 2000);
  fetch.mock.mockImplementationOnce(async () => { throw new TypeError('Failed to fetch'); }, 0);
  fetch.mock.mockImplementationOnce(async () => new Response('', { status: 503 }), 1);
  const first = t.mock.fn(), second = t.mock.fn();
  const a = hang('flaky', first);
  const b = hang('flaky', second);
  a.focus(true);
  await setImmediate();
  t.mock.timers.tick(999);
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 1);
  t.mock.timers.tick(1);
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 2);
  t.mock.timers.tick(2000);
  await Promise.all([a.ready, b.ready]);
  await setImmediate();
  assert.equal(second.mock.callCount(), 1);
  assert.equal(first.mock.calls.at(-1).arguments[0].image.width, 3000);
  assert.equal(warn.mock.callCount(), 1);
  a.dispose();
  b.dispose();
});

test('an inspected plate retries its detail and keeps the preview meanwhile', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  const hang = mockGallery(t, 3000, 2000);
  fetch.mock.mockImplementationOnce(async () => new Response('', { status: 500 }), 1);
  const display = t.mock.fn();
  const plate = hang('detail', display);
  await plate.ready;
  plate.focus(true);
  await setImmediate();
  assert.equal(display.mock.callCount(), 1);
  t.mock.timers.tick(1000);
  await setImmediate();
  assert.equal(display.mock.calls.at(-1).arguments[0].image.width, 3000);
  plate.dispose();
});

test('retries stop when the plates are gone', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  const hang = mockGallery(t, 3000, 2000);
  fetch.mock.mockImplementation(async () => new Response('', { status: 500 }));
  const plate = hang('gone', () => assert.fail('a removed plate must not update'));
  await setImmediate();
  plate.dispose();
  await plate.ready;
  t.mock.timers.tick(60000);
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 1);
});

test('missing and undecodable photos are not requested again', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  const hang = mockGallery(t, 3000, 2000);
  fetch.mock.mockImplementationOnce(async () => new Response('', { status: 404 }));
  await hang('missing', () => {}).ready;
  createImageBitmap.mock.mockImplementationOnce(async () => {
    throw new DOMException('The source image could not be decoded.', 'InvalidStateError');
  });
  await hang('corrupt', () => {}).ready;
  t.mock.timers.tick(60000);
  await setImmediate();
  assert.equal(fetch.mock.callCount(), 2);
});
