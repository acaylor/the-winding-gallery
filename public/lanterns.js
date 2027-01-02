// One draw for the paper, split bamboo rim, crossed wires and fuel cell.
// The open mouth reveals the lit inner surface when looking up from below.
import * as THREE from 'three';
import { seededRand } from './gallery-math.js';
import { HORIZON, horizonAlpha } from './scenery.js';
import { breezeAt } from './wind.js';

function lanternGeometry(near) {
  const positions = [], uv = [], parts = [], indices = [];
  function vertex(x, y, z, u, v, part) {
    positions.push(x, y, z);
    uv.push(u, v);
    parts.push(part);
    return parts.length - 1;
  }
  function turn(profile, n, part) {
    for (const [row, [r, y]] of profile.entries()) {
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2;
        // Eight paper gores swell between the ribs. Pull the seams
        // inward and ease the folds out at the collar and the crown.
        const fold = part === 0 ? Math.sin(Math.PI*y/.83) : 0;
        const radius = r * (1 + fold * (.018*Math.sin(3*a + 9*y)
          - .033*Math.cos(8*a) + .009*Math.cos(17*a - 4*y)));
        const k = vertex(radius*Math.sin(a), y, radius*Math.cos(a), i/n, y, part);
        if (row && i) {
          if (profile[row-1][0]) indices.push(k-n-2, k-n-1, k);
          if (r) indices.push(k-n-2, k, k-1);
        }
      }
    }
  }
  const sides = near ? 48 : 16;
  turn(near ? [
    [.171,0], [.174,.032], [.198,.079], [.248,.182], [.272,.27], [.288,.39],
    [.293,.52], [.284,.63], [.267,.69], [.242,.746], [.19,.788], [.123,.812], [.054,.826],
  ] : [[.171,0], [.254,.19], [.292,.46], [.282,.63], [.232,.752], [.054,.826]], sides, 0);
  turn([[.054,.826], [0,.83]], sides, 1);
  turn(near ? [[.16,.014], [.159,-.006], [.171,-.012], [.178,-.006], [.179,.014], [.16,.014]]
    : [[.174,-.012], [.177,.014]], sides, 1);
  if (near) {
    for (const dir of [0, Math.PI/2]) {
      const c = Math.cos(dir), s = Math.sin(dir);
      for (let i = 0; i <= 4; i++) {
        const a = Math.PI*i/2;
        for (const t of [-.169,.169]) {
          const w = Math.cos(a)*.003;
          const k = vertex(c*t-s*w, .003+Math.sin(a)*.003, s*t+c*w, 0, 0, 1);
          if (i && t > 0) indices.push(k-3,k-2,k,k-3,k,k-1);
        }
      }
    }
    turn([[0,-.017], [.037,-.016], [.044,.009], [.041,.023], [0,.022]], 12, 1);
    turn([[.025,.022], [.035,.058], [.02,.1], [0,.166]], 10, 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(parts, 1));
  g.setIndex(indices);
  if (near) g.computeVertexNormals();
  return g;
}

function ricePaper(time) {
  const rand = seededRand(351);
  const grain = new THREE.DataTexture(Uint8Array.from({ length: 128*128 }, () => rand()*256),
    128, 128, THREE.RedFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;
  return new THREE.ShaderMaterial({
    name: 'Rice paper', side: THREE.DoubleSide,
    uniforms: { time, grain: { value: grain } },
    vertexShader: `
      attribute float part;
      uniform float time;
      varying vec2 vPaper;
      varying vec3 vLocal;
      varying float vPart, vHeat, vTint, vDistance, vFacing;
      void main() {
        // Scale stays fixed in flight, so each wick has a stable phase.
        float phase = length(modelMatrix[0].xyz) * 53.;
        float flutter = sin(7.*time + phase) * sin(3.1*time + phase*2.);
        vHeat = 1. + .083*flutter + .047*sin(2.1*time + phase);
        vTint = .5 + .5*cos(phase);
        vPaper = uv;
        vPart = part;
        vLocal = position;
        if (part > 1.5) {
          vLocal.x += .023*flutter*smoothstep(.02,.16,position.y);
          vLocal.y *= vHeat;
        }
        vec4 eye = modelViewMatrix * vec4(vLocal, 1.);
        vDistance = length(eye.xyz);
        // More paper lies between the flame and the eye at grazing angles.
        vec3 radial = normalMatrix * vec3(position.x, 0., position.z);
        vFacing = dot(radial,eye.xyz)/max(.001,length(radial)*vDistance);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      varying vec2 vPaper;
      varying vec3 vLocal;
      varying float vPart, vHeat, vTint, vDistance, vFacing;
      // Smooth both edges of thin ink lines as the paper recedes.
      float line(float d, float radius, float width) {
        return 1. - smoothstep(radius - width, radius + width, abs(d));
      }
      void main() {
        float wgRange = vDistance;
        if (wgRange >= ${HORIZON}.) discard;
        float y = clamp(vPaper.y,0.,.83);
        float u = vPaper.x;
        vec2 panel = vec2(fract(8.*u) - .5, y);
        float coarse = texture2D(grain, vec2(u*2.,y)).r - .5;
        float veins = texture2D(grain, vec2(u*7.,y*1.9)).r - .5;
        float fibre = texture2D(grain, vec2(u*2.,y*4.)).r - .5;
        float wx = max(.001, 4.*fwidth(u)), wy = max(.0007,.5*fwidth(y));
        float seam = .5 - abs(panel.x);
        float detail = 1. - smoothstep(.009,.044,wy);
        // Sparse compass points printed above the flame, between seams.
        vec2 p = abs(vec2(panel.x*.225, y-.518));
        float star = min(p.x + p.y*.16, p.y + p.x*.25);
        float ink = line(star,.011,wy) + .7*line(length(p)-.048,.0018,wy);
        float ribs = line(seam,.025,wx) + .36*line(seam,.066,wx);
        float band = line(y-.076,.006,wy) + line(y-.094,.002,wy)
                   + line(y-.686,.004,wy) + line(y-.702,.008,wy);
        // Creases in the gathered paper open out from the binding.
        float pleat = 301.593*u + 9.*y + 1.6*sin(50.265*u + 16.*y);
        float gather = .5+.5*cos(pleat + coarse*.52);
        float wrinkle = texture2D(grain, vec2(u+.018*sin(pleat),y*.14)).r-.5;
        float tissue = 1. + .17*coarse + .21*veins + .13*fibre
          + .19*wrinkle - .26*gather*(1. - smoothstep(.02,.24,y))*detail;
        tissue *= .69 + .31*smoothstep(.02,.84,abs(vFacing));
        // Diffuse transmission falls off with distance from the wick.
        vec3 d = vLocal - vec3(0.,.11*vHeat,0.);
        float heat = vHeat * .108 / (.031 + dot(d,d));
        vec3 dye = mix(vec3(.85,.052,.012), vec3(.98,.254,.032), vTint);
        vec3 color = vec3(.16,.016,.006) + heat*dye*1.52
                   + smoothstep(.47,1.39,heat)*vec3(.71,.76,.24);
        color *= tissue * (1. - .45*ribs * (1.-smoothstep(.12,.45,wx)))
          * (1. - .69*clamp(band+ink,0.,1.)*detail);
        if (vPart > .5) {
          // Reed hoop, thread lashings and the silhouette of the fuel cup.
          float tie = line(seam,.043,wx) * detail;
          float ridge = line(vLocal.y-.007,.0026,wy);
          color = mix(vec3(.084,.019,.005), vec3(.41,.106,.018),tie+.36*ridge)
            * (.43 + heat*.47) * (1. + .48*veins);
        }
        if (vPart > 1.5) color = vec3(4.8,2.35,.64) * vHeat;
        color = mix(color, vec3(.18,.16,.32), .91*smoothstep(43.,154.,vDistance));
        gl_FragColor = vec4(color,1.);
        ${horizonAlpha}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function createLanterns({ pathFrame, length, glowTex }) {
  const time = { value: 0 };
  const near = lanternGeometry(true), far = lanternGeometry(false);
  const paper = ricePaper(time);
  const glow = new THREE.SpriteMaterial({
    map: glowTex, color: 0xff902e, transparent: true, opacity: .29,
    depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3();
  function place(seg) {
    if (!seg.idx) return;
    const rng = seededRand(seg.idx*97 + 919);
    const count = seg.idx % 3 === 1 ? 5 : 2;
    const lights = [];
    for (let i = 0; i < count; i++) {
      pathFrame((seg.idx + rng())*length, p, tan, side);
      const sign = (seg.idx + i) % 2 ? 1 : -1;
      const offset = 8 + rng()*21;
      const close = seg.idx % 3 === 1 && i === 1;
      const base = p.clone().addScaledVector(side, sign*(close ? 5 + .14*offset : offset));
      base.y += rng()*14 + 1;
      // Keep the first flight clear of the telescope and waterfall.
      if (seg.idx === 1 && i === 1) base.set(3.82,5.23,-23.8);
      if (seg.idx === 1 && i === 3) base.set(-12.1,12,-27.8);
      if (seg.idx === 2 && i === 1) base.y += 1.4;
      if (seg.idx === 3 && i === 1) base.x -= 14;
      const mesh = new THREE.Mesh(near, paper);
      mesh.name = 'Sky lantern';
      const halo = new THREE.Sprite(glow);
      halo.position.y = .26;
      mesh.add(halo);
      mesh.position.copy(base);
      mesh.scale.setScalar(.58 + rng()*.77);
      const tilt = rng()*.22-.11, phase = rng()*6;
      mesh.scale.y *= .97 + .1*Math.sin(phase);
      lights.push({ mesh, halo, base, tilt, phase });
      seg.group.add(mesh);
    }
    seg.updateLanterns = (eye, low, t) => {
      time.value = t;
      for (const { mesh, halo, base, tilt, phase } of lights) {
        const distance = eye.distanceTo(base);
        mesh.visible = distance < HORIZON+3;
        if (!mesh.visible) continue;
        const cutoff = (low ? 18 : 36) * (mesh.geometry === near ? 1 : .9);
        mesh.geometry = distance < cutoff ? near : far;
        // Hide occlusion from scenery behind the opaque paper.
        mesh.userData.aoSolid = mesh.geometry === near;
        halo.visible = distance < 72;
        if (halo.visible) halo.scale.setScalar(2.6*(1-THREE.MathUtils.smoothstep(distance,48,72)));
        const gust = breezeAt(base.x, base.z, t - .8);
        const sway = Math.sin(.42*t + phase);
        const drift = .68*sway + .17*gust;
        mesh.position.set(base.x + drift, base.y + .64*Math.sin(.51*t + phase)
          + .21*Math.sin(.26*t - phase), base.z - .5*drift);
        mesh.rotation.set(-.045*gust, phase+.28*Math.sin(.23*t+phase),
          tilt-.095*gust+.053*sway, 'ZXY');
      }
    };
  }
  return place;
}
