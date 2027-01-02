import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BufferGeometry, Float32BufferAttribute, Mesh, MeshNormalMaterial, MeshStandardMaterial, ShaderLib,
} from 'three';
import { bindStem, createWind } from '../public/wind.js';

function stem(direction) {
  const geometry = new BufferGeometry();
  const vertices = [-1, 0, .5, 1, 2].flatMap(h => [0, .25 + h * direction, 0]);
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  bindStem(geometry, direction, direction * .25, .25);
  return geometry;
}

test('procedural stems and hanging roots stay pinned and bend downwind', () => {
  for (const direction of [1, -1]) {
    const { _flex, _pivot } = stem(direction).attributes;
    assert.deepEqual(Array.from(_flex.array, x => x * direction), [0, 0, .125, .25, .25]);
    for (let i = 0; i < _pivot.count; i++) assert.equal(_pivot.getY(i), .25);
  }
});

test('both shadow passes and ambient occlusion follow the wind in the vegetation', () => {
  const wind = createWind();
  const tree = new Mesh(stem(1), new MeshStandardMaterial());
  tree.castShadow = true;
  tree.geometry.computeBoundingSphere();
  const radius = tree.geometry.boundingSphere.radius;
  wind.attach(tree);
  const expanded = tree.geometry.boundingSphere.radius;
  assert.ok(expanded > radius);
  const copy = tree.clone();
  wind.attach(copy);
  assert.equal(copy.geometry.boundingSphere.radius, expanded);
  assert.equal(copy.customDepthMaterial, tree.customDepthMaterial);

  const normal = new MeshNormalMaterial();
  wind.apply(normal);
  assert.deepEqual(normal.defaultAttributeValues._flex, [0]);
  function compile(material, type) {
    const shader = { ...ShaderLib[type], uniforms: {} };
    material.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /transformed \+= windOffset/);
    return shader.uniforms.windTime;
  }
  const time = compile(tree.material, 'standard');
  assert.equal(compile(tree.customDepthMaterial, 'depth'), time);
  assert.equal(compile(tree.customDistanceMaterial, 'distance'), time);
  assert.equal(compile(normal, 'normal'), time);
  wind.update(3);
  assert.equal(time.value, 3);
  wind.update(0);
  assert.equal(time.value, 0);
});
