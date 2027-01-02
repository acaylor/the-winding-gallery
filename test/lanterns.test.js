import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, MeshNormalMaterial, MeshStandardMaterial, Raycaster, ShaderLib, Vector3 } from 'three';
import { createLanterns } from '../public/lanterns.js';
import { createFootlights, footlightGlass } from '../public/footlights.js';
import { finishProp } from '../public/finishes.js';
import { fadeScenery, FOOTLIGHT_CENTRE } from '../public/scenery.js';
import { createWind } from '../public/wind.js';

const place = createLanterns({
  length: 16, glowTex: null,
  pathFrame(s, position, tangent, side) {
    position.set(0, .04*s, -s);
    tangent.set(0, .04, -1).normalize();
    side.set(1, 0, 0);
  },
});
function segment(idx) {
  const seg = { idx, group: new Group() };
  place(seg);
  return seg;
}

test('paper lanterns drift and lean, then return to the same reduced-motion pose', () => {
  const seg = segment(4);
  const eye = new Vector3(0,2,-72);
  const lamps = seg.group.children;
  assert.equal(lamps.length, 5);
  function pose(s,t) {
    s.updateLanterns(eye, false, t);
    return s.group.children.map(m => [...m.position, ...m.quaternion]);
  }
  const still = pose(seg,0);
  const moving = pose(seg,3);
  const material = lamps[0].material;
  assert.equal(material.uniforms.time.value, 3);
  lamps.forEach((m,i) => {
    assert.equal(m.material, material);
    assert.notEqual(still[i][0], moving[i][0]);
    assert.notEqual(still[i][1], moving[i][1]);
    assert.notDeepEqual(still[i].slice(3), moving[i].slice(3));
    assert.ok(moving[i].every(Number.isFinite));
    assert.ok(Math.abs(m.position.x) > 5);
  });
  assert.deepEqual(pose(segment(4),3), moving, 'rebuilding a segment preserves the flight');
  assert.deepEqual(pose(seg,0), still);
  assert.equal(material.uniforms.time.value, 0);
});

test('both levels have an open mouth, a closed crown and a shared paper shader', () => {
  const seg = segment(2);
  const [a,b] = seg.group.children;
  const eye = a.position.clone();
  seg.updateLanterns(eye, false, 0);
  const fine = a.geometry;
  assert.ok(a.userData.aoSolid && fine.hasAttribute('normal'));
  const point = a.position.clone();
  eye.y += 23;
  seg.updateLanterns(eye, false, 0);
  assert.equal(a.geometry,fine);
  seg.updateLanterns(eye, true, 0);
  const coarse = a.geometry;
  assert.ok(!a.userData.aoSolid);
  assert.ok(coarse.index.count < fine.index.count / 4);
  assert.equal(a.material,b.material);
  assert.deepEqual(a.position,point);
  const ray = new Raycaster(new Vector3(.067,-.4,.06), new Vector3(0,1,0));
  for (const geometry of [fine, coarse]) {
    const shell = a.clone(false);
    shell.geometry = geometry;
    const [hit] = ray.intersectObject(shell);
    assert.ok(hit?.point.y > .74);
  }
  eye.y += 60;
  seg.updateLanterns(eye, false, 0);
  assert.ok(a.visible && !a.children[0].visible);
  eye.y += 80;
  seg.updateLanterns(eye, false, 0);
  assert.ok(!a.visible);
  seg.updateLanterns(point, false, 0);
  assert.ok(a.visible && a.children[0].visible);
  assert.equal(a.geometry,fine);
});

test('footlights share one spatial lookup that follows the streamed path', () => {
  const lights = createFootlights();
  function compile(name) {
    const mat = new MeshStandardMaterial({ name });
    lights.apply(mat);
    const shader = { ...ShaderLib.standard, uniforms: {} };
    mat.onBeforeCompile(shader);
    assert.match(shader.fragmentShader, /texture2D\(footlights,/);
    return shader.uniforms.footlights.value;
  }
  const grid = compile('Meadow');
  assert.equal(compile('Weathered warm limestone'),grid);
  const { data, width } = grid.image;
  function cell(x,z) {
    const index = n => ((Math.floor(2*n) % width) + width) % width;
    const k = (index(z)*width + index(x))*4;
    return Array.from(data.slice(k,k+4));
  }
  const a = new Vector3(-.25, 3.25, -127.75);
  const b = new Vector3(3.25, 3.5, -127.75);
  const segs = new Map([[8,{ footlights:[a,b] }]]);
  lights.update(segs,8);
  assert.deepEqual(cell(.25,-128.25),[...a,1]);
  assert.deepEqual(cell(3.5,-127),[...b,1]);
  const version = grid.version;
  lights.update(segs,8);
  assert.equal(grid.version,version);
  lights.update(segs,15);
  assert.deepEqual(cell(.25,-128.25),[0,0,0,0]);
  lights.update(segs,8);
  assert.deepEqual(cell(.25,-128.25),[...a,1]);
});

test('each curb light blends at the bulb in both colour and occlusion passes', () => {
  const normal = new MeshNormalMaterial();
  createWind().apply(normal);
  for (const [mat, source] of [[new MeshStandardMaterial(), ShaderLib.standard], [normal, ShaderLib.normal]]) {
    fadeScenery(mat);
    const shader = { ...source, uniforms: {} };
    mat.onBeforeCompile(shader);
    assert.ok(shader.vertexShader.includes(`instanceMatrix * vec4(0., ${FOOTLIGHT_CENTRE}, 0., 1.)`));
  }
  const glass = footlightGlass();
  assert.equal(glass.fog, false);
  fadeScenery(glass, true);
  const shader = { ...ShaderLib.basic };
  glass.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /gl_FragColor.a \*= 1. - smoothstep/);
});

test('lit leaves interpolate painted colours inside the surface and roll off highlights before output', () => {
  const lights = createFootlights();
  for (const name of ['Meadow', 'Bellflowers']) {
    const mat = new MeshStandardMaterial({ name, vertexColors: true });
    finishProp(mat, {});
    lights.apply(mat);
    fadeScenery(mat);
    createWind().apply(mat);
    const shader = { ...ShaderLib.standard, uniforms: {} };
    mat.onBeforeCompile(shader);
    for (const stage of [shader.vertexShader, shader.fragmentShader]) {
      assert.match(stage, /centroid varying vec4 vColor/);
    }
    const fs = shader.fragmentShader;
    const lamp = fs.indexOf('texture2D(footlights,');
    const rolloff = fs.indexOf('outgoingLight *=');
    assert.ok(lamp >= 0 && lamp < rolloff && rolloff < fs.indexOf('#include <opaque_fragment>'));
  }
});
