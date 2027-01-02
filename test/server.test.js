import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanPhotos, safeJoin, createGalleryServer } from '../server.js';

// ── unit: safeJoin ──────────────────────────────────────────────────
test('safeJoin resolves inside the root', () => {
  assert.equal(safeJoin('/gallery', 'a/b.jpg'), path.resolve('/gallery/a/b.jpg'));
  assert.equal(safeJoin('/gallery', ''), '/gallery');
});

test('safeJoin blocks traversal, encoded traversal and bad escapes', () => {
  assert.equal(safeJoin('/gallery', '../secret'), null);
  assert.equal(safeJoin('/gallery', 'a/../../secret'), null);
  assert.equal(safeJoin('/gallery', '%2e%2e/secret'), null);
  assert.equal(safeJoin('/gallery', '%zz'), null, 'malformed escape must not throw');
  assert.equal(safeJoin('/gallery', 'photo%00.jpg'), null);
});

// ── unit: scanPhotos ────────────────────────────────────────────────
test('scanPhotos finds images recursively, sorted, skipping noise', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'winding-scan-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'b-dusk.jpg'), 'x');
  fs.symlinkSync(path.join(dir, 'b-dusk.jpg'), path.join(dir, 'linked.jpg'));
  fs.writeFileSync(path.join(dir, 'a-dawn.png'), 'x');
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
  fs.writeFileSync(path.join(dir, '.hidden.jpg'), 'x');
  fs.mkdirSync(path.join(dir, 'trip one'));
  fs.writeFileSync(path.join(dir, 'trip one', 'firth & fell.webp'), 'x');
  fs.mkdirSync(path.join(dir, 'node_modules'));
  fs.writeFileSync(path.join(dir, 'node_modules', 'sneaky.jpg'), 'x');

  const photos = await scanPhotos(dir);
  assert.deepEqual(photos.map((p) => p.name), ['a-dawn', 'b-dusk', 'firth & fell']);
  const sub = photos.find((p) => p.name === 'firth & fell');
  assert.equal(sub.src, '/photos/trip%20one/firth%20%26%20fell.webp', 'src is URL-encoded');
  assert.equal(sub.wing, 'trip one', 'subdirectory photos carry their wing');
  assert.equal(photos[0].wing, '', 'root photos belong to the root wing');
});

test('scanPhotos of a missing directory is empty, not an error', async () => {
  assert.deepEqual(await scanPhotos('/no/such/directory'), []);
});

test('scanPhotos stops at 5000 even within a directory or after recursion', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'winding-limit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'a-wing'));
  fs.writeFileSync(path.join(dir, 'a-wing', 'first.jpg'), 'x');
  fs.writeFileSync(path.join(dir, 'b.jpg'), 'x');
  fs.writeFileSync(path.join(dir, 'c.jpg'), 'x');
  for (const initialCount of [4998, 4999]) {
    const photos = await scanPhotos(dir, dir, 0, Array(initialCount).fill({}));
    assert.equal(photos.length, 5000);
  }
});

// ── integration: the HTTP server ────────────────────────────────────
let server, base, photoDir;

before(async () => {
  photoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'winding-http-'));
  fs.writeFileSync(path.join(photoDir, 'plate.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  server = createGalleryServer(photoDir);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(photoDir, { recursive: true, force: true });
});

test('GET / serves the gallery page', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.match(await res.text(), /The Winding Gallery/);
});

test('GET /api/photos lists the collection with its wings', async () => {
  const res = await fetch(`${base}/api/photos`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.dir, photoDir);
  assert.deepEqual(data.photos, [{ name: 'plate', src: '/photos/plate.png', wing: '' }]);
  assert.deepEqual(data.wings, [{ name: '', start: 0, count: 1 }]);
});

test('the Monet exhibition is local and leaves the selected photos alone', async () => {
  const demo = await (await fetch(`${base}/api/photos?demo`)).json();
  assert.equal(demo.wings.length, 1);
  assert.equal(new Set(demo.photos.map(p => p.src)).size, 6);
  for (const painting of demo.photos) {
    assert.equal(painting.artist, 'Claude Monet');
    assert.match(painting.src, /^\/assets\/monet\/\d+\.webp$/);
    const image = await fetch(base + painting.src);
    assert.equal(image.headers.get('content-type'), 'image/webp');
    assert.equal(Buffer.from(await image.arrayBuffer()).toString('ascii', 8, 12), 'WEBP');
  }
  const local = await (await fetch(`${base}/api/photos`)).json();
  assert.deepEqual(local.photos.map(p => p.name), ['plate']);
  assert.deepEqual(fs.readdirSync(photoDir), ['plate.png']);
});

test('Pages and the README show and link the full-size gallery scans', async () => {
  const { photos } = await (await fetch(`${base}/api/photos?demo`)).json();
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const site = fs.readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  for (const { src } of photos) {
    const image = fs.readFileSync(new URL(`../public${src}`, import.meta.url));
    // Simple lossy WebP stores the VP8 frame width in the low 14 bits.
    assert.equal(image.toString('ascii', 12, 16), 'VP8 ');
    assert.ok((image.readUInt16LE(26) & 0x3fff) >= 3000, src);
    for (const [page, file] of [[readme, `public${src}`], [site, `monet/${path.basename(src)}`]]) {
      assert.ok(page.includes(`src="${file}"`), `Missing image for ${file}`);
      assert.ok(page.includes(`href="${file}"`), `Missing full-size link for ${file}`);
    }
  }
});

test('serves the exhibition typeface as WOFF2', async () => {
  const font = await fetch(`${base}/assets/cormorant-garamond.woff2`);
  assert.equal(font.headers.get('content-type'), 'font/woff2');
  assert.equal(Buffer.from(await font.arrayBuffer()).toString('ascii', 0, 4), 'wOF2');
});

test('GET /api/photos groups subdirectories into contiguous wings', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'winding-wings-'));
  fs.writeFileSync(path.join(dir, 'aa-root.png'), 'x');
  fs.writeFileSync(path.join(dir, 'zz-root.png'), 'x');
  fs.mkdirSync(path.join(dir, 'coast'));
  fs.writeFileSync(path.join(dir, 'coast', 'dunes.png'), 'x');
  fs.mkdirSync(path.join(dir, 'alps'));
  fs.writeFileSync(path.join(dir, 'alps', 'ridge.png'), 'x');
  fs.writeFileSync(path.join(dir, 'alps', 'valley.png'), 'x');

  const srv = createGalleryServer(dir);
  await new Promise((r) => srv.listen(0, r));
  try {
    const data = await (await fetch(`http://127.0.0.1:${srv.address().port}/api/photos`)).json();
    // wings are contiguous even though root files sort around the dirs
    assert.deepEqual(data.photos.map((p) => p.wing),
      ['', '', 'alps', 'alps', 'coast']);
    assert.deepEqual(data.wings, [
      { name: '', start: 0, count: 2 },
      { name: 'alps', start: 2, count: 2 },
      { name: 'coast', start: 4, count: 1 },
    ]);
  } finally {
    srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('GET /photos/<file> streams the image with its mime type', async () => {
  const res = await fetch(`${base}/photos/plate.png`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.equal((await res.arrayBuffer()).byteLength, 4);
});

test('losing read permission stops both downloads and cache reuse', async t => {
  const file = path.join(fs.realpathSync(photoDir), 'private.jpg');
  fs.writeFileSync(file, 'photo');
  t.after(() => fs.unlinkSync(file));
  const url = base + '/photos/private.jpg';
  const original = await fetch(url);
  assert.equal(await original.text(), 'photo');
  const headers = { 'If-None-Match': original.headers.get('etag') };
  // Simulate a listed file the OS refuses to open, even on CI running as root.
  const open = fs.promises.open;
  t.mock.method(fs.promises, 'open', async (name, ...args) => {
    if (name === file) throw Object.assign(new Error('Permission denied'), { code: 'EACCES' });
    return open(name, ...args);
  });
  for (const options of [{}, { headers }, { method: 'HEAD' }]) {
    const response = await fetch(url, options);
    assert.equal(response.status, 403);
    assert.equal(response.headers.has('etag'), false);
  }
});

test('cached models, scripts and photos are reused only while current', async t => {
  const file = path.join(photoDir, 'edit.jpg');
  fs.writeFileSync(file, 'one');
  t.after(() => fs.unlinkSync(file));
  for (const p of ['/main.js', '/assets/sky-garden.glb', '/photos/edit.jpg']) {
    const url = base + p;
    const first = await fetch(url, { method: 'HEAD' });
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('cache-control'), 'private, no-cache');
    const tag = first.headers.get('etag');
    assert.ok(tag);
    const headers = { 'If-None-Match': tag };
    const cached = await fetch(url, { headers });
    assert.equal(cached.status, 304);
    assert.equal(cached.headers.get('etag'), tag);
    assert.equal(await cached.text(), '');
    if (p === '/photos/edit.jpg') {
      fs.writeFileSync(file, 'two');
      fs.utimesSync(file, new Date(), new Date(1000));
      const latest = await fetch(url, { headers });
      assert.equal(latest.status, 200);
      assert.notEqual(latest.headers.get('etag'), tag);
      assert.equal(await latest.text(), 'two');
    }
  }
});

test('direct photo requests respect hidden files, skipped directories and linked entries', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'winding-photos-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'photos');
  fs.mkdirSync(path.join(root, 'node_modules'), { recursive: true });
  fs.writeFileSync(path.join(root, 'notes.txt'), 'notes');
  fs.writeFileSync(path.join(root, '.private.png'), 'private');
  fs.writeFileSync(path.join(root, 'node_modules', 'skip.jpg'), 'skip');
  fs.writeFileSync(path.join(root, 'Sun & Sea.JPG'), 'photo');
  fs.symlinkSync(path.join(root, 'Sun & Sea.JPG'), path.join(root, 'linked.jpg'));
  const link = path.join(dir, 'selected');
  fs.symlinkSync(root, link, 'dir');
  const srv = createGalleryServer(link);
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  t.after(() => srv.close());
  const url = `http://127.0.0.1:${srv.address().port}/photos/`;
  assert.equal(await (await fetch(url+'Sun%20%26%20Sea.JPG')).text(), 'photo');
  for (const name of ['notes.txt','.private.png','node_modules/skip.jpg','linked.jpg']) {
    assert.equal((await fetch(url+name)).status, 404);
  }
});

test('path traversal is rejected', async () => {
  for (const evil of ['/photos/%2e%2e/%2e%2e/etc/passwd', '/photos/%2e%2e%2fserver.js']) {
    const res = await fetch(`${base}${evil}`);
    assert.ok(res.status === 403 || res.status === 404, `${evil} → ${res.status}`);
  }
});

test('vendored three.js and addons are served', async () => {
  for (const p of ['/vendor/three/three.module.js', '/vendor/three-addons/loaders/GLTFLoader.js']) {
    const res = await fetch(`${base}${p}`);
    assert.equal(res.status, 200, p);
    assert.match(res.headers.get('content-type'), /javascript/);
    await res.arrayBuffer();
  }
});

test('unknown files 404', async () => {
  assert.equal((await fetch(`${base}/no-such-page.html`)).status, 404);
});

test('a NUL in a file URL is rejected without taking down the server', async () => {
  assert.equal((await fetch(`${base}/photos/plate%00.png`)).status, 403);
  assert.equal((await fetch(`${base}/api/photos`)).status, 200);
});
