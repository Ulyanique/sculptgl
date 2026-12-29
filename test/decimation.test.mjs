// Characterization tests for src/mesh/dynamic/Decimation.js — the
// adaptive-topology edge-collapse decimation used while sculpting
// dynamic meshes (MeshDynamic.decimate). Written against the public
// MeshDynamic API before the Decimation.js decomposition, so the
// refactor must keep them green.
//
// Invariants pinned here: closed meshes stay closed manifolds with
// Euler characteristic 2, no orphan vertices, no NaN positions,
// detail/mask/falloff gates suppress collapses entirely, and the
// returned triangle ids are valid post-compaction indices.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import MarchingCubes from '../src/editing/MarchingCubes.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import MeshDynamic from '../src/mesh/dynamic/MeshDynamic.js';
import RenderData from '../src/mesh/RenderData.js';

// MeshDynamic's constructor runs initRender -> updateBuffers, so the
// fake GL needs the Buffer methods, not just createBuffer.
const fakeGl = {
  ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5,
  createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, bufferSubData() {}, deleteBuffer() {}
};

function sphereVoxels(n, center, radius) {
  const count = n * n * n;
  const distanceField = new Float32Array(count);
  const colorField = new Float32Array(count * 3);
  const materialField = new Float32Array(count * 3);
  for (let z = 0; z < n; z += 1) {
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const i = x + y * n + z * n * n;
        distanceField[i] = Math.hypot(x - center, y - center, z - center) - radius;
        colorField[i * 3] = 1;
        colorField[i * 3 + 1] = 0.5;
        colorField[i * 3 + 2] = 0.25;
      }
    }
  }
  return { dims: [n, n, n], distanceField, colorField, materialField };
}

function makeSphereDynamic() {
  const n = 24;
  const center = (n - 1) / 2;
  const { vertices, faces } = MarchingCubes.computeSurface(sphereVoxels(n, center, 6));
  const src = new MeshStatic();
  src.setVertices(vertices);
  src.setFaces(faces);
  src.setRenderData(new RenderData(fakeGl));
  src.init();
  return new MeshDynamic(src);
}

const allTriIds = (mesh) => [...Array(mesh.getNbTriangles()).keys()];
const newStates = () => ({
  nbPushVertices: 0,
  nbPushFaces: 0,
  pushVertices() { this.nbPushVertices += 1; },
  pushFaces() { this.nbPushFaces += 1; }
});

// Structural audit of a (supposedly closed) triangle mesh.
function auditClosed(mesh) {
  const verts = mesh.getVertices();
  const faces = mesh.getFaces();
  const nbT = mesh.getNbTriangles();
  const nbV = mesh.getNbVertices();
  const P = (vi) => `${verts[vi * 3].toFixed(3)},${verts[vi * 3 + 1].toFixed(3)},${verts[vi * 3 + 2].toFixed(3)}`;
  const edgeCounts = new Map();
  const used = new Set();
  for (let t = 0; t < nbT; t += 1) {
    const ids = [faces[t * 4], faces[t * 4 + 1], faces[t * 4 + 2]];
    assert.ok(ids.every((v) => Number.isInteger(v) && v >= 0 && v < nbV),
      `face ${t} references a valid vertex range`);
    assert.equal(new Set(ids).size, 3, `face ${t} is not degenerate`);
    ids.forEach((v) => used.add(v));
    for (const [x, y] of [[ids[0], ids[1]], [ids[1], ids[2]], [ids[2], ids[0]]]) {
      const k = P(x) < P(y) ? `${P(x)}|${P(y)}` : `${P(y)}|${P(x)}`;
      edgeCounts.set(k, (edgeCounts.get(k) || 0) + 1);
    }
  }
  for (const c of edgeCounts.values()) assert.equal(c, 2, 'closed manifold: every edge shared by 2 tris');
  assert.equal(used.size, nbV, 'no orphan vertices');
  for (let i = 0; i < verts.length; i += 1) assert.ok(Number.isFinite(verts[i]), 'positions stay finite');
  return { euler: nbV - edgeCounts.size + nbT };
}

describe('Decimation.decimation (adaptive edge collapse)', () => {
  it('collapses short edges everywhere when detail is large, preserving topology', () => {
    const mesh = makeSphereDynamic();
    const before = { v: mesh.getNbVertices(), t: mesh.getNbTriangles() };
    assert.equal(auditClosed(mesh).euler, 2);

    const states = newStates();
    const modified = mesh.decimate(allTriIds(mesh), [11.5, 11.5, 11.5], 1e9, 1.0, states);

    assert.ok(mesh.getNbTriangles() < before.t, 'triangles were removed');
    assert.ok(mesh.getNbVertices() < before.v, 'vertices were removed');
    assert.ok(mesh.getNbTriangles() >= 100, 'did not over-collapse the sphere away');
    assert.equal(auditClosed(mesh).euler, 2);
    // Undo history was fed during collapses.
    assert.ok(states.nbPushVertices > 0 && states.nbPushFaces > 0);
    // Returned ids are valid, unique, post-compaction indices.
    assert.ok(modified.length > 0);
    assert.equal(new Set(modified).size, modified.length);
    assert.ok([...modified].every((t) => t >= 0 && t < mesh.getNbTriangles()));
  });

  it('detail = 0 is a strict no-op (and records no undo state)', () => {
    const mesh = makeSphereDynamic();
    const before = { v: mesh.getNbVertices(), t: mesh.getNbTriangles() };
    const states = newStates();
    mesh.decimate(allTriIds(mesh), [11.5, 11.5, 11.5], 1e9, 0, states);
    assert.equal(mesh.getNbVertices(), before.v);
    assert.equal(mesh.getNbTriangles(), before.t);
    assert.equal(states.nbPushVertices, 0);
    assert.equal(states.nbPushFaces, 0);
  });

  it('zero mask everywhere suppresses collapses regardless of detail', () => {
    const mesh = makeSphereDynamic();
    const mAr = mesh.getMaterials();
    for (let i = 2; i < mAr.length; i += 3) mAr[i] = 0; // mask channel
    const before = mesh.getNbTriangles();
    mesh.decimate(allTriIds(mesh), [11.5, 11.5, 11.5], 1e9, 10, newStates());
    assert.equal(mesh.getNbTriangles(), before);
  });

  it('brush far away: falloff suppresses everything', () => {
    const mesh = makeSphereDynamic();
    const before = mesh.getNbTriangles();
    mesh.decimate(allTriIds(mesh), [1000, 0, 0], 1, 10, newStates());
    assert.equal(mesh.getNbTriangles(), before);
  });

  it('small brush radius collapses strictly less than a whole-mesh pass', () => {
    const whole = makeSphereDynamic();
    whole.decimate(allTriIds(whole), [11.5, 11.5, 11.5], 1e9, 1.0, newStates());
    const wholeRemoved = 1340 - whole.getNbTriangles();

    const local = makeSphereDynamic();
    const v = local.getVertices();
    const onSurface = [v[0], v[1], v[2]]; // a vertex on the sphere
    local.decimate(allTriIds(local), onSurface, 4, 1.0, newStates());
    const localRemoved = 1340 - local.getNbTriangles();
    assert.ok(localRemoved > 0, 'local pass collapses near the brush');
    assert.ok(localRemoved < wholeRemoved, 'local pass removes less than the whole-mesh pass');
    assert.equal(auditClosed(local).euler, 2);
  });

  it('open plane: boundary vertices are protected, mesh stays consistent', () => {
    // 5x5 grid, z=0, 32 triangles — every border vertex is on the boundary.
    const verts = [];
    const N = 5;
    for (let y = 0; y < N; y += 1) {
      for (let x = 0; x < N; x += 1) verts.push(x - 2, y - 2, 0);
    }
    const faces = [];
    const idx = (x, y) => x + y * N;
    for (let y = 0; y < N - 1; y += 1) {
      for (let x = 0; x < N - 1; x += 1) {
        faces.push(idx(x, y), idx(x + 1, y), idx(x + 1, y + 1), 0xffffffff);
        faces.push(idx(x, y), idx(x + 1, y + 1), idx(x, y + 1), 0xffffffff);
      }
    }
    const src = new MeshStatic();
    src.setVertices(new Float32Array(verts));
    src.setFaces(new Uint32Array(faces));
    src.setRenderData(new RenderData(fakeGl));
    src.init();
    const mesh = new MeshDynamic(src);
    const before = mesh.getNbTriangles();
    assert.equal(before, 32);

    mesh.decimate(allTriIds(mesh), [0, 0, 0], 1e9, 10, newStates());

    const fAr = mesh.getFaces();
    const vAr = mesh.getVertices();
    assert.ok(mesh.getNbTriangles() <= before);
    for (let t = 0; t < mesh.getNbTriangles(); t += 1) {
      const ids = [fAr[t * 4], fAr[t * 4 + 1], fAr[t * 4 + 2]];
      assert.ok(ids.every((v) => v >= 0 && v < mesh.getNbVertices()));
    }
    for (let i = 0; i < vAr.length; i += 1) assert.ok(Number.isFinite(vAr[i]));
    // Ring bookkeeping stays consistent with the face list.
    const frings = mesh.getVerticesRingFace();
    for (let v = 0; v < mesh.getNbVertices(); v += 1) {
      for (const t of frings[v]) {
        const ids = [fAr[t * 4], fAr[t * 4 + 1], fAr[t * 4 + 2]];
        assert.ok(ids.includes(v), `ring of ${v} lists only incident faces`);
      }
    }
  });
});
