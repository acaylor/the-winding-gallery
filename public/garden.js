// The Blender kit is shared between segments. Instance buffers and placement
// belong to a segment, while the source meshes live for the entire walk.
import * as THREE from 'three';
import { seededRand } from './gallery-math.js';
import { borderLayout, LAMP_SEAT } from './borders.js';
import { footlightGlass } from './footlights.js';
import { detailLevel, MEADOW_DETAIL, MEADOW_BLEND, HORIZON,
  FOOTLIGHT_DETAIL, FOOTLIGHT_BLEND, FOOTLIGHT_CENTRE } from './scenery.js';
import { cascade } from './waterfall.js';

const plants = ['groundcover-0', 'foliage-0', 'foliage-1', 'petals-0', 'petals-1'];
const planting = ['footlight', 'shade', ...plants];
const levels = ['footlight', ...plants];
const requiredParts = [
  'observatory', 'windows', 'meridian', 'crag', 'grove', 'orbit-stone', 'orbit', 'orbit-wheel', 'orbit-star',
  'arch-tracery', 'arch-drops', ...planting, ...levels.map(name => 'far-' + name),
];

// Both sky kits use vertex colours. Optional wind data comes in pairs
// and must cover every vertex, including the simplified meshes.
function validSkyMesh(mesh) {
  if (!mesh?.isMesh || !mesh.material?.isMeshStandardMaterial) return false;
  const { position, normal, color, uv, _pivot, _flex } = mesh.geometry?.attributes ?? {};
  if (position?.itemSize !== 3 || position.count < 3) return false;
  const matches = (attr, size) => attr?.itemSize === size && attr.count === position.count;
  return matches(normal, 3) && (matches(color, 3) || matches(color, 4)) &&
    (!uv || matches(uv, 2)) &&
    ((!_pivot && !_flex) || (matches(_pivot, 3) && matches(_flex, 1)));
}

// Keep a conservative set of patches for each level. The shader can then
// blend individual stems, including at the ends of a 16 m bed. Each batch
// contains at most 24 patches, so its visibility fits in one bit mask.
function patchVisibility(near, far, origin) {
  const patches = [];
  for (const mesh of [near,far]) {
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    mesh.computeBoundingSphere();
  }
  const bounds = near.geometry.boundingSphere.clone().union(far.geometry.boundingSphere);
  for (let i = 0; i < near.count; i++) {
    const matrix = new THREE.Matrix4(), color = new THREE.Color();
    near.getMatrixAt(i,matrix);
    near.getColorAt(i,color);
    const sphere = bounds.clone().applyMatrix4(matrix).translate(origin);
    patches.push({ matrix, color, sphere });
  }
  function compact(mesh, mask) {
    let n = 0;
    for (let i = 0; i < patches.length; i++) {
      if (!(mask & (1 << i))) continue;
      mesh.setMatrixAt(n,patches[i].matrix);
      mesh.setColorAt(n++,patches[i].color);
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }
  let lastNear = -1, lastFar = -1;
  return (eye, low, frustum) => {
    let detail = 0, coarse = 0;
    for (let i = 0; i < patches.length; i++) {
      const { sphere } = patches[i];
      if (frustum && !frustum.intersectsSphere(sphere)) continue;
      const d = sphere.center.distanceTo(eye);
      if (d - sphere.radius >= HORIZON) continue;
      if (!low && d - sphere.radius < MEADOW_DETAIL) detail |= 1 << i;
      if (low || d + sphere.radius > MEADOW_BLEND) coarse |= 1 << i;
    }
    if (detail !== lastNear) compact(near,detail);
    if (coarse !== lastFar) compact(far,coarse);
    lastNear = detail;
    lastFar = coarse;
  };
}

export function skyGarden(kit, { pathFrame, width, length, fog }) {
  if (!kit) return null;
  // Validate the entire kit before changing materials or streaming the first segment.
  const meshes = new Map();
  for (const name of requiredParts) {
    const mesh = kit.getObjectByName(name);
    if (!validSkyMesh(mesh)) {
      console.warn(`Missing or invalid sky-garden mesh "${name}". Continuing without the garden.`);
      return null;
    }
    meshes.set(name, mesh);
  }
  const part = name => meshes.get(name);
  for (const name of levels) {
    const distance = name === 'footlight' ? FOOTLIGHT_DETAIL : MEADOW_DETAIL;
    detailLevel(part(name).geometry, distance);
    detailLevel(part('far-'+name).geometry, -distance);
  }
  const light = new THREE.MeshBasicMaterial({ vertexColors: true,
    color: new THREE.Color(2.3, 1.69, 1.13) });
  fog?.(light);
  for (const name of ['windows', 'arch-drops', 'orbit-star']) part(name).material = light;
  part('shade').material = footlightGlass();
  fog?.(part('shade').material);
  part('foliage-0').material.color.setScalar(1.18);
  part('petals-0').material.color.setScalar(1.24);
  const p = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const time = { value: 0 };
  const falls = cascade(time, part('crag').userData);

  function arch() {
    const g = new THREE.Group();
    const drops = part('arch-drops').clone();
    drops.userData.aoSolid = true;
    g.add(part('arch-tracery').clone(), drops);
    return g;
  }

  function tower(seg, s) {
    pathFrame(s, p, tan, side);
    const spire = new THREE.Group();
    const observatory = seg.idx % 14 === 1;
    spire.name = observatory ? 'Observatory' : 'Star dial';
    const parts = observatory ? ['observatory','windows','meridian'] : ['orbit-stone','orbit','orbit-wheel','orbit-star'];
    for (const name of ['crag', 'grove', ...parts]) {
      const mesh = part(name).clone();
      if (name === 'orbit-wheel') {
        mesh.position.y = 7.2; // axis height in sky_dial.py
        seg.dial = mesh;
      }
      mesh.castShadow = false;
      spire.add(mesh);
    }
    spire.position.copy(p).addScaledVector(side, observatory ? -39 : 39);
    spire.position.y += 5;
    spire.rotation.y = Math.atan2(-side.x, -side.z) + (observatory ? Math.PI : 0);
    // The gatehouse vista is composed from the very start of the walk.
    if (seg.idx === 1) {
      spire.position.set(-15, 8, -55);
      spire.rotation.y = .23;
    }
    if (falls) spire.add(falls.clone());
    seg.group.add(spire);
    seg.bobbers.push({ obj: spire, base: spire.position.y, amp: .36, phase: s });
  }

  function place(seg) {
    const rng = seededRand(seg.idx*541+411);
    const cover = seededRand(seg.idx*919+97);
    const start = seg.idx*length;
    if (seg.idx % 7 === 1) tower(seg, start + length/2);

    // Both detail levels start with the same transforms and colors.
    seg.footlights = [];
    const meadow = new THREE.Group(), lamps = new THREE.Group();
    pathFrame(start+length/2, meadow.position, tan, side);
    lamps.position.copy(meadow.position);
    (seg.road || seg.group).add(meadow,lamps);
    const { bays, center, curb, post } = seg.border || borderLayout(seg.idx,length,width);
    const lampCount = bays.filter(bay => bay.lamp).length;
    const batches = new Map();
    for (const name of planting) {
      const proto = part(name);
      const lamp = name === 'footlight' || name === 'shade';
      const mesh = new THREE.InstancedMesh(proto.geometry, proto.material, lamp ? lampCount : bays.length);
      mesh.name = name;
      mesh.count = 0;
      mesh.receiveShadow = name !== 'shade';
      // The opaque diffuser hides the plants behind it in the AO prepass.
      if (name === 'shade') mesh.userData.aoSolid = true;
      batches.set(name, mesh);
      (lamp ? lamps : meadow).add(mesh);
      seg.disposables.push(mesh);
    }
    const tint = new THREE.Color();
    function add(name, color) {
      const mesh = batches.get(name);
      dummy.updateMatrix();
      if (color) mesh.setColorAt(mesh.count, color);
      mesh.setMatrixAt(mesh.count++, dummy.matrix);
    }
    const end = new THREE.Vector3();
    for (const { a, b, s, sign, lamp } of bays) {
      if (lamp) {
        pathFrame(s,p,tan,side);
        dummy.position.copy(p).addScaledVector(side,sign*curb).sub(lamps.position);
        dummy.position.y += LAMP_SEAT;
        dummy.rotation.set(0,Math.atan2(-tan.x,-tan.z),0);
        dummy.scale.setScalar(.84);
        add('footlight');
        add('shade');
        seg.footlights.push(new THREE.Vector3(0,FOOTLIGHT_CENTRE,0).applyMatrix4(dummy.matrix).add(lamps.position));
      }
      // Cut the planting back from the large keeper's lamp. Its stone
      // footing occupies the whole width of this side of the bed.
      let from = a, to = b;
      if (post && sign === post.sign) {
        if (s < post.s) to = Math.min(to,post.s-.42);
        else from = Math.max(from,post.s+.42);
      }
      if (to-from < .32) continue;
      // Fit both layers to the grade and length of the planted strip.
      pathFrame(from,p,tan,side);
      p.addScaledVector(side,sign*center);
      pathFrame(to,end,tan,side);
      end.addScaledVector(side,sign*center);
      const span = tan.subVectors(end,p).length();
      tan.normalize();
      dummy.position.lerpVectors(p,end,.5).sub(meadow.position);
      dummy.position.y += .072;
      const pitch = Math.asin(tan.y), yaw = Math.atan2(-tan.x,-tan.z);
      dummy.rotation.set(pitch,yaw,0,'YXZ');
      if (cover()<.5) dummy.rotateY(Math.PI);
      dummy.scale.set(.84+cover()*.2,.75+cover()*.59,span*(.68+cover()*.1));
      add('groundcover-0',tint.setRGB(.76+cover()*.42,.74+cover()*.32,.84));

      if (rng() < .15 || span < .48) continue;
      dummy.position.addScaledVector(side,(rng()-.5)*.032);
      dummy.rotation.set(pitch,yaw,0,'YXZ');
      dummy.rotateY((rng()-.5)*.05 + (sign < 0 ? Math.PI : 0));
      dummy.scale.set(.6+rng()*.094,.74+rng()*.73,span*(.61+rng()*.08));
      const variant = rng() < .5 ? 0 : 1;
      const warm = rng();
      add('foliage-'+variant, tint.setRGB(.78 + warm*.52, .88 + warm*.18, 1.11 - warm*.36));
      if (rng() < .77) add('petals-'+variant, tint.setRGB(1.21 - warm*.52, .92, .78 + warm*.42));
    }
    const coarse = new THREE.Group();
    meadow.add(coarse);
    function simpler(name, parent) {
      const near = batches.get(name);
      const far = new THREE.InstancedMesh(part('far-'+name).geometry, near.material, 0);
      far.name = 'far-'+name;
      // Lamps always draw as a complete row. Plant batches are compacted
      // independently, so each needs its own copy of the instance data.
      far.instanceMatrix = name === 'footlight' ? near.instanceMatrix : near.instanceMatrix.clone();
      far.instanceColor = near.instanceColor?.clone() ?? null;
      far.count = near.count;
      far.receiveShadow = true;
      parent.add(far);
      seg.disposables.push(far);
      return far;
    }
    const cull = plants.map(name => patchVisibility(batches.get(name),simpler(name,coarse),meadow.position));
    const farBody = simpler('footlight',lamps);
    seg.updateMeadow = (eye, low, frustum) => {
      const d = meadow.position.distanceTo(eye);
      // Keep each draw until every lamp in the row has finished blending.
      // The shared glass is always present.
      batches.get('footlight').visible = !low && seg.footlights.some(p =>
        p.distanceToSquared(eye) < FOOTLIGHT_DETAIL**2);
      farBody.visible = low || seg.footlights.some(p =>
        p.distanceToSquared(eye) > FOOTLIGHT_BLEND**2);
      meadow.visible = d < HORIZON + length/2 + width/2;
      if (!meadow.visible) return;
      for (const update of cull) update(eye,low,frustum);
    };
  }
  return { place, arch, update(t) { time.value = t; } };
}

// A separate kit keeps the bridge garden available if these assets fail to load.
export function skyLandmarks(kit, { pathFrame, length, fog }) {
  if (!kit) return null;
  const parts = {
    balloon: ['balloon', 'basket', 'basket-metal', 'burner'],
    mill: ['mill', 'mill-copper', 'mill-windows', 'sails', 'mill-crag', 'mill-grove'],
    aqueduct: ['aqueduct', 'aqueduct-copper', 'beacons', 'aqueduct-crag', 'aqueduct-grove'],
  };
  const models = {};
  const light = new THREE.MeshBasicMaterial({
    vertexColors: true, color: new THREE.Color(2.4, 1.58, .95),
  });
  fog?.(light);
  for (const [name, names] of Object.entries(parts)) {
    const model = new THREE.Group();
    model.name = name;
    for (const part of names) {
      const mesh = kit.getObjectByName(part);
      if (!validSkyMesh(mesh)) {
        console.warn(`Missing or invalid landmark "${part}". Continuing without the landmarks.`);
        return null;
      }
      const copy = mesh.clone();
      copy.castShadow = copy.receiveShadow = false;
      if (['burner', 'mill-windows', 'beacons'].includes(part)) copy.material = light;
      else if (part === 'balloon' || part === 'sails') {
        copy.material.color.setScalar(part === 'balloon' ? 1.72 : 1.25);
      }
      if (part === 'sails') copy.position.set(0, 7.8, 3.4);
      model.add(copy);
    }
    models[name] = model;
  }

  // Compose the entrance between the observatory, title and first frame.
  const opening = new Map([
    [2, { name: 'mill', position: [57, 4.5, -42], yaw: -.89, scale: .81 }],
    [3, { name: 'balloon', position: [2.8, 12, -54], yaw: .54, scale: 1.06 }],
    [5, { name: 'aqueduct', position: [-29, 6, -99], yaw: .72, scale: .96 }],
    [6, { name: 'balloon', position: [49, 20, -86], yaw: -.2, scale: .7 }],
  ]);
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  const tangent = new THREE.Vector3(), side = new THREE.Vector3();

  return function place(seg) {
    const { idx } = seg;
    const view = opening.get(idx);
    const island = idx % 6 === 5;
    const flight = idx % 4 === 2;
    if (!view && !island && !flight) return;
    const name = view?.name ?? (flight ? 'balloon' : idx % 12 === 5 ? 'aqueduct' : 'mill');
    const obj = models[name].clone();
    const rng = seededRand(idx * 953 + 37);
    if (view) {
      obj.position.fromArray(view.position);
      obj.rotation.y = view.yaw;
      obj.scale.setScalar(view.scale);
    } else {
      // Use the broad direction of travel so a sharp bend can't swing the
      // islands over the path. Place them opposite the nearest garden tower.
      const s = (idx + .5) * length;
      pathFrame(s - 36, from, tangent, side);
      pathFrame(s + 36, to, tangent, side);
      tangent.subVectors(to, from).setY(0).normalize();
      side.set(-tangent.z, 0, tangent.x);
      const bank = Math.round((idx - 1) / 7) % 2 ? -1 : 1;
      const offset = flight ? 17 + rng()*13 : 53 + rng()*9;
      obj.position.lerpVectors(from, to, .5).addScaledVector(side, bank * offset);
      obj.position.y += flight ? 13 + rng()*9 : rng()*8 - 2;
      obj.scale.setScalar(flight ? .68 + rng()*.54 : .88 + rng()*.21);
      obj.rotation.y = Math.atan2(-tangent.x, -tangent.z) - bank * .8;
    }
    if (name === 'mill') seg.sails = obj.getObjectByName('sails');
    seg.group.add(obj);
    seg.bobbers.push({
      obj, base: obj.position.y, amp: name === 'balloon' ? 1.06 : .34, phase: rng()*6,
    });
  };
}
