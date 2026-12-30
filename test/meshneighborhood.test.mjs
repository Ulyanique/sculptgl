// Characterization tests for src/mesh/MeshNeighborhood.js: ring
// construction (face/vertex rings, on-edge flags), n-ring
// expansion order and duplicate handling, face/vertex queries,
// face normal/box/center computation (incl. the non-planar quad
// cross formula and box-midpoint centers), partial updates, and
// the JS-array ring branch used by MeshDynamic.
// Written against the original module before decomposition, so
// the refactor must keep them green. (Basic happy-path queries
// live in test/mesh.test.mjs; here raw initTopology order is
// used — no cache optimization — so ring orders are exact.)

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ImportOBJ from '../src/files/ImportOBJ.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import Utils from '../src/misc/Utils.js';

const TRI_INDEX = Utils.TRI_INDEX;
const A = (a) => Array.from(a);
const r5 = (x) => +x.toFixed(5);

const tetraOBJ = [
  'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
  'f 1 2 3', 'f 1 2 4', 'f 1 3 4', 'f 2 3 4'
].join('\n');
const cubeOBJ = [
  'v -1 -1 -1', 'v 1 -1 -1', 'v 1 1 -1', 'v -1 1 -1',
  'v -1 -1 1', 'v 1 -1 1', 'v 1 1 1', 'v -1 1 1',
  'f 1 4 3 2', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'
].join('\n');

// Rings in OBJ order: skip optimize() (initTopology would reorder).
function rawMesh(obj) {
  const m = ImportOBJ.importOBJ(obj, null)[0];
  m.initColorsAndMaterials();
  m.allocateArrays();
  m.initFaceRings();
  m.initEdges();
  m.initVertexRings();
  return m;
}
function rawQuadVerts() {
  const m = new MeshStatic(null);
  m.setVertices(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 5, 5, 5]));
  m.setFaces(new Uint32Array([0, 1, 2, 3]));
  m.initColorsAndMaterials();
  m.allocateArrays();
  return m;
}

describe('MeshNeighborhood ring construction', () => {
  it('tetra face rings: start/count per vertex, faces stored in reverse order', () => {
    const t = rawMesh(tetraOBJ);
    assert.deepEqual(A(t.getVerticesRingFaceStartCount()), [0, 3, 3, 3, 6, 3, 9, 3]);
    // filled from the end of each ring (--countRing): vert0 sees [2,1,0]
    assert.deepEqual(A(t.getVerticesRingFace()), [2, 1, 0, 3, 1, 0, 3, 2, 0, 3, 2, 1]);
    assert.equal(t.getVerticesRingFace().length, 12); // nbFaces*3 + nbQuads
  });

  it('tetra vertex rings and on-edge flags (closed mesh: none on edge)', () => {
    const t = rawMesh(tetraOBJ);
    assert.deepEqual(A(t.getVerticesRingVertStartCount()), [0, 3, 3, 3, 6, 3, 9, 3]);
    assert.deepEqual(A(t.getVerticesRingVert()), [3, 2, 1, 3, 2, 0, 1, 3, 0, 1, 2, 0]);
    assert.deepEqual(A(t.getVerticesOnEdge()), [0, 0, 0, 0]);
    assert.equal(t.getNbEdges(), 6);
  });

  it('cube rings: 24 ring-face entries (6 quads), 3 face/vert neighbours per vertex', () => {
    const c = rawMesh(cubeOBJ);
    assert.deepEqual(A(c.getVerticesRingFace()), [
      5, 2, 0, 3, 2, 0, 4, 3, 0, 5, 4, 0,
      5, 2, 1, 3, 2, 1, 4, 3, 1, 5, 4, 1
    ]);
    assert.deepEqual(A(c.getVerticesOnEdge()), [0, 0, 0, 0, 0, 0, 0, 0]);
    assert.equal(c.getNbEdges(), 12);
  });

  it('open quad: every vertex on edge; isolated vertex has empty rings and is NOT on edge', () => {
    const m = rawQuadVerts();
    m.initFaceRings();
    m.initEdges();
    m.initVertexRings();
    assert.deepEqual(A(m.getVerticesOnEdge()), [1, 1, 1, 1, 0]);
    assert.deepEqual(A(m.getVerticesRingFaceStartCount()), [0, 1, 1, 1, 2, 1, 3, 1, 4, 0]);
    assert.deepEqual(A(m.getVerticesRingVertStartCount()), [0, 2, 2, 2, 4, 2, 6, 2, 8, 0]);
    assert.deepEqual(A(m.getVerticesRingVert()), [3, 1, 0, 2, 3, 1, 0, 2]);
  });
});

describe('MeshNeighborhood expansion and queries', () => {
  it('expandsVertices ring 0 copies input; ring 1 appends ring order', () => {
    const c = rawMesh(cubeOBJ);
    assert.deepEqual(A(c.expandsVertices([0], 0)), [0]);
    assert.deepEqual(A(c.expandsVertices([0], 1)), [0, 3, 4, 1]);
    assert.deepEqual(A(c.expandsVertices([], 2)), []);
  });

  it('expandsVertices ring 2 is breadth-first layer order', () => {
    const c = rawMesh(cubeOBJ);
    assert.deepEqual(A(c.expandsVertices([0], 2)), [0, 3, 4, 1, 7, 2, 5]);
  });

  it('expandsVertices preserves duplicate inputs verbatim in the head', () => {
    const c = rawMesh(cubeOBJ);
    assert.deepEqual(A(c.expandsVertices([0, 0, 1], 1)), [0, 0, 1, 3, 4, 5, 2]);
  });

  it('expandsFaces ring 1 follows vertex ring order; duplicates preserved', () => {
    const c = rawMesh(cubeOBJ);
    assert.deepEqual(A(c.expandsFaces([0], 0)), [0]);
    assert.deepEqual(A(c.expandsFaces([0], 1)), [0, 5, 2, 4, 3]);
    assert.deepEqual(A(c.expandsFaces([0, 0], 1)), [0, 0, 5, 2, 4, 3]);
  });

  it('getFacesFromVertices concatenates per-vertex rings in input order, deduped', () => {
    const c = rawMesh(cubeOBJ);
    assert.deepEqual(A(c.getFacesFromVertices([0, 1])), [5, 2, 0, 3]);
    assert.deepEqual(A(c.getFacesFromVertices([])), []);
  });

  it('getVerticesFromFaces returns corner encounter order, sentinel skipped', () => {
    const c = rawMesh(cubeOBJ);
    assert.deepEqual(A(c.getVerticesFromFaces([0, 1])), [0, 3, 2, 1, 4, 5, 6, 7]);
    assert.deepEqual(A(c.getVerticesFromFaces([])), []);
    const t = rawMesh(tetraOBJ);
    assert.deepEqual(A(t.getVerticesFromFaces([0])), [0, 1, 2]);
  });
});

describe('MeshNeighborhood normals/boxes/centers', () => {
  it('triangle: face normal is the raw cross product; center is box midpoint', () => {
    const m = new MeshStatic(null);
    m.setVertices(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0]));
    m.setFaces(new Uint32Array([0, 1, 2, TRI_INDEX]));
    m.initColorsAndMaterials();
    m.allocateArrays();
    m.updateFacesAabbAndNormal();
    assert.deepEqual(A(m.getFaceNormals()), [0, 0, 1]);
    assert.deepEqual(A(m.getFaceBoxes()), [0, 0, 0, 1, 1, 0]);
    assert.deepEqual(A(m.getFaceCenters()), [0.5, 0.5, 0]);
  });

  it('planar quad: normal is the sum of both triangle crosses (unnormalized)', () => {
    const m = rawQuadVerts();
    m.updateFacesAabbAndNormal();
    assert.deepEqual(A(m.getFaceNormals()), [0, 0, 2]);
    assert.deepEqual(A(m.getFaceBoxes()), [0, 0, 0, 1, 1, 0]);
    assert.deepEqual(A(m.getFaceCenters()), [0.5, 0.5, 0]);
  });

  it('non-planar quad: second cross uses (v3-v4) x (v3-v1), giving [1,-3,2]', () => {
    const m = new MeshStatic(null);
    m.setVertices(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 1, 0, 1, 2]));
    m.setFaces(new Uint32Array([0, 1, 2, 3]));
    m.initColorsAndMaterials();
    m.allocateArrays();
    m.updateFacesAabbAndNormal();
    assert.deepEqual(A(m.getFaceNormals()), [1, -3, 2]);
    assert.deepEqual(A(m.getFaceBoxes()), [0, 0, 0, 1, 1, 2]);
    assert.deepEqual(A(m.getFaceCenters()), [0.5, 0.5, 1]); // box midpoint, not centroid (0.5,0.5,0.75)
  });

  it('partial face update leaves other faces stale', () => {
    const m = rawMesh(tetraOBJ);
    m.updateFacesAabbAndNormal();
    m.getVertices()[0] = 5;
    m.updateFacesAabbAndNormal(new Uint32Array([1]));
    assert.deepEqual(A(m.getFaceNormals().subarray(0, 3)), [0, 0, 1]); // face 0 unchanged
    assert.deepEqual(A(m.getFaceNormals().subarray(3, 6)), [0, 4, 0]); // face 1 recomputed
  });

  it('vertex normals average incident face normals unnormalized; isolated vertex zeroes', () => {
    const m = rawQuadVerts();
    m.initFaceRings();
    m.updateFacesAabbAndNormal();
    m.getNormals().fill(7);
    m.updateVerticesNormal();
    assert.deepEqual(A(m.getNormals()), [0, 0, 2, 0, 0, 2, 0, 0, 2, 0, 0, 2, 0, 0, 0]);
  });

  it('partial vertex-normal update touches only the listed vertices', () => {
    const m = rawMesh(tetraOBJ);
    m.updateFacesAabbAndNormal();
    m.getNormals().fill(9);
    m.updateVerticesNormal(new Uint32Array([0]));
    assert.deepEqual(A(m.getNormals().subarray(0, 3)).map(r5), [0.33333, -0.33333, 0.33333]); // avg of faces 0,1,2 normals (0,0,1),(0,-1,0),(1,0,0)
    assert.deepEqual(A(m.getNormals().subarray(3, 6)), [9, 9, 9]); // untouched
  });
});

describe('MeshNeighborhood JS-array ring branch (MeshDynamic representation)', () => {
  function toArrayRings(mesh) {
    const convert = (sc, ring, nv) => {
      const out = [];
      for (let i = 0; i < nv; i++)
        out.push(A(ring.subarray(sc[i * 2], sc[i * 2] + sc[i * 2 + 1])));
      return out;
    };
    mesh._meshData._vertRingFace = convert(mesh.getVerticesRingFaceStartCount(), mesh.getVerticesRingFace(), mesh.getNbVertices());
    mesh._meshData._vertRingVert = convert(mesh.getVerticesRingVertStartCount(), mesh.getVerticesRingVert(), mesh.getNbVertices());
  }

  it('array rings give identical expansion/query results as typed rings', () => {
    const c = rawMesh(cubeOBJ);
    const expectedExpandV = A(c.expandsVertices([0], 1));
    const expectedFaces = A(c.getFacesFromVertices([0, 1]));
    const expectedExpandF = A(c.expandsFaces([0], 1));
    toArrayRings(c);
    assert.deepEqual(A(c.expandsVertices([0], 1)), expectedExpandV);
    assert.deepEqual(A(c.getFacesFromVertices([0, 1])), expectedFaces);
    assert.deepEqual(A(c.expandsFaces([0], 1)), expectedExpandF);
  });

  it('array rings give identical vertex normals', () => {
    const typed = rawMesh(cubeOBJ);
    typed.updateFacesAabbAndNormal();
    typed.updateVerticesNormal();
    const arr = rawMesh(cubeOBJ);
    toArrayRings(arr);
    arr.updateFacesAabbAndNormal();
    arr.getNormals().fill(3);
    arr.updateVerticesNormal();
    assert.deepEqual(A(arr.getNormals()), A(typed.getNormals()));
  });
});
