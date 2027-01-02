// Water and spray from both channels share one mesh, clock and draw per tower.
import * as THREE from 'three';
import { seededRand } from './gallery-math.js';
import { HORIZON } from './scenery.js';
import { moonDirection } from './sky.js';

// Blender exports three points per quadratic curve across the channel.
// Interpolate adjacent curves so every ribbon begins on the same surface.
function guide(points, across) {
  const last = points.length / 9 - 1;
  const x = across * last;
  const offset = Math.min(Math.floor(x), last - 1);
  function sample(k) {
    const i = offset * 9 + k;
    return new THREE.Vector3().fromArray(points, i)
      .lerp(new THREE.Vector3().fromArray(points, i + 9), x - offset);
  }
  return new THREE.QuadraticBezierCurve3(sample(0), sample(3), sample(6));
}

function waterfallGeometry(outlets) {
  const positions = [], uvs = [], flows = [], indices = [];
  const approach = 6, fall = 44;
  function ribbon(points, left, right, speed, seed, spray = 0) {
    const columns = spray ? 4 : 8;
    const first = spray ? 0 : -approach;
    const stride = fall - first + 1;
    for (let i = 0; i <= columns; i++) {
      const u = i / columns;
      const curve = guide(points, THREE.MathUtils.lerp(left, right, u));
      const lip = curve.v2;
      const duration = curve.v0.distanceTo(lip) / speed;
      // The derivative of the channel at its end is the launch velocity.
      const velocity = lip.clone().sub(curve.v1).multiplyScalar(2 / duration);
      const side = new THREE.Vector3(velocity.z, 0, -velocity.x).normalize();
      const fold = Math.sin(seed + 10 * u) * .12 + Math.cos(seed + 19 * u) * .055;
      for (let j = first; j <= fall; j++) {
        const t = j < 0 ? duration * j / approach : 2.58 * j / fall;
        const p = j < 0 ? curve.getPoint(1 + t / duration) : lip.clone();
        if (t > 0) {
          p.addScaledVector(velocity, t);
          p.y -= 4.905 * t * t;
          // Separate the folds just beyond the lip. Mist fans out faster
          // and drifts to the leeward side of the sheet.
          const loose = t * THREE.MathUtils.smoothstep(t, 0, .45);
          p.addScaledVector(velocity, loose * (fold + (spray ? .13 : 0)));
          const spread = spray ? 2.3 : .36;
          const gust = spray ? .69 : .32;
          p.addScaledVector(side, gust*t*t + loose * (spread*(u-.5) + .09*Math.sin(seed + 5*t)));
        }
        positions.push(p.x, p.y, p.z);
        uvs.push(u, t);
        flows.push(seed, spray, right - left);
        if (i && j > first) {
          const k = positions.length / 3 - 1;
          indices.push(k-stride-1, k-stride, k, k-stride-1, k, k-1);
        }
      }
    }
  }
  for (const [i, points] of outlets.entries()) {
    const seed = i * 31;
    // Narrow edge streams flank two deeper, faster tongues of water.
    ribbon(points, 0, .19, 1.41, seed + 1);
    ribbon(points, .125, .53, 2.05, seed + 3);
    ribbon(points, .45, .87, 1.73, seed + 8);
    ribbon(points, .8, 1, 1.24, seed + 13);
    ribbon(points, .01, .36, 1.58, seed + 6, 1);
    ribbon(points, .48, .98, 1.93, seed + 17, 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flows, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Leave room for the shader's wind displacement at the ends.
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 1;
  return geometry;
}

// A small, repeating random field. Mip filtering keeps subpixel foam from
// sparkling at a distance. Each channel provides an independent noise value.
function noiseTexture() {
  const rand = seededRand(48215);
  const data = Uint8Array.from({ length: 128 * 128 * 4 }, () => rand() * 256);
  const map = new THREE.DataTexture(data, 128, 128);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function cascade(time, { mainOutlet, sideOutlet }) {
  const outlets = [mainOutlet, sideOutlet];
  if (outlets.some(p => !Array.isArray(p) || p.length < 18 ||
      p.length % 9 !== 0 || !p.every(Number.isFinite))) {
    console.warn('Missing or invalid cliff guides. Continuing without waterfalls.');
    return null;
  }
  const material = new THREE.ShaderMaterial({
    uniforms: { time, field: { value: noiseTexture() }, moon: { value: moonDirection } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader, fragmentShader,
  });
  const mesh = new THREE.Mesh(waterfallGeometry(outlets), material);
  mesh.name = 'cascade';
  return mesh;
}

const vertexShader = `
  attribute vec3 flow;
  uniform float time;
  varying vec4 vStream;
  varying float vWidth;
  varying vec3 vEye, vNormal;
  void main() {
    vStream = vec4(uv, flow.xy);
    vWidth = flow.z;
    float t = uv.y;
    float phase = (t - time * mix(1., .58, flow.y)) * 5. + flow.x;
    float flutter = sin(phase + uv.x * 2.) + .45 * sin(phase * 2.7 + uv.x * 4.);
    float gust = smoothstep(.14, 1.95, t) * mix(.18, .43, flow.y);
    vec3 p = position + gust * vec3(flutter, 0., cos(phase * .76 + uv.x * 3.));
    vec4 view = modelViewMatrix * vec4(p, 1.);
    vEye = -view.xyz;
    vNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * view;
  }`;

const fragmentShader = `
  uniform sampler2D field;
  uniform vec3 moon;
  uniform float time;
  varying vec4 vStream;
  varying float vWidth;
  varying vec3 vEye, vNormal;

  vec4 noiseAt(vec2 p) { return texture2D(field, p / 128.) - .5; }

  void main() {
    float u = vStream.x, t = vStream.y, seed = vStream.z, spray = vStream.w;
    // A fixed point in this field follows a packet of water. Airborne
    // droplets lag behind the stream, then shear into smaller eddies.
    float travel = t - time * mix(1., .57, spray);
    // The narrower edges break into drops before the deep central flow.
    float air = smoothstep(.08, .97 + 1.58 * vWidth, t);
    vec4 curl = noiseAt(vec2(u * 2.5 + seed, travel * 4.2));
    // Fine turbulence travels a little slower than the falling sheet, so
    // even a long drop keeps rolling into short-lived billows.
    vec4 eddy = noiseAt(vec2(u * 5. + seed, (travel + .21*time) * 18.) + curl.xy);
    float x = u + (.054 + air * .31) * curl.x + air * .28 * eddy.x;
    vec4 ripple = noiseAt(vec2(x * 8. + seed, travel * 13. + curl.y) + eddy.yz * air);
    vec4 fleck = noiseAt(vec2(x * 29. + seed, travel * 43.) + ripple.zw * 1.4);
    vec4 drops = noiseAt(vec2(u * 44. + seed, travel * 152.) + fleck.xy);
    float rim = min(x, 1.-x);
    float fade = (1. - smoothstep(1.09, 2.42, t)) * (1. - smoothstep(55., ${HORIZON}., length(vEye)));
    fade *= smoothstep(0., .14, min(u, 1.-u));
    vec3 V = normalize(vEye);
    vec3 L = mat3(viewMatrix) * moon;
    float backlight = pow(max(0., -dot(V,L)), 5.);
    vec3 color;
    float alpha;
    if (spray > .5) {
      float cloud = curl.z + eddy.y * .68 + ripple.y * .54 + fleck.x * .29;
      float puff = smoothstep(-.18, .5, cloud);
      alpha = smoothstep(.11, .88, t) * smoothstep(-.06, .48, rim) * puff * .42;
      color = vec3(.47,.61,.89) * (.81 + .55 * backlight);
    } else {
      vec3 N = normalize(vNormal + vec3(ripple.xy + fleck.zw * .48, curl.z) * .48);
      if (dot(N, V) < 0.) N = -N;
      float fresnel = .02 + .98 * pow(1. - clamp(dot(N,V), 0., 1.), 5.);
      float glint = pow(max(0.,dot(reflect(-L,N), V)), 46.);
      float light = .71 + .29 * dot(N, L);
      float bubbles = .49 * curl.w + .54 * ripple.x + .59 * fleck.w + .41 * drops.x;
      float foam = smoothstep(-.22, .58, bubbles + .29 * smoothstep(-.18, .63, t));
      vec3 glass = mix(vec3(.056,.135,.24), vec3(.49,.56,.94), fresnel);
      vec3 white = vec3(.76,.89,1.08) * (light + backlight * .38);
      color = mix(glass + glint * 1.55, white, foam);
      float holes = .64 * curl.y + .47 * ripple.y + fleck.x * .31 + eddy.z * .81 + drops.z * .52;
      float body = smoothstep(-.04,.18, rim + ripple.z * (.074 + .32 * air));
      float breakup = smoothstep(-.82 + air * .94, -.37 + air * 1.02, holes + rim * .64);
      alpha = body * mix(.36 + .24*fresnel, .89, foam) * breakup;
      alpha *= smoothstep(-.96, -.55, t);
    }
    gl_FragColor = vec4(color, fade * alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
