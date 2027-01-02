// The path climbs and bends, but the exhibits stand level. Build the vault
// in path coordinates and each corbel in its own horizontal tangent plane.
import * as THREE from 'three';
import { LAMP_SEAT, POST_SEAT } from './borders.js';
import { seededRand } from './gallery-math.js';

export const PLINTH_OFFSET = 1.12;
export const PLINTH_DROP = .07;

// One indexed batch per finish. Split the faces at the arrises so the
// moonlight catches the bevels. Project in metres before bending the span.
function masonry() {
  const positions = [], colors = [], uv = [], indices = [];
  function face(project, sign, points, tone, phase = 0) {
    const start = positions.length / 3;
    const [a,b,c] = points;
    const u = b[0]-a[0], v = b[1]-a[1], w = b[2]-a[2];
    const x = c[0]-a[0], y = c[1]-a[1], z = c[2]-a[2];
    const nx = Math.abs(v*z-w*y), ny = Math.abs(w*x-u*z), nz = Math.abs(u*y-v*x);
    const top = nz >= Math.max(nx,ny);
    for (const [s, lateral, drop, light = 1] of points) {
      project(positions, s, lateral*sign, drop);
      uv.push((top || ny >= nx ? s : lateral)/2.3 + phase, (top ? lateral : -drop)/2.3);
      const shade = tone * light;
      colors.push(shade, shade*.97, shade*.92);
    }
    for (let j = 2; j < points.length; j++) {
      if (sign > 0) indices.push(start, start+j-1, start+j);
      else indices.push(start, start+j, start+j-1);
    }
  }
  function finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  return { face, finish };
}

export function causeway({ idx, length, width, pathFrame, exhibit, gateway, border }) {
  const start = idx*length, span = length/2, edge = width/2;
  const random = seededRand(idx*2441 + 601);
  const stone = masonry(), rock = masonry(), ivy = masonry();
  const pivots = [], angles = [];
  const frames = new Map(), tangent = new THREE.Vector3();
  function frame(s) {
    if (!frames.has(s)) {
      const p = new THREE.Vector3(), side = new THREE.Vector3();
      pathFrame(start+s, p, tangent, side);
      frames.set(s, { p, side });
    }
    return frames.get(s);
  }
  function curved(out, s, x, drop) {
    const { p, side } = frame(s);
    out.push(p.x+side.x*x, p.y-drop, p.z+side.z*x);
  }

  // Two shallow arches per section. Use identical samples on both sides
  // of every segment boundary, including the broken rock under the piers.
  const rise = s => 1 - Math.abs(Math.sin(Math.PI*s/span));
  for (const sign of [-1,1]) {
    let previous;
    for (let i = 0; i <= length*2; i++) {
      const s = i/2, world = start+s;
      const noise = seededRand(world*2381+11);
      const pier = rise(world);
      const lip = .95 + 1.48*pier;
      // Wind-eroded spurs narrow to an uneven point below the vault.
      const tip = lip+.29+.58*pier + noise()*(.19+.63*pier) + .83*pier**4;
      const detail = seededRand(world*557+sign*31);
      const row = [
        [s, 0, .085], [s, edge+.19, .085, .7],
        [s, edge+.19, .34, .42], [s, edge+.09, .38, .38],
        [s, edge+.06, lip-.24, .66],
        [s, edge-.32+noise()*.21, lip+.04, .58],
        [s, edge-.42-detail()*.47, lip+.15+noise()*.16, .79],
        [s, edge-.64-detail()*.46, lip+.12+noise()*.13, .54],
        [s, .74+detail()*.66, lip+.16+detail()*.31, .81],
        [s, .22+detail()*.52, tip-.15-detail()*.38, .59],
        [s, 0, tip, .52],
      ];
      if (previous) {
        for (let k = 1; k < row.length; k++) {
          const batch = k <= 4 ? stone : rock;
          batch.face(curved, sign, [previous[k-1],previous[k],row[k],row[k-1]], k <= 4 ? .79 : .32);
        }
      }
      if (!idx && !i) {
        for (let k = 1; k < row.length-1; k++) {
          rock.face(curved, sign, [row[0],row[k+1],row[k]], .67);
        }
      }
      previous = row;
    }

    // Only a few damp joints carry ivy. Each runner shares a fixed root
    // and a progressively softer stem with its alternating folded leaves.
    const growth = seededRand(791*idx+sign*17);
    for (let j = 0; j < 4; j++) {
      if (growth() < .26) continue;
      const center = j*4+.66+growth()*2.68;
      for (let n = 0; n < 4; n++) {
        const root = center+growth()*.42-.21, x = edge+.39;
        const steps = 5+Math.floor(growth()*13);
        const pivot = [];
        curved(pivot,root,x*sign,.08);
        function vertex(out,s,lat,d) {
          curved(out,s,lat,d);
          pivots.push(...pivot);
          angles.push(-.12*Math.max(0,d-.08));
        }
        let a = root;
        for (let i = 0; i < steps; i++) {
          const d = .08+i*.086, b = a+growth()*.064-.032;
          const w = (.047+growth()*.052)*(1-.48*i/steps)*(i%2 ? 1 : -1);
          ivy.face(vertex,sign,[[a-.007,x,d],[a+.007,x,d],[b+.006,x,d+.086],[b-.006,x,d+.086]],.53);
          const petiole = [a,x,d,.48], ridge = [a+w*.54,x+.044,d+.043,1.24];
          const tip = [a+w,x+.034,d+.124,.89];
          const tone = .64+growth()*.83;
          ivy.face(vertex,sign,[petiole,[a+w,x+.014,d+.003],tip,ridge],tone);
          ivy.face(vertex,sign,[petiole,ridge,tip,[a-w*.09,x+.073,d+.074]],tone*.87);
          a = b;
        }
      }
    }

    // Dressed stone courses. The recessed bed remains continuous behind
    // the open joints. Each block has its own grain, worn lip and reveal.
    function block(a, b, topA, topB, height, projection, shade) {
      const outer = edge+projection+random()*.025, back = edge-.15;
      const bevel = .019+random()*.017, phase = random();
      const tone = shade*(.8+random()*.31);
      const section = (s,d) => [
        [s,back,d,.53], [s,outer-bevel,d,.95], [s,outer,d+bevel,1.13],
        [s,outer,d+height-bevel,.88], [s,outer-bevel,d+height,.68],
        [s,back,d+height,.38],
      ];
      const left = section(a+.009,topA), right = section(b-.009,topB);
      for (let k = 1; k < left.length; k++) {
        stone.face(curved,sign,[left[k-1],left[k],right[k],right[k-1]],tone,phase);
      }
      stone.face(curved,sign,left.reverse(),tone*.67,phase);
      stone.face(curved,sign,right,tone*.67,phase);
    }
    for (let j = 0; j < 2; j++) {
      const origin = j*span;
      const count = 6+Math.floor(random()*3);
      let a = origin;
      for (let i = 1; i <= count; i++) {
        const b = origin + span/count*i + (i === count ? 0 : (random()-.5)*.34);
        block(a,b,.042,.042,.233,.364,.95);
        a = b;
      }
      // The centre voussoir projects slightly below the others.
      for (let i = 0; i < 13; i++) {
        const a = origin+span*i/13, b = origin+span*(i+1)/13;
        const key = i === 6;
        const d = key ? .526 : .575;
        block(a,b,d+1.48*rise(a),d+1.48*rise(b),key ? .53 : .401,key ? .28 : .18,.85);
      }
    }
  }

  function levelAt(center, drop) {
    const { p, side } = frame(center);
    return function level(out, s, x, d) {
      out.push(p.x+side.x*x+side.z*s, p.y-drop-d, p.z+side.z*x-side.x*s);
    };
  }
  // Level sockets key into the masonry below the curved curb. The tenon
  // is buried, leaving the bolted flange flush with the top face.
  function seat(s, sign, x, height, radius) {
    const level = levelAt(s-start, -height);
    const phase = (s*.173+sign*.31)%1;
    let prev;
    for (const [d, inset, shade] of [[0,.016,.96],[.014,0,1.07],[.054,0,.88],
      [.068,.017,.49],[.079,.017,.54],[.088,.006,.73],[height+.10,.006,.42]]) {
      const r = radius-inset, k = r*.71;
      const ring = [[-r,-k],[-r,k],[-k,r],[k,r],[r,k],[r,-k],[k,-r],[-k,-r]]
        .map(([along,across]) => [along,x+across,d,shade]);
      if (!prev) stone.face(level,sign,ring,.64,phase);
      else for (let i=0; i<8; i++) {
        const j = (i+1)%8;
        stone.face(level,sign,[prev[i],ring[i],ring[j],prev[j]],.68,phase);
      }
      prev = ring;
    }
    stone.face(level,sign,prev.reverse(),.43);
  }
  if (border) {
    for (const bay of border.bays) {
      if (bay.lamp) seat(bay.s,bay.sign,border.curb,LAMP_SEAT,.213);
    }
    const post = border.post;
    if (post) seat(post.s,post.sign,border.center,POST_SEAT,.29);
  }

  function support(sign, center, drop, reach, breadth) {
    const level = levelAt(center,drop);
    // A chamfered bearing slab, recessed slate band, stepped bracket
    // and a narrow springer let into the bedrock.
    const profile = [
      [0,0,1,.92], [.045,.044,1.035,1.08], [.21,.044,1.035,.84],
      [.255,-.018,.99,.64], [.26,-.091,.93,.39], [.349,-.091,.93,.48],
      [.37,-.042,.955,.97], [.46,-.042,.955,.87], [.5,-.11,.91,.72],
      [.77,-.26,.84,.66], [.79,-.30,.81,.38], [.82,-.29,.82,.74],
      [1.14,-.55,.73,.65], [1.18,-.61,.68,.41], [1.22,-.59,.7,.72],
      [1.57,-.99,.57,.65], [1.61,-1.04,.54,.39], [1.68,-1.01,.59,.86],
      [1.79,-1.01,.59,.67], [1.84,-1.09,.51,.55], [2.38,-1.47,.39,.52],
      [2.65,-1.74,.35,.37],
    ];
    let prev;
    for (const [d,inset,scale,light] of profile) {
      const r = breadth*scale;
      const x = edge+reach + inset*reach/2.2;
      const back = edge-.55-.28*d;
      const ring = [[-r,back],[-r,x-r*.57],[-r*.43,x],[r*.43,x],[r,x-r*.57],[r,back]]
        .map(([s,x]) => [s,x,d,light]);
      if (!prev) stone.face(level,sign,ring,1);
      else for (let i = 0; i < ring.length; i++) {
        const j = (i+1)%ring.length;
        stone.face(level,sign,[prev[i],ring[i],ring[j],prev[j]],.97);
      }
      prev = ring;
    }
    stone.face(level,sign,prev.reverse(),.46);
  }
  if (exhibit) support(idx%2 ? -1 : 1,span,PLINTH_DROP,PLINTH_OFFSET+1.07,1.09);
  if (gateway || idx%4 === 2) {
    const center = gateway ? (idx ? 1.4 : 0) : 1.6;
    for (const sign of [-1,1]) support(sign,center,.025,gateway ? 1.7 : 2.23,1.02);
  }
  const vault = { stone: stone.finish(), rock: rock.finish() };
  if (angles.length) {
    vault.ivy = ivy.finish();
    vault.ivy.setAttribute('_pivot', new THREE.Float32BufferAttribute(pivots, 3));
    vault.ivy.setAttribute('_flex', new THREE.Float32BufferAttribute(angles, 1));
  }
  return vault;
}
