// Characterization tests for src/mesh/Mesh.js core topology/geometry
// operations (rings, neighborhood expansion, vertex-cache optimization).
// Written against the public Mesh API before the MeshNeighborhood /
// VertexCacheOptimize extraction, so the refactor must keep them green.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ImportOBJ from '../src/files/ImportOBJ.js';

const tetraOBJ = [
  'v 0 0 0',
  'v 1 0 0',
  'v 0 1 0',
  'v 0 0 1',
  'f 1 2 3',
  'f 1 2 4',
  'f 1 3 4',
  'f 2 3 4'
].join('\n');

const cubeOBJ = [
  'v -1 -1 -1',
  'v 1 -1 -1',
  'v 1 1 -1',
  'v -1 1 -1',
  'v -1 -1 1',
  'v 1 -1 1',
  'v 1 1 1',
  'v -1 1 1',
  'f 1 4 3 2',
  'f 5 6 7 8',
  'f 1 2 6 5',
  'f 2 3 7 6',
  'f 3 4 8 7',
  'f 4 1 5 8'
].join('\n');

const loadMesh = (obj) => {
  const [mesh] = ImportOBJ.importOBJ(obj, null);
  mesh.init(); // rings, normals, edges, octree (no GL needed)
  return mesh;
};

const sorted = (arr) => [...arr].sort((a, b) => a - b);

// Position-based geometry signature: invariant under vertex re-indexing
// and face reordering (what cache optimization is allowed to change).
const geometrySignature = (mesh) => {
  const verts = mesh.getVertices();
  const faces = mesh.getFaces();
  const pos = (i) => [0, 1, 2].map((c) => verts[i * 3 + c].toFixed(4)).join(',');
  const keys = [];
  for (let f = 0; f < mesh.getNbFaces(); f += 1) {
    const ids = [faces[f * 4], faces[f * 4 + 1], faces[f * 4 + 2]];
    if (faces[f * 4 + 3] !== 0xffffffff) ids.push(faces[f * 4 + 3]);
    keys.push(ids.map(pos).sort().join('|'));
  }
  return keys.sort();
};

describe('Mesh neighborhood queries', () => {
  it('tetra: ring-1 expansion of a vertex reaches the whole mesh', () => {
    const mesh = loadMesh(tetraOBJ);
    assert.deepEqual(sorted(mesh.expandsVertices([0], 0)), [0]);
    assert.deepEqual(sorted(mesh.expandsVertices([0], 1)), [0, 1, 2, 3]);
  });

  it('cube: ring-1 of a corner is itself plus its 3 edge neighbors', () => {
    // NOTE: init() runs vertex-cache optimization, which remaps vertex
    // indices — assert on positions, not ids.
    const mesh = loadMesh(cubeOBJ);
    const verts = mesh.getVertices();
    const posOf = (i) => [verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]].join(',');
    let corner = -1;
    for (let i = 0; i < mesh.getNbVertices(); i += 1) {
      if (posOf(i) === '-1,-1,-1') corner = i;
    }
    assert.ok(corner >= 0);
    const ringPositions = [...mesh.expandsVertices([corner], 1)].map(posOf).sort();
    assert.deepEqual(ringPositions, ['-1,-1,-1', '-1,-1,1', '-1,1,-1', '1,-1,-1']);
  });

  it('getVerticesFromFaces returns exactly the face vertices', () => {
    const mesh = loadMesh(cubeOBJ);
    // face 0 is the -z quad (verts 0,3,2,1 in 0-based)
    assert.deepEqual(sorted(mesh.getVerticesFromFaces([0])), [0, 1, 2, 3]);
  });

  it('expandsFaces grows to vertex-adjacent faces', () => {
    const mesh = loadMesh(tetraOBJ);
    assert.deepEqual(sorted(mesh.expandsFaces([0], 0)), [0]);
    assert.deepEqual(sorted(mesh.expandsFaces([0], 1)), [0, 1, 2, 3]);
  });

  it('vertex normals are averages of incident face normals and react to deformation', () => {
    // Current semantics (characterized, not prescribed):
    // updateVerticesNormal averages incident face normals WITHOUT
    // renormalizing — shaders normalize vNormal at shading time.
    const mesh = loadMesh(tetraOBJ);
    const verts = mesh.getVertices();
    let v0 = -1;
    for (let i = 0; i < mesh.getNbVertices(); i += 1) {
      if (verts[i * 3] === 0 && verts[i * 3 + 1] === 0 && verts[i * 3 + 2] === 0) v0 = i;
    }
    assert.ok(v0 >= 0);

    const faceNormals = mesh.getFaceNormals();
    const startCount = mesh.getVerticesRingFaceStartCount();
    const ringFace = mesh.getVerticesRingFace();
    const start = startCount[v0 * 2];
    const count = startCount[v0 * 2 + 1];
    const expected = [0, 0, 0];
    for (let j = start; j < start + count; j += 1) {
      const f = ringFace[j] * 3;
      expected[0] += faceNormals[f] / count;
      expected[1] += faceNormals[f + 1] / count;
      expected[2] += faceNormals[f + 2] / count;
    }
    const normals = mesh.getNormals();
    for (let c = 0; c < 3; c += 1) {
      assert.ok(Math.abs(normals[v0 * 3 + c] - expected[c]) < 1e-6,
        `normal[${c}]=${normals[v0 * 3 + c]} want average ${expected[c]}`);
    }

    const before = normals.slice();
    mesh.getVertices()[v0 * 3] += 0.25;
    // Face normals are cached: recomputing vertex normals alone would
    // average stale data — updateGeometry refreshes faces, then verts.
    mesh.updateGeometry();
    const after = mesh.getNormals();
    const changed = [0, 1, 2].some((c) => Math.abs(after[v0 * 3 + c] - before[v0 * 3 + c]) > 1e-6);
    assert.ok(changed, 'normal of deformed vertex should change');
  });
});

describe('Mesh cache optimization', () => {
  it('optimize() preserves geometry (positions + face sets) and counts', () => {
    const mesh = loadMesh(cubeOBJ);
    const before = geometrySignature(mesh);
    const nbV = mesh.getNbVertices();
    const nbF = mesh.getNbFaces();

    mesh.optimize();

    assert.equal(mesh.getNbVertices(), nbV);
    assert.equal(mesh.getNbFaces(), nbF);
    assert.deepEqual(geometrySignature(mesh), before);
  });

  it('computeCacheScore returns sane ACMR/ACTVR values', () => {
    const mesh = loadMesh(cubeOBJ);
    const score = mesh.computeCacheScore();
    assert.ok(Number.isFinite(score.ACMR) && score.ACMR > 0, `ACMR ${score.ACMR}`);
    assert.ok(Number.isFinite(score.ACTVR) && score.ACTVR > 0, `ACTVR ${score.ACTVR}`);
  });
});
