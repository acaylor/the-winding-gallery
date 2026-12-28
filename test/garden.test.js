import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Group } from 'three';
import { skyGarden, skyLandmarks } from '../public/garden.js';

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

test('floating landmarks use shared geometry and repeat beyond the entrance', async t => {
  const bytes = await readFile(new URL('../public/assets/sky-landmarks.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const options = {
    length: 16, limestoneColor: null,
    pathFrame(s, position) { position.set(0, 0, -s); },
  };
  const place = skyLandmarks(scene, options);
  function segment(idx) {
    const seg = { idx, group: new Group(), bobbers: [] };
    place(seg);
    return seg;
  }
  const mill = segment(2);
  const next = segment(11);
  assert.ok(mill.sails?.isMesh && next.sails?.isMesh);
  assert.notEqual(mill.sails, next.sails);
  assert.equal(mill.sails.geometry, next.sails.geometry);
  assert.deepEqual(next.sails.position.toArray(), [0, 7.8, 3.4]);
  for (const [idx, name] of [[3, 'balloon'], [5, 'aqueduct'], [10, 'balloon'], [17, 'aqueduct']]) {
    const { group, bobbers } = segment(idx);
    const obj = group.children[0];
    assert.equal(obj.name, name);
    assert.equal(bobbers[0].obj, obj);
    assert.ok(obj.position.toArray().every(Number.isFinite));
    assert.deepEqual(segment(idx).group.children[0].position, obj.position);
    obj.traverse(node => {
      if (node.isMesh) {
        assert.equal(node.castShadow, false);
        if (node.material.isMeshStandardMaterial) assert.ok(node.material.roughness >= .85);
      }
    });
  }

  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(skyLandmarks(null, options), null);
  scene.remove(scene.getObjectByName('sails'));
  assert.equal(skyLandmarks(scene, options), null);
  assert.match(warn.mock.calls[0].arguments[0], /sails/);
});
