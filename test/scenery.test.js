import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Group, LOD, Mesh, MeshBasicMaterial, MeshNormalMaterial, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, ShaderLib, Vector3,
} from 'three';
import { createWind } from '../public/wind.js';
import { extendPath, makePathState, STEP } from '../public/gallery-math.js';
import { blendLevels, fadeScenery, HORIZON, STREAM_RADIUS, streamSegments } from '../public/scenery.js';

test('turning back at 152 m keeps the arch, balloon and road in the same segment', () => {
  const segments = new Map(), loads = [];
  function walk(s) {
    loads.length = 0;
    streamSegments(segments,s,16,i => {
      assert.ok(!segments.has(i));
      segments.set(i, { preview: d => loads.push([i,d]) });
    },i => assert.ok(segments.delete(i)));
    assert.equal(loads[0][0],Math.floor(s/16));
    assert.ok(segments.size <= Math.ceil(2*STREAM_RADIUS/16)+1);
    assert.ok(!segments.has(-1));
  }
  walk(151.98);
  const bay = segments.get(6);
  assert.ok(bay);
  walk(152.02);
  assert.equal(segments.get(6),bay);
  walk(112+STREAM_RADIUS-.01);
  assert.equal(segments.get(6),bay);
  walk(112+STREAM_RADIUS+.01);
  assert.ok(!segments.has(6));
  walk(5000);
  for (const [i,d] of loads) assert.equal(d, Math.abs(i*16+8-5000));
  walk(0);
  assert.ok(segments.has(6));
  assert.notEqual(segments.get(6),bay);
});

test('the inside bank clears the horizon before recycling in both directions', () => {
  const path = extendPath(makePathState(), 10500).pts;
  const point = s => new Vector3(...path[s/STEP]);
  for (let s = STREAM_RADIUS; s < 10000; s+=2) {
    const p = point(s);
    const forward = point(s+1).sub(point(s-1));
    const side = new Vector3(-forward.z,0,forward.x).normalize();
    for (const sign of [-1,1]) {
      const eye = point(s+sign*STREAM_RADIUS);
      // Test the closest point anywhere within the 43 m island belt.
      const offset = Math.max(-43,Math.min(43,eye.clone().sub(p).dot(side)));
      const nearest = p.clone().addScaledVector(side,offset);
      assert.ok(eye.distanceTo(nearest) > HORIZON+12, 'island and eye clearance at '+s);
    }
  }
});

test('stone and ledge plants overlap the simpler island only during the transition', () => {
  const lod = new LOD(), camera = new PerspectiveCamera();
  const near = new Mesh(new PlaneGeometry()), far = new Mesh(new PlaneGeometry());
  const growth = new Mesh(new PlaneGeometry());
  near.add(growth);
  lod.addLevel(near,0).addLevel(far,70);
  blendLevels(lod);
  const parent = new Group();
  parent.position.z = -4;
  parent.add(lod);
  parent.updateMatrixWorld();
  for (const [distance,detailed,coarse] of [[40,true,false],[65,true,true],[72,false,true],[65,true,true]]) {
    camera.position.z = distance-4;
    lod.update(camera);
    assert.equal(near.visible,detailed);
    assert.equal(far.visible,coarse);
  }
  assert.equal(near.geometry.attributes._lod.getX(0),70);
  assert.equal(growth.geometry.attributes._lod.getX(0),70);
  assert.equal(far.geometry.attributes._lod.getX(0),-70);
});

test('colour, unlit windows and occlusion use the same detail and distance tests', () => {
  for (const [material,source] of [
    [new MeshStandardMaterial(),ShaderLib.standard],
    [new MeshBasicMaterial(),ShaderLib.basic],
    [new MeshNormalMaterial(),ShaderLib.normal],
  ]) {
    fadeScenery(material);
    const shader = {...source};
    material.onBeforeCompile(shader);
    assert.deepEqual(material.defaultAttributeValues._lod,[0]);
    assert.match(shader.vertexShader,/wgEye = mvPosition/);
    assert.match(shader.fragmentShader,/wgRange >= .*discard/);
    assert.match(shader.fragmentShader,/wgBlend > mask/);
    // Discarding neighbouring pixels before the final texture and normal
    // lookups can turn an entire detail transition white on NVIDIA GL.
    const surface = material.isMeshNormalMaterial ? 'normal_fragment_maps' : 'opaque_fragment';
    const shaded = shader.fragmentShader.indexOf(`#include <${surface}>`);
    assert.ok(shaded >= 0 && shaded < shader.fragmentShader.indexOf('discard'),
      `${material.type} must finish surface shading before discarding pixels`);
    if (!material.isMeshNormalMaterial) assert.match(shader.fragmentShader,/gl_FragColor.a \*= 1. - smoothstep/);
  }
});

test('colour and occlusion change detail at the flower root without scaling the plant', () => {
  const wind = createWind();
  for (const [material,source] of [
    [new MeshStandardMaterial(),ShaderLib.standard],
    [new MeshNormalMaterial(),ShaderLib.normal],
  ]) {
    wind.apply(material);
    fadeScenery(material);
    const shader = {...source, uniforms:{}};
    material.onBeforeCompile(shader);
    const vs = shader.vertexShader;
    assert.match(vs,/#define WG_WIND/);
    const bend = vs.indexOf('transformed += windOffset');
    assert.ok(bend >= 0 && bend < vs.indexOf('#include <project_vertex>'));
    assert.doesNotMatch(vs,/mix\(transformed, _pivot/);
    assert.match(vs,/instanceMatrix \* vec4\(_pivot, 1\.\)/);
    assert.match(vs,/smoothstep\(.*length\(root\)/);
  }
});
