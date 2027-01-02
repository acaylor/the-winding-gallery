// Placement happens once, before a rock and its plants begin bobbing together.
// Share the index across all instances of each detailed stone mesh.
import * as THREE from 'three';

const surfaces = new WeakMap();

function indexSurface(geometry) {
  const { index, attributes: { position } } = geometry;
  const { min, max } = geometry.boundingBox;
  const size = 32;
  const cell = t => THREE.MathUtils.clamp(Math.floor(t * size), 0, size-1);
  const column = x => cell((x-min.x)/(max.x-min.x));
  const row = z => cell((z-min.z)/(max.z-min.z));
  const grid = Array.from({ length: size*size }, () => []);
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), hit = a.clone();
  function triangle(i) {
    a.fromBufferAttribute(position, index.getX(i));
    b.fromBufferAttribute(position, index.getX(i+1));
    c.fromBufferAttribute(position, index.getX(i+2));
  }
  // Use each triangle's projected bounds. Overhangs, deep
  // fissures and both faces of each ledge must survive the lookup.
  for (let i = 0; i < index.count; i += 3) {
    triangle(i);
    const x1 = column(Math.max(a.x,b.x,c.x)), z1 = row(Math.max(a.z,b.z,c.z));
    for (let z = row(Math.min(a.z,b.z,c.z)); z <= z1; z++) {
      for (let x = column(Math.min(a.x,b.x,c.x)); x <= x1; x++) grid[z*size+x].push(i);
    }
  }
  return ray => {
    const { x, z } = ray.origin;
    let nearest = null;
    for (const i of grid[row(z)*size + column(x)]) {
      triangle(i);
      // The cliff is double-sided. Test only the triangles in this column.
      if (!ray.intersectTriangle(a,b,c,false,hit)) continue;
      if (nearest === null || (hit.y-nearest)*ray.direction.y < 0) nearest = hit.y;
    }
    return nearest;
  };
}

export function islandSurface(rock) {
  if (!rock.isLOD) {
    // The fallback rocks can be tilted arbitrarily.
    const caster = new THREE.Raycaster();
    caster.ray.direction.set(0,-1,0);
    return (x,z,fromY) => {
      caster.ray.origin.set(x,fromY,z);
      return caster.intersectObject(rock,false)[0]?.point.y ?? null;
    };
  }

  // Only yaw and scale vary on authored islands. A vertical world ray is
  // still vertical in local space, regardless of the island's aspect ratio.
  const mesh = rock.levels[0].object;
  const { geometry, matrixWorld } = mesh;
  if (!surfaces.has(geometry)) surfaces.set(geometry, indexSurface(geometry));
  const height = surfaces.get(geometry);
  const inverse = matrixWorld.clone().invert();
  const ray = new THREE.Ray();
  return (x,z,fromY,up = false) => {
    ray.origin.set(x,fromY,z).applyMatrix4(inverse);
    ray.direction.set(0,up ? 1 : -1,0);
    const y = height(ray);
    if (y === null) return null;
    ray.origin.y = y;
    return ray.origin.applyMatrix4(matrixWorld).y;
  };
}

export function fitPineRoots(tree, surfaceAt, fromY) {
  const roots = tree.getObjectByName('fitted-pine-roots');
  if (!roots) return;
  tree.updateMatrixWorld(true);
  const vertices = roots.geometry.attributes.position;
  const point = new THREE.Vector3();
  const inverse = new THREE.Matrix4().copy(tree.matrixWorld).invert();
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i);
    const originalY = point.y;
    const weight = THREE.MathUtils.smoothstep(Math.hypot(point.x, point.z), .08, .35);
    point.applyMatrix4(tree.matrixWorld);
    const surface = surfaceAt(point.x, point.z, fromY);
    if (surface !== null) {
      point.y = surface;
      point.applyMatrix4(inverse);
      vertices.setY(i, originalY + point.y * weight);
    } else {
      // Roots at a broken edge curl down instead of projecting straight into space.
      vertices.setY(i, originalY - .20 * weight);
    }
  }
  vertices.needsUpdate = true;
  roots.geometry.computeVertexNormals();
  roots.geometry.computeBoundingSphere();
}
