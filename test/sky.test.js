import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { skyWidth, supportsHDR } from '../public/sky.js';

test('HDR lighting can use either WebGL 2 half-float render target extension', () => {
  const renderer = (...names) => ({ extensions: new Set(names) });
  assert.equal(supportsHDR(renderer()), false);
  assert.equal(supportsHDR(renderer('OES_texture_float_linear')), false);
  assert.equal(supportsHDR(renderer('EXT_color_buffer_half_float')), true);
  assert.equal(supportsHDR(renderer('EXT_color_buffer_float')), true);
});

test('the sky follows the physical pixel budget and texture size limit', () => {
  assert.equal(skyWidth(true, 16384, 1920, 1080), 4096);
  assert.equal(skyWidth(true, 8192, 2560, 1440), 4096);
  assert.equal(skyWidth(true, 8192, 3840, 2160), 8192);
  assert.equal(skyWidth(true, 8192, 5120, 2880), 8192);
  assert.equal(skyWidth(true, 4096, 3840, 2160), 4096);
  assert.equal(skyWidth(true, 2048, 1920, 1080), 0);
  assert.equal(skyWidth(false, 16384, 5120, 2880), 0);
});

test('both twilight panoramas match the angular projection used by the dome', async () => {
  for (const width of [4096, 8192]) {
    const name = `twilight-${width / 1024}k.webp`;
    const data = await readFile(new URL(`../public/assets/${name}`, import.meta.url));
    assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8 ');
    assert.equal(data.readUInt16LE(26) & 0x3fff, width);
    assert.equal(data.readUInt16LE(28) & 0x3fff, width * 13 / 32);
  }
});

test('the moving cloud layer uses a square overhead tile', async () => {
  const data = await readFile(new URL('../public/assets/clouds.webp', import.meta.url));
  assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8 ');
  assert.equal(data.readUInt16LE(26) & 0x3fff, 3072);
  assert.equal(data.readUInt16LE(28) & 0x3fff, 3072);
});
