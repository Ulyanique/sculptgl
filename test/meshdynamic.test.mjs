// Characterization tests for src/mesh/dynamic/MeshDynamic.js — the
// dynamic-topology mesh (triangles only, JS-array vertex rings).
// Written against the public MeshDynamic API before its decomposition,
// so the refactor must keep them green. A hand-built cube is converted
// from a MeshStatic source; values include the vertex-cache
// optimization reordering that init() performs.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import MeshDynamic from '../src/mesh/dynamic/MeshDynamic.js';
import RenderData from '../src/mesh/RenderData.js';
import Enums from '../src/misc/Enums.js';
import Utils from '../src/misc/Utils.js';

const fakeGl = {
  ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5, LINES: 6,
  createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, bufferSubData() {}, deleteBuffer() {}
};

const CUBE_V = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
const CUBE_F = [0,1,2,3, 4,6,5,7, 2,6,7,3, 0,4,5,1, 1,5,6,2, 7,4,0,3];

function makeSource() {
  const src = new MeshStatic();
  src.setVertices(new Float32Array(CUBE_V));
  src.setFaces(new Uint32Array(CUBE_F));
  src.setRenderData(new RenderData(fakeGl));
  src.init();
  return src;
}

function makeDynamic() {
  return new MeshDynamic(makeSource());
}

describe('MeshDynamic construction from a static mesh', () => {
  it('converts quads to triangles with TRI_INDEX fourth slot', () => {
    const src = makeSource();
    const dyn = new MeshDynamic(src);
    assert.equal(dyn.isDynamic, true);
    assert.equal(dyn.getNbVertices(), 8);
    assert.equal(dyn.getNbFaces(), 12);
    assert.equal(dyn.getNbTriangles(), 12);
    assert.equal(dyn.getNbEdges(), 36);
    const faces = dyn.getFaces();
    assert.equal(faces.length, 48);
    for (let i = 3; i < faces.length; i += 4) assert.equal(faces[i], Utils.TRI_INDEX);
    assert.deepEqual([...dyn.getTriangles()], [...src.getTriangles()]);
    assert.deepEqual([...faces.subarray(0, 12)], [0, 1, 2, Utils.TRI_INDEX, 0, 2, 3, Utils.TRI_INDEX, 2, 1, 4, Utils.TRI_INDEX]);
  });

  it('copies vertices/colors/materials into fresh arrays', () => {
    const src = makeSource();
    const dyn = new MeshDynamic(src);
    assert.notEqual(dyn.getVertices(), src.getVertices());
    assert.deepEqual([...dyn.getVertices()], [...src.getVertices()]);
    assert.equal(dyn.getColors().length, 24);
    assert.equal(dyn.getMaterials().length, 24);
    assert.equal(dyn.getMaterials()[2], 1); // mask default
  });

  it('builds JS-array vertex rings with legacy on-edge flags', () => {
    const dyn = makeDynamic();
    const vRings = dyn.getVerticesRingVert();
    const fRings = dyn.getVerticesRingFace();
    assert.ok(Array.isArray(vRings[0]) && Array.isArray(fRings[0]));
    assert.deepEqual(fRings[0], [0, 1, 6, 7, 9]);
    assert.deepEqual(vRings[0], [2, 1, 3, 6, 7, 4]);
    // Quirk pinned: two cube corners flag on-edge (ring sizes differ).
    assert.deepEqual([...dyn.getVerticesOnEdge()], [1, 0, 0, 0, 0, 0, 0, 1]);
    const flags = dyn.getFacesStateFlags();
    assert.ok(flags instanceof Int32Array);
    assert.equal(flags.length, 12);
    assert.deepEqual([...flags], new Array(12).fill(0));
  });

  it('does not carry texcoords over', () => {
    const src = makeSource();
    src.setTexCoords(new Float32Array(28));
    const dyn = new MeshDynamic(src);
    assert.equal(dyn.getTexCoords(), null);
    assert.equal(dyn.getShaderType(), Enums.Shader.MATCAP);
  });

  it('exposes subdivision/decimation factors and statics', () => {
    const dyn = makeDynamic();
    assert.equal(dyn.getSubdivisionFactor(), 0.75);
    assert.equal(dyn.getDecimationFactor(), 0);
    assert.equal(MeshDynamic.SUBDIVISION_FACTOR, 75);
    assert.equal(MeshDynamic.DECIMATION_FACTOR, 0);
    assert.equal(MeshDynamic.LINEAR, false);
  });

  it('getVerticesProxy returns the raw vertex array', () => {
    const dyn = makeDynamic();
    assert.equal(dyn.getVerticesProxy(), dyn.getVertices());
  });

  it('addNbVertice/addNbFace adjust the counters', () => {
    const dyn = makeDynamic();
    dyn.addNbVertice(3);
    dyn.addNbFace(2);
    assert.equal(dyn.getNbVertices(), 11);
    assert.equal(dyn.getNbFaces(), 14);
    assert.equal(dyn.getNbTriangles(), 14);
    assert.equal(dyn.getNbEdges(), 42);
    dyn.addNbVertice(-3);
    dyn.addNbFace(-2);
    assert.equal(dyn.getNbVertices(), 8);
    assert.equal(dyn.getNbFaces(), 12);
  });
});

describe('MeshDynamic wireframe', () => {
  it('updateWireframe on a null buffer throws (must allocate via getWireframe)', () => {
    const dyn = makeDynamic();
    assert.throws(() => dyn.updateWireframe(), TypeError);
  });

  it('getWireframe allocates triangles*2 and fills per-triangle corners', () => {
    const dyn = makeDynamic();
    const wire = dyn.getWireframe();
    assert.equal(wire instanceof Uint32Array, true);
    assert.equal(wire.length, 72);
    assert.deepEqual([...wire.subarray(0, 12)], [0, 1, 1, 2, 2, 0, 0, 2, 2, 3, 3, 0]);
    assert.deepEqual([...wire.subarray(wire.length - 6)], [5, 7, 7, 6, 6, 5]);
    assert.equal(dyn.getWireframe(), wire);
  });

  it('setShowWireframe invalidates the cached wireframe buffer', () => {
    const dyn = makeDynamic();
    const wire = dyn.getWireframe();
    dyn.setShowWireframe(false);
    const realloc = dyn.getWireframe();
    assert.notEqual(realloc, wire);
    assert.equal(realloc.length, 72);
  });
});

describe('MeshDynamic topology updates', () => {
  it('updateRenderTriangles syncs trianglesABC from facesABCD', () => {
    const dyn = makeDynamic();
    const faces = dyn.getFaces();
    faces[0] = 7; faces[1] = 6; faces[2] = 5;
    dyn.updateRenderTriangles();
    assert.deepEqual([...dyn.getTriangles().subarray(0, 3)], [7, 6, 5]);
  });

  it('updateVerticesOnEdge recomputes flags (partial and full)', () => {
    const dyn = makeDynamic();
    dyn.getVerticesRingFace()[0].push(999); // lengths now equal -> not on edge
    dyn.updateVerticesOnEdge([0]);
    assert.equal(dyn.getVerticesOnEdge()[0], 0);
    dyn.updateVerticesOnEdge();
    assert.deepEqual([...dyn.getVerticesOnEdge()], [0, 0, 0, 0, 0, 0, 0, 1]);
  });

  it('computeRingVertices rebuilds the same neighbor set', () => {
    const dyn = makeDynamic();
    const before = [...dyn.getVerticesRingVert()[0]];
    dyn.computeRingVertices(0);
    const after = dyn.getVerticesRingVert()[0];
    assert.equal(after.length, before.length);
    assert.deepEqual([...after].sort((a, b) => a - b), [...before].sort((a, b) => a - b));
  });

  it('updateTopology runs the full sync chain without throwing', () => {
    const dyn = makeDynamic();
    dyn.getWireframe(); // allocate so updateWireframe has a buffer
    dyn.setShowWireframe(true);
    dyn.updateTopology();
    assert.equal(dyn.getNbTriangles(), 12);
  });
});

describe('MeshDynamic.resizeArray', () => {
  it('null stays null', () => {
    const dyn = makeDynamic();
    assert.equal(dyn.resizeArray(null, 10), null);
  });

  it('shrink returns a subarray of twice the target size', () => {
    const dyn = makeDynamic();
    const orig = new Float32Array([1, 2, 3]);
    const shrunk = dyn.resizeArray(orig, 2);
    assert.equal(shrunk.length, 3); // clamped by orig length
    assert.deepEqual([...shrunk], [1, 2, 3]);
    const big = new Float32Array(100);
    assert.equal(dyn.resizeArray(big, 10).length, 20);
  });

  it('expand allocates twice the target size, same typed ctor, zero tail', () => {
    const dyn = makeDynamic();
    const expand = dyn.resizeArray(new Float32Array([1, 2, 3]), 10);
    assert.equal(expand.length, 20);
    assert.deepEqual([...expand.subarray(0, 4)], [1, 2, 3, 0]);
    const u = dyn.resizeArray(new Uint32Array([9, 8]), 5);
    assert.ok(u instanceof Uint32Array);
    assert.equal(u.length, 10);
    assert.deepEqual([...u.subarray(0, 2)], [9, 8]);
  });
});

describe('MeshDynamic.reAllocateArrays', () => {
  it('keeps buffers untouched within the hysteresis band', () => {
    const dyn = makeDynamic();
    const flags = dyn.getFacesStateFlags();
    const faces = dyn.getFaces();
    dyn.reAllocateArrays(0);
    assert.equal(dyn.getFacesStateFlags(), flags);
    assert.equal(dyn.getFaces(), faces);
  });

  it('resizes face/topology buffers beyond the band', () => {
    const dyn = makeDynamic();
    const flags = dyn.getFacesStateFlags();
    dyn.reAllocateArrays(100);
    assert.notEqual(dyn.getFacesStateFlags(), flags);
    assert.equal(dyn.getFacesStateFlags().length, 224); // (12+100)*2
    assert.equal(dyn._meshData._facesABCD.length, 896); // (12+100)*4*2
    assert.equal(dyn._meshData._trianglesABC.length, 672); // (12+100)*3*2
    assert.equal(dyn._meshData._verticesXYZ.length, 648); // (8+100)*3*2
    assert.equal(dyn._meshData._vertOnEdge.length, 216); // (8+100)*2
  });
});

describe('MeshDynamic subdivide/decimate dispatch', () => {
  const states = () => ({ pushVertices() {}, pushFaces() {} });

  it('empty inputs return empty Uint32Arrays and keep counts', () => {
    const dyn = makeDynamic();
    const sub = dyn.subdivide([], [0, 0, 0], 1e9, 0, states());
    const dec = dyn.decimate([], [0, 0, 0], 1e9, 0, states());
    assert.ok(sub instanceof Uint32Array && sub.length === 0);
    assert.ok(dec instanceof Uint32Array && dec.length === 0);
    assert.equal(dyn.getNbVertices(), 8);
    assert.equal(dyn.getNbTriangles(), 12);
  });
});
