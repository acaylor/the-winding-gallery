// One travelling breeze for the path and islands. The shader samples a
// plant's pivot, so a flower, its stem and its pollen feel the same gust.
import * as THREE from 'three';
import { wgShaderTag } from './finishes.js';

// The shader, culling bounds and clearance tests use the same peak force.
export const MAX_WIND = 1.25;

// The lanterns respond to the broad front of the same breeze. Their
// inertia filters out the fast ripples that move individual leaves.
export function breezeAt(x, z, t) {
  const travel = x*.894427 - z*.447214 - 2.7*t;
  const turn = Math.sin(.39*travel + .51*(x*.447214 + z*.894427));
  const gust = .5 + .5*Math.sin(.87*travel + 1.28*turn);
  return .17 + .78*gust*gust;
}

const breeze = `
  #define WG_WIND
  attribute vec3 _pivot;
  attribute float _flex;
  uniform float windTime;

  vec3 windBend() {
    if (_flex == 0. || windTime == 0.) return vec3(0.);
    mat4 frame = modelMatrix;
    #ifdef USE_INSTANCING
      frame = frame * instanceMatrix;
    #endif
    vec2 root = (frame * vec4(_pivot, 1.)).xz;
    const vec2 along = vec2(.894427, -.447214);
    const vec2 across = vec2(-along.y, along.x);
    float s = dot(root, along);
    float side = dot(root, across);
    // Broad fronts travel at 2.7 m/s. Smaller eddies pass through the
    // grass faster, with a little lag toward the tips of flexible stems.
    float t = windTime - .35*abs(_flex);
    float travel = s - 2.7*t;
    float turn = sin(.39*travel + .51*side);
    float gust = .5 + .5*sin(.87*travel + 1.28*turn);
    float ripple = sin(2.9*travel - 1.37*side);
    float flutter = sin(11.3*s + 16.7*side - 9.1*t);
    float soft = min(1., 4.*abs(_flex));
    float force = .17 + .78*gust*gust + soft*(.145*ripple + .087*flutter);
    vec2 flow = along*force + across*(.21*turn + .077*soft*ripple);
    // Project into the local XZ plane. Correct for scale so opposite
    // banks, tilted planting beds and turned islands bend downwind.
    vec2 local = vec2(dot(frame[0].xz, flow), dot(frame[2].xz, flow));
    local /= vec2(dot(frame[0].xyz,frame[0].xyz), dot(frame[2].xyz,frame[2].xyz));
    // Limit the lean on tall, narrow instances (especially hanging roots).
    local *= min(length(frame[1].xyz), ${MAX_WIND} / max(.001, length(local)));
    return _flex * vec3(local.y, 0., -local.x);
  }

  // Displacement from a length-preserving rotation. Zero wind leaves
  // the original positions and normals exactly intact.
  vec3 windOffset(vec3 p, vec3 bend) {
    vec3 d = cross(bend, p);
    return (d + .5*cross(bend, d)) / (1. + .25*dot(bend, bend));
  }`;

// A single stem per mesh for procedural tufts, fitted pine trunks and
// their needle sprays. Multi-plant meshes carry these attributes from Blender.
export function bindStem(geometry, height, angle, base = 0) {
  const { position } = geometry.attributes;
  const pivot = new Float32Array(position.count * 3);
  const flex = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    pivot[3*i+1] = base;
    flex[i] = angle * THREE.MathUtils.clamp((position.getY(i) - base) / height, 0, 1);
  }
  geometry.setAttribute('_pivot', new THREE.BufferAttribute(pivot, 3));
  geometry.setAttribute('_flex', new THREE.BufferAttribute(flex, 1));
}

export function createWind() {
  const time = { value: 0 };
  const materials = new WeakSet(), geometries = new WeakSet();

  function apply(material) {
    if (materials.has(material)) return;
    materials.add(material);
    // The AO pass overrides every material, including the static scenery.
    material.defaultAttributeValues = { ...material.defaultAttributeValues, _flex: [0], _pivot: [0,0,0] };
    const previous = material.onBeforeCompile;
    wgShaderTag(material, 'wind');
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      shader.uniforms.windTime = time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + breeze)
        .replace('void main() {', 'void main() {\n vec3 bend = windBend();')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          objectNormal += windOffset(objectNormal, bend);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed += windOffset(transformed - _pivot, bend);`);
    };
  }

  const depth = new THREE.MeshDepthMaterial();
  const distance = new THREE.MeshDistanceMaterial();
  apply(depth);
  apply(distance);
  function attach(mesh) {
    const { geometry, material } = mesh;
    if (!geometry?.hasAttribute('_flex') || !geometry.hasAttribute('_pivot')) return;
    apply(material);
    if (mesh.castShadow) {
      mesh.customDepthMaterial = depth;
      mesh.customDistanceMaterial = distance;
    }
    // Bounds belong to the shared geometry, even when the plants are instanced.
    if (!geometries.has(geometry)) {
      geometries.add(geometry);
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const { position, _flex, _pivot } = geometry.attributes;
      const p = new THREE.Vector3(), root = new THREE.Vector3();
      let reach = 0;
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i);
        root.fromBufferAttribute(_pivot, i);
        reach = Math.max(reach, Math.abs(_flex.getX(i)) * p.distanceTo(root));
      }
      geometry.boundingSphere.radius += reach * MAX_WIND;
    }
  }

  return { apply, attach, update(t) { time.value = t; } };
}
