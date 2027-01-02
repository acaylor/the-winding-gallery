// The path bends, and islands can stand more than 40 m off its centre.
// Keep a buffer on both sides of the walker so even the inside of a bend
// is beyond the visible horizon before a segment can be retired.
import * as THREE from 'three';
import { wgShaderTag } from './finishes.js';

export const STREAM_RADIUS = 180;
export const FADE_START = 92;
export const HORIZON = 116;

export function streamSegments(segments, s, length, build, dispose) {
  const lo = Math.max(0, Math.floor((s-STREAM_RADIUS)/length));
  const hi = Math.floor((s+STREAM_RADIUS)/length);
  // Start nearby downloads first, including after a map jump. A photo
  // never needs the extra margin for off-path landmarks.
  function visit(i) {
    if (!segments.has(i)) build(i);
    segments.get(i).preview?.(Math.abs((i+.5)*length-s));
  }
  const mid = Math.floor(s/length);
  visit(mid);
  for (let n = 1; mid+n <= hi || mid-n >= lo; n++) {
    if (mid+n <= hi) visit(mid+n);
    if (mid-n >= lo) visit(mid-n);
  }
  // Acquire the new plates before releasing old ones. A jump across a
  // loop can reuse the same photographs even when no segments overlap.
  for (const i of segments.keys()) if (i < lo || i > hi) dispose(i);
}

// Each shared mesh carries a signed switch distance in one byte per
// vertex. Positive is the detailed mesh, negative the simplified one.
// Keep the same attribute through the material override for occlusion.
const BLEND = .84;
export function detailLevel(geometry, distance) {
  if (geometry.hasAttribute('_lod')) return;
  const values = new Int8Array(geometry.attributes.position.count).fill(distance);
  geometry.setAttribute('_lod', new THREE.BufferAttribute(values, 1));
}

const origin = new THREE.Vector3();
export function blendLevels(lod) {
  const [near, far] = lod.levels;
  for (const level of lod.levels) {
    level.object.traverse(o => {
      if (o.isMesh) detailLevel(o.geometry, level === near ? far.distance : -far.distance);
    });
  }
  lod.update = function (camera) {
    const d = origin.setFromMatrixPosition(this.matrixWorld).distanceTo(camera.position);
    near.object.visible = d < far.distance;
    far.object.visible = d > far.distance*BLEND;
  };
}

// Keep the meadow at full height until it disappears with the road.
// Only the tessellation changes, over a little more than a second at walking speed.
export const MEADOW_BLEND = 10;
export const MEADOW_DETAIL = 19;
export const FOOTLIGHT_BLEND = 20;
export const FOOTLIGHT_DETAIL = 40;
export const FOOTLIGHT_CENTRE = .635; // height of the glass in the Blender kit

// Complementary coverage during a change in mesh detail.
const threshold = 'fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056,.00583715))))';

// The dome draws last among opaque objects. Leave the nearest surface's
// coverage in destination alpha, so it blends once, regardless of how many
// other surfaces are behind it. Keep depth for the transparent passes.
export const horizonAlpha = `
  gl_FragColor.a *= 1. - smoothstep(${FADE_START}., ${HORIZON}., wgRange);`;

export function fadeScenery(mat, low = false) {
  const previous = mat.onBeforeCompile;
  mat.defaultAttributeValues = { ...mat.defaultAttributeValues, _lod: [0] };
  wgShaderTag(mat, 'horizon');
  mat.onBeforeCompile = (shader, renderer) => {
    previous.call(mat, shader, renderer);
    const varyings = 'varying vec3 wgEye;\nvarying float wgBlend;\n';
    shader.vertexShader = varyings + 'attribute float _lod;\n' + shader.vertexShader
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        wgEye = mvPosition.xyz * mat3(viewMatrix);
        wgBlend = 0.;
        ${low ? '#ifndef USE_INSTANCING' : ''}
        if (_lod != 0.) {
          vec3 root = modelViewMatrix[3].xyz;
          float start = ${BLEND}*abs(_lod);
          #ifdef USE_INSTANCING
            // The metal body and the occlusion pass follow the same
            // bulb, even at the opposite ends of a curved row.
            if (abs(_lod) == ${FOOTLIGHT_DETAIL}.) {
              root = (modelViewMatrix * (instanceMatrix * vec4(0., ${FOOTLIGHT_CENTRE}, 0., 1.))).xyz;
              start = ${FOOTLIGHT_BLEND}.;
            }
          #endif
          #if defined(USE_INSTANCING) && defined(WG_WIND)
            // Both meshes share each stem's wind pivot. Changing detail
            // here keeps petals attached and avoids switching a whole row.
            if (abs(_lod) == ${MEADOW_DETAIL}.) {
              root = (modelViewMatrix * (instanceMatrix * vec4(_pivot, 1.))).xyz;
              start = ${MEADOW_BLEND}.;
            }
          #endif
          float k = smoothstep(start, abs(_lod), length(root));
          wgBlend = _lod > 0. ? k : k-1.;
        }
        ${low ? '#endif' : ''}`);
    // Texture filtering and bump lighting need derivatives from neighbouring
    // pixels. Discarding them early turns the blend white on NVIDIA OpenGL.
    // The occlusion pass finishes its surface lookups without opaque_fragment.
    const surface = mat.isMeshNormalMaterial ? '#include <normal_fragment_maps>' : '#include <opaque_fragment>';
    shader.fragmentShader = varyings + shader.fragmentShader.replace(surface, `${surface}
      float wgRange = length(wgEye);
      if (wgRange >= ${HORIZON}.) discard;
      if (wgBlend != 0.) {
        float mask = ${threshold};
        if (wgBlend > mask || wgBlend <= mask-1.) discard;
      }
      ${mat.isMeshNormalMaterial ? '' : horizonAlpha}`);
  };
}
