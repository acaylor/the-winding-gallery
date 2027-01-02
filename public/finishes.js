// Material hooks run once per shared material, before the height fog hook.
// Keep a distinct shader key for each combination, including low quality.
import * as THREE from 'three';

export function wgShaderTag(mat, tag) {
  mat.userData.wgTags = (mat.userData.wgTags || '') + '|' + tag;
  mat.customProgramCacheKey = function () { return this.userData.wgTags; };
}

// The nearby point source represents light spread over a diffuser. Limit
// the inverse-square peak on the cage, post and inner walls of the gate.
const lanternLights = THREE.ShaderChunk.lights_pars_begin
  .replace('getDistanceAttenuation( lightDistance, pointLight.distance',
    'getDistanceAttenuation( sqrt(lightDistance*lightDistance + .62), pointLight.distance');

// One linear map in physical units. Scratches interrupt the oxide, exposing
// brighter metal with lower roughness. Pitted areas lose their metallic sheen.
export function weatherMetal(mat, foundry) {
  const bronze = mat.name === 'Oil-rubbed bronze';
  mat.roughness = bronze ? .91 : .75;
  mat.metalness = bronze ? .72 : .81;
  mat.envMapIntensity = 1.18;
  mat.bumpMap = mat.roughnessMap = foundry;
  mat.bumpScale = .29;
  wgShaderTag(mat, 'weathered');
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        float tarnish = smoothstep(.37, .94, texelRoughness.b);
        float wear = 1. - smoothstep(.08, .55, texelRoughness.r);
        diffuseColor.rgb *= 1.02 - .35*tarnish + .43*wear;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.048,.119,.098), .72*tarnish);
        roughnessFactor = clamp(roughnessFactor - .16*wear, .33, .94);
        metalnessFactor *= 1. - .79*tarnish;`)
      .replace('#include <lights_pars_begin>', lanternLights);
  };
}

// The arch and gate share the island's lichen scan. On the dressed faces
// only a little survives, mostly on the ledges and close to the garden.
function weatherStone(mat, mossMap) {
  wgShaderTag(mat, 'carved');
  mat.onBeforeCompile = shader => {
    shader.uniforms.lichen = { value: mossMap };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float exposure;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        exposure = .17 + .51*max(normal.y, 0.) + .55*(1. - smoothstep(.12, 1.03, position.y));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float exposure;\nuniform sampler2D lichen;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 crust = texture2D(lichen, vMapUv * .81).rgb;
        float lichenMask = smoothstep(.018, .074, crust.g - crust.b);
        diffuseColor.rgb *= .86 + .94*crust.g;
        diffuseColor.rgb = mix(diffuseColor.rgb, crust*vec3(.84, 1.12, .81),
          lichenMask * min(.87, exposure));`)
      .replace('#include <lights_pars_begin>', lanternLights);
  };
}

function opal(mat, foundry) {
  mat.color.setHex(0x64381c);
  mat.roughness = .46;
  mat.metalness = 0;
  mat.emissive.setRGB(1, 1, 1);
  mat.emissiveIntensity = 1;
  mat.bumpMap = foundry;
  mat.bumpScale = .16;
  wgShaderTag(mat, 'opal');
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      vec2 panel = vBumpMapUv;
      float heat = exp(-11. * pow2(panel.y - .54));
      float edge = smoothstep(.0, .18, abs(fract(panel.x * 8.) - .5));
      float glass = texture2D(bumpMap, panel * vec2(2., 1.)).g;
      totalEmissiveRadiance = mix(vec3(.7, .17, .027), vec3(3.1, 1.42, .52), heat)
        * (1.06 - .24 * edge) * (.78 + .31 * glass);`);
  };
}

// Thin leaves pass some moonlight through to the shaded face. Keep the
// specular response low, including the grazing reflections from the sky.
function foliage(mat, detail) {
  mat.roughness = .96;
  mat.envMapIntensity = .48;
  if (detail) {
    mat.bumpMap = detail;
    mat.bumpScale = .12;
  }
  wgShaderTag(mat, 'foliage');
  mat.onBeforeCompile = shader => {
    // Thin triangles may cover only one sample. Interpolate the painted
    // colour inside the leaf instead of extrapolating at the pixel centre.
    for (const stage of ['vertex','fragment']) {
      const chunk = 'color_pars_' + stage;
      const key = stage + 'Shader';
      shader[key] = shader[key].replace('#include <' + chunk + '>',
        THREE.ShaderChunk[chunk].replace('varying vec4 vColor;', 'centroid varying vec4 vColor;'));
    }
    shader.fragmentShader = shader.fragmentShader
      // Roll off only the highlights, with the same gain in each channel.
      // Clipping the channels independently turned bright petals white.
      .replace('#include <opaque_fragment>', `
        float peak = max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
        if (peak > .36) {
          float highlight = peak - .36;
          outgoingLight *= (.36 + .52*highlight/(.52+highlight)) / peak;
        }
        #include <opaque_fragment>`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef USE_BUMPMAP
          vec3 tissue = texture2D(bumpMap, vBumpMapUv).rgb;
          diffuseColor.rgb *= .83 + tissue.r * .21 + tissue.b * vec3(.21, .17, .12);
        #endif`)
      .replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      reflectedLight.directSpecular *= .23;
      reflectedLight.indirectSpecular *= .29;
      #if NUM_DIR_LIGHTS > 0
        float backlit = max(0., -dot(normal, directionalLights[0].direction));
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color
          * (.045 + .18 * backlit);
      #endif`);
  };
}

export function finishProp(mat, { foundry, limestoneColor, limestoneRough, rockNormal, mossMap, mossNormal }) {
  switch (mat.name) {
    case 'Honey opal':
      opal(mat, foundry);
      break;
    case 'Oil-rubbed bronze':
    case 'Worn champagne brass':
    case 'Sun brass':
      weatherMetal(mat, foundry);
      break;
    case 'Moonstone':
    case 'Chalk and slate':
    case 'Carved limestone':
      mat.color.setScalar(mat.name === 'Carved limestone' ? 2.32 : 3.65);
      if (mat.name === 'Carved limestone') weatherStone(mat, mossMap);
      mat.map = limestoneColor;
      mat.roughnessMap = limestoneRough;
      mat.normalMap = rockNormal;
      mat.normalScale.setScalar(.32);
      break;
    case 'Gate glass':
      mat.color.setHex(0x653c19);
      break;
    case 'Verdigris copper':
      weatherMetal(mat, foundry);
      mat.metalness = .48;
      mat.roughness = .85;
      mat.bumpScale = .21;
      break;
    case 'Recessed slate':
      mat.map = limestoneColor;
      mat.color.setHex(0x647383);
      mat.normalMap = rockNormal;
      mat.normalScale.setScalar(.18);
      break;
    case 'Meadow':
    case 'Bellflowers':
      foliage(mat, foundry);
      break;
    case 'Basalt':
      mat.map = mossMap;
      mat.normalMap = mossNormal;
      mat.normalScale.setScalar(.62);
      mat.color.setRGB(4.1, 4.4, 4.24);
      break;
    case 'Mountain forest':
    case 'Pine needles — sage tips':
      foliage(mat);
      break;
    case 'Dyed linen':
    case 'Sailcloth':
      mat.bumpMap = foundry;
      mat.bumpScale = .14;
      wgShaderTag(mat, 'fabric');
      mat.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          vec3 cloth = texture2D(bumpMap, vBumpMapUv).rgb;
          diffuseColor.rgb *= .76 + cloth.g * .31 + cloth.r * .11;`);
      };
      break;
    case 'Willow':
      mat.bumpMap = foundry;
      mat.bumpScale = .23;
      mat.roughness = .97;
      mat.envMapIntensity = .65;
      break;
  }
}
