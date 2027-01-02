import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Mesh, Raycaster, Vector3 } from 'three';
import { causeway, PLINTH_DROP, PLINTH_OFFSET } from '../public/causeway.js';
import { borderLayout, layPaving, LAMP_SEAT, plantingBeds, POST_SEAT } from '../public/borders.js';
import { extendPath, makePathState, STEP } from '../public/gallery-math.js';

const path = extendPath(makePathState(), 640);
function point(s) {
  const i = Math.floor(s/STEP);
  return new Vector3(...path.pts[i]).lerp(new Vector3(...path.pts[i+1]), s/STEP-i);
}
function pathFrame(s,p,tan,side) {
  p.copy(point(s));
  tan.subVectors(point(s+.8), point(Math.max(0,s-.8))).normalize();
  side.set(-tan.z,0,tan.x).normalize();
}

function build(idx, options = {}) {
  return causeway({ idx, length: 16, width: 5.6, pathFrame, exhibit: true, ...options });
}

test('a whole curb and a level bearing under every lamp on both sides of a turn', () => {
  const ray = new Raycaster(), p = new Vector3(), side = new Vector3();
  ray.ray.direction.set(0,-1,0);
  const block = new Mesh(new BoxGeometry(.49,.24,1.49));
  const flag = new Mesh(new BoxGeometry(.9,.12,.965));
  // These spans include the three lamps that used to hang over gaps.
  for (const idx of [0,5,7,20,29]) {
    const border = borderLayout(idx,16,5.6);
    const post = border.post = { s: idx*16+5.9, sign: idx%2 ? 1 : -1 };
    const stone = new Mesh(build(idx,{ border }).stone);
    const seg = { idx, border, road: new Group(), disposables: [] };
    layPaving(seg,{ length:16, pathFrame, curbs:[block], flags:[flag,flag] });
    const [curbs, ...paving] = seg.disposables;
    assert.equal(curbs.count,24);
    assert.equal(paving[0].count+paving[1].count,96);
    assert.equal(border.bays.filter(bay => bay.lamp).length,8);
    for (const { a, b, sign } of border.bays) {
      for (const s of [a+.05,b-.05]) {
        pathFrame(s,p,new Vector3(),side);
        ray.ray.origin.copy(p).addScaledVector(side,sign*border.curb).y++;
        const [hit] = ray.intersectObject(curbs);
        assert.ok(hit && hit.point.y > p.y+.08 && hit.point.y < p.y+.20);
      }
    }
    function bearing({ s, sign }, offset, radius, height) {
      pathFrame(s,p,new Vector3(),side);
      p.addScaledVector(side,sign*offset);
      for (let i=0; i<16; i++) {
        const a = i*Math.PI/8;
        ray.ray.origin.set(p.x+radius*Math.cos(a),p.y+1,p.z+radius*Math.sin(a));
        const [hit] = ray.intersectObject(stone);
        assert.ok(hit && Math.abs(hit.point.y-p.y-height)<.00001, 'unsupported base at '+s);
      }
    }
    for (const bay of border.bays) if (bay.lamp) bearing(bay,border.curb,.15,LAMP_SEAT);
    bearing(post,border.center,.26,POST_SEAT);
  }
});

test('soil, moss and texture coordinates meet across recycled segment boundaries', () => {
  function bed(idx) {
    return plantingBeds(idx,16,borderLayout(idx,16,5.6),(s,p,tan,side) => {
      p.set(0,.13*s,-s);
      side.set(1,0,0);
    });
  }
  function edge(g) {
    const { position, color, uv } = g.attributes;
    const samples = [];
    for (let i=0; i<position.count; i++) {
      if (position.getZ(i) !== -80) continue;
      samples.push([position.getX(i),position.getY(i),color.getX(i),color.getY(i),
        color.getZ(i),uv.getX(i),uv.getY(i)]);
    }
    return samples;
  }
  const a = bed(4);
  assert.ok(edge(a).length >= 12);
  assert.deepEqual(edge(a),edge(bed(5)));
  assert.deepEqual(a.attributes.position.array,bed(4).attributes.position.array);
  assert.ok(a.index.count/3 < 5000);
  for (const attr of Object.values(a.attributes)) assert.ok(attr.array.every(Number.isFinite));
});

test('a level bearing under the whole plinth on both banks, including steep bends', () => {
  const p = new Vector3(), side = new Vector3(), ray = new Raycaster();
  for (const idx of [0,1,2,8,11,29,30]) {
    const mesh = new Mesh(build(idx).stone);
    pathFrame(idx*16+8,p,new Vector3(),side);
    p.addScaledVector(side,(2.8+PLINTH_OFFSET)*(idx%2 ? -1 : 1));
    const height = p.y-PLINTH_DROP;
    for (let j = 0; j < 48; j++) {
      // The larger fallback foot has a radius of .96 m.
      const angle = j*Math.PI/24;
      ray.set(p.clone().add(new Vector3(.96*Math.sin(angle),2,.96*Math.cos(angle))), new Vector3(0,-1,0));
      const hits = ray.intersectObject(mesh);
      assert.ok(hits.some(hit => Math.abs(hit.point.y-height)<.00001), 'missing bearing at '+idx);
    }
  }
  const empty = build(1,{ exhibit: false }).stone;
  assert.ok(empty.index.count < build(1).stone.index.count);
  assert.ok(build(1,{ gateway: true }).stone.index.count > build(1).stone.index.count);
});

test('adjacent spans join at the same rock and mortar vertices after recycling', () => {
  function rim(g, s) {
    const values = new Set();
    const { position } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      if (position.getZ(i) === -s) values.add([position.getX(i),position.getY(i)].join(','));
    }
    return values;
  }
  function straight(s,p,tan,side) {
    p.set(0,.13*s,-s);
    side.set(1,0,0);
  }
  const a = build(4,{pathFrame:straight}), b = build(5,{pathFrame:straight});
  for (const part of ['stone','rock']) {
    const end = rim(a[part],80);
    assert.ok(end.size >= 9);
    assert.deepEqual(end,rim(b[part],80));
  }
  const copy = build(4,{pathFrame:straight});
  for (const part of Object.keys(a)) {
    assert.deepEqual(a[part].attributes.position.array,copy[part].attributes.position.array);
  }
});

test('vault batches have finite surface data, pinned runners and bounded triangle counts', () => {
  const parts = build(0,{gateway:true});
  let triangles = 0;
  for (const g of Object.values(parts)) {
    const { position, normal, color, uv } = g.attributes;
    for (const a of [normal, color, uv, position]) {
      assert.equal(a.count, position.count);
      assert.ok(a.array.every(Number.isFinite));
    }
    assert.ok(g.index.array.every(i => i < position.count));
    for (let i=0; i<normal.count; i++) {
      assert.ok(new Vector3().fromBufferAttribute(normal,i).length() > .99);
    }
    triangles += g.index.count/3;
  }
  assert.ok(triangles < 8000);
  const { _flex, _pivot, position } = parts.ivy.attributes;
  assert.equal(_pivot.count,position.count);
  assert.ok(_flex.array.some(n => n < 0) && _flex.array.some(n => n === 0));
});
