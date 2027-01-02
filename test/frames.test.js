import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, PlaneGeometry, Raycaster, Vector3 } from 'three';
import { bezelGeometry, createFrames, frameGeometry, titleLines } from '../public/frames.js';

test('the walnut backing closes the frame and the sight edge leaves the photo clear', () => {
  const ray = new Raycaster();
  for (const [w,h] of [[3.08,2.15],[1.1,2.26],[.2,2.26],[3.08,.18]]) {
    const { metal, wood, coarse } = frameGeometry(w,h);
    const parts = [new Mesh(metal), new Mesh(wood)];
    assert.ok(coarse < metal.index.count / 4);
    for (const detail of [Infinity, coarse]) {
      metal.setDrawRange(0,detail);
      for (const x of [0, .31, -.499, .499]) for (const y of [0, -.499, .499]) {
        ray.set(new Vector3(x*w,y*h,-1),new Vector3(0,0,1));
        const [back] = ray.intersectObjects(parts);
        assert.ok(back && back.point.z < 0, 'open back');
        ray.set(new Vector3(x*w,y*h,1),new Vector3(0,0,-1));
        assert.ok(ray.intersectObjects(parts).every(hit => hit.point.z < 0), 'trim over the image');
      }
      ray.set(new Vector3(0, h/2+.09,1),new Vector3(0,0,-1));
      assert.ok(ray.intersectObjects(parts)[0].point.z > 0, 'image should sit below the molding');
    }
  }
});

test('the nameplate has a solid back and a recessed face between the screws', () => {
  const plate = new Mesh(bezelGeometry());
  const ray = new Raycaster(new Vector3(0,0,-1),new Vector3(0,0,1));
  assert.ok(ray.intersectObject(plate)[0].point.z < -.04);
  ray.set(new Vector3(0,0,1),new Vector3(0,0,-1));
  assert.equal(ray.intersectObject(plate).length, 0);
  for (const x of [-.556,.556,.61]) {
    ray.ray.origin.x = x;
    assert.ok(ray.intersectObject(plate)[0].point.z > 0);
  }
});

test('distance and late image sizing preserve detail selection and release old geometry', () => {
  const frames = createFrames({ foundry: null, walnut: null, fog() {} });
  const group = new Group();
  const seg = { disposables: [] };
  const corner = new Mesh(new PlaneGeometry());
  const resize = frames.surround(group, corner, seg, false);
  resize(3.08,2);
  const frame = group.getObjectByName('gilt-molding');
  const trim = group.getObjectByName('frame-corners');
  const old = frame.geometry;
  let disposed = 0;
  old.addEventListener('dispose', () => disposed++);
  seg.updateFrame(new Vector3(0,0,30), false);
  assert.ok(!trim.visible);
  resize(.5,2.26);
  assert.equal(disposed, 1);
  assert.ok(frame.geometry.drawRange.count < frame.geometry.index.count);
  seg.updateFrame(new Vector3(0,0,25), false);
  assert.ok(!trim.visible);
  seg.updateFrame(new Vector3(0,0,19), false);
  assert.ok(trim.visible);
  frame.onBeforeShadow();
  assert.ok(frame.geometry.drawRange.count < frame.geometry.index.count);
  frame.onAfterShadow();
  assert.equal(frame.geometry.drawRange.count, Infinity);
  seg.updateFrame(new Vector3(0,0,19), true);
  assert.ok(!trim.visible);
  frame.geometry.addEventListener('dispose', () => disposed++);
  for (const d of seg.disposables) d.dispose();
  assert.equal(disposed, 2);
});

test('the title fits on one or two lines without dropping words or splitting surrogate pairs', () => {
  const width = s => Array.from(s).length;
  assert.deepEqual(titleLines('Lilies', width, 8), ['Lilies']);
  assert.deepEqual(titleLines('Lilies by the pond', width, 10), ['Lilies by', 'the pond']);
  assert.deepEqual(titleLines('Skies🌙OverSea', width, 8), ['Skies🌙', 'OverSea']);
});

test('wing lettering fits on two lines and lives only as long as its gates', t => {
  const lines = [];
  const context = {
    beginPath() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {}, strokeText() {},
    measureText(text) {
      return { width: text.length * 50, actualBoundingBoxAscent: 36, actualBoundingBoxDescent: 36 };
    },
    fillText(text, x, y, width) { lines.push({ text, x, y, width }); },
  };
  globalThis.document = { createElement() {
    context.canvas = { getContext: () => context };
    return context.canvas;
  } };
  t.after(() => { delete globalThis.document; });
  const frames = createFrames({ foundry: null, walnut: null, anisotropy: 8, fog() {} });
  const label = 'Beyond the limestones and the night sky of Normandy in spring';
  const first = [], second = [];
  const material = frames.gate(label, first);
  assert.equal(frames.gate(label, second), material);
  assert.equal(lines.length, 2);
  assert.equal(lines.map(line => line.text).join(' '), label.toUpperCase());
  assert.ok(lines[0].y < lines[1].y);
  for (const { x, width } of lines) {
    assert.ok(x - width/2 > 0 && x + width/2 < context.canvas.width);
  }
  const disposed = [];
  for (const d of [material, material.map]) d.addEventListener('dispose', () => disposed.push(d));
  first.forEach(d => d.dispose());
  assert.equal(disposed.length, 0);
  second.forEach(d => d.dispose());
  assert.deepEqual(disposed, [material.map, material]);
  const next = [];
  assert.notEqual(frames.gate(label, next), material);
  next.forEach(d => d.dispose());
});
