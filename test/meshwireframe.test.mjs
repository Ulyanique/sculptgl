// Characterization tests for src/mesh/MeshWireframe.js — edge
// topology construction (initEdges: face->edge ids + per-edge use
// counts) and the wireframe line-index buffers (draw-elements and
// draw-arrays variants, cached by edge-count length). Written against
// the public Mesh API before the module split into MeshEdgesInit +
// MeshWireframeLines behind the MeshWireframe facade, so the refactor
// must keep them green. Meshes init with OPTIMIZE=false so ring/face
// order is the raw input order (deterministic edge numbering).

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Mesh from '../src/mesh/Mesh.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import RenderData from '../src/mesh/RenderData.js';
import Utils from '../src/misc/Utils.js';

const TRI = Utils.TRI_INDEX;
const fakeGl = {
  ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5, LINES: 6,
  createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, bufferSubData() {}, deleteBuffer() {}
};

const CUBE_V = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
const CUBE_F = [0,3,2,1, 4,5,6,7, 0,1,5,4, 1,2,6,5, 2,3,7,6, 3,0,4,7];

function meshOf(V, F, nbV, withGl = true) {
  const m = new MeshStatic(null);
  m.setVertices(new Float32Array(V));
  m.setFaces(new Uint32Array(F));
  if (withGl) m.setRenderData(new RenderData(fakeGl));
  if (nbV !== undefined) m.setNbVertices(nbV);
  Mesh.OPTIMIZE = false;
  m.init();
  Mesh.OPTIMIZE = true;
  return m;
}
const cube = () => meshOf(CUBE_V, CUBE_F);

describe('initEdges', () => {
  it('cube: 12 edges, all used twice, pinned face->edge ids', () => {
    const m = cube();
    assert.equal(m.getNbEdges(), 12);
    assert.deepEqual([...m.getFaceEdges()],
      [2,3,1,0, 6,8,11,10, 0,5,6,4, 1,7,8,5, 3,9,11,7, 2,4,10,9]);
    assert.ok(m._meshData._edges instanceof Uint8ClampedArray);
    assert.deepEqual([...m._meshData._edges], new Array(12).fill(2));
  });

  it('tetrahedron: 6 edges, TRI_INDEX preserved in faceEdges quad slot', () => {
    const m = meshOf([-1,-1,-1, 1,-1,-1, 0,1,-1, 0,0,1],
      [0,2,1,TRI, 0,1,3,TRI, 1,2,3,TRI, 2,0,3,TRI], 4);
    assert.equal(m.getNbEdges(), 6);
    assert.deepEqual([...m.getFaceEdges()],
      [1,2,0,TRI, 0,5,4,TRI, 2,3,5,TRI, 1,4,3,TRI]);
    assert.deepEqual([...m._meshData._edges], [2, 2, 2, 2, 2, 2]);
  });

  it('open quad: 4 boundary edges used once', () => {
    const m = meshOf([0,0,0, 1,0,0, 1,1,0, 0,1,0], [0,1,2,3], 4);
    assert.equal(m.getNbEdges(), 4);
    assert.deepEqual([...m.getFaceEdges()], [0, 1, 3, 2]);
    assert.deepEqual([...m._meshData._edges], [1, 1, 1, 1]);
  });

  it('two triangles sharing an edge: shared count 2, sides 1', () => {
    const m = meshOf([0,0,0, 1,0,0, 0,1,0, 0,-1,0],
      [0,1,2,TRI, 1,0,3,TRI], 4);
    assert.equal(m.getNbEdges(), 5);
    assert.deepEqual([...m.getFaceEdges()], [0,2,1,TRI, 0,4,3,TRI]);
    assert.deepEqual([...m._meshData._edges], [2, 1, 1, 1, 1]);
  });

  it('non-manifold fan: shared-edge use count clamps at 255', () => {
    const V = [0,0,0, 1,0,0];
    const F = [];
    for (let i = 0; i < 300; i++) { V.push(i, 1, 0); F.push(0, 1, 2 + i, TRI); }
    const m = meshOf(V, F, 302);
    assert.equal(m.getNbEdges(), 601);
    const fe = m.getFaceEdges();
    assert.equal(m._meshData._edges[fe[0]], 255); // Uint8ClampedArray saturation
    assert.equal(m._meshData._edges[fe[1]], 1);
  });

  it('running initEdges again reproduces the same mapping', () => {
    const m = cube();
    const before = [...m.getFaceEdges()];
    m.initEdges();
    assert.deepEqual([...m.getFaceEdges()], before);
    assert.equal(m.getNbEdges(), 12);
  });
});

describe('getWireframe (draw-elements)', () => {
  it('cube: exact deduplicated line list (12 edges)', () => {
    const m = cube();
    const wf = m.getWireframe();
    assert.equal(wf.length, 24);
    assert.deepEqual([...wf],
      [0,3, 3,2, 2,1, 1,0, 4,5, 5,6, 6,7, 7,4, 1,5, 4,0, 2,6, 3,7]);
  });

  it('tetrahedron and open quad line lists', () => {
    const tet = meshOf([-1,-1,-1, 1,-1,-1, 0,1,-1, 0,0,1],
      [0,2,1,TRI, 0,1,3,TRI, 1,2,3,TRI, 2,0,3,TRI], 4);
    assert.deepEqual([...tet.getWireframe()], [0,2, 2,1, 1,0, 1,3, 3,0, 2,3]);
    const quad = meshOf([0,0,0, 1,0,0, 1,1,0, 0,1,0], [0,1,2,3], 4);
    assert.deepEqual([...quad.getWireframe()], [0,1, 1,2, 2,3, 3,0]);
  });

  it('caches by reference and serves stale content after face edits', () => {
    const m = cube();
    const wf = m.getWireframe();
    assert.equal(m.getWireframe(), wf);
    m.getFaces()[0] = 7; // topology edit, edge count unchanged
    assert.equal(m.getWireframe(), wf);
    assert.deepEqual([...wf.subarray(0, 2)], [0, 3]); // unchanged stale line
  });

  it('GL-less mesh throws TypeError (no render data)', () => {
    const bare = meshOf(CUBE_V, CUBE_F, undefined, false);
    assert.throws(() => bare.getWireframe(), TypeError);
  });
});

describe('getWireframe (draw-arrays)', () => {
  it('uses triangle-corner indices and its own cache slot', () => {
    const m = cube();
    m._renderData._useDrawArrays = true;
    const wf = m.getWireframe();
    assert.equal(wf.length, 24);
    assert.deepEqual([...wf],
      [0,1, 1,2, 2,5, 5,0, 6,7, 7,8, 8,11, 11,6, 13,14, 17,12, 19,20, 25,26]);
    assert.equal(m.getWireframe(), wf);
    assert.equal(m._meshData._drawElementsWireframe, null);
    assert.equal(m._meshData._drawArraysWireframe, wf);
  });
});
