// Characterization tests for src/mesh/MeshOctree.js — octree build
// (root AABBs with loose margins and degenerate-axis thickness),
// ray/sphere collection, incremental remove/add updates, and
// balancing. Written against the public Mesh API before the split
// into MeshOctreeBuild + MeshOctreeUpdate + MeshOctreeQuery behind
// the MeshOctree facade, so the refactor must keep them green.
// (Collect-all invariants after deformation are also covered by
// test/mesh.test.mjs; this file pins module-specific state.)

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Mesh from '../src/mesh/Mesh.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import OctreeCell from '../src/math3d/OctreeCell.js';

const TRI = 4294967295;
const CUBE_V = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
const CUBE_F = [0,3,2,1, 4,5,6,7, 0,1,5,4, 1,2,6,5, 2,3,7,6, 3,0,4,7];

function cubeMesh() {
  const m = new MeshStatic(null);
  m.setVertices(new Float32Array(CUBE_V));
  m.setFaces(new Uint32Array(CUBE_F));
  Mesh.OPTIMIZE = false;
  m.init();
  Mesh.OPTIMIZE = true;
  return m;
}
const round6 = (a) => [...a].map(x => Math.round(x * 1e6) / 1e6);
const sorted = (a) => [...a].sort((x, y) => x - y);

describe('computeAabb', () => {
  it('cube bounds are exact', () => {
    assert.deepEqual(cubeMesh().computeAabb(), [-1, -1, -1, 1, 1, 1]);
  });

  it('empty mesh yields inverted infinities', () => {
    const m = new MeshStatic(null);
    m.init();
    assert.deepEqual(m.computeAabb(), [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  });
});

describe('computeOctree root bounds', () => {
  it('cube: loose = mesh bounds, split widened by 30% per axis', () => {
    const m = cubeMesh();
    const root = m._meshData._octree;
    assert.deepEqual(round6(root._aabbLoose), [-1, -1, -1, 1, 1, 1]);
    assert.deepEqual(round6(root._aabbSplit), [-1.6, -1.6, -1.6, 1.6, 1.6, 1.6]);
    assert.equal(root._iFaces.length, 6); // single leaf under MAX_FACES
  });

  it('flat quad: degenerate axis gets diagonal*0.2 thickness', () => {
    const m = new MeshStatic(null);
    m.setVertices(new Float32Array([0,0,0, 2,0,0, 2,2,0, 0,2,0]));
    m.setFaces(new Uint32Array([0,1,2,3]));
    Mesh.OPTIMIZE = false;
    m.init();
    Mesh.OPTIMIZE = true;
    const root = m._meshData._octree;
    const t = Math.round(Math.sqrt(8) * 0.2 * 1e6) / 1e6; // 0.565685
    assert.deepEqual(round6(root._aabbLoose), [0, 0, -t, 2, 2, t]);
    assert.deepEqual(round6(root._aabbSplit), [-0.6, -0.6, -t, 2.6, 2.6, t]);
  });

  it('fan of 300 triangles: faces distributed over subdivided leaves', () => {
    const V = [0,0,0, 1,0,0];
    const F = [];
    for (let i = 0; i < 300; i++) { V.push(Math.cos(i) * 2, Math.sin(i) * 2 + 1, (i % 7) - 3); F.push(0, 1, 2 + i, TRI); }
    const m = new MeshStatic(null);
    m.setVertices(new Float32Array(V));
    m.setFaces(new Uint32Array(F));
    Mesh.OPTIMIZE = false;
    m.init();
    Mesh.OPTIMIZE = true;
    let total = 0, leaves = 0, maxDepth = 0;
    const walk = (cell) => {
      total += cell._iFaces.length;
      if (cell._children.length === 0) leaves++;
      maxDepth = Math.max(maxDepth, cell._depth);
      cell._children.forEach(walk);
    };
    walk(m._meshData._octree);
    assert.equal(total, 300);
    assert.equal(leaves, 8);
    assert.equal(maxDepth, 1);
    assert.equal(m.intersectSphere([0, 0, 0], 1e9).length, 300);
  });
});

describe('intersectRay / intersectSphere collection', () => {
  it('ray through the cube collects all 6 faces (AABB-based)', () => {
    const m = cubeMesh();
    assert.deepEqual(sorted(m.intersectRay([0, 0, 5], [0, 0, -1])), [0, 1, 2, 3, 4, 5]);
    assert.equal(m.intersectRay([10, 10, 5], [0, 0, -1]).length, 0);
  });

  it('collectLeaves=true registers touched leaves for balancing', () => {
    const m = cubeMesh();
    assert.equal(m._meshData._leavesToUpdate.length, 0);
    m.intersectSphere([0, 0, 0], 100, true);
    assert.equal(m._meshData._leavesToUpdate.length, 1);
  });

  it('without collectLeaves the update list is untouched', () => {
    const m = cubeMesh();
    m.intersectSphere([0, 0, 0], 100);
    assert.equal(m._meshData._leavesToUpdate.length, 0);
  });
});

describe('balanceOctree', () => {
  it('bumps the global FLAG, marks leaves, drains the update list', () => {
    const m = cubeMesh();
    const root = m._meshData._octree;
    m.intersectSphere([0, 0, 0], 100, true);
    const flagBefore = OctreeCell.FLAG;
    m.balanceOctree();
    assert.equal(OctreeCell.FLAG, flagBefore + 1);
    assert.equal(m._meshData._leavesToUpdate.length, 0);
    assert.equal(root._flag, OctreeCell.FLAG);
  });
});

describe('incremental updateOctreeRemove/Add', () => {
  it('far-moved face center: removed from its leaf, re-added by updateOctreeAdd', () => {
    const m = cubeMesh();
    const octree = m._meshData._octree;
    const leaf = m._meshData._faceLeaf[0];
    m.getVertices()[0] = 5; // vert0 x far outside the root split box
    m.updateGeometry([0]);
    const moved = m.updateOctreeRemove([0]);
    assert.deepEqual([...moved], [0]);
    assert.equal(leaf._iFaces.length, 5);
    m.updateOctreeAdd(moved);
    assert.equal(leaf._iFaces.length, 6);
    assert.equal(m._meshData._octree, octree); // face box still overlaps root: no rebuild
    assert.deepEqual(sorted(m.intersectSphere([0, 0, 0], 1e9)), [0, 1, 2, 3, 4, 5]);
  });

  it('small move: face stays, leaf loose AABB expands to the face box', () => {
    const m = cubeMesh();
    const leaf = m._meshData._faceLeaf[1];
    assert.equal(leaf._aabbLoose[5], 1);
    m.getVertices()[6 * 3 + 2] = 1.2; // vert6 z bump (member of face 1)
    m.updateGeometry([1]);
    const moved = m.updateOctreeRemove([1]);
    assert.equal(moved.length, 0);
    assert.ok(Math.abs(leaf._aabbLoose[5] - 1.2) < 1e-6);
  });

  it('updateOctree() without faces rebuilds the whole octree', () => {
    const m = cubeMesh();
    const before = m._meshData._octree;
    m.updateOctree();
    assert.notEqual(m._meshData._octree, before);
    assert.deepEqual(sorted(m.intersectSphere([0, 0, 0], 1e9)), [0, 1, 2, 3, 4, 5]);
    assert.equal(m._meshData._leavesToUpdate.length, 0);
  });
});
