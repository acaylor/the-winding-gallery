// The outer flags, planting channel and lamp seats share one cross section.
// All distances are in metres, measured out from the path centre.
import * as THREE from 'three';
import { seededRand } from './gallery-math.js';

export const LAMP_SEAT = .227;
export const POST_SEAT = .13;
const CURB_WIDTH = .382;

export function borderLayout(idx, length, width) {
  const edge = width/2;
  const start = idx*length;
  const curb = edge+.16, walk = edge-.49;
  const center = (walk + curb-CURB_WIDTH/2)/2;
  const bays = [];
  // Each four-metre run starts with a whole block under its lamp.
  // Break up the other joints without changing the fixture spacing.
  for (const sign of [-1,1]) {
    const rng = seededRand(idx*191 + sign*37);
    for (let i = 0; i < length; i += 4) {
      const cuts = [0, 4/3, 8/3 + (rng()-.5)*.38, 4];
      for (let j = 0; j < 3; j++) {
        const a = start+i+cuts[j], b = start+i+cuts[j+1];
        bays.push({ sign, a, b, s: (a+b)/2, lamp: j === 0 });
      }
    }
  }
  return { walk, curb, center, bays };
}

// A row is shorter on the inside of a turn. Measure the chord of each
// course at its own lateral offset, including the height change.
export function layPaving(seg, { length, pathFrame, curbs, flags }) {
  const { idx, road, border, disposables } = seg;
  const { walk, curb, bays } = border;
  const a = new THREE.Vector3(), b = a.clone(), right = a.clone(), up = a.clone();
  const p = a.clone(), back = a.clone(), scale = a.clone();
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  function batches(variants, count, name) {
    return variants.map(({ geometry, material }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.name = name;
      mesh.castShadow = name === 'curb';
      mesh.receiveShadow = true;
      mesh.count = 0;
      road.add(mesh);
      disposables.push(mesh);
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      return { mesh, size: geometry.boundingBox.getSize(new THREE.Vector3()) };
    });
  }
  function fit({ mesh, size }, start, end, lat, width, height, top, gap, flip) {
    pathFrame(start,a,back,right);
    a.addScaledVector(right,lat);
    pathFrame(end,b,back,right);
    b.addScaledVector(right,lat);
    const distance = back.subVectors(a,b).length();
    back.normalize();
    right.set(back.z,0,-back.x).normalize();
    up.crossVectors(back,right);
    if (flip) { back.negate(); right.negate(); }
    p.lerpVectors(a,b,.5);
    p.y += top-height/2;
    scale.set(width/size.x, height/size.y, (distance-gap)/size.z);
    matrix.makeBasis(right,up,back).scale(scale).setPosition(p);
    mesh.setMatrixAt(mesh.count,matrix);
    mesh.setColorAt(mesh.count++,color);
  }

  const rng = seededRand(idx*823+51);
  const edgeStones = batches(curbs,bays.length,'curb');
  for (const [i, bay] of bays.entries()) {
    const { a,b,sign,lamp } = bay;
    const variant = edgeStones[(idx+i+Math.floor(rng()*2))%curbs.length];
    const settled = lamp ? 0 : rng()**4;
    const top = .163 + rng()*.012 - .044*settled;
    color.setRGB(.84,.85,.79).multiplyScalar(.83+.33*rng()-.13*settled);
    fit(variant,a,b,sign*curb,CURB_WIDTH,.244,top,.024,rng()<.5);
  }

  if (!flags.length) return;
  const columns = 6, cell = walk*2/columns;
  const courses = batches(flags,columns*length,'fitted-flagstones');
  for (let row = 0; row < length; row++) {
    const start = idx*length+row;
    const shift = row%2 ? .135 : -.135;
    for (let col = 0; col < columns; col++) {
      const left = -walk + col*cell + (col ? shift : 0);
      const right = -walk + (col+1)*cell + (col+1 < columns ? shift : 0);
      const lat = (left+right)/2;
      const crown = .05*(1-(lat/walk)**2);
      const wear = 1-Math.abs(lat)/walk;
      color.setRGB(.80+wear*.13,.79+wear*.12,.75+wear*.11).multiplyScalar(.91+rng()*.18);
      fit(courses[(row+col+idx)%flags.length],start,start+1,lat,right-left-.019,
        .12,crown+.055,.028,rng()<.5);
    }
  }
}

// Dark earth and moss share the island scan at a finer scale. A continuous
// crown buries the roots, with loose chips and moss in the margins.
export function plantingBeds(idx, length, border, pathFrame) {
  const { walk, center, curb } = border;
  const positions = [], colors = [], uv = [], indices = [];
  const p = new THREE.Vector3(), side = p.clone(), tan = p.clone();
  const earth = new THREE.Color(.23,.13,.082), moss = new THREE.Color(.36,.62,.27);
  const shale = new THREE.Color(.75,.66,.57);
  const color = new THREE.Color();
  const start = idx*length;
  const cross = [walk-.045, walk+.012, walk+.067, center, curb-.237, curb-.174];
  const step = .125;
  function point(s, x, h, tint, dz = 0) {
    positions.push(p.x + side.x*x + side.z*dz, p.y+h, p.z + side.z*x - side.x*dz);
    colors.push(tint.r,tint.g,tint.b);
    s += dz;
    uv.push((.93*x+.36*s)/.32,(.93*s-.36*x)/.32);
    return positions.length/3-1;
  }
  for (const sign of [-1,1]) {
    for (let j = 0; j <= length/step; j++) {
      const s = start+j*step;
      pathFrame(s,p,tan,side);
      // The boundary rows match even when the neighbouring segment reloads.
      const rng = seededRand(s*8*539+sign*641);
      for (let k = 0; k < cross.length; k++) {
        const margin = k === 1 || k === 4;
        const green = THREE.MathUtils.clamp(.26+.36*Math.sin(3.7*s+sign*4+k*.6)
          + .32*rng() + (margin ? .36 : -.22),0,1);
        color.copy(earth).lerp(moss,green).multiplyScalar(.61+.42*rng());
        const height = k === 0 ? -.026 : k === 5 ? .022
          : (margin ? .054 : .069) + .012*green + .014*(rng()-.5);
        const i = point(s,sign*cross[k],height,color);
        if (j && k) {
          const a = i-cross.length-1;
          if (sign > 0) indices.push(a,a+1,i,i,i-1,a);
          else indices.push(a,i,a+1,i,a,i-1);
        }
      }
    }

    const rng = seededRand(idx*4471 + sign*89);
    // Loose chips collect in small groups along the damp margins.
    for (let j = 0; j < length*3; j++) {
      const s = start + (j+.24+.52*rng())/3;
      const x = sign*(center+(rng()-.5)*.34);
      const tint = rng() < .47 ? moss : shale;
      for (let chip = 0; chip < 4; chip++) {
        const at = s + (rng()-.5)*.14, lat = x + (rng()-.5)*.068;
        pathFrame(at,p,tan,side);
        const r = (.022+.027*rng())*(1-.18*chip);
        const h = .066 + r*(.42+.48*rng());
        const apex = point(at,lat,h,color.copy(tint).multiplyScalar(.81+.4*rng()));
        for (let i = 0; i < 6; i++) {
          const angle = i*Math.PI/3 + j;
          const dx = Math.cos(angle)*r*(.68+.35*rng());
          const dz = Math.sin(angle)*r*(1+.6*rng());
          const rim = point(at,lat+dx,.044+.024*rng(),color.copy(tint).multiplyScalar(.33+.4*rng()),dz);
          indices.push(apex,i ? rim-1 : apex+6,rim);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
