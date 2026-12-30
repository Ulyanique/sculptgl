import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ImportOBJ from '../src/files/ImportOBJ.js';
import Picking from '../src/math3d/Picking.js';

// Picking only needs a narrow slice of the Scene ("main") interface for
// radius computation: current tool screen radius + camera project/
// unproject. Identity camera keeps those math paths exercised without
// a real Camera/renderer.
const fakeMain = {
  getSculptManager: () => ({ getCurrentTool: () => ({ getScreenRadius: () => 10 }) }),
  getCamera: () => ({ project: (v) => v, unproject: (x, y, z) => [x, y, z] })
};

// Tetrahedron (0,0,0) (1,0,0) (0,1,0) (0,0,1), faces in OBJ order.
const tetra = () => {
  const obj = [
    'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
    'f 1 2 3', 'f 1 2 4', 'f 1 3 4', 'f 2 3 4'
  ].join('\n');
  const [mesh] = ImportOBJ.importOBJ(obj, null);
  mesh.init(); // builds the octree used by mesh.intersectRay
  return mesh;
};

describe('Picking.intersectionRayMesh', () => {
  it('hits the nearest face and reports the intersection point', () => {
    const mesh = tetra();
    const picking = new Picking(fakeMain, false);
    // Ray at x=y=0.1 travelling -Z: enters through the slanted face
    // x+y+z=1 at (0.1, 0.1, 0.8) — closer than the z=0 face at z=0.
    const hit = picking.intersectionRayMesh(mesh, [0.1, 0.1, 5], [0.1, 0.1, -5]);
    assert.equal(hit, true);
    assert.equal(picking.getPickedFace(), 3);
    assert.equal(picking.getMesh(), mesh);
    const point = picking.getIntersectionPoint();
    assert.ok(Math.abs(point[0] - 0.1) < 1e-9, `x=${point[0]}`);
    assert.ok(Math.abs(point[1] - 0.1) < 1e-9, `y=${point[1]}`);
    assert.ok(Math.abs(point[2] - 0.8) < 1e-9, `z=${point[2]}`);
  });

  it('misses when the ray passes beside the mesh', () => {
    const mesh = tetra();
    const picking = new Picking(fakeMain, false);
    assert.equal(picking.intersectionRayMesh(mesh, [5, 5, 5], [5, 5, -5]), false);
    assert.equal(picking.getPickedFace(), -1);
    assert.equal(picking.getMesh(), null);
  });

  it('a miss after a hit clears the previous pick', () => {
    const mesh = tetra();
    const picking = new Picking(fakeMain, false);
    assert.equal(picking.intersectionRayMesh(mesh, [0.1, 0.1, 5], [0.1, 0.1, -5]), true);
    assert.equal(picking.intersectionRayMesh(mesh, [5, 5, 5], [5, 5, -5]), false);
    assert.equal(picking.getPickedFace(), -1);
  });

  it('world radius from the identity camera equals the screen offset squared', () => {
    const mesh = tetra();
    const picking = new Picking(fakeMain, false);
    assert.equal(picking.intersectionRayMesh(mesh, [0.1, 0.1, 5], [0.1, 0.1, -5]), true);
    // identity project/unproject: radius2 = offsetX^2 (pressure factor 1 at rest)
    assert.ok(picking.getWorldRadius2() > 0);
    assert.ok(Math.abs(picking.getWorldRadius() - 10) < 1e-6, `r=${picking.getWorldRadius()}`);
  });
});

describe('Picking lazy alphas', () => {
  const LAZY_NAME = 'lazyTestAlpha';

  it('registerLazyAlpha creates a placeholder listed for the GUI', () => {
    const alpha = Picking.registerLazyAlpha(LAZY_NAME, 'resources/alpha/lazy.jpg');
    assert.equal(alpha._texture, null);
    assert.equal(alpha._path, 'resources/alpha/lazy.jpg');
    assert.equal(Picking.ALPHAS[LAZY_NAME], alpha);
    assert.equal(Picking.ALPHAS_NAMES[LAZY_NAME], LAZY_NAME);
  });

  it('getAlpha returns 1.0 for an unloaded placeholder (and setIdAlpha does not throw in Node)', () => {
    const picking = new Picking(fakeMain, false);
    picking.setIdAlpha(LAZY_NAME);
    assert.equal(picking.getAlpha(0.1, 0.2, 0.3), 1.0);
    delete Picking.ALPHAS[LAZY_NAME];
    delete Picking.ALPHAS_NAMES[LAZY_NAME];
  });

  it('decodeAlphaImage fills luminance data and ratios', () => {
    const alpha = Picking.registerLazyAlpha(LAZY_NAME, 'resources/alpha/lazy.jpg');
    const originalCreate = document.createElement;
    document.createElement = () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage() {},
        // 2x1 RGBA: pure red, pure green -> luminance 85, 85
        getImageData: () => ({ data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]) })
      })
    });
    try {
      Picking.decodeAlphaImage(alpha, { width: 2, height: 1 });
    } finally {
      document.createElement = originalCreate;
    }
    assert.deepEqual([...alpha._texture], [85, 85]);
    assert.equal(alpha._width, 2);
    assert.equal(alpha._height, 1);
    assert.equal(alpha._ratioX, 2);
    assert.equal(alpha._ratioY, 1);
    delete Picking.ALPHAS[LAZY_NAME];
    delete Picking.ALPHAS_NAMES[LAZY_NAME];
  });
});

// --- characterization for the Picking decomposition (ray/sphere/alphas) ---

const hitPicking = (mesh) => {
  const picking = new Picking(fakeMain, false);
  assert.equal(picking.intersectionRayMesh(mesh, [0.1, 0.1, 5], [0.1, 0.1, -5]), true);
  return picking;
};
const posSet = (mesh, ids) => {
  const v = mesh.getVertices();
  return [...ids]
    .map((id) => [0, 1, 2].map((i) => Math.round(v[id * 3 + i] * 1000) / 1000).join(','))
    .sort();
};
const ALL_VERTS = ['0,0,0', '0,0,1', '0,1,0', '1,0,0'];

describe('Picking.pickVerticesInSphere', () => {
  it('collects vertices strictly inside radius2 of the intersection point', () => {
    const mesh = tetra();
    const picking = hitPicking(mesh); // inter (0.1, 0.1, 0.8)
    assert.deepEqual(posSet(mesh, picking.pickVerticesInSphere(0.059)), []);
    assert.deepEqual(posSet(mesh, picking.pickVerticesInSphere(0.061)), ['0,0,1']);
    assert.deepEqual(posSet(mesh, picking.pickVerticesInSphere(1.0)), ['0,0,0', '0,0,1']);
    assert.deepEqual(posSet(mesh, picking.pickVerticesInSphere(2.0)), ALL_VERTS);
  });

  it('stores the result for getPickedVertices()', () => {
    const mesh = tetra();
    const picking = hitPicking(mesh);
    const ids = picking.pickVerticesInSphere(2.0);
    assert.equal(picking.getPickedVertices(), ids);
  });
});

describe('Picking.pickVerticesInSphereTopological', () => {
  it('flood-fills from the picked face, respecting the radius', () => {
    const mesh = tetra();
    const picking = hitPicking(mesh);
    assert.deepEqual(posSet(mesh, picking.pickVerticesInSphereTopological(0.01)), []);
    assert.deepEqual(posSet(mesh, picking.pickVerticesInSphereTopological(0.1)), ['0,0,1']);
    assert.deepEqual(posSet(mesh, picking.pickVerticesInSphereTopological(10)), ALL_VERTS);
  });
});

describe('Picking.computePickedNormal', () => {
  it('returns the inverse-distance blend of picked-face vertex normals, normalized', () => {
    const mesh = tetra();
    const picking = hitPicking(mesh);
    const n = picking.computePickedNormal();
    assert.ok(Math.abs(n[0] - 0.819751064406687) < 1e-6, `nx=${n[0]}`);
    assert.ok(Math.abs(n[1] - 0.0637156840837861) < 1e-6, `ny=${n[1]}`);
    assert.ok(Math.abs(n[2] - 0.5691647424128087) < 1e-6, `nz=${n[2]}`);
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-9);
  });

  it('is a no-op before any pick', () => {
    const picking = new Picking(fakeMain, false);
    assert.equal(picking.computePickedNormal(), undefined);
    assert.deepEqual(picking.getPickedNormal(), [0, 0, 0]);
  });
});

describe('Picking alpha registry', () => {
  it('addAlpha dedups names and computes ratios', () => {
    const tex = new Uint8Array(10);
    const a = Picking.addAlpha(tex, 200, 100, 'pickTestAlpha');
    assert.equal(a._name, 'pickTestAlpha');
    assert.equal(a._ratioX, 2);
    assert.equal(a._ratioY, 1);
    assert.equal(a._ratioMax, 2);
    const b = Picking.addAlpha(tex, 200, 100, 'pickTestAlpha');
    assert.equal(b._name, 'pickTestAlpha1');
    delete Picking.ALPHAS[a._name]; delete Picking.ALPHAS_NAMES[a._name];
    delete Picking.ALPHAS[b._name]; delete Picking.ALPHAS_NAMES[b._name];
  });
});

describe('Picking alpha sampling', () => {
  const tex4 = () => {
    const t = new Uint8Array(16);
    for (let i = 0; i < 16; ++i) t[i] = i * 16;
    return t;
  };

  it('samples the loaded texture at the intersection point and 0 outside', () => {
    const mesh = tetra();
    const picking = hitPicking(mesh);
    Picking.addAlpha(tex4(), 4, 4, 'pickSampleAlpha');
    picking.setIdAlpha('pickSampleAlpha');
    picking.initAlpha();
    // identity camera: rLocal2 = 100 -> side = 10 * sqrt(1/2); origin = inter point
    assert.ok(Math.abs(picking._alphaSide - 10 * Math.SQRT1_2) < 1e-9);
    const ip = picking.getIntersectionPoint();
    assert.deepEqual([...picking._alphaOrigin], [...ip]);
    assert.ok(Math.abs(picking.getAlpha(ip[0], ip[1], ip[2]) - 80 / 255) < 1e-9);
    assert.equal(picking.getAlpha(10, 10, 10), 0);
    delete Picking.ALPHAS.pickSampleAlpha; delete Picking.ALPHAS_NAMES.pickSampleAlpha;
  });

  it('xSym picking mirrors the ray and still samples its centre texel', () => {
    const mesh = tetra();
    const picking = new Picking(fakeMain, true);
    assert.equal(picking.intersectionRayMesh(mesh, [0.1, 0.1, 5], [0.1, 0.1, -5]), true);
    const ip = picking.getIntersectionPoint();
    assert.ok(Math.abs(ip[0] - 0.9) < 1e-9 && Math.abs(ip[2]) < 1e-9, `inter=${ip}`);
    Picking.addAlpha(tex4(), 4, 4, 'pickSampleAlphaSym');
    picking.setIdAlpha('pickSampleAlphaSym');
    picking.initAlpha();
    assert.ok(Math.abs(picking.getAlpha(ip[0], ip[1], ip[2]) - 80 / 255) < 1e-9);
    delete Picking.ALPHAS.pickSampleAlphaSym; delete Picking.ALPHAS_NAMES.pickSampleAlphaSym;
  });
});

describe('Picking mouse intersection', () => {
  const mouseMain = (mesh, x, y) => ({
    getSculptManager: () => ({ getCurrentTool: () => ({ getScreenRadius: () => 10 }) }),
    getCamera: () => ({ project: (v) => v, unproject: (a, b, c) => [a, b, c] }),
    getMesh: () => mesh,
    getMeshes: () => [mesh],
    _mouseX: x, _mouseY: y
  });

  it('intersectionMouseMesh hits the face under the cursor', () => {
    const mesh = tetra();
    const picking = new Picking(mouseMain(mesh, 0.1, 0.1), false);
    assert.equal(picking.intersectionMouseMesh(), true);
    assert.equal(picking.getPickedFace(), 2);
    const ip = picking.getIntersectionPoint();
    assert.ok(Math.abs(ip[0] - 0.1) < 1e-9 && Math.abs(ip[1] - 0.1) < 1e-9 && Math.abs(ip[2]) < 1e-9, `inter=${ip}`);
  });

  it('intersectionMouseMeshes picks the visible mesh; a miss clears the pick', () => {
    const mesh = tetra();
    const picking = new Picking(mouseMain(mesh, 0.1, 0.1), false);
    assert.equal(picking.intersectionMouseMeshes(), true);
    assert.equal(picking.getMesh(), mesh);
    const miss = new Picking(mouseMain(mesh, 5, 5), false);
    assert.equal(miss.intersectionMouseMeshes(), false);
    assert.equal(miss.getMesh(), null);
  });
});
