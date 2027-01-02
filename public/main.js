// ✦ The Winding Gallery ✦
// An endless winding sky-path hung with your photographs.
import * as THREE from 'three';
import { finishProp, wgShaderTag } from './finishes.js';
import { createFootlights } from './footlights.js';
import { createLanterns } from './lanterns.js';
import { STREAM_RADIUS, FADE_START, HORIZON, streamSegments, blendLevels, fadeScenery } from './scenery.js';
import { borderLayout, layPaving, plantingBeds, POST_SEAT } from './borders.js';
import { causeway, PLINTH_DROP, PLINTH_OFFSET } from './causeway.js';
import { islandSurface, fitPineRoots } from './islands.js';
import { createFrames } from './frames.js';
import { photoCache, photoProgress } from './photos.js';
import { skyGarden, skyLandmarks } from './garden.js';
import { bindStem, createWind } from './wind.js';
import { buildSky, moonDirection as MOON_DIR, supportsHDR } from './sky.js';
import { GLTFLoader } from '/vendor/three-addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '/vendor/three-addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from '/vendor/three-addons/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three-addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/three-addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from '/vendor/three-addons/postprocessing/GTAOPass.js';
import { ShaderPass } from '/vendor/three-addons/postprocessing/ShaderPass.js';
import {
  STEP, extendPath as extendPathState, makePathState,
  seededRand, mod, romanize, plateS, nextPlateIndex,
  wingOfPlate, waygateWing, segForPlateAhead, displayName,
} from './gallery-math.js';

// ───────────────────────────────────────── constants ──
const SEG_LEN = 16;          // metres of path per generated segment
const PATH_W = 5.6;          // deck width including the beds
const FIREFLY_RANGE = 170;
const EYE = 1.7;
const WALK_SPEED = 7.5;
const MAX_LAT = PATH_W / 2 - 0.6;

const COL = {
  night: 0x0b0e1c,
  fog: 0xb4a5df,
  stone: 0x474b5e,
  stoneDark: 0x33374a,
  gold: 0xe0b64a,
  flame: 0xffad47,
};

// colors pushed past 1.0 render as HDR emitters, which is what the bloom
// pass picks out of the frame
function hotColor(hex, k) {
  return new THREE.Color(hex).multiplyScalar(k);
}

// ───────────────────────────────────────── the winding path ──
// A heading integrated over gentle overlapping sine curvature, so the
// path wanders and climbs slowly into the sky.
// (The integration itself lives in gallery-math.js, where it is testable.)
const pathState = makePathState();
function extendPath(toS) {
  extendPathState(pathState, toS);
}
extendPath(STREAM_RADIUS + SEG_LEN * 2);

const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3();
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
function pathPoint(s, out) {
  extendPath(s);
  const pts = pathState.pts;
  const f = Math.max(0, s) / STEP;
  const i = Math.min(Math.floor(f), pts.length - 2);
  _pa.fromArray(pts[i]);
  _pb.fromArray(pts[i + 1]);
  return out.lerpVectors(_pa, _pb, f - i);
}
// pos + unit tangent + unit right-side vector at s
function pathFrame(s, pos, tan, side) {
  pathPoint(s, pos);
  pathPoint(s + 0.8, _p1);
  pathPoint(Math.max(0, s - 0.8), _p0);
  tan.subVectors(_p1, _p0).normalize();
  side.set(-tan.z, 0, tan.x).normalize(); // right of travel, kept level
}

// ───────────────────────────────────────── renderer & scene ──
// ?quality=low keeps the pre-0.4 pipeline: no bloom, no shadows, no mist
const query = new URLSearchParams(location.search);
const reducedEffects = query.get('quality') === 'low';
// Screenshot tooling can skip time-based camera transitions on CI, where
// headless Chrome deliberately throttles animation frames.
const CAPTURE_MODE = query.get('capture');

const canvas = document.getElementById('scene');
// Keep destination alpha for the horizon even if we discover after context
// creation that the scene must render directly to the canvas.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: reducedEffects, alpha: true });
const gl = renderer.getContext();
const LOW_FX = reducedEffects || !supportsHDR(renderer);
// Budget the physical scene separately from the softer lighting buffers.
function pixelRatio() {
  const pixels = LOW_FX ? 2560 * 1440 : 5120 * 2880;
  const maxSize = Math.min(renderer.capabilities.maxTextureSize, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  return Math.min(devicePixelRatio, 2, Math.sqrt(pixels / (innerWidth * innerHeight)),
    maxSize / Math.max(innerWidth, innerHeight));
}
renderer.setDrawingBufferSize(innerWidth, innerHeight, pixelRatio());
// Keep photographs and the sky in their original sRGB colours.
renderer.toneMapping = THREE.LinearToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
if (!LOW_FX) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(COL.fog, 0.013);

function viewAngle() {
  return THREE.MathUtils.clamp(65 + (1.48 - innerWidth / innerHeight) * 25, 65, 92);
}
const camera = new THREE.PerspectiveCamera(viewAngle(), innerWidth / innerHeight, 0.1, 2500);

// AO and bloom both composite by normalized UV. Above 1440p, keep their
// intermediate buffers bounded while the main color and depth stay native.
function lightingPass(pass) {
  const resize = pass.setSize.bind(pass);
  pass.setSize = (w, h) => {
    const scale = Math.min(1, Math.sqrt(2560 * 1440 / (w * h)));
    resize(Math.round(w * scale), Math.round(h * scale));
  };
  return pass;
}

const wind = createWind();
const footlights = createFootlights();
let composer = null;
if (!LOW_FX) {
  // Some devices can draw into half-float textures only without multisampling.
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, {
    type: THREE.HalfFloatType, samples: samples?.some(n => n >= 2) ? 2 : 0,
  });
  composer = new EffectComposer(renderer, rt);
  // GTAO and the final screen pass swap twice per frame. Only the scene
  // target ever draws geometry, so the composite needs neither depth nor MSAA.
  composer.writeBuffer.depthBuffer = false;
  composer.writeBuffer.samples = 0;
  composer.setPixelRatio(pixelRatio());
  const colour = new RenderPass(scene, camera);
  colour.clearAlpha = 0; // uncovered sky before the dome blends in
  composer.addPass(colour);
  // ground-truth ambient occlusion: corners, seams and contact points
  // darken the way night stone should (before bloom, so glows stay clean)
  const gtao = lightingPass(new GTAOPass(scene, camera, innerWidth, innerHeight));
  wind.apply(gtao.normalMaterial);
  fadeScenery(gtao.normalMaterial);
  gtao.updateGtaoMaterial({ radius: 0.45, thickness: 0.8, scale: 1.0 });
  gtao.blendIntensity = 0.65;
  // the stock pass keeps only points and lines out of its depth/normal
  // pre-pass; here glows, aurora, mist and the photos themselves are
  // transparent or unlit quads, and rendered opaque they poison the
  // occlusion buffer (and the plates must never gather AO dirt)
  gtao._overrideVisibility = function () {
    const cache = this._visibilityCache;
    this.scene.traverse((object) => {
      const mat = object.material;
      // objects tagged aoSolid stay in the pre-pass: a hidden photo plate
      // leaves the geometry *behind* it in the depth buffer, and the pass
      // then shades the plate with a ghost imprint of islands it occludes
      const skip = (object.isPoints || object.isLine || object.isSprite ||
        (mat && (mat.transparent || mat.isMeshBasicMaterial || mat.isShaderMaterial))) &&
        !object.userData.aoSolid;
      if (skip && object.visible) {
        object.visible = false;
        cache.push(object);
      }
    });
  };
  composer.addPass(gtao);
  // Only emitters should bloom. The photographs peak at 1 in linear space.
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .125, .28, 1.12);
  bloom.highPassUniforms.smoothWidth.value = .48;
  composer.addPass(lightingPass(bloom));
  // A restrained vignette. Keep dark stone clean: linear HDR grain was
  // amplified by the output transform and obscured the surface detail.
  const gradePass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uVignette: { value: 0.14 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uVignette;
      varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        vec2 q = vUv - 0.5;
        float vig = 1.0 - uVignette * dot(q, q) * 2.1;
        c.rgb *= vig;
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  composer.addPass(gradePass);
}

scene.add(new THREE.HemisphereLight(0x87a8ff, 0xbd8ca2, 1.27));
const shadowRight = new THREE.Vector3().crossVectors(camera.up, MOON_DIR).normalize();
const shadowUp = new THREE.Vector3().crossVectors(MOON_DIR, shadowRight);
const moonLight = new THREE.DirectionalLight(0xb3d8ff, 2.48);
moonLight.position.copy(MOON_DIR);
scene.add(moonLight, moonLight.target);
if (!LOW_FX) {
  // the moon casts shadows within a frustum that follows the walker
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  const sc = moonLight.shadow.camera;
  sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45;
  sc.near = 1; sc.far = 260;
  moonLight.shadow.bias = -0.0004;
  moonLight.shadow.normalBias = .052;
  moonLight.shadow.radius = 2.5;
  moonLight.shadow.intensity = .86;
}

// Warm fill catches the edges of the curbs and lights the islands
// from the sunset side of the sky.
const rimLight = new THREE.DirectionalLight(0xffb189, 1.04);
rimLight.position.set(-.58, .19, .68);
scene.add(rimLight);

// A soft bounce from the walkway, without drawing another six shadow maps.
const walkerLight = new THREE.PointLight(0xffb067, 3, 12, 2);
scene.add(walkerLight);

// ───────────────────────────────────────── sky, stars, moon ──
const skyGroup = new THREE.Group();
scene.add(skyGroup);

// stars — varied in size, brightness and colour temperature, only some
// of them breathing (a sky where every point pulses in unison reads fake)
{
  const N = 4200;
  const pos = new Float32Array(N * 3);
  const phase = new Float32Array(N);
  const size = new Float32Array(N);
  const bright = new Float32Array(N);
  const twk = new Float32Array(N);
  const col = new Float32Array(N * 3);
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3().randomDirection();
    v.y = Math.abs(v.y) * 0.96 + 0.03;
    v.normalize().multiplyScalar(1500);
    pos.set([v.x, v.y, v.z], i * 3);
    phase[i] = Math.random() * Math.PI * 2;
    // a power law: mostly faint pinpricks, a rare few large and brilliant
    size[i] = .95 + Math.pow(Math.random(), 5) * 2.6;
    bright[i] = 0.38 + Math.pow(Math.random(), 1.7) * 0.95;
    // a minority carry a temperature: warm amber giants, cool blue stars
    const tk = Math.random();
    if (tk < 0.11) c.setHex(0xffd3a0);
    else if (tk < 0.22) c.setHex(0xb9ccff);
    else c.setRGB(0.85, 0.88, 1.0);
    col.set([c.r, c.g, c.b], i * 3);
    // roughly half twinkle, and gently; the rest hang steady
    twk[i] = Math.random() < 0.5 ? 0.18 + Math.random() * 0.4 : 0.0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aBright', new THREE.BufferAttribute(bright, 1));
  g.setAttribute('aTwk', new THREE.BufferAttribute(twk, 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uScale: { value: Math.max(1, canvas.height / 1180) } },
    vertexShader: `
      attribute float aPhase; attribute float aSize;
      uniform float uScale;
      attribute float aBright; attribute float aTwk; attribute vec3 aColor;
      varying float vA; varying vec3 vColor;
      uniform float uTime;
      void main() {
        float tw = 1.0 - aTwk + aTwk * (0.5 + 0.5 * sin(uTime * 0.8 + aPhase));
        // atmospheric extinction: stars die toward the horizon, so none
        // speckle the mist line or hang beside the lanterns (dome y in m)
        vA = aBright * tw * smoothstep(130.0, 540.0, position.y);
        vColor = aColor;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uScale;
      }`,
    fragmentShader: `
      varying float vA; varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * vA;
        gl_FragColor = vec4(vColor, a);
      }`,
  });
  skyGroup.add(new THREE.Points(g, starMat));
  skyGroup.userData.starMat = starMat;
}

function makeGlowTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const g2 = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  g2.addColorStop(0, 'rgba(255,255,255,0.9)');
  g2.addColorStop(0.25, hexToRgba(color, 0.55));
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = g2;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function hexToRgba(hex, a) {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ───────────────────────────────────────── shared materials & geometry ──
// Real CC0 surfaces (ambientCG) — see ASSETS.md for provenance.
const texLoader = new THREE.TextureLoader();
function surface(url, { srgb = false, repeat = null } = {}) {
  const t = texLoader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.repeat.set(...repeat);
  t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  return t;
}
const mossMap = surface('/assets/mossy-rock.webp', { srgb: true });
const mossNormal = surface('/assets/mossy-rock-normal.webp');
const pavingColor = surface('/assets/paving-color.jpg', { srgb: true });
const pavingNormal = surface('/assets/paving-normal.jpg');
const pavingAO = surface('/assets/paving-ao.jpg');
const pavingRough = surface('/assets/paving-rough.jpg');
const rockColor = surface('/assets/rock-color.jpg', { srgb: true });
const limestoneColor = surface('/assets/limestone-color.png', { srgb: true });
const limestoneRough = surface('/assets/limestone-roughness.png');
const rockNormal = surface('/assets/rock-normal.jpg');
const foundry = surface('/assets/foundry.webp');
const finishMaps = { foundry, limestoneColor, limestoneRough, rockNormal, mossMap, mossNormal };
const rockAO = surface('/assets/rock-ao.jpg');
const barkColor = surface('/assets/bark-color.jpg', { srgb: true });
const barkNormal = surface('/assets/bark-normal.jpg');

const floorMat = new THREE.MeshStandardMaterial({
  map: pavingColor, normalMap: pavingNormal,
  aoMap: pavingAO, aoMapIntensity: 0.85,
  roughnessMap: pavingRough, roughness: 1,
  vertexColors: true,
});
// break the paving's repeat: blend in a second, offset sample of the
// same stone wherever a low-frequency noise mask says so, and the grid
// never resolves — the walk goes on for kilometres over one texture
floorMat.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      float wgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float wgNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(wgHash(i), wgHash(i + vec2(1, 0)), f.x),
                   mix(wgHash(i + vec2(0, 1)), wgHash(i + vec2(1, 1)), f.x), f.y);
      }`)
    .replace('#include <map_fragment>', `
      vec4 texA = texture2D(map, vMapUv);
      vec4 texB = texture2D(map, vMapUv * 0.831 + vec2(0.353, 0.679));
      float wgMask = smoothstep(0.35, 0.65, wgNoise(vMapUv * 0.5));
      diffuseColor *= mix(texA, texB, wgMask);
    `);
};
const stoneMat = new THREE.MeshStandardMaterial({
  map: rockColor, normalMap: rockNormal, aoMap: rockAO,
  color: 0xbdc2d6, roughness: 1,
});
const stoneDarkMat = new THREE.MeshStandardMaterial({
  map: rockColor, normalMap: rockNormal, aoMap: rockAO,
  color: 0x7d8298, roughness: 1,
});
const bedMat = new THREE.MeshStandardMaterial({
  vertexColors: true, map: mossMap, normalMap: mossNormal, roughness: .97,
});
bedMat.normalScale.setScalar(.69);
footlights.apply(bedMat);
const causewayMaterials = {
  ivy: new THREE.MeshStandardMaterial({
    color: 0x749043, vertexColors: true, side: THREE.DoubleSide, roughness: .99,
  }),
};
for (const [part, name] of [['stone','Carved limestone'], ['rock','Basalt']]) {
  const mat = new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: .94 });
  finishProp(mat, finishMaps);
  if (part === 'stone') footlights.apply(mat);
  causewayMaterials[part] = mat;
}
const barkMat = new THREE.MeshStandardMaterial({
  map: barkColor, normalMap: barkNormal, roughness: 1,
});
// Satin gold. The molding's vertex colors darken the recessed fillets.
const goldMat = new THREE.MeshStandardMaterial({
  color: 0xe1bb70, metalness: .66, roughness: .64,
  emissive: 0x251908, envMapIntensity: .68,
});
const flameMat = new THREE.MeshBasicMaterial({ color: hotColor(COL.flame, 2.2) });
fadeScenery(flameMat);

// standing stones darken toward the ground they meet — baked into the
// vertices, since the screen-space AO can't reach around silhouettes
const stoneVertMat = stoneMat.clone();
stoneVertMat.vertexColors = true;
const stoneDarkVertMat = stoneDarkMat.clone();
stoneDarkVertMat.vertexColors = true;
function bakeVerticalAO(geo, yLow, yHigh, floor = 0.5) {
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.clamp((p.getY(i) - yLow) / (yHigh - yLow), 0, 1);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = floor + (1 - floor) * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

// stone textures are roughly a metre of surface — stretch a whole one
// over a 7 m lintel or a 3.6 m pillar and it reads as plastic, so the
// UVs are scaled to keep the grain near world size
function scaleUV(geo, sx, sy) {
  const a = geo.attributes.uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * sx, a.getY(i) * sy);
  return geo;
}

const glowTex = makeGlowTexture('#ffc46b');
const placeLanterns = createLanterns({ pathFrame, length: SEG_LEN, glowTex });
const curbGeo = bakeVerticalAO(new THREE.BoxGeometry(0.55, 0.3, 1.15), -0.15, 0.12, 0.5);
const gatePillarGeo = scaleUV(bakeVerticalAO(new THREE.BoxGeometry(0.9, 3.6, 0.9), -1.8, -0.2, 0.55), 1, 2.6);
const gateCapGeo = new THREE.BoxGeometry(1.2, 0.28, 1.2);
const gateLintelGeo = scaleUV(new THREE.BoxGeometry(PATH_W + 2.2, 0.75, 1.0), 4.5, 0.7);
const gateNameGeo = new THREE.PlaneGeometry(4.8, 0.9);
const plinthGeo = scaleUV(bakeVerticalAO(new THREE.CylinderGeometry(0.5, 0.72, 1.15, 6), -0.575, 0.4, 0.55), 2.4, 1);
const capGeo = new THREE.CylinderGeometry(0.62, 0.5, 0.18, 6);
const plinthBaseGeo = scaleUV(bakeVerticalAO(new THREE.CylinderGeometry(0.82, 0.96, 0.22, 6), -0.11, 0.11, 0.6), 3.2, 0.25);
const plinthNeckGeo = new THREE.CylinderGeometry(0.6, 0.54, 0.1, 6);
const postGeo = bakeVerticalAO(new THREE.CylinderGeometry(0.07, 0.1, 2.7, 6), -1.35, -0.3, 0.55);
const cageGeo = new THREE.OctahedronGeometry(0.2);
const flameGeo = new THREE.OctahedronGeometry(0.09);

// a few pre-jittered floating-rock shapes
const rockGeos = [];
for (let v = 0; v < 4; v++) {
  const g = new THREE.DodecahedronGeometry(1, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i,
      p.getX(i) * (0.75 + Math.random() * 0.55),
      p.getY(i) * (0.55 + Math.random() * 0.4),
      p.getZ(i) * (0.75 + Math.random() * 0.55));
  }
  g.computeVertexNormals();
  rockGeos.push(g);
}
// Split, tapering roots fixed to the moving rock at the first control point.
const rootGeo = (() => {
  const roots = makeMerger();
  const identity = new THREE.Matrix4();
  for (const points of [
    [[0,.09,0], [.056,-.22,.05], [-.031,-.51,.018], [-.028,-.69,-.03], [.07,-1,.08]],
    [[.04,-.16,.045], [.16,-.28,.083], [.22,-.56,.12], [.19,-.77,.12]],
    [[-.007,-.45,.015], [-.18,-.61,.09], [-.23,-.82,.04]],
  ]) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const tube = taperedTube(path, 12, points.length === 5 ? .062 : .026, .035);
    roots.add(tube, identity, 1, 1, 1);
    tube.dispose();
  }
  const geometry = roots.build();
  bindStem(geometry, -.9, -.092, -.08);
  return geometry;
})();

// Island tufts stay visible from above, with individual tips against the sky.
const grassMat = new THREE.MeshStandardMaterial({
  vertexColors: true, side: THREE.DoubleSide, roughness: 1,
});
const grassTuftGeo = (() => {
  const pos = [], colors = [], idx = [];
  const rand = seededRand(881);
  for (let i = 0; i < 83; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a);
    const h = .16 + rand() * .33, w = .006 + rand() * .011;
    const radius = rand() * .18, lean = rand() * .23;
    const light = .73 + rand() * .61;
    const base = pos.length / 3;
    for (let j = 0; j <= 3; j++) {
      const t = j / 3, r = radius + lean * t * t;
      const y = h * t - .64 * lean * t**3;
      for (const s of j === 3 ? [0] : [-1, 1]) {
        pos.push(x*r - s*z*w, y, z*r + s*x*w);
        colors.push(.013 + t*.117*light, .026 + t*.22*light, .012 + t*.052*light);
      }
      const k = base + j * 2;
      if (j) idx.push(k-2, k-1, k);
      if (j && j < 3) idx.push(k, k-1, k+1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  bindStem(g, .39, .31);
  return g;
})();

// an aurora, breathing slowly over one shoulder of the night
const auroraMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 p = position;
      // drape the ribbon so it hangs like a curtain, not a billboard
      p.y += sin(uv.x * 9.4) * 60.0;
      p.z += sin(uv.x * 5.1 + 1.7) * 130.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                 mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      // slow vertical curtains, folding sideways over minutes
      float n = noise(vec2(vUv.x * 11.0 + uTime * 0.05, uTime * 0.03));
      float n2 = noise(vec2(vUv.x * 23.0 - uTime * 0.03, 7.0 + uTime * 0.02));
      float curtain = smoothstep(0.25, 0.9, n * 0.7 + n2 * 0.45);
      float body = smoothstep(0.02, 0.25, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
      // the ribbon must dissolve before its plane runs out
      body *= smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
      vec3 c = mix(vec3(0.04, 0.54, 0.69), vec3(0.16, 0.30, 0.58), vUv.y * 1.4);
      float a = curtain * body * 0.22;
      gl_FragColor = vec4(c * a, a);
    }`,
});
{
  const aurora = new THREE.Mesh(new THREE.PlaneGeometry(2000, 520, 96, 10), auroraMat);
  aurora.position.set(-850, 560, -750);
  aurora.lookAt(0, 180, 0);
  skyGroup.add(aurora);
}

// rune glyphs stamped faintly into the flagstones
const RUNES = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᛃ', 'ᛈ', 'ᛞ', 'ᛟ'];
const runeTexes = RUNES.map((r) => {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.font = '190px serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#e0b64a';
  g.fillText(r, 128, 140);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
});

function photoCard(message) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 384;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, '#181b33');
  grad.addColorStop(1, '#0d0f20');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 384);
  g.font = '120px serif';
  g.textAlign = 'center';
  g.fillStyle = 'rgba(224,182,74,0.35)';
  g.fillText('✦', 256, 220);
  g.font = 'italic 26px Georgia, serif';
  g.fillStyle = '#eadcc0';
  g.fillText(message, 256, 300);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const placeholderTex = photoCard('conjuring…');
const unavailableTex = photoCard('Photo unavailable');

// ───────────────────────────────────────── height fog ──
// The night thickens below the walker: distant stretches of path and
// low islands sink into the mist sea instead of fading evenly. Patched
// into each world material's fog math; ?quality=low keeps plain fog.
wgShaderTag(floorMat, 'antitile');
function heightFogify(mat) {
  fadeScenery(mat, LOW_FX);
  if (LOW_FX) return;
  const prev = mat.onBeforeCompile;
  wgShaderTag(mat, 'heightfog');
  mat.onBeforeCompile = (shader, renderer) => {
    prev?.(shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        // Radial optical distance keeps the haze fixed when panning.
        // A dense blue layer lies under the path. Clear air higher up
        // keeps the cupolas and warm windows legible on distant islands.
        float range = max(.01, wgRange);
        float air = smoothstep(-14., 6., wgEye.y);
        float tau = max(range - 30., 0.) * fogDensity;
        float veil = 1. - exp(-tau*tau*mix(1.49,.32,air));
        float horizon = 1. - smoothstep(.015,.23,abs(wgEye.y)/range);
        vec3 haze = mix(vec3(.071,.083,.211), vec3(.076,.118,.332),air)
                  + vec3(.145,.084,.056)*horizon;
        // A subpixel bevel can interpolate outside its triangle under MSAA.
        // Bound its radiance before it can flood the bloom mip chain.
        gl_FragColor.rgb = mix(clamp(gl_FragColor.rgb,0.,4.), haze, veil);
      #endif`);
  };
}
for (const m of [floorMat, bedMat, ...Object.values(causewayMaterials), stoneMat, stoneDarkMat, stoneVertMat,
  stoneDarkVertMat, barkMat, goldMat, grassMat]) heightFogify(m);
const frames = createFrames({
  foundry, walnut: surface('/assets/walnut.webp'), fog: heightFogify,
  anisotropy: Math.min(16, renderer.capabilities.getMaxAnisotropy()),
});

// ──────────────────────────────── the drifting rocks (Poly Haven CC0) ──
// Scanned boulders provide the Blender island load-failure fallback.
const islandProtos = []; // Blender near/far meshes
const rockProtos = [];       // { geometry, material, half, height } — origin on the footprint
// moss takes the upward faces of the drifting rocks, in patches, the
// way weather would leave it — blended in the shader by world normal
function mossify(mat) {
  wgShaderTag(mat, 'moss');
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 wgWNor;\nvarying vec3 wgWPos;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        wgWNor = normalize(mat3(modelMatrix) * objectNormal);
        wgWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 wgWNor;
        varying vec3 wgWPos;
        float wgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wgNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wgHash(i), wgHash(i + vec2(1, 0)), f.x),
                     mix(wgHash(i + vec2(0, 1)), wgHash(i + vec2(1, 1)), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float wgUp = smoothstep(0.4, 0.85, normalize(wgWNor).y);
        float wgN = wgNoise(wgWPos.xz * 0.9);
        diffuseColor.rgb = mix(diffuseColor.rgb,
          diffuseColor.rgb * vec3(.78, 1.67, .66) * (.75 + .82 * wgN),
          wgUp * smoothstep(.22, .7, wgN));`);
  };
}
function loadIsleRocks() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder); // the rocks are meshopt-compressed
  return Promise.all(['/assets/isle-rock-1.glb', '/assets/isle-rock-2.glb', '/assets/isle-rock-3.glb']
    .map((url) => new Promise((resolve) => {
      loader.load(url, (gltf) => {
        gltf.scene.traverse((o) => {
          if (o.isMesh) {
            const g = o.geometry;
            g.computeBoundingBox();
            const bb = g.boundingBox;
            // center each rock on its own footprint, sitting on y=0
            g.translate(
              -(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
            const half = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
            mossify(o.material);
            heightFogify(o.material);
            rockProtos.push({ geometry: g, material: o.material, half, height: bb.max.y - bb.min.y });
          }
        });
        resolve();
      }, undefined, () => resolve());
    })));
}

async function loadGalleryIslands() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  try {
    const gltf = await loader.loadAsync('/assets/gallery-islands.glb');
    gltf.scene.updateMatrixWorld(true);
    const variants = new Map(), materials = new Set();
    gltf.scene.traverse(o => {
      const match = o.isMesh && /^island-(\d+)-(near|far|growth)$/.exec(o.name);
      if (!match) return;
      const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
      geometry.computeBoundingBox();
      const variant = variants.get(+match[1]) || {};
      const growth = match[2] === 'growth';
      if (!materials.has(o.material)) {
        materials.add(o.material);
        if (growth) finishProp(o.material, finishMaps);
        else {
          o.material.map = mossMap;
          o.material.normalMap = mossNormal;
          mossify(o.material);
        }
        heightFogify(o.material);
      }
      if (growth) {
        variant.growth = new THREE.Mesh(geometry, o.material);
        wind.attach(variant.growth);
      } else {
        variant[match[2]] = geometry;
        variant.material = o.material;
      }
      variants.set(+match[1], variant);
      o.geometry.dispose();
    });
    for (const [, variant] of [...variants].sort((a,b) => a[0]-b[0])) {
      if (!variant.near || !variant.far) continue;
      const bb = variant.near.boundingBox;
      variant.half = Math.max(bb.max.x-bb.min.x, bb.max.z-bb.min.z)/2;
      variant.height = bb.max.y;
      islandProtos.push(variant);
    }
  } catch (error) { console.warn('Blender islands unavailable; using scanned rocks.', error); }
  if (!islandProtos.length) await loadIsleRocks();
}

// ─────────────────── the mountain pines (procedural, Huangshan style) ──
// Windswept pines of the eastern high ranges: a leaning S-curved trunk
// grown toward the wind, and flat cloud-pruned needle pads. Each is
// grown from its segment's seed when the Blender pine kit cannot load. The
// geometry is per-tree, so it goes into the segment's disposables.
// the solid lump is now only a dimmed silhouette core beneath the needle
// cards — kept dark so mass reads at distance without showing as a blob
const padMat = new THREE.MeshStandardMaterial({
  color: 0x25311c, roughness: 1, vertexColors: true,
  emissive: 0x0d150a, emissiveIntensity: 0.3,
});
heightFogify(padMat);

// needle-pad texture: a full sheet of overlapping needle fans so a card
// reads as dense foliage rather than a few scattered whiskers. Deep green
// to dusty sage with warm tips, darker toward each cluster base, clean
// alpha. Painted at 512 with the Math.random shared-sheet exemption.
const NEEDLE_TEX_SIZE = 512;
const needleCanvas = (() => {
  const S = NEEDLE_TEX_SIZE;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const R = () => Math.random();
  const needle = (x0, y0, ang, len, w, base, tip) => {
    const tx = x0 + Math.cos(ang) * len, ty = y0 + Math.sin(ang) * len;
    const nx = Math.cos(ang + Math.PI / 2) * w, ny = Math.sin(ang + Math.PI / 2) * w;
    const grad = g.createLinearGradient(x0, y0, tx, ty);
    grad.addColorStop(0, base); grad.addColorStop(1, tip);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x0 - nx, y0 - ny); g.lineTo(x0 + nx, y0 + ny); g.lineTo(tx, ty);
    g.closePath(); g.fill();
  };
  // a cluster: a fan of many fine needles radiating from one point
  const cluster = (cx, cy, scale) => {
    const dir = R() * Math.PI * 2, spread = 0.7 + R() * 1.5;
    const hue = R();                                  // 0 deep green … 1 dusty sage
    const gr = 42 + Math.floor(hue * 36);
    const base = `rgb(${Math.floor(gr * 0.4)},${Math.floor(gr * 0.82)},${Math.floor(gr * 0.38)})`;
    const warm = R() < 0.42;                          // some fans warm at the tip
    const tip = warm
      ? `rgb(${Math.floor(gr * 1.55)},${Math.floor(gr * 1.35)},${Math.floor(gr * 0.72)})`
      : `rgb(${Math.floor(gr * 0.85)},${Math.floor(gr * 1.42)},${Math.floor(gr * 0.72)})`;
    const n = 26 + Math.floor(R() * 22);
    for (let i = 0; i < n; i++) {
      const a = dir + (R() - 0.5) * spread;
      needle(cx, cy, a, (44 + R() * 60) * scale, (1.5 + R() * 1.6) * scale, base, tip);
    }
  };
  // a darker deep layer first (longer, fills the gaps between top fans),
  // then a brighter shorter layer on top, so the sheet gains depth. A grid
  // with jitter guarantees full coverage instead of random bald patches.
  const grid = (cols, s) => {
    for (let iy = 0; iy < cols; iy++) for (let ix = 0; ix < cols; ix++) {
      const cx = (ix + 0.5) / cols * S + (R() - 0.5) * (S / cols) * 1.1;
      const cy = (iy + 0.5) / cols * S + (R() - 0.5) * (S / cols) * 1.1;
      cluster(cx, cy, s);
    }
  };
  grid(4, 1.35);   // deep, long underlayer
  grid(6, 0.95);   // dense mid sheet
  grid(7, 0.7);    // bright short tips on top
  return c;
})();
const needleTex = (() => {
  const t = new THREE.CanvasTexture(needleCanvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
// a cheap normal map derived from the needle sheet's own relief: brighter
// tips sit higher, so moonlight catches the fans instead of lighting them
// flat. Sobel over the luminance of the painted canvas → tangent normals.
const needleNormalTex = (() => {
  const S = NEEDLE_TEX_SIZE;
  const g = needleCanvas.getContext('2d');
  const src = g.getImageData(0, 0, S, S).data;
  const h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const a = src[i * 4 + 3];
    h[i] = a > 12
      ? (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.59 + src[i * 4 + 2] * 0.11) / 255
      : 0;
  }
  const nc = document.createElement('canvas');
  nc.width = nc.height = S;
  const ng = nc.getContext('2d');
  const out = ng.createImageData(S, S);
  const K = 2.4;                                      // relief strength
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const xl = (x + S - 1) % S, xr = (x + 1) % S;
    const yu = (y + S - 1) % S, yd = (y + 1) % S;
    const dx = (h[y * S + xl] - h[y * S + xr]) * K;
    const dy = (h[yu * S + x] - h[yd * S + x]) * K;
    const il = 1 / Math.hypot(dx, dy, 1);
    const o = (y * S + x) * 4;
    out.data[o] = (dx * il * 0.5 + 0.5) * 255;
    out.data[o + 1] = (dy * il * 0.5 + 0.5) * 255;
    out.data[o + 2] = il * 255;
    out.data[o + 3] = 255;
  }
  ng.putImageData(out, 0, 0);
  return new THREE.CanvasTexture(nc);
})();
const needleMat = new THREE.MeshStandardMaterial({
  map: needleTex, normalMap: needleNormalTex,
  normalScale: new THREE.Vector2(0.55, 0.55),
  alphaTest: 0.42, transparent: true, depthWrite: true,
  side: THREE.DoubleSide, roughness: 1, vertexColors: true,
  emissive: 0x0d150a, emissiveIntensity: 0.3,
});
heightFogify(needleMat);

// one cupped fan card: a horizontal quad drooping at its edges, vertex-darkened
// toward the rim so the fan feels dense at its heart and shaded beneath
const needleCardGeo = (() => {
  const N = 4, pos = [], uv = [], col = [], idx = [];
  for (let iy = 0; iy <= N; iy++) for (let ix = 0; ix <= N; ix++) {
    const u = ix / N, v = iy / N;
    const x = (u - 0.5) * 2, z = (v - 0.5) * 2;
    const rr = x * x + z * z;
    pos.push(x, -0.42 * rr, z);                       // cup the rim downward
    uv.push(u, v);
    const shade = 0.5 + 0.5 * (1 - Math.min(1, rr)); // rim darker than heart
    col.push(shade, shade, shade);
  }
  const row = N + 1;
  for (let iy = 0; iy < N; iy++) for (let ix = 0; ix < N; ix++) {
    const a = iy * row + ix;
    idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
})();

// a TubeGeometry that narrows toward its tip, like wood does
function taperedTube(curve, segs, radius, tipK) {
  const geo = new THREE.TubeGeometry(curve, segs, radius, 6, false);
  const p = geo.attributes.position;
  const per = 7; // radialSegments + 1
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let ri = 0; ri <= segs; ri++) {
    const t = ri / segs;
    curve.getPoint(t, c);
    const k = 1 - (1 - tipK) * t;
    for (let j = 0; j < per; j++) {
      const i = ri * per + j;
      v.set(p.getX(i), p.getY(i), p.getZ(i)).sub(c).multiplyScalar(k).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// a tiny geometry accumulator: bakes each source geometry through a matrix
// (and a per-part vertex tint) into one shared set of arrays, so a whole
// tree's cards — or all its silhouette lumps — collapse into a single
// draw call instead of dozens of little meshes
function makeMerger() {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  let base = 0;
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  return {
    add(geo, mat, tr, tg, tb) {
      const gp = geo.attributes.position, gn = geo.attributes.normal;
      const gu = geo.attributes.uv, gc = geo.attributes.color;
      nm.getNormalMatrix(mat);
      for (let i = 0; i < gp.count; i++) {
        v.set(gp.getX(i), gp.getY(i), gp.getZ(i)).applyMatrix4(mat);
        pos.push(v.x, v.y, v.z);
        if (gn) {
          n.set(gn.getX(i), gn.getY(i), gn.getZ(i)).applyMatrix3(nm).normalize();
          nor.push(n.x, n.y, n.z);
        } else nor.push(0, 1, 0);
        uv.push(gu ? gu.getX(i) : 0, gu ? gu.getY(i) : 0);
        const cr = gc ? gc.getX(i) : 1, cg = gc ? gc.getY(i) : 1, cb = gc ? gc.getZ(i) : 1;
        col.push(cr * tr, cg * tg, cb * tb);
      }
      const gi = geo.index;
      if (gi) for (let i = 0; i < gi.count; i++) idx.push(base + gi.getX(i));
      else for (let i = 0; i < gp.count; i++) idx.push(base + i);
      base += gp.count;
    },
    build() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      return geo;
    },
    get count() { return base; },
  };
}

function makeMountainPine(rand, disposables) {
  const g = new THREE.Group();
  const leanA = rand() * Math.PI * 2;
  const lean = 0.2 + rand() * 0.38;    // crown drift, as a share of height
  const lx = Math.cos(leanA), lz = Math.sin(leanA);

  // the trunk: kinked toward the lean like wind-trained wood
  const pts = [];
  const kinkA = 1.2 + rand() * 0.8, kinkP = rand() * Math.PI;
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const drift = lean * t * t + Math.sin(t * Math.PI * kinkA + kinkP) * 0.07;
    pts.push(new THREE.Vector3(
      lx * drift + (rand() - 0.5) * 0.04,
      t * (0.92 + rand() * 0.12),
      lz * drift + (rand() - 0.5) * 0.04));
  }
  const trunkCurve = new THREE.CatmullRomCurve3(pts);
  const trunkGeo = taperedTube(trunkCurve, 10, 0.045 + rand() * 0.02, 0.3);
  disposables.push(trunkGeo);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  g.add(trunk);

  // per-tree colour and size character: a subtle hue lean (cooler blue-green
  // ↔ warmer sage) and an overall brightness, so no two crowns match. Applied
  // as a vertex tint on every card and lump this tree bakes.
  const warmth = (rand() - 0.5);                       // −0.5 cool … +0.5 warm
  const bri = 0.86 + rand() * 0.3;
  const tintR = bri * (1 + warmth * 0.16);
  const tintG = bri * (1 - Math.abs(warmth) * 0.05);
  const tintB = bri * (1 - warmth * 0.16);

  // every card and lump on this tree bakes into one geometry each, so the
  // whole crown is two draw calls no matter how many fans fill it
  const cardM = makeMerger();
  const lumpM = makeMerger();
  const _m4 = new THREE.Matrix4(), _rot = new THREE.Matrix4();
  const _lscale = new THREE.Vector3();

  // a cloud-pruned tier of needles: lumpy squashed spheres, darkened and
  // tucked so they only carry distant mass behind the cards — never read as
  // a smooth silhouette of their own. Baked into the shared lump geometry.
  const addLump = (at, r) => {
    const geo = new THREE.SphereGeometry(1, 8, 5);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (rand() - 0.5) * 0.55;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    geo.scale(r, r * 0.26, r * (0.7 + rand() * 0.4));
    geo.computeVertexNormals();
    bakeVerticalAO(geo, -r * 0.26, r * 0.2, 0.3);
    _rot.makeRotationY(rand() * Math.PI * 2);
    _rot.setPosition(at.x, at.y, at.z);
    // dark tucked mass: 0.6 keeps the cores well under the lit needle sheets
    lumpM.add(geo, _rot, tintR * 0.6, tintG * 0.6, tintB * 0.6);
    geo.dispose();
  };
  // one cupped needle card baked through its transform, with a small
  // per-card brightness wobble on top of the tree tint
  const yAxis = new THREE.Vector3(1, 0, 0);
  const addCard = (cx, cy, cz, s, yaw, tiltAxis, tilt) => {
    _m4.makeRotationY(yaw);
    if (tilt) { _rot.makeRotationAxis(tiltAxis, tilt); _m4.multiply(_rot); }
    _m4.scale(_lscale.set(s, s, s));
    _m4.setPosition(cx, cy, cz);
    const cv = 0.88 + rand() * 0.24;
    cardM.add(needleCardGeo, _m4, tintR * cv, tintG * cv, tintB * cv);
  };
  const zAxis = new THREE.Vector3(0, 0, 1);
  const addPad = (at, r) => {
    // dimmed lump cores carry mass behind the cards, tucked a touch low
    addLump(new THREE.Vector3(at.x, at.y + r * 0.04, at.z), r * 0.82);
    const lumps = 1 + Math.floor(rand() * 2);
    for (let li = 0; li < lumps; li++) {
      const a = rand() * Math.PI * 2, d = r * (0.45 + rand() * 0.4);
      addLump(new THREE.Vector3(
        at.x + Math.cos(a) * d,
        at.y - r * (0.02 + rand() * 0.06),
        at.z + Math.sin(a) * d), r * (0.4 + rand() * 0.28));
    }
    // needle cards over the core: several flat canopy fans on top …
    const canopy = 4 + Math.floor(rand() * 3);
    for (let i = 0; i < canopy; i++) {
      addCard(
        at.x + (rand() - 0.5) * r * 0.7,
        at.y + r * (0.12 + rand() * 0.16),
        at.z + (rand() - 0.5) * r * 0.7,
        r * (0.8 + rand() * 0.55), rand() * Math.PI * 2,
        yAxis, (rand() - 0.5) * 0.5);
    }
    // … a fuller ring of tilted skirt fans to fill the silhouette edge-on …
    const skirt = 4 + Math.floor(rand() * 3);
    for (let i = 0; i < skirt; i++) {
      const a = (i / skirt + rand() * 0.22) * Math.PI * 2;
      addCard(
        at.x + Math.cos(a) * r * 0.58,
        at.y + r * (0.0 + rand() * 0.1),
        at.z + Math.sin(a) * r * 0.58,
        r * (0.6 + rand() * 0.4), a,
        yAxis, 0.9 + rand() * 0.5);
    }
    // … and crossed near-vertical fans through the heart, so the canopy
    // keeps body when viewed edge-on instead of collapsing to a line
    const uprights = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < uprights; i++) {
      const yaw = rand() * Math.PI * 2;
      const s = r * (0.7 + rand() * 0.4);
      const cy = at.y + r * (0.04 + rand() * 0.14);
      // a crossed pair, tilted just off vertical so both faces catch light
      addCard(at.x, cy, at.z, s, yaw, yAxis, 1.35 + rand() * 0.3);
      addCard(at.x, cy, at.z, s, yaw, zAxis, 1.35 + rand() * 0.3);
    }
  };

  // crown pad at the trunk's tip, then a pad at each branch tip
  const tip = trunkCurve.getPoint(1);
  addPad(tip, 0.3 + rand() * 0.14);
  // always at least two lower tiers — a lone crown on a bare trunk
  // reads as broccoli, not a wind-trained pine
  const branches = 2 + Math.floor(rand() * 2);
  const at = new THREE.Vector3();
  for (let b = 0; b < branches; b++) {
    trunkCurve.getPoint(0.45 + rand() * 0.4, at);
    const az = leanA + (rand() - 0.5) * 2.8;  // mostly leeward
    const len = 0.2 + rand() * 0.28;
    const bTip = new THREE.Vector3(
      at.x + Math.cos(az) * len,
      at.y + len * (0.02 + rand() * 0.3),
      at.z + Math.sin(az) * len);
    const mid = at.clone().lerp(bTip, 0.55);
    mid.y -= len * 0.1;  // droop, then rise to the pad
    const bGeo = taperedTube(new THREE.CatmullRomCurve3([at.clone(), mid, bTip]), 5, 0.018, 0.4);
    disposables.push(bGeo);
    g.add(new THREE.Mesh(bGeo, barkMat));
    addPad(bTip, 0.15 + rand() * 0.15);
  }

  // collapse the crown into two meshes: the dark lump mass (opaque, casts
  // the shadow silhouette) and the needle sheets (alpha-tested, no shadow)
  if (lumpM.count) {
    const lg = lumpM.build();
    disposables.push(lg);
    const lm = new THREE.Mesh(lg, padMat);
    lm.castShadow = true;
    g.add(lm);
  }
  if (cardM.count) {
    const cg = cardM.build();
    disposables.push(cg);
    g.add(new THREE.Mesh(cg, needleMat));
  }
  g.traverse(o => {
    if (!o.isMesh) return;
    bindStem(o.geometry, 1, .06, .06);
    wind.attach(o);
  });
  return g;
}

// ───────────────────────────────────────── Blender-authored gallery props ──
let garden = null;
let placeLandmarks = null;
let lanternProto = null;
let plinthProto = null;
let frameCornerProto = null;
let archProto = null;
let waygateProto = null;
const curbProtos = [], flagstoneProtos = [];
const pineProtos = [];
// Exported in meters, ground at y=0, lantern arm pointing along +X.
const lanternHead = new THREE.Vector3(0.74, 1.95, 0);
async function loadGalleryProps() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const load = async (name) => {
    try {
      const { scene: model } = await loader.loadAsync(`/assets/${name}.glb`);
      const foggedMaterials = new Set();
      model.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        for (const mat of [o.material].flat()) {
          // A kit may share one material across several meshes. Patch its shader once.
          if (foggedMaterials.has(mat)) continue;
          finishProp(mat, finishMaps);
          if (['Weathered warm limestone', 'Meadow', 'Bellflowers', 'Sun brass',
            'Blue limestone', 'Recessed slate', 'Carved limestone'].includes(mat.name)) {
            footlights.apply(mat);
          }
          for (const map of [mat.map, mat.normalMap, mat.roughnessMap]) {
            if (map) map.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
          }
          heightFogify(mat);
          foggedMaterials.add(mat);
        }
        wind.attach(o);
      });
      return model;
    } catch (error) {
      console.warn(`Could not load ${name}; using procedural fallback.`, error);
      return null;
    }
  };
  let pavingKit, pineKit, gardenKit, landmarkKit;
  [
    lanternProto, plinthProto, archProto, waygateProto, pavingKit,
    pineKit, frameCornerProto, gardenKit, landmarkKit,
  ] = await Promise.all([
    load('keeper-lantern'), load('gallery-plinth'), load('gallery-arch'), load('gallery-waygate'),
    load('gallery-paving'), load('gallery-pines'), load('gallery-frame-corner'),
    load('sky-garden'), load('sky-landmarks'),
  ]);
  placeLandmarks = skyLandmarks(landmarkKit, { pathFrame, length: SEG_LEN, fog: heightFogify });
  garden = skyGarden(gardenKit, { pathFrame, width: PATH_W, length: SEG_LEN, fog: heightFogify });
  if (frameCornerProto) {
    frameCornerProto.updateMatrixWorld(true);
    const part = frameCornerProto.getObjectByProperty('isMesh', true);
    if (part) {
      const geometry = part.geometry.clone().applyMatrix4(part.matrixWorld);
      part.geometry.dispose();
      frameCornerProto = new THREE.Mesh(geometry, part.material);
    } else frameCornerProto = null;
  }
  if (pavingKit) {
    // The modeled flags supply the whole walking surface. The ribbon becomes
    // recessed mortar; if the kit fails, the original textured paving remains.
    floorMat.map = limestoneColor;
    floorMat.normalMap = rockNormal;
    floorMat.aoMap = rockAO;
    floorMat.roughnessMap = limestoneRough;
    floorMat.color.setHex(0x58524a);
    floorMat.needsUpdate = true;
    pavingKit.updateMatrixWorld(true);
    pavingKit.traverse((o) => {
      if (!o.isMesh) return;
      const target = o.name.startsWith('curb-') ? curbProtos
        : o.name.startsWith('flagstone-') ? flagstoneProtos : null;
      if (!target) return;
      // Bake Blender's Y-up conversion and remove studio layout offsets once.
      const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
      geometry.center();
      o.material.roughness = 1;
      o.material.color.setHex(0xb6bad1);
      o.material.normalScale.setScalar(.34);
      target.push({ geometry, material: o.material });
      o.geometry.dispose();
    });
  }
  if (pineKit) {
    pineKit.updateMatrixWorld(true);
    const variants = new Map();
    pineKit.traverse((o) => {
      if (!o.isMesh) return;
      const match = /^pine-(\d+)-(near|far|roots)(?:-(wood|needles))?$/.exec(o.name);
      if (!match) return;
      const id = Number(match[1]);
      if (!variants.has(id)) variants.set(id, { near: new THREE.Group(), far: new THREE.Group(), roots: null });
      const proto = variants.get(id);
      const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const mesh = new THREE.Mesh(geometry, o.material);
      mesh.name = o.name;
      mesh.castShadow = mesh.receiveShadow = true;
      if (match[2] === 'roots') proto.roots = mesh;
      else {
        bindStem(geometry, 3, .054, .16);
        proto[match[2]].add(mesh);
      }
      o.geometry.dispose();
    });
    for (const [, proto] of [...variants].sort(([a], [b]) => a - b)) {
      if (proto.near.children.length === 2 && proto.far.children.length === 2 && proto.roots) pineProtos.push(proto);
    }
  }
}

// ───────────────────────────────────────── photo textures ──
let photos = [];               // [{name, src, wing}]
let wings = [];                // [{name, start, count}] — contiguous subfolder wings
let worldReady = false;        // don't build segments until the plate list arrives

function wingDisplay(name) {
  return name ? displayName({ name }) : 'the entrance hall';
}
const hangPhoto = photoCache(renderer.capabilities);

// ───────────────────────────────────────── segments ──
const segments = new Map();   // index -> { group, disposables[], plate, bobbers[] }
const photoMeshes = [];       // raycast targets: [{ mesh, seg }]
const _mossTint = new THREE.Color(0x4a6033);
const _pos = new THREE.Vector3(), _tan = new THREE.Vector3(), _side = new THREE.Vector3();

const _m = new THREE.Matrix4();
const meadowView = new THREE.Frustum();

function makeIslandPine(rand, disposables) {
  if (!pineProtos.length) {
    const tree = makeMountainPine(rand, disposables);
    // Procedural fallback is about one meter tall; Blender trees are about three.
    tree.scale.setScalar(3);
    const wrapper = new THREE.Group();
    wrapper.add(tree);
    return wrapper;
  }
  const proto = pineProtos[Math.floor(rand() * pineProtos.length)];
  const tree = new THREE.Group();
  const lod = new THREE.LOD();
  lod.addLevel(proto.near.clone(true), 0);
  lod.addLevel(proto.far.clone(true), LOW_FX ? 30 : 55);
  blendLevels(lod);
  // Object3D.clone does not copy custom shadow materials.
  lod.traverse(wind.attach);
  // Root fitting changes only this small mesh; trunks and needles remain shared.
  const roots = new THREE.Mesh(proto.roots.geometry.clone(), proto.roots.material);
  roots.name = 'fitted-pine-roots';
  roots.castShadow = roots.receiveShadow = true;
  disposables.push(roots.geometry);
  tree.add(lod, roots);
  return tree;
}

function buildSegment(idx) {
  const rand = seededRand(idx * 7919);
  const s0 = idx * SEG_LEN;
  const group = new THREE.Group();
  const seg = { group: new THREE.Group(), road: group, disposables: [], plate: null, bobbers: [], lamps: [], idx };

  seg.group.add(group);
  seg.border = borderLayout(idx,SEG_LEN,PATH_W);
  if (!garden) for (const bay of seg.border.bays) bay.lamp = false;
  const gateWing = waygateWing(idx, photos.length, wings);

  // — flagstone floor ribbon, vertex-tinted —
  {
    const rows = Math.round(SEG_LEN / 2) + 1;
    const half = seg.border.walk + .04;
    const TILE = 2.6; // metres per paving-texture tile
    const posArr = [], colArr = [], uvArr = [], idxArr = [];
    const c = new THREE.Color();
    for (let r = 0; r < rows; r++) {
      const s = s0 + r * 2;
      pathFrame(s, _pos, _tan, _side);
      for (let k = 0; k <= 3; k++) {
        const lat = -half + (2*half*k)/3;
        // a gentle crown so the deck sheds moonlight like a real road
        const crown = 0.05 * (1 - (lat / half) ** 2);
        posArr.push(
          _pos.x + _side.x * lat,
          _pos.y + crown + (rand() - 0.5) * 0.05,
          _pos.z + _side.z * lat
        );
        // moonlit tint: per-stone mottle over slow drifts of tone, plus
        // moss creeping in from the edges in patches — the low
        // frequencies are what kill the tiled look from a distance
        const drift = 1 + 0.11 * Math.sin(s * 0.13) + 0.09 * Math.sin(s * 0.047 + lat * 0.9);
        c.setHex(0xb8bdd4).multiplyScalar((0.86 + rand() * 0.28) * drift);
        const mossK = Math.max(0, Math.sin(s * 0.09 + idx * 2.1)) *
          (Math.abs(lat) / half) ** 2 * 0.35;
        c.lerp(_mossTint, mossK);
        colArr.push(c.r, c.g, c.b);
        uvArr.push(lat / TILE, s / TILE);
      }
    }
    for (let r = 0; r < rows - 1; r++)
      for (let k = 0; k < 3; k++) {
        const a = r * 4 + k;
        idxArr.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    g.setIndex(idxArr);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, floorMat);
    m.receiveShadow = true;
    group.add(m);
    seg.disposables.push(g);

    // Preserve the random sequence for the existing curbs, lamps and islands
    // after replacing the old seven-point hull (two draws per point).
    for (let i = 0; i < rows*7*2; i++) rand();
  }

  seg.center = new THREE.Vector3();
  pathPoint(s0 + SEG_LEN/2, seg.center);
  // Keep the old curb random draws so existing lamp, island and tree
  // placements remain stable. New edging has its own independent seed.
  for (let i=0; i<20; i++) {
    if (rand() >= .06) for (let j=0; j<10; j++) rand();
  }
  layPaving(seg, {
    length: SEG_LEN, pathFrame, flags: flagstoneProtos,
    curbs: curbProtos.length ? curbProtos : [{ geometry: curbGeo, material: stoneDarkVertMat }],
  });
  const bed = new THREE.Mesh(plantingBeds(idx,SEG_LEN,seg.border,pathFrame),bedMat);
  bed.name = 'planting-beds';
  bed.receiveShadow = true;
  group.add(bed);
  seg.disposables.push(bed.geometry);

  // — a glowing rune stamped into the flags, sometimes —
  if (rand() < 0.45) {
    const t = runeTexes[Math.floor(rand() * runeTexes.length)];
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      new THREE.MeshBasicMaterial({
        map: t, transparent: true, opacity: 0.33,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    fadeScenery(m.material);
    const s = s0 + 4 + rand() * 8;
    pathFrame(s, _pos, _tan, _side);
    const lat = (rand() - 0.5) * 2.5;
    m.position.set(_pos.x + _side.x * lat, _pos.y + 0.12, _pos.z + _side.z * lat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rand() * Math.PI * 2;
    group.add(m);
    seg.disposables.push(m.geometry, m.material);
  }

  // — the framed photograph on its floating plinth —
  if (photos.length > 0) {
    const sideSign = idx % 2 === 0 ? 1 : -1;
    const sMid = s0 + SEG_LEN * 0.5;
    const photoIdx = mod(idx, photos.length);
    const photo = photos[photoIdx];

    pathFrame(sMid, _pos, _tan, _side);
    const lat = sideSign * (PATH_W / 2 + PLINTH_OFFSET);
    const base = new THREE.Vector3(_pos.x + _side.x * lat, _pos.y - PLINTH_DROP, _pos.z + _side.z * lat);

    const stand = new THREE.Group();
    stand.position.copy(base);
    // Turn each work towards the approaching visitor.
    stand.lookAt(_pos.x, base.y, _pos.z);
    stand.rotateY(sideSign * .59 + (rand() - .5) * .14);

    if (plinthProto) {
      stand.add(plinthProto.clone(true));
    } else {
      const plinth = new THREE.Mesh(plinthGeo, stoneVertMat);
      plinth.position.y = 0.55;
      const cap = new THREE.Mesh(capGeo, stoneDarkMat);
      cap.position.y = 1.2;
      // carved footing and a neck under the cap, so the pedestal is
      // built masonry rather than one extruded lump
      const footing = new THREE.Mesh(plinthBaseGeo, stoneVertMat);
      footing.position.y = 0.09;
      const neck = new THREE.Mesh(plinthNeckGeo, stoneDarkMat);
      neck.position.y = 1.08;
      plinth.castShadow = plinth.receiveShadow = true;
      cap.castShadow = cap.receiveShadow = true;
      footing.castShadow = footing.receiveShadow = true;
      stand.add(plinth, cap, footing, neck);
    }

    // frame + photo plane (rescaled to true aspect once loaded)
    const frameGroup = new THREE.Group();
    frameGroup.rotation.x = -0.03;
    stand.add(frameGroup);

    const photoMat = new THREE.MeshBasicMaterial({ map: placeholderTex, toneMapped: false });
    heightFogify(photoMat);
    const photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), photoMat);
    // the plate writes its own depth in the AO pre-pass; a flat plane
    // gathers no occlusion of its own, but without this the pass reads
    // the world behind the photo and prints its silhouette on the image
    photoMesh.userData.aoSolid = true;
    frameGroup.add(photoMesh);
    seg.disposables.push(photoMesh.geometry, photoMat);

    const resizeFrame = frames.surround(frameGroup, frameCornerProto, seg, !plinthProto);
    const applyAspect = (w, h) => {
      const maxW = 3.08, maxH = 2.26;
      const k = Math.min(maxW / w, maxH / h);
      const W = w * k, H = h * k;
      // Leave the same reveal above the plaque for any aspect ratio.
      frameGroup.position.y = 1.59 + H / 2;
      photoMesh.scale.set(W, H, 1);
      resizeFrame(W, H);
    };
    applyAspect(3, 2);

    function display(texture) {
      photoMat.map = texture;
      const { width, height } = texture.userData;
      const dims = width && `${width} × ${height}`;
      if (photoMesh.userData.dims !== dims) {
        applyAspect(width ?? 3, height ?? 2);
        photoMesh.userData.dims = dims;
      }
      if (photoMesh !== inspected) return;
      // A pending preview can fail during either the flight or the stop.
      if (texture === unavailableTex && tour.active) return tourDepart();
      updatePlateMeta();
      fitPhoto(photoMesh);
    }
    seg.preview = distance => {
      if (!seg.plate && distance < 140) {
        seg.plate = hangPhoto(photo.src, display, () => display(unavailableTex));
      }
      if (seg.plate && distance > 148) {
        seg.plate.dispose();
        seg.plate = null;
        photoMat.map = placeholderTex;
      }
    };

    stand.add(frames.plaque(displayName(photo), seg.disposables));

    photoMesh.userData.photo = photo;
    photoMesh.userData.plate = photoIdx;
    seg.photoMesh = photoMesh;
    photoMeshes.push({ mesh: photoMesh, segIdx: idx });
    // a soft warm light before the plate, so plinth and frame read at night
    seg.lamps.push({
      x: base.x - _side.x * sideSign * 1.4,
      y: base.y + 1.7,
      z: base.z - _side.z * sideSign * 1.4,
      i: 6.5, phase: rand() * 9,
    });
    group.add(stand);
  }

  // — lantern on the opposite side —
  {
    const sideSign = idx % 2 === 0 ? -1 : 1;
    const s = s0 + SEG_LEN * (.32 + rand() * .12);
    pathFrame(s, _pos, _tan, _side);
    const lat = sideSign * seg.border.center;
    seg.border.post = { sign: sideSign, s };
    const lantern = new THREE.Group();
    lantern.position.set(_pos.x + _side.x * lat, _pos.y + POST_SEAT, _pos.z + _side.z * lat);
    // swing the arm (+X in the model) out over the path
    const dx = _pos.x - lantern.position.x, dz = _pos.z - lantern.position.z;
    lantern.rotation.y = Math.atan2(-dz, dx);

    let headY = 2.75, headX = 0;
    if (lanternProto) {
      const model = lanternProto.clone(true);
      model.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      lantern.add(model);
      headX = lanternHead.x;
      headY = lanternHead.y;
    } else {
      const post = new THREE.Mesh(postGeo, stoneDarkVertMat);
      post.position.y = 1.35;
      post.castShadow = true;
      const cage = new THREE.Mesh(cageGeo, goldMat);
      cage.position.y = 2.75;
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.y = 2.75;
      lantern.add(post, cage, flame);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: hotColor(COL.flame, 1.7), transparent: true,
      // Low quality relies on this halo in place of bloom.
      opacity: LOW_FX ? .4 : .2,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.setScalar(2.8);
    glow.position.set(headX, headY, 0);
    lantern.add(glow);
    seg.disposables.push(glow.material);
    const phase = rand() * 9;
    seg.bobbers.push({ obj: glow, base: headY, amp: 0, flick: glow.material, opacity: glow.material.opacity, phase });
    // where a real light may burn, if this lantern is among the nearest
    seg.lamps.push({
      x: lantern.position.x + Math.cos(lantern.rotation.y) * headX,
      y: lantern.position.y + headY,
      z: lantern.position.z - Math.sin(lantern.rotation.y) * headX,
      phase,
    });
    group.add(lantern);
  }

  const vault = causeway({
    idx, length: SEG_LEN, width: PATH_W, pathFrame, border: seg.border,
    exhibit: photos.length > 0, gateway: !!gateWing,
  });
  for (const [part, geometry] of Object.entries(vault)) {
    const mesh = new THREE.Mesh(geometry, causewayMaterials[part]);
    mesh.name = 'causeway-' + part;
    wind.attach(mesh);
    mesh.receiveShadow = true;
    group.add(mesh);
    seg.disposables.push(geometry);
  }

  // — a waygate where a wing begins; a plain stone arch elsewhere —
  if (gateWing) {
    const s = idx === 0 ? 0 : s0 + 1.4;
    pathFrame(s, _pos, _tan, _side);
    // Keep the gate upright. A pitched lintel buries one of its two labels.
    _tan.setY(0).normalize();
    // right-handed basis (side × up = -tan): setFromRotationMatrix expects a
    // pure rotation — a left-handed basis mirrors the geometry and the name
    // plates end up backface-culled
    const basis = _m.makeBasis(_side.clone(), new THREE.Vector3(0, 1, 0), _tan.clone().multiplyScalar(-1));
    if (waygateProto) {
      const model = waygateProto.clone(true);
      model.position.copy(_pos);
      model.quaternion.setFromRotationMatrix(basis);
      group.add(model);
    }
    const R = PATH_W / 2 + 0.7;
    for (const ss of [-1, 1]) {
      if (!waygateProto) {
        const pillar = new THREE.Mesh(gatePillarGeo, stoneVertMat);
        pillar.position.set(_pos.x + _side.x * R * ss, _pos.y + 1.8, _pos.z + _side.z * R * ss);
        pillar.quaternion.setFromRotationMatrix(basis);
        pillar.castShadow = pillar.receiveShadow = true;
        const cap = new THREE.Mesh(gateCapGeo, stoneDarkMat);
        cap.position.copy(pillar.position);
        cap.position.y = _pos.y + 3.74;
        cap.quaternion.copy(pillar.quaternion);
        cap.castShadow = true;
        group.add(pillar, cap);
      }
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: hotColor(COL.flame, 1.7), transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      flame.scale.setScalar(1.7);
      flame.position.set(_pos.x + _side.x * R * ss, _pos.y + 4.19, _pos.z + _side.z * R * ss);
      group.add(flame);
      seg.disposables.push(flame.material);
      const phase = rand() * 9;
      seg.bobbers.push({ obj: flame, base: flame.position.y, amp: 0, flick: flame.material, opacity: flame.material.opacity, phase });
      seg.lamps.push({ x: flame.position.x, y: flame.position.y, z: flame.position.z, phase });
    }
    if (!waygateProto) {
      const lintel = new THREE.Mesh(gateLintelGeo, stoneMat);
      lintel.position.set(_pos.x, _pos.y + 4.0, _pos.z);
      lintel.quaternion.setFromRotationMatrix(basis);
      lintel.castShadow = true;
      group.add(lintel);
    }
    // the wing's name, carved on both faces: the basis plane (+Z → -tan)
    // greets the approaching walker; the far face gets the half-turn
    const label = frames.gate(wingDisplay(gateWing.name), seg.disposables);
    for (const face of [-1, 1]) {
      const plate = new THREE.Mesh(gateNameGeo, label);
      plate.position.set(
        _pos.x + _tan.x * 0.52 * face,
        _pos.y + 4.0,
        _pos.z + _tan.z * 0.52 * face
      );
      plate.quaternion.setFromRotationMatrix(basis);
      if (face > 0) plate.rotateY(Math.PI);
      group.add(plate);
    }
  } else if (idx % 4 === 2) {
    // stand the arch at the segment's start, well clear of the photo
    // plate that always occupies the midpoint
    const s = s0 + 1.6;
    pathFrame(s, _pos, _tan, _side);
    _tan.setY(0).normalize();
    if (archProto) {
      const model = archProto.clone(true);
      if (garden) {
        model.add(garden.arch());
        // Match the three pendants in build-sky-garden.py.
        for (const x of [-2.88, 0, 2.88]) {
          seg.lamps.push({
            x: _pos.x + x*_side.x, y: _pos.y + (x ? 2.64 : 4.26),
            z: _pos.z + x*_side.z, i: x ? 10 : 17, phase: s + x,
          });
        }
      }
      model.position.copy(_pos);
      _m.makeBasis(_side.clone(), new THREE.Vector3(0, 1, 0), _tan.clone().multiplyScalar(-1));
      model.quaternion.setFromRotationMatrix(_m);
      group.add(model);
    } else {
      const R = PATH_W / 2 + 1.3;
      // weathered stone bow — grain repeating along the arc at world
      // scale, not one rock texture stretched over the whole span
      const archGeo = scaleUV(new THREE.TorusGeometry(R, 0.34, 6, 22, Math.PI), 6, 1.4);
      const arch = new THREE.Mesh(archGeo, stoneDarkMat);
      // right-handed basis (side × up = -tan) — see the waygate note above;
      // the torus is symmetric, so the old mirrored basis merely got lucky
      _m.makeBasis(_side.clone(), new THREE.Vector3(0, 1, 0), _tan.clone().multiplyScalar(-1));
      arch.quaternion.setFromRotationMatrix(_m);
      arch.position.set(_pos.x, _pos.y + 1.2, _pos.z);
      arch.castShadow = true;
      group.add(arch);
      seg.disposables.push(arch.geometry);
      for (const ss of [-1, 1]) {
        const pillar = new THREE.Mesh(
          bakeVerticalAO(new THREE.BoxGeometry(0.8, 1.6, 0.8), -0.8, 0.2, 0.55), stoneDarkVertMat);
        pillar.position.set(_pos.x + _side.x * R * ss, _pos.y + 0.6, _pos.z + _side.z * R * ss);
        pillar.castShadow = pillar.receiveShadow = true;
        group.add(pillar);
        seg.disposables.push(pillar.geometry);
      }
    }
  }

  // — floating islands adrift around the path —
  // Layered Blender limestone, with scanned rocks and jittered shards as fallbacks.
  {
    const n = idx === 0 ? 0 : 1 + Math.floor(rand() * 2);
    for (let j = 0; j < n; j++) {
      const s = s0 + rand() * SEG_LEN;
      pathFrame(s, _pos, _tan, _side);
      const lat = (rand() < 0.5 ? -1 : 1) * (13 + rand() * 30);
      const y = _pos.y + (rand() - .58) * 24 - 5;
      const phase = rand() * 9;
      // Keep the brightest part of the cloud deck clear.
      if (y < _pos.y - 13) continue;
      let rock, topY, footR;
      if (islandProtos.length || rockProtos.length) {
        const choices = islandProtos.length ? islandProtos : rockProtos;
        const proto = choices[Math.floor(rand() * choices.length)];
        if (proto.near) {
          rock = new THREE.LOD();
          rock.name = 'layered-island';
          for (const [geometry, distance] of [[proto.near, 0], [proto.far, LOW_FX ? 35 : 70]]) {
            const mesh = new THREE.Mesh(geometry, proto.material);
            mesh.receiveShadow = true;
            mesh.castShadow = !LOW_FX && distance === 0;
            // Keep the ledge plants on the near mesh. Placement raycasts
            // hit the parent stone only, even if the plants overhang it.
            if (distance === 0 && proto.growth) mesh.add(proto.growth.clone());
            rock.addLevel(mesh, distance);
          }
          blendLevels(rock);
        } else rock = new THREE.Mesh(proto.geometry, proto.material);
        const k = (1.3 + rand() * 2.7) / proto.half;
        rock.scale.set(
          k * (0.8 + rand() * 0.5),
          k * (1.1 + rand() * .7),
          k * (0.8 + rand() * 0.5));
        rock.rotation.y = rand() * Math.PI * 2; // yaw only — the weathered top stays up
        topY = proto.height * rock.scale.y;
        footR = proto.half * rock.scale.x;
      } else {
        rock = new THREE.Mesh(rockGeos[Math.floor(rand() * rockGeos.length)], stoneDarkMat);
        rock.scale.setScalar(1 + rand() * 3.2);
        rock.rotation.set(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6);
        topY = rock.scale.y * 0.55;
        footR = rock.scale.x * 0.8;
      }
      rock.receiveShadow = true;
      rock.position.set(_pos.x + _side.x * lat, y, _pos.z + _side.z * lat);
      seg.group.add(rock);
      // everything standing on (or hanging from) the island shares its
      // bob, or the dressing would drift apart from the ground
      const rockAmp = 0.35 + rand() * 0.5;
      seg.bobbers.push({ obj: rock, base: y, amp: rockAmp, phase });
      rock.updateMatrixWorld();
      const surfaceAt = islandSurface(rock);

      // — a windswept mountain pine where the island can carry one —
      if (footR > 1.4 && rand() < 0.7) {
        // Keep asset selection and fallback generation independent of island placement.
        const treeRand = seededRand(idx * 65537 + j * 257 + 19);
        const tree = makeIslandPine(treeRand, seg.disposables);
        tree.scale.multiplyScalar(.8 + rand() * .6);
        tree.rotation.y = treeRand() * Math.PI * 2;
        const ox = (rand() - 0.5) * footR * 0.5, oz = (rand() - 0.5) * footR * 0.5;
        const ty = surfaceAt(rock.position.x + ox, rock.position.z + oz, rock.position.y + topY + 5);
        if (ty !== null) {
          tree.position.set(rock.position.x + ox, ty - 0.06, rock.position.z + oz);
          fitPineRoots(tree, surfaceAt, rock.position.y + topY + 5);
          seg.group.add(tree);
          seg.bobbers.push({ obj: tree, base: tree.position.y, amp: rockAmp, phase });
        }
      }

      // — grass tufts and fallen stones on the weathered top —
      const tufts = footR > 0.9 ? 2 + Math.floor(rand() * 4) : 0;
      for (let ti = 0; ti < tufts; ti++) {
        const ox = (rand() - 0.5) * footR * 1.1, oz = (rand() - 0.5) * footR * 1.1;
        const ty = surfaceAt(rock.position.x + ox, rock.position.z + oz, rock.position.y + topY + 5);
        if (ty === null) continue;
        const isStone = rand() < 0.3;
        const bit = isStone
          ? new THREE.Mesh(rockGeos[Math.floor(rand() * rockGeos.length)], stoneDarkMat)
          : new THREE.Mesh(grassTuftGeo, grassMat);
        if (!isStone) wind.attach(bit);
        bit.scale.setScalar(isStone ? 0.07 + rand() * 0.1 : 0.7 + rand() * 1.1);
        bit.rotation.y = rand() * Math.PI * 2;
        bit.position.set(rock.position.x + ox, ty - 0.03, rock.position.z + oz);
        seg.group.add(bit);
        seg.bobbers.push({ obj: bit, base: bit.position.y, amp: rockAmp, phase });
      }

      // — roots trailing into the sky beneath —
      const roots = footR > 1.1 ? 1 + Math.floor(rand() * 3) : 0;
      for (let ri = 0; ri < roots; ri++) {
        const root = new THREE.Mesh(rootGeo, barkMat);
        wind.attach(root);
        root.scale.set(0.5 + rand() * 0.8, 0.6 + rand() * 1.6, 0.5 + rand() * 0.8);
        root.rotation.set((rand() - 0.5) * 0.35, 0, (rand() - 0.5) * 0.35);
        root.position.set(
          rock.position.x + (rand() - 0.5) * footR * 0.6,
          rock.position.y + 0.18,
          rock.position.z + (rand() - 0.5) * footR * 0.6);
        if (rock.isLOD) {
          // Attach hanging roots to the actual tapered underside.
          const underside = surfaceAt(root.position.x, root.position.z, rock.position.y - 2, true);
          if (underside === null) continue;
          root.position.y = underside + .05;
        }
        seg.group.add(root);
        seg.bobbers.push({ obj: root, base: root.position.y, amp: rockAmp, phase });
      }
    }
  }

  placeLanterns(seg);
  garden?.place(seg);
  placeLandmarks?.(seg);
  scene.add(seg.group);
  segments.set(idx, seg);
}

function disposeSegment(idx) {
  const seg = segments.get(idx);
  if (!seg) return;
  scene.remove(seg.group);
  seg.plate?.dispose();
  for (const d of seg.disposables) d.dispose?.();
  for (let i = photoMeshes.length - 1; i >= 0; i--)
    if (photoMeshes[i].segIdx === idx) photoMeshes.splice(i, 1);
  segments.delete(idx);
}

function updateSegments(playerS) {
  streamSegments(segments, playerS, SEG_LEN, buildSegment, disposeSegment);
  footlights.update(segments, Math.floor(playerS / SEG_LEN));
}

// ───────────────────────────────────────── fireflies ──
const FIREFLIES = 300;
const ffGeo = new THREE.BufferGeometry();
const ffPos = new Float32Array(FIREFLIES * 3);
const ffPhase = new Float32Array(FIREFLIES);
const ffData = []; // {s, lat, y, drift}
for (let i = 0; i < FIREFLIES; i++) {
  ffData.push({ s: Math.random() * FIREFLY_RANGE, lat: (Math.random() - 0.5) * 18, y: Math.random() * 5 - 0.5, drift: Math.random() * 2 });
  ffPhase[i] = Math.random() * Math.PI * 2;
}
ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
ffGeo.setAttribute('aPhase', new THREE.BufferAttribute(ffPhase, 1));
const ffMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
  vertexShader: `
    uniform float uScale;
    attribute float aPhase;
    varying float vA;
    uniform float uTime;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      // fireflies belong to the near path: they carry no fog, so without
      // this fade they read as crisp specks floating over the distant mist
      vA = (0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 1.7 + aPhase), 2.0))
        * (1. - smoothstep(18., 43., length(mv.xyz))) * smoothstep(1., 3., -mv.z);
      gl_PointSize = uScale * min(35., 245.0 * vA / max(1.0, -mv.z));
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    varying float vA;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float core = 1. - smoothstep(.022,.099,d);
      float halo = exp(-26.*d*d) * (1. - smoothstep(.28,.5,d));
      gl_FragColor = vec4(1.92, 1.05, .26, (core + .16*halo) * vA);
    }`,
});
const fireflies = new THREE.Points(ffGeo, ffMat);
fireflies.frustumCulled = false; // positions follow the walker beyond the initial bounds
scene.add(fireflies);

function updateFireflies(playerS, t) {
  for (let i = 0; i < FIREFLIES; i++) {
    const f = ffData[i];
    // Wrap only beyond the visible range in either direction. Walking
    // back around a bend restores the same lights at the same positions.
    const cycle = Math.max(0, Math.round((playerS-f.s)/FIREFLY_RANGE));
    pathFrame(f.s + cycle*FIREFLY_RANGE, _pos, _tan, _side);
    const wob = Math.sin(t * 0.4 + ffPhase[i]) * f.drift;
    ffPos[i * 3] = _pos.x + _side.x * (f.lat + wob);
    ffPos[i * 3 + 1] = _pos.y + f.y + Math.sin(t * 0.6 + ffPhase[i] * 2) * 0.8;
    ffPos[i * 3 + 2] = _pos.z + _side.z * (f.lat + wob);
  }
  ffGeo.attributes.position.needsUpdate = true;
}

// ───────────────────────────────────────── burning lanterns ──
// A small pool of real point lights visits the nearest lantern flames,
// so the path is lit by its own lanterns and not only the walker's glow.
const lampPool = [];
{
  for (let i = 0; i < (LOW_FX ? 4 : 6); i++) {
    const l = new THREE.PointLight(COL.flame, 0, 15, 2);
    // Reserve one shadow cube for the nearest practical light.
    if (!LOW_FX && i === 0) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.camera.near = 0.3;
      l.shadow.camera.far = 15;
      l.shadow.bias = -.002;
      l.shadow.normalBias = .012;
      l.shadow.radius = 3;
    }
    scene.add(l);
    lampPool.push(l);
  }
}
const _lampsByDist = [];
function updateLamps(t) {
  if (!lampPool.length) return;
  _lampsByDist.length = 0;
  for (const seg of segments.values())
    for (const lamp of seg.lamps) {
      const dx = lamp.x - camera.position.x, dz = lamp.z - camera.position.z;
      _lampsByDist.push([dx * dx + dz * dz, lamp]);
    }
  _lampsByDist.sort((a, b) => a[0] - b[0]);
  // Ease the last source out as its replacement approaches. Fade the
  // single shadow cube through the handoff between the two nearest lights.
  const next = Math.sqrt(_lampsByDist[lampPool.length]?.[0] ?? Infinity);
  for (let i = 0; i < lampPool.length; i++) {
    const light = lampPool[i];
    if (!_lampsByDist[i]) { light.intensity = 0; continue; }
    const lamp = _lampsByDist[i][1];
    const base = lamp.i ?? 31;
    light.position.set(lamp.x, lamp.y, lamp.z);
    const distance = Math.sqrt(_lampsByDist[i][0]);
    const weight = THREE.MathUtils.smoothstep(next-distance, 0, 3);
    const pulse = Math.sin(t*7 + lamp.phase) * Math.sin(t*3.1 + lamp.phase*2);
    light.intensity = base * weight * (1 + .065*pulse);
    if (light.castShadow) {
      const second = Math.sqrt(_lampsByDist[1]?.[0] ?? Infinity);
      light.shadow.intensity = .83 * THREE.MathUtils.smoothstep(second-distance, 0, 1.4);
    }
  }
}

// ───────────────────────────────────────── the mist sea ──
// A slow, breathing cloud sea far beneath the causeway. Domain-warped
// FBM gives it real billows and troughs; two scroll velocities layer
// large slow forms under smaller faster detail; billows that rise toward
// the moon catch a cool highlight while troughs sink toward the fog. The
// noise is anchored in world space, so the sea stays put while the plane
// that carries it follows the walker. Two planes at different heights and
// speeds give the parallax of weather with depth.
// horizontal bearing of the moon, for the highlight on moon-facing slopes
const _mh = new THREE.Vector2(MOON_DIR.x, MOON_DIR.z).normalize();
const mistLayers = [];
function makeMistMat({ scale, speed, opacity, seed }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 }, uSpeed: { value: speed }, uScale: { value: scale },
      uOpacity: { value: opacity }, uSeed: { value: seed },
      uMoon: { value: _mh.clone() },
    },
    vertexShader: `
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      varying vec2 vUv;
      uniform float uTime, uSpeed, uScale, uOpacity, uSeed;
      uniform vec2 uMoon;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int k = 0; k < 3; k++) { v += a * noise(p); p *= 2.11; a *= 0.5; }
        return v;
      }
      void main() {
        float T = uTime * uSpeed;
        vec2 p = vWorld.xz * uScale;
        // domain warp: large slow forms fold the field into billows
        vec2 warp = vec2(fbm(p * 0.5 + T * 0.9),
                         fbm(p * 0.5 + 5.2 - T * 0.7)) - 0.5;
        vec2 pw = p + warp * 1.5 + vec2(T, T * 0.6);
        float big = fbm(pw);
        // smaller, faster detail riding on top of the slow swell
        float detail = fbm(p * 3.2 - vec2(T * 2.3, T * 1.4));
        float field = big * 0.72 + detail * 0.28 + uSeed;
        float m = smoothstep(0.30, 0.86, field);
        // a cheap surface slope from two offset taps of the warped field,
        // so billows leaning toward the moon catch its cool light
        float e = 0.55;
        vec2 grad = vec2(fbm(pw + vec2(e, 0.0)) - big, fbm(pw + vec2(0.0, e)) - big);
        float toMoon = clamp(dot(normalize(grad + 1e-4), uMoon) * 0.5 + 0.5, 0.0, 1.0);
        vec3 trough = vec3(0.09, 0.12, 0.32);
        vec3 crest  = vec3(0.43, 0.56, 0.93);
        vec3 col = mix(trough, crest, m);
        // moon-facing crests catch a cool highlight; troughs stay in shade
        col += vec3(0.10, 0.13, 0.185) * toMoon * m;
        // the plane's rim must never show; a low alpha floor keeps the
        // troughs present as haze instead of punching back to bare sky
        float rim = smoothstep(0.5, 0.22, distance(vUv, vec2(0.5)));
        gl_FragColor = vec4(col, (0.12 + 0.88 * m) * rim * uOpacity);
      }`,
  });
}
function setupMist(clouds) {
  if (LOW_FX) return;
  // the near sea: broad moonlit billows just below the deck
  const nearMat = makeMistMat({ scale: 0.010, speed: 0.011, opacity: 0.22, seed: 0.0 });
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), nearMat);
  mist.rotation.x = -Math.PI / 2;
  mist.renderOrder = -2;
  scene.add(mist);
  mistLayers.push({ mesh: mist, mat: nearMat, drop: 18 });
  // A single texture lookup replaces the second noise pass on devices
  // that can show the cloud bank. Its edge is beyond the angular fade.
  const farMat = clouds || makeMistMat({ scale: 0.006, speed: 0.006, opacity: 0.14, seed: 0.06 });
  const size = clouds ? 480 : 1600;
  const mistFar = new THREE.Mesh(new THREE.PlaneGeometry(size, size), farMat);
  mistFar.rotation.x = -Math.PI / 2;
  mistFar.renderOrder = -3;
  scene.add(mistFar);
  mistLayers.push({ mesh: mistFar, mat: farMat, drop: clouds ? 72 : 46 });
}

// stray wisps of the mist sea, lapping at the causeway's flanks
const mistWisps = [];
if (!LOW_FX) {
  const wispTex = makeGlowTexture('#aeb8d8');
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: wispTex, color: 0x9fb0d8, transparent: true, opacity: 0.05,
      depthWrite: false,
    }));
    // wide and squat, held off the deck's flanks — a wisp that wanders
    // over the walkway reads as a glowing orb, not weather
    sp.scale.set(16 + i * 3, 3.6, 1);
    scene.add(sp);
    mistWisps.push({ sp, off: 18 + i * 31, lat: (i % 2 ? -1 : 1) * (5.5 + i * 1.6), ph: i * 2.1 });
  }
}
function updateMistWisps(t) {
  for (const w of mistWisps) {
    const s = player.s + w.off + Math.sin(t * 0.05 + w.ph) * 6;
    pathFrame(s, _pos, _tan, _side);
    const drift = w.lat + Math.sin(t * 0.11 + w.ph * 3) * 2;
    w.sp.position.set(
      _pos.x + _side.x * drift,
      _pos.y - 0.6 + Math.sin(t * 0.13 + w.ph) * 0.5,
      _pos.z + _side.z * drift);
  }
}

// ───────────────────────────────────────── the Keeper's Tour ──
// Press T and a wisp leads a self-playing exhibition: it drifts to the
// next plate, the view flies in to behold it a while, then moves on.
const TOUR_SPEED = 5.5;       // m/s along the path between plates
const TOUR_DWELL = 6;         // seconds spent beholding each plate
const tour = { active: false, phase: 'idle', targetIdx: -1, dwell: 0 };

const wisp = new THREE.Group();
{
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.09, 1),
    new THREE.MeshBasicMaterial({ color: hotColor(0xffe9b0, 1.9) })
  );
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture('#ffd98a'), color: hotColor(0xffc46b, 1.5), transparent: true,
    opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.setScalar(1.4);
  wisp.add(core, glow);
  wisp.visible = false;
  scene.add(wisp);
}
const wispLight = new THREE.PointLight(0xffd98a, 0, 9, 2);
wisp.add(wispLight);

function tourStart() {
  if (photos.length === 0 || tour.active || jump || mapOpen) return;
  keys.clear();
  document.exitPointerLock?.();
  player.glide = 0;
  pendingBehold = false;
  tour.active = true;
  tour.phase = 'travel';
  tour.targetIdx = nextPlateIndex(player.s, SEG_LEN);
  tour.dwell = 0;
  wisp.visible = true;
  wispLight.intensity = 4;
  wisp.position.copy(camera.position);
  tourBadge.hidden = false;
  returnToPath();
}

function tourStop() {
  if (!tour.active) return;
  tour.active = false;
  tour.phase = 'idle';
  wisp.visible = false;
  wispLight.intensity = 0;
  tourBadge.hidden = true;
  if (mode === 'inspect' || mode === 'flying') returnToPath();
}

function tourDepart() {
  tour.phase = 'depart';
  returnToPath();
}

function plateMeshForSeg(idx) {
  const hit = photoMeshes.find((p) => p.segIdx === idx);
  return hit ? hit.mesh : null;
}

const _wispTarget = new THREE.Vector3();
function tourUpdate(dt, t) {
  if (!tour.active) return;
  const targetS = plateS(tour.targetIdx, SEG_LEN);

  if (tour.phase === 'travel') {
    if (mode !== 'walk') return;
    // glide the walker along the path toward the plate
    const remaining = targetS - player.s;
    const step = Math.min(Math.abs(remaining), TOUR_SPEED * dt * Math.min(1, 0.25 + Math.abs(remaining) / 8));
    player.s += Math.sign(remaining) * step;
    player.lat *= Math.exp(-dt * 2);
    player.pitch *= Math.exp(-dt * 2);
    // face along the path
    pathFrame(player.s + 2, _pos, _tan, _side);
    const wantYaw = Math.atan2(-_tan.x, -_tan.z);
    let dy = wantYaw - player.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    player.yaw += dy * Math.min(1, dt * 2.5);
    // the wisp leads, a few paces ahead
    pathFrame(player.s + 5, _pos, _tan, _side);
    _wispTarget.set(_pos.x, _pos.y + 2.0 + Math.sin(t * 2.1) * 0.18, _pos.z);
    wisp.position.lerp(_wispTarget, Math.min(1, dt * 3));

    if (Math.abs(remaining) < 1.2) {
      const mesh = plateMeshForSeg(tour.targetIdx);
      if (mesh && mesh.material.map !== unavailableTex) {
        tour.phase = 'behold';
        beholdPlate(mesh);
      } else {
        // Keep moving past missing or unreadable files.
        tour.targetIdx += 1;
      }
    }
  } else if (tour.phase === 'behold') {
    hoverWispByPlate(dt, t);
    if (mode === 'inspect') { tour.phase = 'dwell'; tour.dwell = 0; }
  } else if (tour.phase === 'dwell') {
    hoverWispByPlate(dt, t);
    // Software rendering and readback can take longer than the whole stop.
    if (CAPTURE_MODE === 'tour') return;
    tour.dwell += dt;
    if (tour.dwell >= TOUR_DWELL) tourDepart();
  } else if (tour.phase === 'depart') {
    if (mode === 'walk') {
      tour.targetIdx = nextPlateIndex(player.s, SEG_LEN);
      tour.phase = 'travel';
    }
  }
}

function hoverWispByPlate(dt, t) {
  const mesh = plateMeshForSeg(tour.targetIdx);
  if (!mesh) return;
  mesh.getWorldPosition(_wispTarget);
  _wispTarget.y += mesh.scale.y / 2 + 0.55 + Math.sin(t * 2.4) * 0.12;
  wisp.position.lerp(_wispTarget, Math.min(1, dt * 3));
}

// ───────────────────────────────────────── player & controls ──
const player = { s: 2, lat: 0, yaw: 0, pitch: .075, glide: 0 };
// face along the path on arrival
function faceAlongPath() {
  const p = new THREE.Vector3(), t = new THREE.Vector3(), sd = new THREE.Vector3();
  pathFrame(player.s + 5.1, p, t, sd);
  player.yaw = Math.atan2(-t.x, -t.z);
}
faceAlongPath();
const keys = new Set();
let mode = 'walk'; // walk | flying | inspect | returning
let pendingBehold = false; // debug: ?behold flies to the nearest plate once built
let pendingTour = false;   // ?tour starts the Keeper's Tour once the world is ready
let locked = false;
let hovered = null;
let bobT = 0;

const veil = document.getElementById('veil');
const veilStatus = document.getElementById('veil-status');
const veilHint = document.getElementById('veil-hint');
const enterBtn = document.getElementById('enter-btn');
const guidedBtn = document.getElementById('guided-btn');
const controls = document.getElementById('controls');
const fullscreenBtn = document.getElementById('fullscreen-btn');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let entrance = 1;
const hud = document.getElementById('hud');
const hudCount = document.getElementById('hud-count');
const crosshair = document.getElementById('crosshair');
const gazeLabel = document.getElementById('gaze-label');
const hintPill = document.getElementById('hint-pill');
const tourBadge = document.getElementById('tour-badge');
const hudWing = document.getElementById('hud-wing');
const wayMap = document.getElementById('way-map');
const wayList = document.getElementById('way-list');
const plateKicker = document.getElementById('plate-kicker');
const fadeEl = document.getElementById('fade');
const panel = document.getElementById('plate-panel');
const plateName = document.getElementById('plate-name');
const plateNumber = document.getElementById('plate-number');
const plateMeta = document.getElementById('plate-meta');

addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || controls.open || gl.isContextLost() || jump) return;
  if (hud.hidden) {
    if (e.code === 'Enter' && e.target === document.body && !enterBtn.hidden) enterGallery();
    return;
  }
  if (e.code === 'KeyM') {
    mapOpen ? closeMap() : openMap();
    return;
  }
  if (mapOpen) {
    if (e.code === 'Escape') closeMap();
    return;
  }
  keys.add(e.code);
  if (e.code === 'KeyH') hintPill.classList.toggle('faded');
  if (e.code === 'KeyT') {
    tour.active ? tourStop() : tourStart();
    return;
  }
  if (tour.active) {
    // Suppress the focused button's default activation after handing back control.
    if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
    tourStop();
    return;
  }
  if (e.code === 'KeyE') {
    if (mode === 'walk' && hovered) beholdPlate(hovered);
    else if (mode === 'inspect') returnToPath();
  }
  if (e.code === 'Escape') returnToPath();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); player.glide = 0; });

function lockView() {
  // Touch screens and some embedded views have no pointer lock.
  canvas.requestPointerLock?.()?.catch(() => {});
}
function plateAt(x, y) {
  camera.updateMatrixWorld();
  raycaster.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, camera);
  return raycaster.intersectObjects(photoMeshes.map(p => p.mesh), false)[0]?.object;
}
canvas.addEventListener('click', e => {
  if (jump || mapOpen) return;
  if (tour.active) { tourStop(); return; }
  if (mode === 'inspect') { returnToPath(); return; }
  if (mode !== 'walk') return;
  const photo = locked ? plateAt(innerWidth / 2, innerHeight / 2) : plateAt(e.clientX, e.clientY);
  if (photo) beholdPlate(photo);
  else if (!locked && e.pointerType !== 'touch') lockView();
});
let touch = null;
canvas.addEventListener('touchstart', e => {
  if (tour.active) {
    // Cancel this gesture's synthesized click so it cannot open a plate as well.
    e.preventDefault();
    tourStop();
  }
  const { clientX: x, clientY: y } = e.touches[0];
  touch = { x, y };
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  if (!touch || mode !== 'walk' || mapOpen || jump) return;
  e.preventDefault();
  const { clientX: x, clientY: y } = e.touches[0];
  player.yaw += (x - touch.x) * .004;
  player.glide = THREE.MathUtils.clamp(player.glide + (touch.y - y)*.055, -16, 26);
  touch = { x, y };
}, { passive: false });
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
});
addEventListener('mousemove', (e) => {
  if (!locked || mode !== 'walk' || mapOpen || jump || tour.active) return;
  player.yaw -= e.movementX * 0.0023;
  player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0023, -1.35, 1.35);
});
addEventListener('wheel', (e) => {
  if (mapOpen || jump || hud.hidden || gl.isContextLost() || e.ctrlKey || e.target === plateName) return;
  if (tour.active) tourStop();
  if (mode !== 'walk') return;
  const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
    e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? innerHeight : 1;
  player.glide = THREE.MathUtils.clamp(player.glide + e.deltaY * unit * .014, -16, 26);
}, { passive: true });

document.getElementById('plate-return').addEventListener('click', () => {
  if (tour.active) tourStop();
  else returnToPath();
});
document.getElementById('controls-btn').onclick = () => controls.showModal();
document.getElementById('tour-btn').onclick = tourStart;
document.getElementById('map-btn').onclick = openMap;
document.getElementById('close-map').onclick = closeMap;
document.getElementById('hints-btn').onclick = () => hintPill.classList.toggle('faded');
tourBadge.onclick = tourStop;
fullscreenBtn.hidden = !document.fullscreenEnabled;
fullscreenBtn.onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};
document.addEventListener('fullscreenchange', () => {
  fullscreenBtn.querySelector('span').textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
});
// Resizing the canvas clears it. Keep the previous frame stretched by CSS
// until the GPU fence allows us to draw at the new size in the same tick.
let resizePending = false;
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = viewAngle();
  camera.updateProjectionMatrix();
  if (inspected) fitPhoto(inspected);
  resizePending = true;
});
function resizeBuffers() {
  const ratio = pixelRatio();
  renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
  composer?.setPixelRatio(ratio);
  composer?.setSize(innerWidth, innerHeight);
  skyGroup.userData.starMat.uniforms.uScale.value = Math.max(1, canvas.height / 1180);
  skyGroup.userData.resizeSky?.();
  resizePending = false;
}

// ───────────────────────────────────────── the Wayfarer's Map ──
// Press M: every wing of the gallery, one step away. Choosing a wing
// fades the night and sets the walker down just before its waygate.
let mapOpen = false;
let mapOpener = null;
let jump = null;
let currentWingName = null;

function buildMapRows() {
  wayList.innerHTML = '';
  const rows = [
    { label: 'the gatehouse', note: 'where the path begins', s: 2 },
    ...wings.map((w) => ({
      label: wingDisplay(w.name),
      note: `${romanize(w.count)} plate${w.count === 1 ? '' : 's'}`,
      wing: w,
    })),
  ];
  for (const row of rows) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML =
      `<span class="way-glyph">✦</span><span class="way-name"></span><span class="way-note"></span>`;
    btn.querySelector('.way-name').textContent = row.label;
    btn.querySelector('.way-note').textContent = row.note;
    if (row.wing) btn.dataset.wing = row.wing.name;
    btn.addEventListener('click', () => {
      if (row.wing) teleportToWing(row.wing);
      else teleportTo(row.s);
    });
    li.appendChild(btn);
    wayList.appendChild(li);
  }
}

function openMap() {
  if (jump || mapOpen) return;
  mapOpener = document.activeElement;
  tourStop();
  touch = null;
  player.glide = 0;
  keys.clear();
  mapOpen = true;
  wayMap.hidden = false;
  hud.inert = panel.inert = true;
  document.getElementById('close-map').focus();
  document.exitPointerLock?.();
  // mark where the walker stands
  for (const btn of wayList.querySelectorAll('button')) {
    btn.classList.toggle('here', currentWingName !== null && btn.dataset.wing === currentWingName);
  }
}
function closeMap() {
  mapOpen = false;
  wayMap.hidden = true;
  hud.inert = panel.inert = !!jump;
  if (!jump) restoreMapFocus();
}
function restoreMapFocus() {
  // A jump can hide the original control, for example the return button
  // on an inspected photo. The canvas remains available with hints off.
  const fallback = document.getElementById(panel.hidden ? 'map-btn' : 'plate-return');
  const target = [mapOpener, fallback, canvas].find(el =>
    el !== document.body && el?.getClientRects().length);
  target?.focus({ preventScroll: true });
  mapOpener = null;
}

function teleportToWing(wing) {
  const idx = segForPlateAhead(player.s, wing.start, photos.length, SEG_LEN, 6);
  // Leave room above the lintel to read the inscription even on an uphill bend.
  teleportTo(Math.max(2, idx * SEG_LEN - 7));
}
async function teleportTo(s) {
  jump = 'fading';
  closeMap();
  fadeEl.classList.add('dark');
  if (!reducedMotion.matches) await new Promise((r) => setTimeout(r, 380));
  mode = 'walk';
  inspected = null;
  hovered = null;
  panel.hidden = true;
  entrance = 0;
  player.s = Math.max(2, s);
  player.lat = 0;
  player.glide = 0;
  player.pitch = .075;
  faceAlongPath();
  jump = 'arrived';
}

// keep the HUD's "wing of…" line current (cheap; runs on the hover tick)
function updateWing() {
  if (wings.length === 0) return;
  const plate = mod(Math.floor(player.s / SEG_LEN), photos.length);
  const wing = wingOfPlate(wings, plate);
  const name = wing ? wing.name : null;
  if (name !== currentWingName) {
    currentWingName = name;
    hudWing.textContent = wings.length > 1 ? `· ${wingDisplay(name)}` : '';
  }
}

// ───────────────────────────────────────── beholding a plate ──
let inspected = null;
const flyFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
const flyTo = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
let flyT = 0;

// Refit on rotation or late image decode without restarting the flight.
function fitPhoto(mesh) {
  const center = new THREE.Vector3();
  mesh.getWorldPosition(center);
  const normal = new THREE.Vector3(0, 0, 1)
    .applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
  // The caption can wrap or stack above its button. Measure it before the
  // flight so a long filename never covers the frame or its angled plaque.
  const hidden = panel.hidden;
  panel.hidden = false;
  const bottom = panel.firstElementChild.getBoundingClientRect().top / innerHeight - .028;
  const top = tour.active ? tourBadge.getBoundingClientRect().bottom / innerHeight + .02 : .09;
  panel.hidden = hidden;
  const half = mesh.scale.y / 2;
  const above = half + .17, below = half + .47;
  const size = Math.max((mesh.scale.x + .34) / (camera.aspect * .85),
    (mesh.scale.y + .34) / .63, (above + below) / Math.max(.25, bottom - top));
  const centerY = THREE.MathUtils.clamp(.428, top + above/size, bottom - below/size);
  const dist = size / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  flyTo.pos.copy(center).addScaledVector(normal, dist);
  _m.lookAt(flyTo.pos, center, new THREE.Vector3(0, 1, 0));
  flyTo.quat.setFromRotationMatrix(_m);
  flyTo.pos.y -= size * (.5 - centerY);

  if (mode === 'inspect') {
    camera.position.copy(flyTo.pos);
    camera.quaternion.copy(flyTo.quat);
  }
}

function updatePlateMeta() {
  const map = inspected.material.map;
  plateMeta.textContent = map === unavailableTex ? 'Photo unavailable' :
    map === placeholderTex ? '' : inspected.userData.dims + ' px';
}

function beholdPlate(mesh) {
  player.glide = 0;
  mode = 'flying';
  entrance = 0;
  flyT = 0;
  document.exitPointerLock?.();

  flyFrom.pos.copy(camera.position);
  flyFrom.quat.copy(camera.quaternion);

  inspected = mesh;
  const photo = mesh.userData.photo;
  plateName.textContent = displayName(photo);
  plateName.scrollTop = 0;
  if (photo.artist) {
    plateKicker.textContent = `${photo.artist} · ${photo.year}`;
  } else if (wings.length > 1) {
    const wing = wingOfPlate(wings, mesh.userData.plate);
    plateKicker.textContent = `From the wing of ${wingDisplay(wing.name)}`;
  } else {
    plateKicker.textContent = 'From the collection';
  }
  plateNumber.textContent = `Plate ${romanize(mesh.userData.plate + 1)} of ${romanize(photos.length)}`;
  updatePlateMeta();
  fitPhoto(mesh);
}

function settleBeholdForCapture() {
  if (!CAPTURE_MODE) return;
  flyT = 1;
  camera.position.copy(flyTo.pos);
  camera.quaternion.copy(flyTo.quat);
  mode = 'inspect';
  panel.hidden = false;
}

function returnToPath() {
  if (mode !== 'inspect' && mode !== 'flying') return;
  inspected = null;
  mode = 'returning';
  flyT = 0;
  panel.hidden = true;
  flyFrom.pos.copy(camera.position);
  flyFrom.quat.copy(camera.quaternion);
  // walk pose is recomputed every frame, so fly back toward it live
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ───────────────────────────────────────── raycasting ──
const raycaster = new THREE.Raycaster();
raycaster.far = 30;
function updateHover() {
  hovered = null;
  if (mode !== 'walk' || mapOpen || hud.hidden || tour.active) {
    crosshair.classList.remove('hot');
    gazeLabel.hidden = true;
    return;
  }
  hovered = plateAt(innerWidth / 2, innerHeight / 2);
  if (hovered) {
    crosshair.classList.add('hot');
    gazeLabel.textContent = displayName(hovered.userData.photo);
    gazeLabel.hidden = false;
  } else {
    crosshair.classList.remove('hot');
    gazeLabel.hidden = true;
  }
}

// ───────────────────────────────────────── walk pose ──
const walkPos = new THREE.Vector3();
const walkQuat = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
function computeWalkPose(dt) {
  // movement input in world space from yaw
  let fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  let strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.8 : 1;
  const moving = fwd !== 0 || strafe !== 0;

  pathFrame(player.s, _pos, _tan, _side);
  const canMove = mode === 'walk' && !mapOpen && !tour.active && !hud.hidden;
  if (canMove && moving) {
    // world-space wish direction from yaw
    const wish = new THREE.Vector3(
      -Math.sin(player.yaw) * fwd + Math.cos(player.yaw) * strafe,
      0,
      -Math.cos(player.yaw) * fwd - Math.sin(player.yaw) * strafe
    ).normalize();
    const tanXZ = _p0.set(_tan.x, 0, _tan.z).normalize();
    const ds = wish.dot(tanXZ) * WALK_SPEED * sprint * dt;
    const dlat = wish.dot(_side) * WALK_SPEED * sprint * dt;
    player.s = Math.max(2, player.s + ds);
    player.lat = THREE.MathUtils.clamp(player.lat + dlat, -MAX_LAT, MAX_LAT);
    bobT += dt * (sprint > 1 ? 11 : 8);
  }

  // Scrolling follows the bend, preserving the angle the visitor looked off to the side.
  if (canMove && player.glide) {
    pathFrame(player.s + 5.1, _pos, _tan, _side);
    const heading = Math.atan2(-_tan.x, -_tan.z);
    player.s = Math.max(2, player.s + player.glide * dt);
    pathFrame(player.s + 5.1, _pos, _tan, _side);
    player.yaw += Math.atan2(-_tan.x, -_tan.z) - heading;
  }
  player.glide = Math.abs(player.glide) < .01 ? 0 : player.glide * Math.exp(-dt * 1.6);

  pathFrame(player.s, _pos, _tan, _side);
  const bob = reducedMotion.matches ? 0 : Math.sin(bobT) * 0.045;
  walkPos.set(
    _pos.x + _side.x * player.lat,
    _pos.y + EYE + bob,
    _pos.z + _side.z * player.lat
  );
  _e.set(player.pitch, player.yaw, 0);
  walkQuat.setFromEuler(_e);
}

// ───────────────────────────────────────── boot ──
async function boot() {
  try {
    const [res] = await Promise.all([
      fetch(query.has('demo') ? '/api/photos?demo' : '/api/photos'), loadGalleryProps(), loadGalleryIslands(),
      buildSky(skyGroup, scene, renderer, !LOW_FX).then(setupMist),
      document.fonts.load('600 72px Cormorant').catch(() => {}),
    ]);

    const data = await res.json();
    photos = data.photos;
    wings = data.wings || [];
    buildMapRows();
    if (photos.length === 0) {
      veilStatus.textContent = 'The gallery walls are bare.';
      const folder = document.createElement('code');
      folder.textContent = data.dir;
      const demo = document.createElement('a');
      demo.href = LOW_FX ? '?demo&quality=low' : '?demo';
      demo.textContent = 'explore the Monet exhibition';
      veilHint.replaceChildren('No photographs found in', folder,
        'Add images to this folder and reload, or ', demo, '.');
      veilHint.hidden = false;
    } else {
      const count = photos[0].artist
        ? `${photos[0].artist} · ${photos.length} paintings`
        : `${photos.length} photograph${photos.length === 1 ? '' : 's'}`;
      veilStatus.textContent = count;
      hudCount.textContent = count;
    }

    // dev/preview: ?auto skips the veil, ?s=120 starts partway down the path
    if (query.has('s')) {
      const start = Number(query.get('s'));
      player.s = Number.isFinite(start) ? Math.max(2, start) : 2;
      faceAlongPath();
    }
    const yaw = Number(query.get('yaw'));
    if (Number.isFinite(yaw)) player.yaw += THREE.MathUtils.degToRad(yaw);
    // Start the nearest photographs before the first expensive scene render.
    updateSegments(player.s);
    const first = Math.floor(player.s / SEG_LEN);
    const initialPhotos = [...segments.values()]
      .filter(seg => Math.abs(seg.idx - first) <= 1)
      .map(seg => seg.plate?.ready);
    await Promise.race([Promise.allSettled(initialPhotos), new Promise(r => setTimeout(r, 1500))]);
    enterBtn.hidden = false;
    guidedBtn.hidden = !photos.length;
    document.getElementById('tour-btn').hidden = !photos.length;
    if (query.has('auto')) {
      entrance = 0;
      veil.style.display = 'none';
      hud.hidden = false;
    }
    worldReady = true;
    if (query.has('tour')) pendingTour = true;
    else if (query.has('behold')) pendingBehold = true;
  } catch (err) {
    veilStatus.textContent = 'The path could not be unrolled.';
    veilHint.textContent = String(err);
    veilHint.hidden = false;
    document.getElementById('retry-btn').hidden = false;
  }
}

function enterGallery(guided = false) {
  veil.classList.add('gone');
  veil.inert = true;
  hud.hidden = false;
  if (guided) pendingTour = true;
  else if (matchMedia('(pointer: fine)').matches) lockView();
}
enterBtn.onclick = () => enterGallery();
guidedBtn.onclick = () => enterGallery(true);

// ───────────────────────────────────────── main loop ──
let lastFrame = 0;
let lastRender = 0;
let frameFence = null;
const graphicsLost = document.getElementById('graphics-lost');
graphicsLost.addEventListener('cancel', event => event.preventDefault());
canvas.addEventListener('webglcontextlost', () => {
  frameFence = null;
  keys.clear();
  player.glide = 0;
  document.exitPointerLock?.();
  graphicsLost.showModal();
});
canvas.addEventListener('webglcontextrestored', () => graphicsLost.close());
let hoverTick = 0;

// dev hook: lets tooling read the walker's state
window.__scene = scene;
window.__winding = () => ({
  mode, s: player.s, flyT,
  plates: photoMeshes.length,
  photos: photoProgress(segments, inspected),
  frame: renderer.info.render.frame,
  cam: camera.position.toArray().map((v) => +v.toFixed(2)),
  panelHidden: panel.hidden,
  tour: { active: tour.active, phase: tour.phase, targetIdx: tour.targetIdx },
  wing: currentWingName,
  wings: wings.length,
  mapOpen,
  sky: skyGroup.userData.sky ?? 'loading',
  garden: garden !== null,
  landmarks: placeLandmarks !== null,
  fx: !LOW_FX,
});

function animate(now = 0) {
  requestAnimationFrame(animate);
  if (!worldReady || gl.isContextLost()) return;
  const dt = Math.min((now - lastFrame) / 1000, .05);
  lastFrame = now;
  const t = reducedMotion.matches ? 0 : now / 1000;

  tourUpdate(dt, t);
  crosshair.hidden = mode !== 'walk' || tour.active;
  computeWalkPose(dt);

  if (mode === 'walk') {
    if (!hud.hidden) entrance = reducedMotion.matches ? 0 : Math.max(0, entrance - dt / 1.5);
    if (entrance > 0) {
      const k = ease(entrance);
      pathFrame(player.s, _pos, _tan, _side);
      walkPos.addScaledVector(_tan, -1.65*k);
      walkPos.addScaledVector(_side, -1.03*k);
      walkPos.y += 1.46*k;
      const portrait = THREE.MathUtils.smoothstep(1.12 - camera.aspect, 0, .6);
      const yaw = player.yaw + (.015 + .18*portrait)*k;
      walkQuat.setFromEuler(_e.set(THREE.MathUtils.lerp(player.pitch, .095, k), yaw, 0));
    }
    camera.position.copy(walkPos);
    camera.quaternion.copy(walkQuat);
  } else if (mode === 'flying') {
    flyT = Math.min(1, flyT + (reducedMotion.matches ? 1 : dt / 1.15));
    const k = ease(flyT);
    camera.position.lerpVectors(flyFrom.pos, flyTo.pos, k);
    camera.quaternion.slerpQuaternions(flyFrom.quat, flyTo.quat, k);
    if (flyT >= 1) { mode = 'inspect'; panel.hidden = false; }
  } else if (mode === 'returning') {
    flyT = Math.min(1, flyT + (reducedMotion.matches ? 1 : dt / 0.9));
    const k = ease(flyT);
    camera.position.lerpVectors(flyFrom.pos, walkPos, k);
    camera.quaternion.slerpQuaternions(flyFrom.quat, walkQuat, k);
    if (flyT >= 1) mode = 'walk';
  }

  // Fit both sides of the path while the title is up on a narrow screen.
  const zoom = mode === 'walk' ? 1 - ease(entrance) * .22 *
    THREE.MathUtils.smoothstep(.88 - camera.aspect, 0, .45) : 1;
  if (camera.zoom !== zoom) {
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }
  updateSegments(player.s);
  if (pendingTour && photoMeshes.length && hud.hidden === false) {
    pendingTour = false;
    tourStart();
    if (CAPTURE_MODE === 'tour') {
      const mesh = plateMeshForSeg(tour.targetIdx);
      if (mesh) {
        beholdPlate(mesh);
        settleBeholdForCapture();
        tour.phase = 'dwell';
      }
    }
  }
  if (pendingBehold && photoMeshes.length && !hud.hidden) {
    pendingBehold = false;
    const near = photoMeshes
      .map((p) => p.mesh)
      .sort((a, b) =>
        a.getWorldPosition(_p0).distanceTo(camera.position) -
        b.getWorldPosition(_p1).distanceTo(camera.position))[0];
    beholdPlate(near);
    if (CAPTURE_MODE === 'inspect') settleBeholdForCapture();
  }
  // Keep input and tour time moving on slow GPUs, without queuing stale
  // frames. A zero timeout polls the fence and never waits for the GPU.
  if (frameFence) {
    if (gl.clientWaitSync(frameFence, 0, 0) === gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(frameFence);
    frameFence = null;
  }
  if (hud.hidden && now - lastRender < 1000 / 30) return;
  lastRender = now;
  if (resizePending) resizeBuffers();
  fireflies.visible = !inspected;
  if (fireflies.visible) updateFireflies(player.s, t);

  // Use the same view for both levels of the windblown planting.
  camera.updateMatrixWorld();
  meadowView.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  for (const seg of segments.values()) {
    // Bounds include the half-span, shoulders and the crown of a gate.
    seg.road.visible = seg.center.distanceToSquared(camera.position) < (HORIZON+14)**2;
    seg.plate?.focus(inspected ? seg.photoMesh === inspected :
      !LOW_FX && Math.abs(plateS(seg.idx, SEG_LEN) - player.s) < 7);
    seg.updateMeadow?.(camera.position, LOW_FX, meadowView);
    seg.updateLanterns?.(camera.position, LOW_FX, t);
    seg.updateFrame?.(camera.position, LOW_FX);
    if (seg.dial) seg.dial.rotation.x = .76 + t * .055;
    if (seg.sails) seg.sails.rotation.z = seg.idx * 1.7 + t * .24;
    for (const b of seg.bobbers) {
      if (b.amp > 0) {
        // The largest of the sky landmarks is a multi-span aqueduct.
        b.obj.visible = b.obj.position.distanceToSquared(camera.position) < (HORIZON+36)**2;
        b.obj.position.y = b.base + Math.sin(t * 0.5 + b.phase) * b.amp;
      }
      if (b.flick) {
        const distance = b.obj.getWorldPosition(_p0).distanceTo(camera.position);
        const flicker = 1 + .12*Math.sin(t*7+b.phase)*Math.sin(t*3.1+b.phase*2);
        b.flick.opacity = b.opacity*flicker*(1-THREE.MathUtils.smoothstep(distance, FADE_START, HORIZON));
      }
    }
  }

  // walker's lantern-light drifts just ahead, flickering gently
  pathFrame(player.s + 3, _pos, _tan, _side);
  walkerLight.position.set(_pos.x, _pos.y + 2.4, _pos.z);
  walkerLight.intensity = 1.42 + Math.sin(t * 4.3) * .06;

  // Keep the moon's shadow texels anchored to the world while walking.
  // Round only in the two axes of the shadow camera's image plane.
  if (moonLight.castShadow) {
    const target = moonLight.target.position.copy(walkPos);
    const { camera: sc, mapSize } = moonLight.shadow;
    const step = (sc.right - sc.left) / mapSize.x;
    const x = walkPos.dot(shadowRight), y = walkPos.dot(shadowUp);
    target.addScaledVector(shadowRight, Math.round(x/step)*step - x);
    target.addScaledVector(shadowUp, Math.round(y/step)*step - y);
    moonLight.position.copy(target).addScaledVector(MOON_DIR, 120);
  }
  updateLamps(t);
  updateMistWisps(t);
  wind.update(t);
  garden?.update(t);
  for (const layer of mistLayers) {
    layer.mesh.position.set(camera.position.x, camera.position.y - layer.drop, camera.position.z);
    layer.mat.uniforms.uTime.value = t;
  }
  auroraMat.uniforms.uTime.value = t;

  skyGroup.position.copy(camera.position);
  skyGroup.userData.starMat.uniforms.uTime.value = t;
  ffMat.uniforms.uTime.value = t;
  ffMat.uniforms.uScale.value = Math.max(1, canvas.height / 1190);

  hoverTick += dt;
  if (hoverTick > 0.08) { hoverTick = 0; updateHover(); updateWing(); }

  if (composer) composer.render();
  else renderer.render(scene, camera);
  frameFence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  // A busy GPU can defer the first new frame past the end of the fade.
  if (jump === 'arrived') {
    jump = null;
    updateWing();
    hud.inert = panel.inert = false;
    fadeEl.classList.remove('dark');
    restoreMapFocus();
  }
}

boot();
animate();
