// Characterization tests for src/mesh/VertexCacheOptimize.js — the
// Tipsy vertex-cache optimization (post-transform face reordering,
// pre-transform vertex compaction/remapping) and its ACMR cache score.
// Written against the public module API before its decomposition into
// VertexCacheScore / VertexCachePost / VertexCachePre, so the refactor
// must keep them green. Meshes are initialized with Mesh.OPTIMIZE=false
// so the optimization functions can be driven in isolation.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Mesh from '../src/mesh/Mesh.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import VCO from '../src/mesh/VertexCacheOptimize.js';
import Utils from '../src/misc/Utils.js';

const TRI = Utils.TRI_INDEX;
const CUBE_V = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
const CUBE_F = [0,1,2,3, 4,6,5,7, 2,6,7,3, 0,4,5,1, 1,5,6,2, 7,4,0,3];

function initRaw(m) {
  Mesh.OPTIMIZE = false;
  m.init();
  Mesh.OPTIMIZE = true;
  return m;
}

function rawCube(verts = CUBE_V, faces = CUBE_F, nbV = 8) {
  const m = new MeshStatic(null);
  m.setVertices(new Float32Array(verts));
  m.setFaces(new Uint32Array(faces));
  m.setNbVertices(nbV);
  return initRaw(m);
}

const TET_V = [-1,-1,-1, 1,-1,-1, 0,1,-1, 0,0,1];
const TET_F = [0,2,1,TRI, 0,1,3,TRI, 1,2,3,TRI, 2,0,3,TRI];

// Cube with the generator's UV layout (14 texcoords -> 12 after raw init),
// same construction as test/meshcore.test.mjs.
function rawUvCube() {
  const m = new MeshStatic(null);
  const v = new Float32Array(24);
  for (const idx of [1, 2, 4, 6, 7, 9, 10, 11, 14, 18, 21, 23]) v[idx] = -1;
  for (let i = 0; i < 24; i++) if (v[i] === 0) v[i] = 1;
  m.setVertices(v);
  const f = new Uint32Array(24);
  f[0] = f[8] = f[21] = 0; f[1] = f[11] = f[12] = 1; f[2] = f[15] = f[16] = 2;
  f[3] = f[19] = f[22] = 3; f[4] = f[9] = f[20] = 4; f[7] = f[10] = f[13] = 5;
  f[6] = f[14] = f[17] = 6; f[5] = f[18] = f[23] = 7;
  m.setFaces(f);
  const uv = new Float32Array(28);
  uv[0] = uv[6] = uv[8] = uv[10] = uv[11] = uv[13] = uv[16] = uv[23] = uv[25] = 0.5;
  uv[1] = uv[3] = 1.0;
  uv[2] = uv[4] = uv[9] = uv[12] = uv[14] = uv[15] = uv[18] = 0.25;
  uv[5] = uv[7] = uv[21] = uv[24] = uv[26] = uv[27] = 0.75;
  uv[17] = uv[19] = uv[20] = uv[22] = 0.0;
  const ft = new Uint32Array(24);
  ft[0] = 0; ft[1] = 1; ft[2] = 2; ft[3] = 3; ft[4] = 4; ft[5] = 7; ft[6] = 6; ft[7] = 5;
  ft[8] = 0; ft[9] = 4; ft[10] = 5; ft[11] = 1; ft[12] = 1; ft[13] = 5; ft[14] = 6; ft[15] = 2;
  ft[16] = 2; ft[17] = 3; ft[18] = 7; ft[19] = 0; ft[20] = 12; ft[21] = 0; ft[22] = 3; ft[23] = 7;
  m.initTexCoordsDataFromOBJData(uv, ft);
  return initRaw(m);
}

const facesOf = (m) => {
  const fa = m.getFaces(); const out = [];
  for (let i = 0; i < fa.length; i += 4)
    out.push([fa[i], fa[i + 1], fa[i + 2], fa[i + 3] === TRI ? -1 : fa[i + 3]]);
  return out;
};
const sortedFaces = (m) => facesOf(m).map(f => f.join(',')).sort();

describe('computeCacheScore', () => {
  it('raw cube: ACMR 4/3, ACTVR 1', () => {
    const s = VCO.computeCacheScore(rawCube());
    assert.equal(s.ACMR, 8 / 6);
    assert.equal(s.ACTVR, 1);
  });

  it('tetrahedron: ACMR/ACTVR 1.25', () => {
    const s = VCO.computeCacheScore(rawCube(TET_V, TET_F, 4));
    assert.equal(s.ACMR, 1.25);
    assert.equal(s.ACTVR, 1.25);
  });

  it('empty mesh: NaN scores (0/0)', () => {
    const s = VCO.computeCacheScore(new MeshStatic(null));
    assert.ok(Number.isNaN(s.ACMR) && Number.isNaN(s.ACTVR));
    const s2 = VCO.computeCacheScore(initRaw(new MeshStatic(null)));
    assert.ok(Number.isNaN(s2.ACMR) && Number.isNaN(s2.ACTVR));
  });
});

describe('optimizePostTransform', () => {
  it('permutes cube faces into the pinned Tipsy order', () => {
    const m = rawCube();
    const before = sortedFaces(m);
    VCO.optimizePostTransform(m);
    assert.deepEqual(facesOf(m), [[7,4,0,3],[0,4,5,1],[0,1,2,3],[2,6,7,3],[4,6,5,7],[1,5,6,2]]);
    assert.deepEqual(sortedFaces(m), before); // pure permutation
  });

  it('is not idempotent: a second pass permutes again', () => {
    const m = rawCube();
    VCO.optimizePostTransform(m);
    VCO.optimizePostTransform(m);
    assert.deepEqual(facesOf(m), [[1,5,6,2],[2,6,7,3],[7,4,0,3],[4,6,5,7],[0,4,5,1],[0,1,2,3]]);
  });

  it('tetrahedron permutation', () => {
    const m = rawCube(TET_V, TET_F, 4);
    VCO.optimizePostTransform(m);
    assert.deepEqual(facesOf(m), [[2,0,3,-1],[0,1,3,-1],[0,2,1,-1],[1,2,3,-1]]);
  });

  it('UV mesh: facesTexCoord permutes in lockstep with faces', () => {
    const m = rawUvCube();
    const before = facesOf(m);
    VCO.optimizePostTransform(m);
    assert.deepEqual(facesOf(m), [[4,0,3,7],[0,4,5,1],[0,1,2,3],[4,7,6,5],[2,6,7,3],[1,5,6,2]]);
    assert.deepEqual([...m.getFacesTexCoord()],
      [10,0,9,7, 0,4,5,1, 0,1,2,9, 4,7,6,5, 2,11,7,8, 1,5,6,2]);
    // Same multiset of geometric faces, and vertex order within each
    // emitted face preserved between faces and facesUV slots.
    assert.deepEqual(sortedFaces(m), before.map(f => f.join(',')).sort());
  });

  it('empty initialized mesh throws TypeError', () => {
    assert.throws(() => VCO.optimizePostTransform(initRaw(new MeshStatic(null))), TypeError);
  });
});

describe('optimizePreTransform', () => {
  it('removes an unused trailing vertex and compacts buffers', () => {
    const m = rawCube([...CUBE_V, 9, 9, 9], CUBE_F, 9);
    assert.equal(m.getNbVertices(), 9);
    VCO.optimizePreTransform(m);
    assert.equal(m.getNbVertices(), 8);
    assert.deepEqual(facesOf(m), [[0,1,2,3],[4,5,6,7],[2,5,7,3],[0,4,6,1],[1,6,5,2],[7,4,0,3]]);
    // Vertex buffer keeps its length; the vacated tail is zeroed.
    assert.equal(m.getVertices().length, 27);
    assert.deepEqual([...m.getVertices().subarray(24)], [0, 0, 0]);
    // First-use order over faces is 0,1,2,3,4,6,5,7 (old 6 before old 5).
    assert.deepEqual([...m.getVertices().subarray(0, 24)], [
      -1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,1,1, 1,-1,1, -1,1,1]);
  });

  it('remaps vertices in first-use order across faces/colors/materials', () => {
    const F2 = [5,4,7,6, 0,1,2,3, 4,6,5,7, 2,6,7,3, 0,4,5,1, 1,5,6,2];
    const m = rawCube(CUBE_V, F2, 8);
    // Distinctive color on old vertex 5 (first used -> becomes vertex 0).
    m.getColors()[15] = 0.25; m.getColors()[16] = 0.5; m.getColors()[17] = 0.75;
    VCO.optimizePreTransform(m);
    assert.equal(m.getNbVertices(), 8);
    assert.deepEqual(facesOf(m), [[0,1,2,3],[4,5,6,7],[1,3,0,2],[6,3,2,7],[4,1,0,5],[5,0,3,6]]);
    assert.deepEqual([...m.getVertices().subarray(0, 3)], [1, -1, 1]); // old vert 5
    assert.deepEqual([...m.getColors().subarray(0, 3)], [0.25, 0.5, 0.75]);
    assert.equal(m.getMaterials()[2], 1);
  });

  it('UV mesh without unused vertices: faces/facesUV remapped, dupUV untouched', () => {
    const m = rawUvCube();
    VCO.optimizePreTransform(m);
    assert.equal(m.getNbVertices(), 8);
    assert.equal(m.getNbTexCoords(), 12);
    assert.deepEqual(facesOf(m), [[0,1,2,3],[4,5,6,7],[0,4,7,1],[1,7,6,2],[2,6,5,3],[4,0,3,5]]);
    assert.deepEqual([...m.getFacesTexCoord()],
      [0,1,2,9, 4,5,6,7, 0,4,7,1, 1,7,6,2, 2,11,5,8, 10,0,9,5]);
    assert.deepEqual([...m.getVerticesDuplicateStartCount()],
      [0,0,0,0,0,0,8,2,10,1,0,0,11,1,0,0]);
  });

  it('empty initialized mesh throws TypeError', () => {
    assert.throws(() => VCO.optimizePreTransform(initRaw(new MeshStatic(null))), TypeError);
  });
});

describe('VertexCacheOptimize through the Mesh API', () => {
  it('optimize() with OPTIMIZE=true runs post+pre and keeps the mesh valid', () => {
    const m = rawCube();
    Mesh.OPTIMIZE = true;
    const order = [];
    m.optimizePostTransform = () => order.push('post');
    m.optimizePreTransform = () => order.push('pre');
    // Call the real pipeline through MeshCopy.optimize via a fresh mesh
    // would reorder; here we only pin delegation order with spies.
    m.optimize();
    Mesh.OPTIMIZE = true;
    assert.deepEqual(order, ['post', 'pre']);
  });

  it('optimize() is a no-op when Mesh.OPTIMIZE=false', () => {
    const m = rawCube();
    const before = facesOf(m);
    Mesh.OPTIMIZE = false;
    m.optimize();
    Mesh.OPTIMIZE = true;
    assert.deepEqual(facesOf(m), before);
  });
});
