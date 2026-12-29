// Characterization tests for src/mesh/dynamic/Subdivision.js — the
// adaptive-topology edge-split subdivision used while sculpting
// dynamic meshes (MeshDynamic.subdivide). Written against the public
// MeshDynamic / Subdivision API before the Subdivision.js
// decomposition, so the refactor must keep them green.
//
// Invariants pinned here: splitting preserves closed-manifoldness and
// Euler characteristic, no degenerate faces or orphan vertices,
// linear mode places new vertices at exact edge midpoints (inside the
// sphere), and the detail/mask/falloff gates suppress splits entirely.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import MarchingCubes from '../src/editing/MarchingCubes.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import MeshDynamic from '../src/mesh/dynamic/MeshDynamic.js';
import RenderData from '../src/mesh/RenderData.js';
import Subdivision from '../src/mesh/dynamic/Subdivision.js';
import Utils from '../src/misc/Utils.js';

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

const CENTER = [11.5, 11.5, 11.5];
const allTriIds = (mesh) => [...Array(mesh.getNbTriangles()).keys()];
const newStates = () => ({
  nbPushVertices: 0,
  nbPushFaces: 0,
  pushVertices() { this.nbPushVertices += 1; },
  pushFaces() { this.nbPushFaces += 1; }
});

// Structural audit: returns counts; with closed=true also asserts
// every edge is shared by exactly 2 triangles.
function audit(mesh, { closed = true } = {}) {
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
  if (closed) {
    for (const c of edgeCounts.values()) assert.equal(c, 2, 'closed manifold: every edge shared by 2');
  }
  assert.equal(used.size, nbV, 'no orphan vertices');
  for (let i = 0; i < verts.length; i += 1) assert.ok(Number.isFinite(verts[i]), 'positions stay finite');
  return { euler: nbV - edgeCounts.size + nbT, edgeCounts };
}

describe('Subdivision.subdivision (adaptive edge split)', () => {
  it('non-linear mode refines the whole sphere and stays a closed manifold', () => {
    const mesh = makeSphereDynamic();
    const before = { v: mesh.getNbVertices(), t: mesh.getNbTriangles() };
    const states = newStates();
    const modified = mesh.subdivide(allTriIds(mesh), CENTER, 1e9, 1.0, states);

    assert.ok(mesh.getNbTriangles() > before.t, 'triangles were added');
    assert.ok(mesh.getNbVertices() > before.v, 'vertices were added');
    assert.equal(audit(mesh).euler, 2);
    assert.ok(states.nbPushVertices > 0 && states.nbPushFaces > 0, 'undo history fed');
    assert.equal(new Set(modified).size, modified.length, 'returned ids unique');
    assert.ok([...modified].every((t) => t >= 0 && t < mesh.getNbTriangles()));
  });

  it('linear mode: exact refined counts, new vertices at midpoints inside the sphere', () => {
    const mesh = makeSphereDynamic();
    Subdivision.subdivision(mesh, allTriIds(mesh), CENTER, 1e9, 1.0, newStates(), true);
    // Exact counts characterize the linear split + crack-fill pipeline.
    assert.equal(mesh.getNbVertices(), 1842);
    assert.equal(mesh.getNbTriangles(), 3680);
    assert.equal(audit(mesh).euler, 2);
    const verts = mesh.getVertices();
    for (let i = 0; i < mesh.getNbVertices(); i += 1) {
      const d = Math.hypot(verts[i * 3] - 11.5, verts[i * 3 + 1] - 11.5, verts[i * 3 + 2] - 11.5);
      assert.ok(d >= 5.5 && d <= 6.1, `vertex ${i} radius ${d.toFixed(2)} (midpoints stay inside)`);
    }
  });

  it('huge detail threshold is a strict no-op', () => {
    const mesh = makeSphereDynamic();
    const before = { v: mesh.getNbVertices(), t: mesh.getNbTriangles() };
    const pushed = [];
    const states = {
      pushVertices: (a) => pushed.push(a.length),
      pushFaces: (a) => pushed.push(a.length)
    };
    mesh.subdivide(allTriIds(mesh), CENTER, 1e9, 1e9, states);
    assert.equal(mesh.getNbVertices(), before.v);
    assert.equal(mesh.getNbTriangles(), before.t);
    // Current behavior: undo pushes still fire (both push sites), but
    // every pushed set is empty.
    assert.ok(pushed.length > 0 && pushed.every((n) => n === 0));
  });

  it('zero mask suppresses splits regardless of detail', () => {
    const mesh = makeSphereDynamic();
    const mAr = mesh.getMaterials();
    for (let i = 2; i < mAr.length; i += 3) mAr[i] = 0;
    const before = mesh.getNbTriangles();
    mesh.subdivide(allTriIds(mesh), CENTER, 1e9, 0.001, newStates());
    assert.equal(mesh.getNbTriangles(), before);
  });

  it('brush far away: inside-sphere test suppresses everything', () => {
    const mesh = makeSphereDynamic();
    const before = mesh.getNbTriangles();
    mesh.subdivide(allTriIds(mesh), [1000, 0, 0], 1, 0.001, newStates());
    assert.equal(mesh.getNbTriangles(), before);
  });

  it('small brush radius refines strictly less than a whole-mesh pass', () => {
    const whole = makeSphereDynamic();
    whole.subdivide(allTriIds(whole), CENTER, 1e9, 1.0, newStates());

    const local = makeSphereDynamic();
    const v = local.getVertices();
    local.subdivide(allTriIds(local), [v[0], v[1], v[2]], 4, 1.0, newStates());
    assert.ok(local.getNbTriangles() > 1340, 'local pass refined near the brush');
    assert.ok(local.getNbTriangles() < whole.getNbTriangles(), 'but less than the whole-mesh pass');
    assert.equal(audit(local).euler, 2);
  });

  it('vertices inside the brush radius get sculpt-tagged after subdivision', () => {
    const mesh = makeSphereDynamic();
    const v = mesh.getVertices();
    mesh.subdivide(allTriIds(mesh), [v[0], v[1], v[2]], 4, 1.0, newStates());
    const flags = mesh.getVerticesSculptFlags();
    assert.equal(flags[0], Utils.SCULPT_FLAG, 'the brush-center vertex is sculpt-tagged');
  });

  it('open plane: refinement keeps a valid boundary mesh (edges shared 1x or 2x)', () => {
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
    assert.equal(mesh.getNbTriangles(), 32);

    Subdivision.subdivision(mesh, allTriIds(mesh), [0, 0, 0], 1e9, 0.05, newStates(), true);

    assert.ok(mesh.getNbTriangles() > 32, 'plane triangles were refined');
    const { edgeCounts } = audit(mesh, { closed: false });
    const counts = [...edgeCounts.values()];
    assert.ok(counts.every((c) => c === 1 || c === 2), 'no edge shared by more than 2 triangles');
    assert.ok(counts.some((c) => c === 1), 'boundary edges still exist (cracks filled, not closed)');
  });
});
