// The horizon follows the eye. Everything nearer (including the observatory)
// lives in world space so the silhouettes separate around a bend.
import * as THREE from 'three';
import { FADE_START } from './scenery.js';

export const moonDirection = new THREE.Vector3(1., .47, -.75).normalize();

// Both the lighting passes and the reflection bake draw into RGBA16F textures.
export function supportsHDR(renderer) {
  return renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
}

// A half-turn panorama covers about 90 degrees of the view at 16:9.
// Size it for physical pixels, including high-DPI and fullscreen displays.
export function skyWidth(detailed, maxTextureSize, width, height) {
  if (!detailed || maxTextureSize < 4096) return 0;
  return maxTextureSize >= 8192 && width * height > 2560 * 1440 ? 8192 : 4096;
}

export async function buildSky(group, scene, renderer, detailed = true) {
  const loader = new THREE.TextureLoader();
  async function map(name) {
    try {
      const texture = await loader.loadAsync('/assets/' + name);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      return texture;
    } catch {
      console.warn('Missing sky texture', name);
      return null;
    }
  }
  const canvas = renderer.domElement;
  const target = () => skyWidth(detailed, renderer.capabilities.maxTextureSize, canvas.width, canvas.height);
  const initial = target();
  async function loadSky() {
    if (initial === 8192) {
      const large = await map('twilight-8k.webp');
      if (large) return large;
    }
    if (initial) {
      const medium = await map('twilight-4k.webp');
      if (medium) return medium;
    }
    return map('afterglow.webp');
  }
  const [panorama, moon, clouds] = await Promise.all([
    loadSky(), map('lroc-color.jpg'),
    detailed && renderer.capabilities.maxTextureSize >= 3072 ? map('clouds.webp') : null,
  ]);
  const baked = panorama?.image.width >= 4096;
  const mat = new THREE.ShaderMaterial({
    defines: baked ? { BAKED_SKY: 1 } : {},
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      panorama: { value: panorama }, moon: { value: moon },
      paintedSky: { value: !!panorama }, lunarMap: { value: !!moon },
      moonDir: { value: moonDirection },
    },
    vertexShader: `
      varying vec3 vDir;
      varying vec2 vSky;
      void main() {
        vDir = position;
        // SphereGeometry runs east to west. Leave longitude unwrapped so
        // mip selection stays continuous at both ends of the panorama.
        vSky = vec2(2. - 2.*uv.x, (uv.y - .5)*3.14159265 + .042);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      varying vec2 vSky;
      uniform sampler2D panorama, moon;
      uniform bool paintedSky, lunarMap;
      uniform vec3 moonDir;
      void main() {
        vec3 zenith = vec3(.002,.005,.033);
        float elevation = vSky.y;
        #ifdef BAKED_SKY
          // The bake has 7/32 of a half-turn above the horizon and 6/32 below.
          float v = (6. + 32.*elevation/3.14159265) / 13.;
          vec3 sky = texture2D(panorama, vec2(vSky.x, v)).rgb;
          sky = mix(sky, zenith, smoothstep(.86,1.,v));
          sky = mix(vec3(.045,.066,.21), sky, smoothstep(0.,.17,v));
        #else
          // The original loading image needs an overlap to hide its ends.
          float v = elevation > 0. ? .28 + elevation * 1.04 : .28 * exp(elevation * 3.);
          vec2 uv = vec2(fract(vSky.x-.02)*.9, v);
          vec2 dx = dFdx(vec2(vSky.x*.9,v)), dy = dFdy(vec2(vSky.x*.9,v));
          vec3 sky = mix(textureGrad(panorama, uv+vec2(.9,0), dx, dy).rgb,
                         textureGrad(panorama, uv, dx, dy).rgb, smoothstep(.0,.099,uv.x));
          if (!paintedSky) sky = mix(vec3(.52,.32,.55), zenith, smoothstep(-.08,.52,elevation));
          sky = mix(sky, zenith, smoothstep(.86,1.01,v));
          sky = mix(vec3(.045,.066,.21), sky, smoothstep(-.91,-.32,elevation));
        #endif
        sky *= vec3(.93,.92,1.04);
        // Project the LROC mosaic onto a disk that stays round at wide angles.
        vec3 viewRay = mat3(viewMatrix) * normalize(vDir);
        vec3 viewMoon = mat3(viewMatrix) * moonDir;
        vec2 p = (viewRay.xy * max(-viewMoon.z, 0.) / max(-viewRay.z,.001) - viewMoon.xy) / .062;
        float d = length(p) * .062;
        if (viewMoon.z > -.1) d = 10.;
        sky += vec3(.36,.53,1.) * (.45*exp(-d*11.) + .26*exp(-abs(d-.062)*75.));
        if (d < .12) {
          float r = length(p);
          float z = sqrt(max(0.,1.-r*r));
          vec2 uvMoon = vec2(.5+atan(p.x,z)/6.283185, .5+asin(clamp(p.y,-1.,1.))/3.141593);
          float albedo = lunarMap ? texture2D(moon,uvMoon).r : .5;
          vec3 pearl = vec3(1.,.94,.78) * (.28 + 1.14 * albedo + .13 * (1.-z));
          sky = mix(sky,pearl,1.-smoothstep(.987,1.006,r));
        }
        gl_FragColor = vec4(sky, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1600, 256, 128), mat);
  // Draw behind opaque objects after they have filled the depth buffer.
  dome.renderOrder = 5;
  group.add(dome);
  group.userData.sky = panorama ? 'panorama' : 'gradient';

  // Upgrade once on a move to a larger display. Both bakes share a projection
  // and lighting, so the reflection probe and shader can stay in place.
  if (baked && initial === 4096) {
    group.userData.resizeSky = async () => {
      if (target() !== 8192) return;
      delete group.userData.resizeSky;
      const large = await map('twilight-8k.webp');
      if (!large) return;
      mat.uniforms.panorama.value = large;
      panorama.dispose();
    };
    group.userData.resizeSky();
  }

  // Bake this same sky and a few strips of lamplight into the gilding.
  // A context reset drops render targets. Three.js reuploads the source
  // maps, but the reflection probe must be rendered again.
  function lightProbe() {
    const env = new THREE.Scene();
    const proxy = dome.clone();
    proxy.scale.setScalar(.03);
    // The walk blends into the depth buffer. The probe fills empty space.
    const blend = mat.blending;
    mat.blending = THREE.NoBlending;
    env.add(proxy);
    const bulb = new THREE.SphereGeometry(.9, 8, 6);
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffab48).multiplyScalar(5) });
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + .4;
      const glint = new THREE.Mesh(bulb, amber);
      glint.position.set(Math.cos(a)*30, -1.5+i%3, Math.sin(a)*30);
      env.add(glint);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    // After restoration the former target belongs to the discarded
    // context. Issuing deletes for it on the new one is invalid.
    scene.environment = pmrem.fromScene(env, .03, .1, 100, { size: 128 }).texture;
    pmrem.dispose();
    mat.blending = blend;
    bulb.dispose();
    amber.dispose();
  }
  if (supportsHDR(renderer)) {
    scene.environmentIntensity = .6;
    lightProbe();
    canvas.addEventListener('webglcontextrestored', lightProbe);
  }

  // Stop just inside the transition. The depth test still skips near
  // scenery, and the panorama fills the uncovered fraction of distant
  // silhouettes. Only the walk uses this blend, never the reflection bake.
  dome.scale.setScalar((FADE_START-1)/1600);
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneMinusDstAlphaFactor;
  mat.blendDst = THREE.DstAlphaFactor;
  mat.blendSrcAlpha = THREE.OneFactor;
  mat.blendDstAlpha = THREE.ZeroFactor;
  return clouds && cloudBank(clouds);
}

// The horizon is at infinity, but the lowest clouds slide under the
// bridge. Match the twilight haze as the view nears the panorama.
function cloudBank(texture) {
  texture.wrapT = THREE.RepeatWrapping;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { bank: { value: texture }, uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      uniform sampler2D bank;
      uniform float uTime;
      void main() {
        vec2 wind = vec2(.19, -.095) * uTime;
        vec2 uv = (vWorld.xz - wind) * vec2(1., -1.) / 320.;
        float down = normalize(cameraPosition - vWorld).y;
        vec3 clouds = texture2D(bank, uv).rgb;
        gl_FragColor = vec4(clouds, .97 * smoothstep(.30, .52, down));
      }`,
  });
}
