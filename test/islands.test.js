import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoxGeometry, DoubleSide, LOD, Mesh, Raycaster } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { islandSurface } from '../public/islands.js';
import { seededRand } from '../public/gallery-math.js';

test('the island index matches exact ray hits on the top, underside and broken edges', async () => {
  const bytes = await readFile(new URL('../public/assets/gallery-islands.glb', import.meta.url));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }));
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const rand = seededRand(221);
  const caster = new Raycaster();
  for (let variant = 1; variant <= 3; variant++) {
    const mesh = scene.getObjectByName(`island-${variant}-near`);
    assert.equal(mesh.material.side, DoubleSide);
    const rock = new LOD().addLevel(mesh, 0);
    for (let pass = 0; pass < 2; pass++) {
      rock.rotation.y = rand()*Math.PI*2;
      rock.scale.set(.9+rand(), 1+rand(), .9+rand());
      rock.position.set(26,78,-3527);
      rock.updateMatrixWorld(true);
      const surface = islandSurface(rock);
      const { min, max } = mesh.geometry.boundingBox;
      let hits = 0;
      for (let i = 0; i < 60; i++) {
        const x = rock.position.x + (rand()-.5)*(max.x-min.x)*rock.scale.x*1.2;
        const z = rock.position.z + (rand()-.5)*(max.z-min.z)*rock.scale.z*1.2;
        for (const up of [false,true]) {
          const from = rock.position.y + (up ? -2 : 10);
          caster.ray.origin.set(x,from,z);
          caster.ray.direction.set(0,up ? 1 : -1,0);
          const actual = surface(x,z,from,up);
          const [expected] = caster.intersectObject(mesh,false);
          if (!expected) assert.equal(actual,null);
          else {
            assert.ok(Math.abs(actual-expected.point.y) < 1e-8);
            hits++;
          }
        }
      }
      assert.ok(hits > 5 && hits < 120);
    }
  }
});

test('fallback rocks still support plants when tilted', () => {
  const rock = new Mesh(new BoxGeometry(2,2,2));
  rock.rotation.x = Math.PI/4;
  rock.updateMatrixWorld(true);
  const surface = islandSurface(rock);
  assert.ok(Math.abs(surface(0,0,5)-Math.SQRT2) < 1e-8);
  assert.equal(surface(10,10,5), null);
});
