// The horizon follows the eye. Everything nearer (including the observatory)
// lives in world space so the silhouettes separate around a bend.
import * as THREE from 'three';

export const moonDirection = new THREE.Vector3(1., .47, -.75).normalize();

export async function buildSky(group, scene, renderer) {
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
  const [panorama, moon] = await Promise.all([map('afterglow.webp'), map('lroc-color.jpg')]);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      panorama: { value: panorama }, moon: { value: moon },
      paintedSky: { value: !!panorama }, lunarMap: { value: !!moon },
      moonDir: { value: moonDirection },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform sampler2D panorama, moon;
      uniform bool paintedSky, lunarMap;
      uniform vec3 moonDir;
      void main() {
        vec3 ray = normalize(vDir);
        float azimuth = atan(ray.x, -ray.z);
        float elevation = asin(ray.y) + .042;
        // Compress the cloud deck towards the nadir and blend out at the poles.
        float v = elevation > 0. ? .28 + elevation * 1.04 : .28 * exp(elevation * 3.);
        // Overlap the end clouds of each sweep rather than reflecting them.
        float u = fract(.48 + azimuth / 3.141593);
        vec2 uv = vec2(u*.9,v);
        // A quad crossing the wrap otherwise picks the blurriest mip level,
        // leaving a vertical hairline even though the two ends are blended.
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= .9 * round(dx.x / .9);
        dy.x -= .9 * round(dy.x / .9);
        vec3 sky = mix(textureGrad(panorama, uv+vec2(.9,0), dx, dy).rgb,
                       textureGrad(panorama, uv, dx, dy).rgb, smoothstep(.0,.11,u));
        vec3 zenith = vec3(.002,.005,.033);
        if (!paintedSky) sky = mix(vec3(.52,.32,.55), zenith, smoothstep(-.08,.52,elevation));
        sky = mix(sky, zenith, smoothstep(.86,1.01,v));
        sky = mix(vec3(.045,.066,.21), sky, smoothstep(-.91,-.32,elevation));
        sky *= vec3(.93,.92,1.04);
        // Project the LROC mosaic onto a disk that stays round at wide angles.
        vec3 viewRay = mat3(viewMatrix) * ray;
        vec3 viewMoon = mat3(viewMatrix) * moonDir;
        vec2 p = (viewRay.xy * max(-viewMoon.z, 0.) / max(-viewRay.z,.001) - viewMoon.xy) / .062;
        float d = length(p) * .062;
        if (viewMoon.z > -.1) d = 10.;
        float r = length(p);
        float z = sqrt(max(0.,1.-r*r));
        vec2 uvMoon = vec2(.5+atan(p.x,z)/6.283185, .5+asin(clamp(p.y,-1.,1.))/3.141593);
        float albedo = lunarMap ? texture2D(moon,uvMoon).r : .5;
        vec3 pearl = vec3(1.,.94,.78) * (.37 + 1.33 * albedo + .24 * (1.-z));
        sky += vec3(.38,.56,1.) * (.57*exp(-d*10.) + .38*exp(-abs(d-.062)*75.));
        if (d < .12) sky = mix(sky,pearl,1.-smoothstep(.987,1.006,r));
        gl_FragColor = vec4(sky, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1600, 48, 24), mat);
  dome.renderOrder = -5;
  group.add(dome);
  group.userData.sky = panorama ? 'panorama' : 'gradient';

  // Bake this same sky and a few strips of lamplight into the gilding.
  const env = new THREE.Scene();
  const proxy = dome.clone();
  proxy.scale.setScalar(.03);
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
  scene.environment = pmrem.fromScene(env, .03, .1, 100, { size: 128 }).texture;
  scene.environmentIntensity = .6;
  pmrem.dispose();
  bulb.dispose();
  amber.dispose();
}
