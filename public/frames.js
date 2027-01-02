// Dimensions are in metres. A photograph stays at z = 0, with its own
// unlit material and raycast target. All the joinery fits around that opening.
import * as THREE from 'three';
import { seededRand } from './gallery-math.js';
import { weatherMetal, wgShaderTag } from './finishes.js';

const tau = 2 * Math.PI;

// Build each finish in a single indexed mesh. Rows run clockwise from
// the top left, so a profile moving inward faces the visitor.
class Surface {
  positions = [];
  colors = [];
  uv = [];
  indices = [];

  point(x, y, z, light, u = x/.56, v = y/.56) {
    this.positions.push(x, y, z);
    this.colors.push(light, light, light);
    this.uv.push(u, v);
    return this.positions.length / 3 - 1;
  }

  join(a, b, wrap = false) {
    for (let i = 0; i < a.length - (wrap ? 0 : 1); i++) {
      const j = (i+1) % a.length;
      this.indices.push(a[i], b[i], a[j], a[j], b[i], b[j]);
    }
  }

  // Run the UVs along each rail. Split the normals at the mitres.
  rails(w, h, profile, grain = .56) {
    for (let side = 0; side < 4; side++) {
      let previous, distance = 0;
      for (const [u, z, shade] of profile) {
        const x = w/2 + u, y = h/2 + u;
        const [ax, ay, bx, by] = [
          [-x, y, x, y], [x, y, x, -y], [x, -y, -x, -y], [-x, -y, -x, y],
        ][side];
        if (previous) distance += Math.hypot(u - previous.u, z - previous.z);
        const a = distance/.56 + .19*side, b = Math.hypot(bx-ax, by-ay)/grain;
        const row = [this.point(ax, ay, z, shade, a, 0), this.point(bx, by, z, shade, a, b)];
        if (previous) this.join(previous.row, row);
        previous = { row, u, z };
      }
    }
  }

  // Turn a profile around the local Z axis. A ring can end in a single
  // central vertex, as on a screw head or the boss of the compass.
  turn(x, y, z, profile, count, facing = 1) {
    let previous;
    for (const [r, dz, shade] of profile) {
      if (!r) {
        const hub = this.point(x, y, z + facing*dz, shade);
        for (let i = 0; i < count; i++) this.indices.push(previous[i], hub, previous[(i+1)%count]);
        return;
      }
      const row = [];
      for (let i = 0; i < count; i++) {
        const angle = tau*i/count;
        row.push(this.point(x + facing*r*Math.sin(angle), y + r*Math.cos(angle), z + facing*dz, shade));
      }
      if (previous) this.join(previous, row, true);
      previous = row;
    }
  }

  screw(x, y, z, facing) {
    this.turn(x, y, z, [[.015, 0, .19], [.013, .004, .95], [.01, .005, .69], [0, .005, .65]], 12, facing);
    const a = 37*x + 14*y, c = Math.cos(a), s = Math.sin(a);
    const end = l => [-.0016, .0016].map(t =>
      this.point(x + facing*(l*c-t*s), y + l*s+t*c, z + facing*.0055, .035));
    this.join(end(-.009), end(.009));
  }

  // Closed, chamfered fittings with a narrow highlight on each edge.
  bar(x, y, z, w, h, d) {
    const bevel = Math.min(.004, d/4);
    let previous;
    for (const sign of [-1, 1]) {
      for (const cap of [sign < 0, sign > 0]) {
        const u = w/2 - (cap ? bevel : 0), v = h/2 - (cap ? bevel : 0);
        const depth = z + sign*(d/2 - (cap ? 0 : bevel));
        const ring = [[-u,v],[u,v],[u,-v],[-u,-v]]
          .map(([a,b]) => this.point(x+a,y+b,depth,cap ? .53 : .82));
        if (previous) this.join(previous,ring,true);
        if (cap) {
          const [a,b,c,d] = ring;
          if (sign > 0) this.indices.push(a,c,b, a,d,c);
          else this.indices.push(a,b,c, a,c,d);
        }
        previous = ring;
      }
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
}

// Offset outwards from the sight edge, depth and amount of exposed gold.
// The deep cove takes the pressed laurel corners and the string of beads.
const molding = [
  [.005,-.055,.18], [.128,-.055,.39], [.139,-.053,.6], [.144,-.047,.72],
  [.144,-.041,.34], [.137,-.038,.1], [.137,.036,.14], [.14,.04,.87],
  [.14,.047,.8], [.137,.051,.42], [.132,.051,.18], [.131,.047,.09],
  [.124,.047,.18], [.121,.056,.68], [.116,.067,.98], [.109,.072,.94],
  [.105,.072,.83], [.101,.069,.46], [.099,.062,.15], [.096,.055,.09],
  [.091,.046,.055], [.077,.043,.079], [.059,.044,.085], [.051,.048,.2],
  [.047,.057,.64], [.043,.062,.95], [.036,.062,.86], [.032,.057,.36],
  [.03,.048,.11], [.026,.043,.065], [.017,.043,.14], [.014,.047,.94],
  [.009,.046,1], [.005,.041,.65], [.001,.015,.46], [0,0,.26], [0,-.033,.11],
];

function beads(metal, w, h) {
  // Pressed half pearls along the trough, clear of the corner sprays.
  for (const vertical of [false, true]) {
    const length = (vertical ? h : w) - .32;
    const count = Math.floor(length/.038);
    for (const sign of [-1, 1]) {
      const across = sign*((vertical ? w : h)/2+.074);
      for (let i = 0; i < count; i++) {
        const along = length*((i+.5)/count - .5);
        metal.turn(vertical ? across : along, vertical ? along : across, .042,
          [[.014, 0, .22], [.012, .009, .68], [.007, .013, .84], [0, .014, .96]], 10);
      }
    }
  }
}

function back(wood, metal, w, h) {
  // Rebated boards meet in shallow V grooves. Vary the cut and stain of
  // each board, and let the wooden surround cover their ends.
  const count = Math.ceil(w/.32);
  const rand = seededRand(713 + Math.round(w*100));
  for (let i = 0; i < count; i++) {
    const x = w*(i/count-.5), width = w/count;
    const u = rand(), v = rand(), tint = .79 + rand()*.24;
    const row = (dx, z, shade) => [h/2, -h/2].map(y =>
      wood.point(x + dx, y, z, shade*tint, u + dx/.58, v + y/1.68));
    const a = row(0, -.021, .23), b = row(width*.017, -.027, 1);
    const c = row(width*.983, -.027, 1), d = row(width, -.021, .23);
    wood.join(a,b);
    wood.join(b,c);
    wood.join(c,d);
  }
  const lip = Math.min(.014,w*.19,h*.19);
  wood.rails(w, h, [[-lip,-.019,.29], [-lip*.85,-.037,.41], [-lip*.43,-.043,.86],
    [.007,-.044,.84], [.012,-.05,1], [.017,-.057,.82], [.028,-.06,.66],
    [.089,-.06,.95], [.095,-.052,.38]], 1.68);
  metal.rails(w, h, [[.001,-.043,.29], [.004,-.046,.75], [.008,-.046,.8], [.012,-.043,.2]]);
}

function fittings(metal, w, h) {
  // Two arms meet at a single screw on each mitre.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx*(w/2+.058), y = sy*(h/2+.058);
    const dx = Math.min(.22, w*.43+.04), dy = Math.min(.22, h*.43+.04);
    metal.bar(x-sx*(dx-.018)/2, y, -.063, dx+.018, .036, .012);
    metal.bar(x, y-sy*(dy+.018)/2, -.063, .036, dy-.018, .012);
    metal.screw(x, y, -.069, -1);
    if (dx > .06) metal.screw(x-sx*(dx-.021), y, -.069, -1);
    if (dy > .06) metal.screw(x, y-sy*(dy-.021), -.069, -1);
  }
}

function compass(metal, radius) {
  const z = -.027;
  const profile = [[1,0,.13],[.985,.007,.85],[.962,.012,1],[.935,.012,.73],
    [.913,.008,.23],[.835,.008,.31],[.814,.014,.83],[.794,.014,.97],
    [.777,.009,.15],[.755,.008,.06],[0,.008,.085]];
  metal.turn(0,0,z,profile.map(([r,d,c])=>[r*radius,d,c]),64,-1);
  // Alternating polished and shaded facets echo the plinth's compass rose.
  const p = (a,r,d,c) => metal.point(-Math.sin(a)*radius*r, Math.cos(a)*radius*r, z-d,c);
  for (let i = 0; i < 8; i++) {
    const a = i*tau/8, tip = i%2 ? .51 : .736;
    const centre = p(a,0,.034,.91);
    const left = p(a-tau/16,.211,.009,.68), right = p(a+tau/16,.211,.009,.19);
    metal.indices.push(left,centre,p(a,tip,.011,1), right,p(a,tip,.011,.43),centre);
  }
  metal.turn(0,0,z-.031,[[.019,0,.29],[.014,.009,1],[0,.012,.94]],16,-1);
}

export function frameGeometry(w, h, fallback = false) {
  const wood = new Surface(), metal = new Surface();
  metal.rails(w,h,molding);
  back(wood,metal,w,h);
  // Seat even the narrowest portrait on both easel heels.
  metal.bar(0, -h/2-.145, -.048, .84, .044, .102);
  if (fallback) {
    for (const x of [-.34, .34]) metal.bar(x, -h/2-.235, -.048, .063, .19, .082);
  }
  const shadow = metal.indices.length;
  // The medallion remains legible at a distance. Keep its silhouette
  // when the small fasteners, laurel sprays and beads disappear.
  const radius = Math.min(.187, w*.35, h*.35);
  if (radius > .053) compass(metal, radius);
  const coarse = metal.indices.length;
  if (radius > .14) {
    for (let i = 0; i < 8; i++) {
      const a = i*tau/8, r = radius*.87;
      metal.screw(-r*Math.sin(a), r*Math.cos(a), -.035, -1);
    }
  }
  fittings(metal,w,h);
  beads(metal,w,h);
  return { wood: wood.build(), metal: metal.build(), coarse, shadow };
}

// The nameplate sits in a solid, stepped brass bezel. The enamel fills the
// rectangular recess. The cut corners and slot heads are part of the casting.
const faceWidth = 1.20, faceHeight = .175;
export function bezelGeometry() {
  const metal = new Surface();
  let previous;
  for (const [offset, z, shade] of [
    [.024,-.047,.29], [.031,-.038,.61], [.031,-.012,.43], [.029,-.008,1],
    [.024,-.005,.94], [.022,-.005,.25], [.02,-.001,.15], [.019,.003,.83],
    [.016,.006,1], [.01,.006,.67], [.005,.003,.37], [0,.003,.18], [-.003,-.002,.23],
  ]) {
    const x = faceWidth/2+offset, y = faceHeight/2+offset, r = .014+offset*.45;
    const row = [[-x+r,y],[x-r,y],[x,y-r],[x,-y+r],[x-r,-y],[-x+r,-y],[-x,-y+r],[-x,y-r]]
      .map(([u,v]) => metal.point(u,v,z,shade));
    if (previous) metal.join(previous,row,true);
    else for (let i = 1; i < row.length-1; i++) metal.indices.push(row[0],row[i],row[i+1]);
    previous = row;
  }
  for (const side of [-1,1]) {
    const x = side*.556;
    metal.turn(x,0,0,[[.024,0,.31],[.022,.002,.8],[.017,.003,.48],[0,.003,.21]],24);
    metal.screw(x,0,.003,1);
  }
  return metal.build();
}

// Balance two lines at a word boundary, including a fallback for long
// filenames without spaces. Canvas maxWidth handles unusually wide labels.
export function titleLines(label, measure, width) {
  if (measure(label) <= width) return [label];
  const words = label.split(/\s+/);
  const parts = words.length > 1 ? words : Array.from(label);
  const gap = words.length > 1 ? ' ' : '';
  let best = [label], widest = Infinity;
  for (let i = 1; i < parts.length; i++) {
    const lines = [parts.slice(0,i).join(gap), parts.slice(i).join(gap)];
    const size = Math.max(measure(lines[0]), measure(lines[1]));
    if (size < widest) {
      widest = size;
      best = lines;
    }
  }
  return best;
}

function drawTitle(g, label, width, single, double, outline = false) {
  const c = g.canvas;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = px => { g.font = '600 '+px+'px Cormorant, Georgia, serif'; };
  const measure = s => g.measureText(s).width;
  font(72);
  const lines = titleLines(label, measure, width);
  const max = lines.length === 1 ? single : double;
  const longest = Math.max(...lines.map(measure));
  const px = Math.min(max, Math.floor(72*width/longest));
  font(Math.max(56,px));
  lines.forEach((line,i) => {
    const y = c.height/2 + (i - (lines.length-1)/2)*(double+3);
    const metrics = g.measureText(line);
    const baseline = y + (metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
    if (outline) g.strokeText(line,c.width/2,baseline,width);
    g.fillText(line,c.width/2,baseline,width);
  });
}

function gateInscription(label, anisotropy) {
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 288;
  const g = c.getContext('2d');
  g.lineWidth = 10;
  g.lineJoin = 'round';
  g.strokeStyle = '#16101c';
  g.fillStyle = '#ffe6ac';
  drawTitle(g, label.toUpperCase(), 1270, 144, 100, true);
  // Draw the compass points separately so a long name cannot push them
  // out of the recess, even if the chosen font lacks a star glyph.
  for (const x of [72, c.width - 72]) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 14 : 43;
      g.lineTo(x + Math.cos(i*tau/8)*r*.8, c.height/2 + Math.sin(i*tau/8)*r*1.22);
    }
    g.closePath();
    g.stroke();
    g.fill();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
}

function inscription(label, anisotropy) {
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 224;
  const g = c.getContext('2d');
  g.fillStyle = 'black';
  g.fillRect(0,0,c.width,c.height);
  g.strokeStyle = '#a5a5a5';
  g.lineWidth = 2;
  g.beginPath();
  for (const [x,y] of [[32,17],[1504,17],[1519,32],[1519,192],
    [1504,207],[32,207],[17,192],[17,32]]) g.lineTo(x,y);
  g.closePath();
  g.stroke();
  g.fillStyle = 'white';
  drawTitle(g, label, 1330, 125, 82);
  // A single mask cuts into the enamel and picks out the gold-filled letters.
  const texture = new THREE.CanvasTexture(c);
  texture.anisotropy = anisotropy;
  return texture;
}

export function createFrames({ foundry, walnut, fog, anisotropy }) {
  const gilt = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xeac175 });
  weatherMetal(gilt,foundry);
  const timber = new THREE.MeshStandardMaterial({
    color: 0xb26d43, vertexColors: true, map: walnut, roughness: .65,
    bumpMap: walnut, bumpScale: .21,
  });
  fog(gilt);
  timber.shadowSide = THREE.DoubleSide;
  fog(timber);
  const bezel = bezelGeometry();
  const face = new THREE.PlaneGeometry(faceWidth,faceHeight);

  function plaque(label, disposables) {
    const plate = new THREE.Mesh(bezel,gilt);
    plate.name = 'plaque';
    plate.rotation.x = -.29;
    plate.position.set(0,1.342,.36);
    plate.castShadow = plate.receiveShadow = true;
    const text = inscription(label, anisotropy);
    const enamel = new THREE.MeshStandardMaterial({
      color: 0x11212a, roughnessMap: foundry, metalness: .22,
      bumpMap: text, bumpScale: -.64,
      emissiveMap: text, emissive: 0xffdf9f, emissiveIntensity: .92,
    });
    // Keep the brushed texture, but limit specular glare over the title.
    wgShaderTag(enamel, 'enamel');
    enamel.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n roughnessFactor = .53 + .33 * roughnessFactor;');
    };
    fog(enamel);
    const title = new THREE.Mesh(face,enamel);
    title.name = 'inscription';
    plate.add(title);
    disposables.push(text,enamel);
    return plate;
  }

  function surround(group, corner, seg, fallback) {
    const { disposables } = seg;
    const frame = new THREE.Mesh(undefined, gilt);
    const backing = new THREE.Mesh(undefined, timber);
    frame.name = 'gilt-molding';
    backing.name = 'walnut-backing';
    frame.castShadow = frame.receiveShadow = true;
    backing.castShadow = backing.receiveShadow = true;
    group.add(frame,backing);
    disposables.push({ dispose() {
      frame.geometry.dispose();
      backing.geometry.dispose();
    } });
    const corners = corner && new THREE.InstancedMesh(corner.geometry,corner.material,4);
    if (corners) {
      corners.name = 'frame-corners';
      corners.castShadow = corners.receiveShadow = true;
      group.add(corners);
      disposables.push(corners);
    }
    const centre = new THREE.Vector3();
    let coarse, shadow, near = true;
    // Relief is contained inside the molding. Only its silhouette and
    // backing need to be drawn into the moon and lamp shadow maps.
    const applyDetail = () => frame.geometry.setDrawRange(0, near ? Infinity : coarse);
    frame.onBeforeShadow = () => frame.geometry.setDrawRange(0, shadow);
    frame.onAfterShadow = applyDetail;
    seg.updateFrame = (eye, low) => {
      const distance = low ? 15 : 27;
      near = eye.distanceToSquared(centre) < (distance * (near ? 1 : .9)) ** 2;
      applyDetail();
      if (corners) corners.visible = near;
    };
    return (w,h) => {
      group.getWorldPosition(centre);
      const next = frameGeometry(w,h,fallback);
      frame.geometry.dispose();
      backing.geometry.dispose();
      coarse = next.coarse;
      shadow = next.shadow;
      frame.geometry = next.metal;
      backing.geometry = next.wood;
      applyDetail();
      if (corners) {
        const matrix = new THREE.Matrix4();
        // Keep the leaf sprays on their own rail even on thin panoramas.
        const scale = Math.min(1, w/.31, h/.31);
        for (let i = 0; i < 4; i++) {
          const sx = i===0 || i===3 ? 1 : -1;
          const sy = i<2 ? 1 : -1;
          matrix.makeRotationZ(i*Math.PI/2);
          matrix.scale(new THREE.Vector3(scale,scale,1));
          matrix.setPosition(sx*(w/2+.073*(1-scale)),sy*(h/2+.073*(1-scale)),-.02);
          corners.setMatrixAt(i,matrix);
        }
        corners.instanceMatrix.needsUpdate = true;
        corners.computeBoundingSphere();
      }
    };
  }

  // Each wing can appear many times on a looping walk. Both faces of
  // every live gate share one texture, released as the last one leaves.
  const labels = new Map();
  function gate(label, disposables) {
    let entry = labels.get(label);
    if (!entry) {
      const material = gateInscription(label, anisotropy);
      fog(material);
      entry = {
        material, refs: 0,
        dispose() {
          if (--this.refs) return;
          labels.delete(label);
          material.map.dispose();
          material.dispose();
        },
      };
      labels.set(label, entry);
    }
    entry.refs++;
    disposables.push(entry);
    return entry.material;
  }

  return { plaque, surround, gate };
}
