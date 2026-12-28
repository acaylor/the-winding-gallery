// The Blender kit is shared between segments. Instance buffers and placement
// belong to a segment, while the source meshes live for the entire walk.
import * as THREE from 'three';
import { seededRand } from './gallery-math.js';

// Sheets of falling water spill from the island lip. The first metre turns
// outwards over the ledge. The long tail widens and breaks up into spray.
function cascade(time) {
  const geometry = new THREE.PlaneGeometry(1, 1, 1, 32);
  const material = new THREE.ShaderMaterial({
    uniforms: { time },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        float t = 1. - uv.y;
        vec3 p = vec3(position.x * (1. + t*t), -t*t*24., 3.2 * (1. - exp(-9.*t)) + t);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float time;
      void main() {
        float t = 1. - vUv.y;
        float u = vUv.x + .025*sin(t*14. + time*1.8);
        float flow = t*34. - time*5.;
        float strands = sin(u*81.+sin(flow))*.085 + .12*sin(u*29.+.45*sin(flow*.72));
        strands += .08*sin(u*132. + sin(u*16.)*9. + flow);
        strands += .05*sin(flow*2.7 + sin(u*25.)*3.);
        float a = smoothstep(.0,.17,min(u,1.-u)) * (1.-smoothstep(.08,1.,t));
        vec3 water = mix(vec3(.23,.42,.94),vec3(.82,.95,1.),.58+strands);
        gl_FragColor = vec4(water, a*(.43+strands));
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(geometry, material);
}

// Thin, faceted paper shells. Each segment has a small seeded group, carried
// by the same slow lift as the floating islands. The base burns hottest.
function lanternShell() {
  const profile = [[.16,0],[.27,.24],[.28,.62],[.22,.75],[.02,.81]];
  const geometry = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 8);
  const colors = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    const y = geometry.attributes.position.getY(i);
    colors.push(3.8-y*3., 1.28-y*1.43, .38-y*.46);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return new THREE.Mesh(geometry, material);
}

const planting = ['footlight', 'shade', 'foliage-0', 'foliage-1', 'petals-0', 'petals-1'];
const requiredParts = [
  'observatory', 'windows', 'meridian', 'crag', 'grove', 'orbit', 'orbit-star',
  'arch-tracery', 'arch-drops', ...planting,
];

export function skyGarden(kit, { pathFrame, width, length, mossMap, mossNormal, limestoneColor, glowTex }) {
  if (!kit) return null;
  // Validate the entire kit before changing materials or streaming the first segment.
  const meshes = new Map();
  for (const name of requiredParts) {
    const mesh = kit.getObjectByName(name);
    if (!mesh?.isMesh || !mesh.geometry || !mesh.material?.isMeshStandardMaterial) {
      console.warn(`Missing or invalid sky-garden mesh "${name}". Continuing without the garden.`);
      return null;
    }
    meshes.set(name, mesh);
  }
  const part = name => meshes.get(name);
  part('observatory').material.map = limestoneColor;
  part('observatory').material.color.setScalar(2.25);
  const rock = part('crag').material;
  rock.map = mossMap;
  rock.color.setScalar(3.4);
  rock.normalMap = mossNormal;
  rock.normalScale.setScalar(.7);
  const light = new THREE.MeshBasicMaterial({ vertexColors: true,
    color: new THREE.Color(2.3, 1.69, 1.13) });
  for (const name of ['windows', 'shade', 'arch-drops', 'orbit-star']) part(name).material = light;
  const bloom = part('petals-0').material;
  bloom.emissive.setHex(0x7c58e7);
  bloom.emissiveIntensity = .24;
  const p = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const time = { value: 0 };
  const falls = cascade(time);
  const shell = lanternShell();
  const glow = new THREE.SpriteMaterial({
    map: glowTex, color: 0xff852d, transparent: true, opacity: .6,
    depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  });

  function skyLights(seg, start) {
    const rng = seededRand(seg.idx * 97 + 919);
    const count = seg.idx % 3 === 1 ? 5 : 2;
    for (let i = 0; i < count; i++) {
      pathFrame(start + length*rng(), p, tan, side);
      const lantern = shell.clone();
      const sign = (seg.idx + i) % 2 ? 1 : -1;
      lantern.position.copy(p).addScaledVector(side, sign*(10+rng()*19));
      lantern.position.y += rng()*14 + 1;
      const halo = new THREE.Sprite(glow);
      halo.position.y = .35;
      halo.scale.setScalar(2.8);
      lantern.add(halo);
      lantern.scale.setScalar(.46+rng()*.58);
      lantern.rotation.z = rng()*.32-.16;
      seg.group.add(lantern);
      seg.bobbers.push({ obj: lantern, base: lantern.position.y, amp: .74, phase: rng()*6 });
    }
  }

  function arch() {
    const g = new THREE.Group();
    g.add(part('arch-tracery').clone(), part('arch-drops').clone());
    return g;
  }

  function tower(seg, s) {
    pathFrame(s, p, tan, side);
    const spire = new THREE.Group();
    const observatory = seg.idx % 14 === 1;
    spire.name = observatory ? 'Observatory' : 'Star dial';
    const parts = observatory ? ['observatory','windows','meridian'] : ['orbit','orbit-star'];
    for (const name of ['crag', 'grove', ...parts]) {
      const mesh = part(name).clone();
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
    for (const [angle, w] of [[.36,1.6],[.52,.56],[2.58,1.2]]) {
      const sheet = falls.clone();
      sheet.position.set(Math.sin(angle)*6, -.24, Math.cos(angle)*6);
      sheet.rotation.y = angle;
      sheet.scale.x = w;
      sheet.frustumCulled = false;
      spire.add(sheet);
    }
    seg.group.add(spire);
    seg.bobbers.push({ obj: spire, base: spire.position.y, amp: .36, phase: s });
  }

  function place(seg) {
    const rng = seededRand(seg.idx*541+411);
    const start = seg.idx*length;
    if (seg.idx % 7 === 1) tower(seg, start + length/2);
    if (seg.idx > 0) skyLights(seg, start);

    // Coarse LOD excludes individual petals and blades in the distance.
    const meadow = new THREE.Group();
    const batches = new Map();
    for (const name of planting) {
      const proto = part(name);
      const lamp = name === 'footlight' || name === 'shade';
      const mesh = new THREE.InstancedMesh(proto.geometry, proto.material, lamp ? 8 : 24);
      mesh.name = name;
      mesh.count = 0;
      mesh.receiveShadow = !lamp;
      batches.set(name, mesh);
      (lamp ? seg.group : meadow).add(mesh);
      seg.disposables.push(mesh);
    }
    function add(name) {
      const mesh = batches.get(name);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count++, dummy.matrix);
    }
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 12; j++) {
        const s = start + (j+.5)*length/12;
        pathFrame(s, p, tan, side);
        const angle = Math.atan2(-tan.x,-tan.z);
        if (j % 3 === 0) {
          dummy.position.copy(p).addScaledVector(side, sign*(width/2+.16));
          dummy.position.y += .16;
          dummy.rotation.set(0, angle, 0);
          dummy.scale.setScalar(.84);
          add('footlight');
          add('shade');
        }
        if (rng() < .15) continue;
        dummy.position.copy(p).addScaledVector(side, sign*(width/2-.17+rng()*.22));
        dummy.position.y += .09;
        dummy.rotation.set(0, angle + rng()*.25 - .125 + (sign < 0 ? Math.PI : 0), 0);
        dummy.scale.set(1 + rng()*.42, .54 + rng()*.86, .88 + rng()*.33);
        const variant = rng() < .5 ? 0 : 1;
        add('foliage-'+variant);
        if (rng() < .78) add('petals-'+variant);
      }
    }
    seg.group.add(meadow);
    seg.meadow = meadow;
    seg.center = p.clone();
    pathFrame(start+length/2, seg.center, tan, side);
  }
  return { place, arch, update(t) { time.value = t; } };
}

// A separate kit keeps the bridge garden available if these assets fail to load.
export function skyLandmarks(kit, { pathFrame, length, limestoneColor }) {
  if (!kit) return null;
  const parts = {
    balloon: ['balloon', 'burner'],
    mill: ['mill', 'mill-windows', 'sails'],
    aqueduct: ['aqueduct', 'beacons'],
  };
  const models = {};
  const light = new THREE.MeshBasicMaterial({
    vertexColors: true, color: new THREE.Color(2.4, 1.58, .95),
  });
  for (const [name, names] of Object.entries(parts)) {
    const model = new THREE.Group();
    model.name = name;
    for (const part of names) {
      const mesh = kit.getObjectByName(part);
      if (!mesh?.isMesh || !mesh.geometry?.attributes.color || !mesh.material?.isMeshStandardMaterial) {
        console.warn(`Missing or invalid landmark "${part}". Continuing without the landmarks.`);
        return null;
      }
      const copy = mesh.clone();
      copy.castShadow = copy.receiveShadow = false;
      if (['burner', 'mill-windows', 'beacons'].includes(part)) copy.material = light;
      else if (part === 'aqueduct' || part === 'mill') {
        copy.material.map = limestoneColor;
        copy.material.color.setScalar(3.05);
      } else copy.material.color.setScalar(part === 'balloon' ? 1.72 : 1.25);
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
