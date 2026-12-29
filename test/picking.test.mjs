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
