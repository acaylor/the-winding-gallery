// The curb lamps are four metres apart and have short, non-overlapping
// pools. Index their centres in half-metre cells so even a close-up of
// the meadow costs one lookup per fragment, independent of the lamp count.
import * as THREE from 'three';
import { wgShaderTag } from './finishes.js';

const size = 256;
const span = size / 2;

export function createFootlights() {
  const data = new Float32Array(size*size*4);
  const grid = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
  grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
  let previous;
  function update(segments, index) {
    if (index === previous) return;
    previous = index;
    data.fill(0);
    // Seven 16 m segments fit inside the repeating 128 m grid. Store
    // absolute positions so a wrap can never light a remote stretch.
    for (let i = index-3; i <= index+3; i++) {
      for (const p of segments.get(i)?.footlights || []) {
        const x = Math.floor(p.x*2), z = Math.floor(p.z*2);
        for (let v = z-3; v <= z+3; v++) {
          for (let u = x-3; u <= x+3; u++) {
            const k = ((v & (size-1))*size + (u & (size-1)))*4;
            const cx = (u+.5)/2, cz = (v+.5)/2;
            if (data[k+3] && (cx-p.x)**2 + (cz-p.z)**2 >
              (cx-data[k])**2 + (cz-data[k+2])**2) continue;
            p.toArray(data, k);
            data[k+3] = 1;
          }
        }
      }
    }
    grid.needsUpdate = true;
  }

  function apply(mat) {
    const leaves = mat.name === 'Meadow' || mat.name === 'Bellflowers';
    const previous = mat.onBeforeCompile;
    wgShaderTag(mat, leaves ? 'footlight-leaves' : 'footlight');
    mat.onBeforeCompile = (shader, renderer) => {
      previous.call(mat, shader, renderer);
      shader.uniforms.footlights = { value: grid };
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform highp sampler2D footlights;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
          vec4 bulb = texture2D(footlights, world.xz / ${span}.);
          vec3 delta = bulb.xyz - world;
          float r2 = dot(delta,delta);
          float spill = bulb.w * (1.-smoothstep(.45,2.23,r2))
                     * (1.-smoothstep(14.,36.,length(vViewPosition)));
          if (spill > 0.) {
            vec3 L = mat3(viewMatrix) * delta * inversesqrt(max(.001,r2));
            float cosine = dot(normal,L);
            float incidence = ${leaves ? '.13 + .42*abs(cosine)' : 'max(0.,cosine)'};
            float shine = pow(max(0.,dot(reflect(-L,normal),normalize(vViewPosition))),12.);
            vec3 amber = vec3(1.,.39,.105) * (1.68 * spill / (${leaves ? '.46' : '.23'} + r2));
            reflectedLight.directDiffuse += amber * incidence * material.diffuseContribution;
            reflectedLight.directSpecular += amber * shine * (.021 + .1*metalnessFactor);
          }`);
    };
  }

  return { update, apply };
}

// Hand-blown opal. A hot centre fades to honey at the collars and
// grazing angles. Follow the glass in local space as the path turns.
export function footlightGlass() {
  // Self-lit glass keeps its amber tint in both quality modes. The
  // scenery shader still fades it into the horizon with its housing.
  const glass = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  wgShaderTag(glass,'footlight-opal');
  glass.onBeforeCompile = shader => {
    const varying = 'centroid varying vec3 glassP; centroid varying float glassFacing; varying float glassRange;\n';
    shader.vertexShader = varying + shader.vertexShader
      .replace('#include <project_vertex>', `#include <project_vertex>
        glassP = position;
        glassRange = length(mvPosition.xyz);
        vec3 radial = normalMatrix * mat3(instanceMatrix) * vec3(position.x,0.,position.z);
        glassFacing = dot(normalize(radial),normalize(-mvPosition.xyz));`);
    shader.fragmentShader = varying + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rim = smoothstep(.04,.93,abs(glassFacing));
        float band = smoothstep(.065,.128,abs(glassP.y-.636));
        float angle = atan(glassP.z,glassP.x);
        float flute = .5+.5*cos(24.*angle + .12*sin(74.*glassP.y));
        float ribs = smoothstep(.91,.98,cos(6.*angle));
        float detail = 1.-smoothstep(8.,24.,glassRange);
        float heat = (.53+.47*rim) * (1.-.51*band) * mix(.96,.93+.1*flute-.23*ribs,detail);
        diffuseColor.rgb *= vec3(2.56,1.74,1.14)*heat;
        diffuseColor.rgb += vec3(.20,.13,.068)*pow(flute,6.)*rim*detail;
        diffuseColor.rgb *= 1. - .45*smoothstep(28.,100.,glassRange);`);
  };
  return glass;
}
