import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { skyGarden } from '../public/garden.js';

test('the garden loads as a whole or falls back before placing any segments', async (t) => {
  const bytes = await readFile(new URL('../public/assets/sky-garden.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(skyGarden(null, {}), null);
  assert.ok(skyGarden(scene.clone(), { glowTex: null }));
  assert.equal(warn.mock.callCount(), 0);

  // Include parts used only on later segments, such as the alternate star dial.
  for (const node of scene.children) {
    const kit = scene.clone();
    kit.getObjectByName(node.name).name = 'renamed';
    assert.ok(skyGarden(kit, { glowTex: null }) === null, node.name);
    assert.ok(warn.mock.calls.at(-1).arguments.join(' ').includes(node.name));
  }
});
