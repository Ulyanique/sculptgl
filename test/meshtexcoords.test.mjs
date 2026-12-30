// Characterization tests for src/mesh/MeshTexCoords.js — UV seam
// duplication from OBJ-style arrays: integrity repair of out-of-range
// UV indices, duplicate detection per vertex (first-seen UV stays on
// the original), duplicate slot ordering, and facesTexCoord remapping.
// Written against the public Mesh API before the Detect extraction,
// so the refactor must keep them green.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';

const TRI = 4294967295;
function meshOf(V, F) {
  const m = new MeshStatic(null);
  m.setVertices(new Float32Array(V));
  m.setFaces(new Uint32Array(F));
  return m;
}
const QUAD_V = [0,0,0, 1,0,0, 1,1,0, 0,1,0];
const QUAD_UV = new Float32Array([0,0, 1,0, 1,1, 0,1]);

describe('initTexCoordsDataFromOBJData guards and integrity', () => {
  it('length mismatch: early return, mesh texcoord state untouched', () => {
    const m = meshOf(QUAD_V, [0,1,2,3]);
    m.initTexCoordsDataFromOBJData(QUAD_UV, new Uint32Array([0,1,2]));
    assert.equal(m.getTexCoords(), null);
    assert.equal(m.getFacesTexCoord(), null);
    assert.equal(m.getNbTexCoords(), 0);
  });

  it('out-of-range UV indices are repaired in-place to the vertex id', () => {
    const m = meshOf(QUAD_V, [0,1,2,3]);
    const uvf = new Uint32Array([99,1,2,3]);
    m.initTexCoordsDataFromOBJData(QUAD_UV, uvf);
    assert.deepEqual([...uvf], [0,1,2,3]); // caller's array mutated
    assert.deepEqual([...m.getTexCoords()], [0,0, 1,0, 1,1, 0,1]);
    assert.deepEqual([...m.getFacesTexCoord()], [0,1,2,3]);
  });
});

describe('initTexCoordsDataFromOBJData without seams', () => {
  it('one UV per vertex: texcoords copied in vertex order, no duplicates', () => {
    const m = meshOf(QUAD_V, [0,1,2,3]);
    m.initTexCoordsDataFromOBJData(QUAD_UV, new Uint32Array([0,1,2,3]));
    assert.deepEqual([...m.getTexCoords()], [...QUAD_UV]);
    assert.equal(m.getNbTexCoords(), 4);
    assert.deepEqual([...m.getFacesTexCoord()], [0,1,2,3]);
    assert.deepEqual([...m.getVerticesDuplicateStartCount()],
      [0,0, 0,0, 0,0, 0,0]);
  });

  it('repeated identical UV on a vertex creates no duplicate', () => {
    // vert2 gets uv2 in both faces (fan case is in the seam describe);
    // here a quad whose opposite corners share UVs consistently via
    // two triangles referencing the same uv index per vertex.
    const m = meshOf(QUAD_V, [0,1,2,TRI, 0,2,3,TRI]);
    const uvf = new Uint32Array([0,1,2,TRI, 0,2,3,TRI]);
    m.initTexCoordsDataFromOBJData(QUAD_UV, uvf);
    assert.equal(m.getNbTexCoords(), 4);
    assert.deepEqual([...m.getFacesTexCoord()], [0,1,2,TRI, 0,2,3,TRI]);
  });

  it('unused vertex still gets a texcoord slot (count includes it)', () => {
    const m = meshOf([...QUAD_V, 9,9,9], [0,1,2,3]);
    m.initTexCoordsDataFromOBJData(QUAD_UV, new Uint32Array([0,1,2,3]));
    assert.equal(m.getNbTexCoords(), 5);
    assert.equal(m.getTexCoords().length, 10);
    assert.deepEqual([...m.getTexCoords().subarray(0, 8)], [...QUAD_UV]);
    // Slot 4 texcoord value is pooled-memory residue: not pinned.
  });
});

describe('initTexCoordsDataFromOBJData seam duplicates', () => {
  it('shared edge with different UVs: duplicates appended in vertex order', () => {
    const V = [0,0,0, 1,0,0, 1,1,0, 0,1,0, 2,0,0, 2,1,0];
    const m = meshOf(V, [0,1,2,3, 1,4,5,2]);
    const uv = new Float32Array([0,0, 1,0, 1,1, 0,1, 2,0, 3,0, 3,1, 2,1]);
    m.initTexCoordsDataFromOBJData(uv, new Uint32Array([0,1,2,3, 4,5,6,7]));
    // Uniques in vertex order: uv0,uv1,uv2,uv3,uv5,uv6; duplicates:
    // vert1->uv4 at slot 6, vert2->uv7 at slot 7.
    assert.deepEqual([...m.getTexCoords()],
      [0,0, 1,0, 1,1, 0,1, 3,0, 3,1, 2,0, 2,1]);
    assert.equal(m.getNbTexCoords(), 8);
    assert.deepEqual([...m.getFacesTexCoord()], [0,1,2,3, 6,4,5,7]);
    assert.deepEqual([...m.getVerticesDuplicateStartCount()],
      [0,0, 6,1, 7,1, 0,0, 0,0, 0,0]);
  });

  it('three UVs on one vertex: duplicate slots in first-seen order', () => {
    const V = [0,0,0, 1,0,0, 1,1,0, 0,1,0, -1,0,0];
    const m = meshOf(V, [0,1,2,TRI, 0,2,3,TRI, 0,3,4,TRI]);
    const uv = new Float32Array([0,0, 10,0, 0,10, 1,1, 2,2]);
    // vert0 sees uv0, uv3, uv4; vert2 sees uv2 twice; vert3 uv3 twice.
    const uvf = new Uint32Array([0,1,2,TRI, 3,2,3,TRI, 4,3,4,TRI]);
    m.initTexCoordsDataFromOBJData(uv, uvf);
    assert.deepEqual([...m.getTexCoords()],
      [0,0, 10,0, 0,10, 1,1, 2,2, 1,1, 2,2]);
    assert.equal(m.getNbTexCoords(), 7);
    assert.deepEqual([...m.getFacesTexCoord()],
      [0,1,2,TRI, 5,2,3,TRI, 6,3,4,TRI]);
    assert.deepEqual([...m.getVerticesDuplicateStartCount()],
      [5,2, 0,0, 0,0, 0,0, 0,0]);
  });
});
