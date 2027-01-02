import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Box3, DoubleSide, Group, Matrix4, Mesh, Raycaster, Texture, Vector3 } from 'three';
import { borderLayout, plantingBeds } from '../public/borders.js';
import { finishProp } from '../public/finishes.js';
import { skyGarden, skyLandmarks } from '../public/garden.js';
import { cascade } from '../public/waterfall.js';
import { FADE_START, HORIZON, MEADOW_BLEND, MEADOW_DETAIL,
  FOOTLIGHT_BLEND, FOOTLIGHT_DETAIL } from '../public/scenery.js';
import { createWind, MAX_WIND } from '../public/wind.js';

async function loadKit(name) {
  const bytes = await readFile(new URL(`../public/assets/${name}.glb`, import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  return scene;
}

const gardenKit = () => loadKit('sky-garden');

test('the arch joints block daylight and the opening stays clear', async () => {
  const arch = await loadKit('gallery-arch');
  const stone = arch.getObjectByName('gallery-arch-stone');
  const ray = new Raycaster();
  for (let i = 1; i < 19; i++) {
    const a = Math.PI*i/19;
    const radial = new Vector3(Math.cos(a), Math.sin(a), 0);
    ray.set(new Vector3(0, 1.4, 0), radial);
    const [soffit] = ray.intersectObject(stone);
    assert.ok(soffit && soffit.distance > 3.5 && soffit.distance < 3.8);
    for (const sign of [-1, 1]) {
      ray.set(new Vector3(0, 1.4, 2*sign).addScaledVector(radial, 4.1), new Vector3(0, 0, -sign));
      assert.ok(ray.intersectObject(stone).length, `open joint at ${i}`);
    }
  }
});

test('wing names clear the gate on both faces and the lamps are visible', async () => {
  const gate = await loadKit('gallery-waygate');
  for (const sign of [-1, 1]) {
    function front(x, y) {
      const ray = new Raycaster(new Vector3(x, y, 2*sign), new Vector3(0, 0, -sign));
      return ray.intersectObject(gate)[0];
    }
    for (const x of [-2.4, 0, 2.4]) {
      for (const y of [3.72, 4, 4.28]) {
        const z = front(x, y).point.z * sign;
        assert.ok(z > .47 && z < .52, `inscription bed at ${x}, ${y}`);
      }
    }
    for (const x of [-3.5, 3.5]) assert.equal(front(x + .09, 4.19).object.name, 'gate-glass');
  }
});

test('the garden loads as a whole or falls back before placing any segments', async (t) => {
  const scene = await gardenKit();
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(skyGarden(null, {}), null);
  assert.ok(skyGarden(scene.clone(), {}));
  assert.equal(warn.mock.callCount(), 0);

  // Include parts used only on later segments, such as the alternate star dial.
  for (const node of scene.children) {
    const kit = scene.clone();
    kit.getObjectByName(node.name).name = 'renamed';
    assert.ok(skyGarden(kit, {}) === null, node.name);
    assert.ok(warn.mock.calls.at(-1).arguments.join(' ').includes(node.name));
  }
});

test('incomplete sky meshes fall back before the detail or wind shaders use them', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const garden = await gardenKit();
  const landmarks = await loadKit('sky-landmarks');
  for (const [scene, build, name, attribute] of [
    [garden, skyGarden, 'far-footlight', 'position'],
    [garden, skyGarden, 'shade', 'color'],
    [garden, skyGarden, 'far-foliage-1', '_pivot'],
    [landmarks, skyLandmarks, 'mill', 'position'],
    [landmarks, skyLandmarks, 'aqueduct-grove', '_flex'],
  ]) {
    const kit = scene.clone();
    const mesh = kit.getObjectByName(name);
    mesh.geometry = mesh.geometry.clone().deleteAttribute(attribute);
    assert.ok(build(kit, {}) === null, name);
    assert.ok(warn.mock.calls.at(-1).arguments[0].includes(name));
  }
  assert.ok(!garden.getObjectByName('footlight').geometry.hasAttribute('_lod'));
});

async function slopedGarden() {
  const scene = await gardenKit();
  scene.traverse(createWind().attach);
  const slope = .08;
  function pathFrame(s, p, tan, side) {
    p.set(0, (s - 8) * slope, -s);
    tan.set(0, slope, -1).normalize();
    side.set(1, 0, 0);
  }
  const garden = skyGarden(scene, { width: 5.6, length: 16, pathFrame });
  const border = borderLayout(0,16,5.6);
  border.post = { sign: -1, s: 5.96 };
  const seg = { idx: 0, group: new Group(), disposables: [], border };
  garden.place(seg);
  const meadow = seg.group.getObjectByName('petals-0').parent;
  return { scene, seg, meadow, border, pathFrame };
}

test('roots stay in the sloping soil and clear the paving and keeper post', async () => {
  const { meadow, border, pathFrame } = await slopedGarden();
  const matrix = new Matrix4();
  const root = new Vector3();
  const detailed = meadow.children.filter(m => m.isMesh);
  const soil = new Mesh(plantingBeds(0,16,border,pathFrame));
  const ray = new Raycaster();
  ray.ray.direction.set(0,-1,0);
  for (const mesh of detailed) {
    const { _pivot } = mesh.geometry.attributes;
    const roots = new Map();
    for (let i = 0; i < _pivot.count; i++) {
      root.fromBufferAttribute(_pivot,i);
      const key = root.toArray().join();
      if (!roots.has(key)) roots.set(key,root.clone());
    }
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      for (const pivot of roots.values()) {
        root.copy(pivot).applyMatrix4(matrix).add(meadow.position);
        assert.ok(Math.abs(root.x) > border.walk && Math.abs(root.x) < border.curb-.191);
        assert.ok(root.x > 0 || Math.abs(-root.z-border.post.s) > .29);
        ray.ray.origin.copy(root).y += 1;
        const [hit] = ray.intersectObject(soil);
        assert.ok(hit && hit.point.y >= root.y, mesh.name + ' must reach the soil');
      }
    }
  }
});

test('the garden keeps its lamps and full planting out to the scenery fade', async () => {
  const { seg, meadow } = await slopedGarden();
  const shade = seg.group.getObjectByName('shade');
  const lamp = seg.group.getObjectByName('footlight');
  const farLamp = seg.group.getObjectByName('far-footlight');
  assert.equal(lamp.instanceMatrix,farLamp.instanceMatrix);
  assert.ok(farLamp.geometry.index.count < lamp.geometry.index.count / 4);
  assert.equal(shade.count, 8);
  assert.ok(shade.userData.aoSolid);
  const eye = new Vector3(0, 0, -8);
  const matrix = new Matrix4();
  assert.equal(seg.footlights.length, shade.count);
  for (let i = 0; i < shade.count; i++) {
    shade.getMatrixAt(i, matrix);
    const centre = new Vector3(0,.635,0).applyMatrix4(matrix).add(shade.parent.position);
    assert.ok(centre.distanceTo(seg.footlights[i]) < .00001);
  }
  const plants = meadow.children.filter(m => m.isMesh).map(m => [m,m.count]);
  const check = (distance, low = false) => seg.updateMeadow(eye.set(0, 0, -8-distance), low);
  check(0);
  assert.ok(lamp.visible && !farLamp.visible);
  for (const distance of [22,29,34,38,34,29,22]) {
    check(distance);
    assert.ok(lamp.visible && farLamp.visible, 'detail must overlap across a sloping row at ' + distance);
    assert.ok(shade.visible && shade.parent.visible);
    assert.equal(shade.count,8);
  }
  check(56);
  assert.ok(!lamp.visible && farLamp.visible && shade.visible);
  for (const low of [false,true]) {
    for (const distance of [FADE_START, 54, 34, 29, 54, FADE_START]) {
      check(distance, low);
      assert.ok(meadow.visible, 'bed vanished at ' + distance);
      for (const [mesh,count] of plants) {
        const far = meadow.getObjectByName('far-' + mesh.name);
        assert.ok(!mesh.visible && far.visible);
        assert.equal(far.count, count);
      }
    }
  }
  check(0, true);
  assert.ok(!lamp.visible && farLamp.visible && shade.visible);
  check(HORIZON + 12);
  assert.ok(!meadow.visible && shade.parent.visible);
});

test('a curb light only retires a housing after its own blend has finished', async () => {
  const { seg } = await slopedGarden();
  const shade = seg.group.getObjectByName('shade');
  const lamp = seg.group.getObjectByName('footlight');
  const far = seg.group.getObjectByName('far-footlight');
  const eye = new Vector3();
  for (const sign of [1,-1]) {
    for (let d = 0; d < 70; d += .25) {
      eye.set(sign*2,1.7,-8+sign*d);
      seg.updateMeadow(eye,false);
      for (const centre of seg.footlights) {
        const distance = centre.distanceTo(eye);
        if (distance < FOOTLIGHT_DETAIL) assert.ok(lamp.visible);
        if (distance > FOOTLIGHT_BLEND) assert.ok(far.visible);
      }
      assert.ok(shade.visible && shade.parent.visible);
    }
  }
});

test('each patch covers all its roots as the detail boundary moves through a sloping bed', async () => {
  const { scene, seg, meadow } = await slopedGarden();
  const eye = new Vector3(), matrix = new Matrix4();
  const plants = meadow.children.filter(m => m.isMesh).map(near => {
    const far = meadow.getObjectByName('far-' + near.name);
    assert.equal(far.geometry,scene.getObjectByName('far-' + near.name).geometry);
    assert.ok(far.geometry.index.count < near.geometry.index.count / 2);
    assert.equal(near.geometry.attributes.uv.count, near.geometry.attributes.position.count);
    assert.equal(far.geometry.attributes._lod.getX(0),-near.geometry.attributes._lod.getX(0));
    const pivots = new Map();
    const attr = near.geometry.attributes._pivot;
    for (let i = 0; i < attr.count; i++) {
      const v = new Vector3().fromBufferAttribute(attr,i);
      pivots.set(v.toArray().join(),v);
    }
    const patches = Array.from({length: near.count}, (_,i) => {
      near.getMatrixAt(i,matrix);
      return {
        id: matrix.toArray().join(),
        color: near.instanceColor.array.slice(i*3,i*3+3),
        roots: Array.from(pivots.values(), p => p.clone().applyMatrix4(matrix).add(meadow.position)),
      };
    });
    return {near,far,patches};
  });
  function visible(mesh) {
    const entries = new Map();
    if (!mesh.visible) return entries;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i,matrix);
      entries.set(matrix.toArray().join(), mesh.instanceColor.array.slice(i*3,i*3+3));
    }
    return entries;
  }
  for (const low of [false,true,false]) {
    for (const distance of [0, 9, 13, 16, 19, 24, 29, 16, 0]) {
      eye.set(1,1.7,-8-distance);
      seg.updateMeadow(eye,low);
      for (const {near,far,patches} of plants) {
        const a = visible(near), b = visible(far);
        for (const {id, color, roots} of patches) {
          const distances = roots.map(root => root.distanceTo(eye));
          const closest = Math.min(...distances), furthest = Math.max(...distances);
          if (!low && closest < MEADOW_DETAIL) assert.deepEqual(a.get(id), color);
          if (low || furthest > MEADOW_BLEND) assert.deepEqual(b.get(id), color);
          // Allow for the wind-expanded sphere around each patch.
          if (low || closest > MEADOW_DETAIL + 4) assert.ok(!a.has(id));
          if (!low && furthest < MEADOW_BLEND - 4) assert.ok(!b.has(id));
        }
      }
    }
  }
});

test('turning away and back restores culled plants at both detail levels', async () => {
  const { seg, meadow } = await slopedGarden();
  const shade = seg.group.getObjectByName('shade');
  const matrix = new Matrix4(), eye = new Vector3(0,0,-8);
  const rosettes = meadow.getObjectByName('groundcover-0');
  const farRosettes = meadow.getObjectByName('far-groundcover-0');
  const right = { intersectsSphere: s => s.center.x+s.radius > 0 };
  for (const mesh of [rosettes,farRosettes]) {
    eye.z = mesh === rosettes ? -8 : -48;
    seg.updateMeadow(eye,false);
    const transforms = mesh.instanceMatrix.array.slice();
    const colors = mesh.instanceColor.array.slice();
    const count = mesh.count;
    seg.updateMeadow(eye,false,right);
    assert.ok(mesh.count > 0 && mesh.count < count);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i,matrix);
      assert.ok(matrix.elements[12] > 0);
    }
    const revision = mesh.instanceMatrix.version;
    seg.updateMeadow(eye,false,right);
    assert.equal(mesh.instanceMatrix.version,revision);
    seg.updateMeadow(eye,false,{ intersectsSphere: () => false });
    assert.equal(mesh.count,0);
    assert.equal(shade.count,8);
    seg.updateMeadow(eye,false);
    assert.deepEqual(mesh.instanceMatrix.array,transforms);
    assert.equal(mesh.count,count);
    assert.deepEqual(mesh.instanceColor.array,colors);
  }
});

test('each plant has a fixed base and both meadow detail levels sample the same gust', async () => {
  const scene = await gardenKit();
  function anchors(name) {
    const { position, _pivot, _flex } = scene.getObjectByName(name).geometry.attributes;
    assert.equal(_pivot.count, position.count);
    assert.equal(_flex.count, position.count);
    const fixed = new Set(), moving = new Set();
    let hanging = false;
    for (let i = 0; i < position.count; i++) {
      const root = [_pivot.getX(i), _pivot.getY(i), _pivot.getZ(i)];
      const angle = _flex.getX(i);
      // Ivy grows down. Its angle must be reversed to follow the wind.
      assert.ok((position.getY(i) - root[1]) * angle >= -.0001);
      if (angle < 0) hanging = true;
      (angle === 0 ? fixed : moving).add(root.join(','));
    }
    assert.deepEqual(fixed, moving, name);
    assert.equal(hanging, name === 'grove');
    return fixed;
  }
  for (const name of ['groundcover-0', 'foliage-0', 'foliage-1', 'petals-0', 'petals-1']) {
    const roots = anchors(name);
    assert.ok(roots.size > 1);
    assert.deepEqual(roots, anchors('far-' + name));
  }
  anchors('grove');
  assert.equal(scene.getObjectByName('crag').geometry.attributes._flex, undefined);
});

const straightPath = {
  width: 5.6, length: 16,
  pathFrame(s, p, tan, side) {
    p.set(0, 0, -s);
    tan.set(0, 0, -1);
    side.set(1, 0, 0);
  },
};

test('the observatory and dial carry their cliffs, forest and waterfall together', async () => {
  const garden = skyGarden(await gardenKit(), straightPath);
  function island(idx, name) {
    const seg = { idx, group: new Group(), bobbers: [], disposables: [] };
    garden.place(seg);
    const obj = seg.group.getObjectByName(name);
    assert.ok(seg.bobbers.some(b => b.obj === obj));
    assert.equal(obj.getObjectByName('crag').material.name, 'Basalt');
    assert.equal(obj.getObjectByName('grove').material.name, 'Mountain forest');
    return obj.getObjectByName('cascade');
  }
  const first = island(1, 'Observatory');
  const second = island(8, 'Star dial');
  assert.notEqual(first, second);
  assert.equal(first.geometry, second.geometry);
  assert.equal(first.material, second.material);
  assert.equal(first.material.forceSinglePass, true);
  first.geometry.computeBoundingBox();
  const { min, max } = first.geometry.boundingBox;
  assert.ok(min.y < -20 && max.y > 0);
  assert.ok(min.z < 0 && max.z > 0);
  garden.update(4);
  assert.equal(second.material.uniforms.time.value, 4);
  garden.update(0);
  assert.equal(first.material.uniforms.time.value, 0);
});

test('the star dial turns about its bearings without crossing the central jewel', async () => {
  const garden = skyGarden(await gardenKit(), straightPath);
  const seg = { idx: 8, group: new Group(), bobbers: [], disposables: [] };
  garden.place(seg);
  const wheel = seg.dial;
  assert.equal(wheel.parent.name, 'Star dial');
  assert.equal(wheel.parent.getObjectByName('orbit-wheel'), wheel);
  const p = new Vector3();
  // Rotation around X preserves the distance to the wheel centre. The star
  // and the hour lights are on the same mesh, inside and outside this shell.
  for (const part of [wheel, wheel.parent.getObjectByName('orbit-star')]) {
    const { position } = part.geometry.attributes;
    let inner = 0, outer = 0;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      if (part !== wheel) p.sub(wheel.position);
      const r = p.length();
      if (part === wheel) assert.ok(r > 3.5 && r < 4);
      else if (r < 3.4) inner++;
      else if (r > 4.1) outer++;
      else assert.fail('a light is in the sweep of the wheel');
    }
    if (part !== wheel) assert.ok(inner && outer);
  }
});

test('water follows both channel beds and clears the rock at the lip', async () => {
  const cliff = (await gardenKit()).getObjectByName('crag');
  cliff.material.side = DoubleSide;
  const water = cascade({ value: 0 }, cliff.userData);
  const { position, uv, flow } = water.geometry.attributes;
  const ray = new Raycaster(), start = new Vector3(), end = new Vector3();
  const down = new Vector3(0, -1, 0);
  const outlets = [0, 0];
  for (let i = 0; i < position.count; i++) {
    // Follow the centre and both edges of each jet through the bend.
    // Columns are contiguous and the time coordinate resets at the start.
    if (flow.getY(i) || ![0, .5, 1].includes(uv.getX(i))) continue;
    const t = uv.getY(i);
    if (t > .85) continue;
    end.fromBufferAttribute(position, i);
    if (t === 0) {
      outlets[end.z > 0 ? 0 : 1]++;
      // Compare horizontal travel in metres per second across the rim.
      const speed = j => {
        start.fromBufferAttribute(position, j);
        return Math.hypot(end.x - start.x, end.z - start.z) / Math.abs(uv.getY(j));
      };
      assert.ok(Math.abs(speed(i-1) - speed(i+1)) < .08, 'continuous launch speed');
    }
    if (t < 0) {
      ray.set(start.set(end.x, 4, end.z), down);
      ray.far = 6;
      const [bed] = ray.intersectObject(cliff, false);
      assert.ok(bed && end.y > bed.point.y && end.y - bed.point.y < .11,
        `channel floor must be within 11 cm of water vertex ${i}`);
    }
    if (i === 0 || uv.getY(i-1) >= t) continue;
    start.fromBufferAttribute(position, i-1);
    ray.far = end.distanceTo(start);
    ray.set(start, end.sub(start).normalize());
    assert.equal(ray.intersectObject(cliff, false).length, 0, `rock crossing at vertex ${i}`);
  }
  assert.deepEqual(outlets, [12, 12]);
});

test('missing channel guides leave the rest of the garden usable', async (t) => {
  const scene = await gardenKit();
  delete scene.getObjectByName('crag').userData.sideOutlet;
  const warn = t.mock.method(console, 'warn', () => {});
  const garden = skyGarden(scene, straightPath);
  const seg = { idx: 1, group: new Group(), bobbers: [], disposables: [] };
  garden.place(seg);
  assert.ok(seg.group.getObjectByName('Observatory'));
  assert.equal(seg.group.getObjectByName('cascade'), undefined);
  assert.match(warn.mock.calls[0].arguments[0], /without waterfalls/);
});

test('the full sweep of the sails clears the mill, balcony and grove', async () => {
  const scene = await loadKit('sky-landmarks');
  const seg = { idx: 2, group: new Group(), bobbers: [] };
  skyLandmarks(scene, straightPath)(seg);
  const { position: axle, geometry: rotor } = seg.sails;
  // Rotating around Z preserves radius and depth. Enclose the blades
  // in a cylinder, excluding the hub that connects them to the axle.
  const p = new Vector3(), gap = .05;
  let radius = 0, front = -Infinity, back = Infinity;
  const blades = rotor.attributes.position;
  for (let i = 0; i < blades.count; i++) {
    p.fromBufferAttribute(blades, i);
    const r = Math.hypot(p.x, p.y);
    if (r < .5) continue;
    radius = Math.max(radius, r);
    front = Math.max(front, p.z);
    back = Math.min(back, p.z);
  }
  assert.ok(radius > 7);
  const box = new Box3(), pivot = new Vector3();
  for (const part of seg.sails.parent.children) {
    if (part === seg.sails) continue;
    const { attributes, index } = part.geometry;
    for (let i = 0; i < index.count; i += 3) {
      box.makeEmpty();
      let reach = 0, sway = 0;
      for (let j = i; j < i+3; j++) {
        const k = index.getX(j);
        p.fromBufferAttribute(attributes.position, k);
        if (attributes._flex) {
          pivot.fromBufferAttribute(attributes._pivot, k);
          sway = Math.max(sway, MAX_WIND * Math.abs(attributes._flex.getX(k)) * p.distanceTo(pivot));
        }
        p.sub(axle);
        reach = Math.max(reach, Math.hypot(p.x, p.y));
        box.expandByPoint(p);
      }
      box.expandByScalar(sway);
      if (reach < .5 || box.max.z < back-gap || box.min.z > front+gap) continue;
      // Project the triangle's bounds onto the plane of rotation.
      box.min.z = box.max.z = 0;
      assert.ok(box.distanceToPoint(p.set(0, 0, 0)) > radius+gap, part.name);
    }
  }
});

test('floating landmarks use shared geometry and repeat beyond the entrance', async t => {
  const scene = await loadKit('sky-landmarks');
  const maps = { limestoneColor: new Texture(), limestoneRough: new Texture(),
    rockNormal: new Texture(), foundry: new Texture() };
  for (const material of new Set(scene.children.map(o => o.material))) finishProp(material, maps);
  const options = {
    length: 16,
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
  for (const [idx, name] of [[2, 'mill'], [3, 'balloon'], [5, 'aqueduct'], [10, 'balloon'], [17, 'aqueduct']]) {
    const { group, bobbers } = segment(idx);
    const obj = group.children[0];
    assert.equal(obj.name, name);
    if (name === 'balloon') {
      const basket = obj.getObjectByName('basket');
      assert.equal(basket.material.bumpMap, maps.foundry);
      assert.equal(basket.material.name, 'Willow');
      assert.ok(obj.getObjectByName('basket-metal').isMesh);
      const flame = obj.getObjectByName('burner');
      assert.ok(flame.material.isMeshBasicMaterial && flame.material.vertexColors);
      const { color } = flame.geometry.attributes;
      const warmth = Array.from({ length: color.count }, (_, i) => color.getX(i) - color.getZ(i));
      assert.ok(warmth.some(n => n > .3) && warmth.some(n => n < -.3));
    } else {
      const stone = obj.children.find(o => o.name === name).material;
      assert.equal(stone.map, maps.limestoneColor);
      assert.equal(stone.normalMap, maps.rockNormal);
      assert.equal(stone.roughnessMap, maps.limestoneRough);
      assert.equal(obj.getObjectByName(name + '-copper').material.bumpMap, maps.foundry);
      const cliff = obj.getObjectByName(name + '-crag');
      const trees = obj.getObjectByName(name + '-grove');
      assert.equal(cliff.material.name, 'Basalt');
      assert.equal(trees.material.name, 'Mountain forest');
      assert.equal(cliff.geometry.attributes.uv.count, cliff.geometry.attributes.position.count);
    }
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
