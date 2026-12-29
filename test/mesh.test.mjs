// Characterization tests for src/mesh/Mesh.js core topology/geometry
// operations (rings, neighborhood expansion, vertex-cache optimization).
// Written against the public Mesh API before the MeshNeighborhood /
// VertexCacheOptimize extraction, so the refactor must keep them green.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ImportOBJ from '../src/files/ImportOBJ.js';
import RenderData from '../src/mesh/RenderData.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import Enums from '../src/misc/Enums.js';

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

describe('Mesh octree', () => {
  const allFaceIds = (n) => [...Array(n).keys()];

  // A sphere large enough to cover the whole mesh must collect every
  // face exactly once — the core octree invariant (build, incremental
  // remove/add and full rebuild all must preserve it).
  const conservativeCollect = (mesh) =>
    sorted(mesh.intersectSphere([0, 0, 0], 1e9));

  const findVertexAt = (mesh, x, y, z) => {
    const verts = mesh.getVertices();
    for (let i = 0; i < mesh.getNbVertices(); i += 1) {
      if (verts[i * 3] === x && verts[i * 3 + 1] === y && verts[i * 3 + 2] === z) return i;
    }
    return -1;
  };

  it('computeAabb returns exact vertex bounds', () => {
    assert.deepEqual(loadMesh(cubeOBJ).computeAabb(), [-1, -1, -1, 1, 1, 1]);
    assert.deepEqual(loadMesh(tetraOBJ).computeAabb(), [0, 0, 0, 1, 1, 1]);
  });

  it('root loose bound equals the mesh aabb after init', () => {
    const mesh = loadMesh(cubeOBJ);
    assert.deepEqual([...mesh.getLocalBound()], mesh.computeAabb());
  });

  it('intersectSphere with a huge sphere collects every face exactly once', () => {
    const mesh = loadMesh(cubeOBJ);
    assert.deepEqual(conservativeCollect(mesh), allFaceIds(mesh.getNbFaces()));
    assert.equal(mesh.intersectSphere([100, 0, 0], 1).length, 0);
  });

  it('intersectRay hits faces through the cube and misses beside it', () => {
    const mesh = loadMesh(cubeOBJ);
    const hits = mesh.intersectRay([0, 0, 5], [0, 0, -1]);
    assert.ok(hits.length > 0, 'ray through the cube should hit');
    assert.ok([...hits].every((f) => f >= 0 && f < mesh.getNbFaces()));
    assert.equal(new Set(hits).size, hits.length, 'face ids are unique');
    assert.equal(mesh.intersectRay([10, 10, 5], [0, 0, -1]).length, 0);
  });

  it('incremental updateOctree keeps the collect-all invariant after small deformation', () => {
    const mesh = loadMesh(cubeOBJ);
    const v = findVertexAt(mesh, -1, -1, -1);
    assert.ok(v >= 0);
    const verts = mesh.getVertices();
    verts[v * 3] = -0.8;
    verts[v * 3 + 1] = -0.9;
    verts[v * 3 + 2] = -0.7;
    const faces = [...mesh.getFacesFromVertices([v])];
    mesh.updateFacesAabbAndNormal(faces);
    mesh.updateOctree(faces); // incremental remove/add path
    assert.deepEqual(conservativeCollect(mesh), allFaceIds(mesh.getNbFaces()));
  });

  it('a face moved outside the root triggers a full octree rebuild', () => {
    const mesh = loadMesh(cubeOBJ);
    const v = findVertexAt(mesh, 1, 1, 1);
    assert.ok(v >= 0);
    const verts = mesh.getVertices();
    verts[v * 3] = 12; // far outside the root aabb split
    const faces = [...mesh.getFacesFromVertices([v])];
    mesh.updateGeometry(faces); // updateOctreeAdd detects outside-root face
    assert.deepEqual(mesh.computeAabb(), [-1, -1, -1, 12, 1, 1]);
    assert.deepEqual(sorted(mesh.intersectSphere([5, 0, 0], 1e9)),
      allFaceIds(mesh.getNbFaces()));
    // a ray through the moved corner still collects faces there
    assert.ok(mesh.intersectRay([12, 1, 5], [0, 0, -1]).length > 0);
  });

  it('balanceOctree drains leavesToUpdate and preserves the invariant', () => {
    const mesh = loadMesh(cubeOBJ);
    mesh.intersectSphere([0, 0, 0], 100, true); // collectLeaves populates the list
    mesh.balanceOctree();
    assert.equal(mesh.getLeavesToUpdate().length, 0);
    assert.deepEqual(conservativeCollect(mesh), allFaceIds(mesh.getNbFaces()));
  });

  it('full computeOctree rebuild after mutation restores consistency', () => {
    const mesh = loadMesh(cubeOBJ);
    const v = findVertexAt(mesh, -1, 1, -1);
    assert.ok(v >= 0);
    mesh.getVertices()[v * 3 + 1] += 0.5;
    mesh.updateGeometry(); // no args: full recompute incl. computeOctree
    assert.deepEqual(conservativeCollect(mesh), allFaceIds(mesh.getNbFaces()));
  });
});

describe('Mesh draw arrays', () => {
  // RenderData only needs a couple of GL constants + createBuffer to be
  // constructed; the CPU-side draw-array logic under test never calls GL.
  const fakeGl = {
    ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5,
    createBuffer: () => ({})
  };
  const loadDrawMesh = (obj) => {
    const mesh = loadMesh(obj);
    mesh.setRenderData(new RenderData(fakeGl));
    mesh.setUseDrawArrays(true);
    return mesh;
  };

  const pt = (arr, off) => [arr[off], arr[off + 1], arr[off + 2]].map((x) => x.toFixed(4)).join(',');
  // Non-indexed triangle soup currently in the draw-arrays buffer,
  // as ordered position triples.
  const daTriangles = (da) => {
    const out = [];
    for (let i = 0; i < da.length; i += 9) out.push(pt(da, i) + '|' + pt(da, i + 3) + '|' + pt(da, i + 6));
    return out.sort();
  };
  // Expected triangles from the indexed faces: quads split (a,b,c)+(a,c,d).
  const faceTriangles = (mesh) => {
    const verts = mesh.getVertices();
    const faces = mesh.getFaces();
    const P = (vi) => pt(verts, vi * 3);
    const out = [];
    for (let f = 0; f < mesh.getNbFaces(); f += 1) {
      const a = faces[f * 4]; const b = faces[f * 4 + 1]; const c = faces[f * 4 + 2]; const d = faces[f * 4 + 3];
      out.push([P(a), P(b), P(c)].join('|'));
      if (d !== 0xffffffff) out.push([P(a), P(c), P(d)].join('|'));
    }
    return out.sort();
  };

  it('tetra: draw arrays hold one soup triangle per face, all attributes sized alike', () => {
    const mesh = loadDrawMesh(tetraOBJ);
    mesh.updateDrawArrays();
    assert.equal(mesh.getNbTriangles(), 4);
    assert.deepEqual(daTriangles(mesh.getVerticesDrawArrays()), faceTriangles(mesh));
    assert.equal(mesh.getNormalsDrawArrays().length, mesh.getNbTriangles() * 9);
    assert.equal(mesh.getColorsDrawArrays().length, mesh.getNbTriangles() * 9);
    assert.equal(mesh.getMaterialsDrawArrays().length, mesh.getNbTriangles() * 9);
  });

  it('cube quads: draw arrays triangulate each quad as (a,b,c)+(a,c,d)', () => {
    const mesh = loadDrawMesh(cubeOBJ);
    mesh.updateDrawArrays();
    assert.equal(mesh.getNbTriangles(), 12);
    assert.deepEqual(daTriangles(mesh.getVerticesDrawArrays()), faceTriangles(mesh));
  });

  it('draw-array normals are gathered from the same source vertices', () => {
    const mesh = loadDrawMesh(cubeOBJ);
    mesh.updateDrawArrays();
    const verts = mesh.getVertices();
    const normals = mesh.getNormals();
    const byPosition = new Map();
    for (let i = 0; i < mesh.getNbVertices(); i += 1) {
      byPosition.set(pt(verts, i * 3), pt(normals, i * 3));
    }
    const daV = mesh.getVerticesDrawArrays();
    const daN = mesh.getNormalsDrawArrays();
    for (let i = 0; i < daV.length; i += 3) {
      assert.equal(pt(daN, i), byPosition.get(pt(daV, i)), `normal at draw vertex ${i / 3}`);
    }
  });

  it('incremental updateDrawArrays(faces) matches a full rebuild', () => {
    const mesh = loadDrawMesh(cubeOBJ);
    mesh.updateDrawArrays();
    const before = [...mesh.getVerticesDrawArrays()];
    let v = -1;
    const verts = mesh.getVertices();
    for (let i = 0; i < mesh.getNbVertices(); i += 1) {
      if (verts[i * 3] === 1 && verts[i * 3 + 1] === 1 && verts[i * 3 + 2] === 1) v = i;
    }
    assert.ok(v >= 0);
    verts[v * 3] = 1.7; // deform the corner
    const faces = [...mesh.getFacesFromVertices([v])];
    mesh.updateDrawArrays(faces);
    const incremental = [...mesh.getVerticesDrawArrays()];
    assert.notDeepEqual(incremental, before, 'deformation must reach the draw arrays');
    mesh.updateDrawArrays(); // full rebuild
    assert.deepEqual([...mesh.getVerticesDrawArrays()], incremental);
  });

  it('is a no-op while draw arrays are disabled', () => {
    const mesh = loadMesh(cubeOBJ);
    mesh.setRenderData(new RenderData(fakeGl));
    mesh.setUseDrawArrays(false);
    mesh.updateDrawArrays();
    assert.equal(mesh.getMeshData()._DAverticesXYZ, null);
  });

  it('UVs: texcoord draw arrays gather per-vertex UVs through facesTexCoord', () => {
    const tetraUV = [
      'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
      'vt 0 0', 'vt 1 0', 'vt 0 1', 'vt 1 1',
      'f 1/1 2/2 3/3', 'f 1/1 2/2 4/4', 'f 1/1 3/3 4/4', 'f 2/2 3/3 4/4'
    ].join('\n');
    const mesh = loadDrawMesh(tetraUV);
    assert.ok(mesh.hasUV());
    // Direct field set: setShaderType(UV) would also rebuild duplicated
    // geometry, which is outside the cluster under test.
    mesh.getRenderData()._shaderType = Enums.Shader.UV;
    mesh.updateDrawArrays();
    const daT = mesh.getTexCoordsDrawArrays();
    assert.equal(daT.length, mesh.getNbTriangles() * 6);
    const tAr = mesh.getTexCoords();
    const fArUV = mesh.getFacesTexCoord();
    const P = (ui) => `${tAr[ui * 2].toFixed(4)},${tAr[ui * 2 + 1].toFixed(4)}`;
    const expected = [];
    for (let f = 0; f < mesh.getNbFaces(); f += 1) {
      const a = fArUV[f * 4]; const b = fArUV[f * 4 + 1]; const c = fArUV[f * 4 + 2]; const d = fArUV[f * 4 + 3];
      expected.push(P(a), P(b), P(c));
      if (d !== 0xffffffff) expected.push(P(a), P(c), P(d));
    }
    const actual = [];
    for (let i = 0; i < daT.length; i += 2) actual.push(`${daT[i].toFixed(4)},${daT[i + 1].toFixed(4)}`);
    assert.deepEqual(actual, expected);
  });

  it('setAlreadyDrawArrays aliases the main arrays (documented hack)', () => {
    const mesh = loadMesh(tetraOBJ);
    mesh.setAlreadyDrawArrays();
    assert.strictEqual(mesh.getVerticesDrawArrays(), mesh.getVertices());
    assert.strictEqual(mesh.getNormalsDrawArrays(), mesh.getNormals());
  });
});

describe('Mesh edges and wireframe', () => {
  const fakeGl = {
    ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5,
    createBuffer: () => ({})
  };
  const loadWireMesh = (obj, useDrawArrays) => {
    const mesh = loadMesh(obj);
    mesh.setRenderData(new RenderData(fakeGl));
    mesh.setUseDrawArrays(useDrawArrays);
    return mesh;
  };

  const pt = (arr, off) => [arr[off], arr[off + 1], arr[off + 2]].map((x) => x.toFixed(4)).join(',');
  const pairKey = (pa, pb) => (pa < pb ? `${pa}|${pb}` : `${pb}|${pa}`);
  // Unordered position pairs of every face boundary edge (quads: 4 edges).
  const edgeSetFromFaces = (mesh) => {
    const verts = mesh.getVertices();
    const faces = mesh.getFaces();
    const P = (vi) => pt(verts, vi * 3);
    const out = new Set();
    for (let f = 0; f < mesh.getNbFaces(); f += 1) {
      const a = faces[f * 4]; const b = faces[f * 4 + 1]; const c = faces[f * 4 + 2]; const d = faces[f * 4 + 3];
      out.add(pairKey(P(a), P(b)));
      out.add(pairKey(P(b), P(c)));
      out.add(pairKey(P(c), d === 0xffffffff ? P(a) : P(d)));
      if (d !== 0xffffffff) out.add(pairKey(P(d), P(a)));
    }
    return [...out].sort();
  };
  // Position-pair keys for an index-pair buffer over a position array.
  const wireframePairs = (indices, positions) => {
    const out = [];
    for (let i = 0; i < indices.length; i += 2) {
      out.push(pairKey(pt(positions, indices[i] * 3), pt(positions, indices[i + 1] * 3)));
    }
    return out.sort();
  };

  it('closed meshes: every edge is shared by exactly 2 faces', () => {
    const tetra = loadMesh(tetraOBJ);
    assert.equal(tetra.getNbEdges(), 6);
    assert.deepEqual([...tetra.getEdges()], [2, 2, 2, 2, 2, 2]);

    const cube = loadMesh(cubeOBJ);
    assert.equal(cube.getNbEdges(), 12);
    assert.ok([...cube.getEdges()].every((n) => n === 2));
  });

  it('open mesh: boundary edges have count 1, interior edges count 2', () => {
    const openTetra = [
      'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
      'f 1 2 3', 'f 1 2 4', 'f 1 3 4' // face (2,3,4) missing
    ].join('\n');
    const mesh = loadMesh(openTetra);
    assert.equal(mesh.getNbEdges(), 6);
    assert.deepEqual([...mesh.getEdges()].sort((a, b) => a - b), [1, 1, 1, 2, 2, 2]);
  });

  it('faceEdges slots agree with the edge incidence counts', () => {
    const mesh = loadMesh(cubeOBJ);
    const feAr = mesh.getFaceEdges();
    const counts = new Array(mesh.getNbEdges()).fill(0);
    for (let f = 0; f < mesh.getNbFaces(); f += 1) {
      for (let s = 0; s < 3; s += 1) counts[feAr[f * 4 + s]] += 1;
      const slot3 = feAr[f * 4 + 3];
      if (mesh.getFaces()[f * 4 + 3] === 0xffffffff) {
        assert.equal(slot3, 0xffffffff, 'triangle faces mark the 4th edge slot unused');
      } else {
        counts[slot3] += 1;
      }
    }
    assert.deepEqual(counts, [...mesh.getEdges()]);
  });

  it('getWireframe (indexed mode) lists each mesh edge exactly once', () => {
    const mesh = loadWireMesh(cubeOBJ, false);
    const wf = mesh.getWireframe();
    assert.equal(wf.length, mesh.getNbEdges() * 2);
    assert.deepEqual(wireframePairs(wf, mesh.getVertices()), edgeSetFromFaces(mesh));
    assert.strictEqual(mesh.getWireframe(), wf, 'second call returns the cached array');
  });

  it('getWireframe (draw-arrays mode) indexes the soup and covers the same edges', () => {
    const mesh = loadWireMesh(cubeOBJ, true);
    mesh.updateDrawArrays();
    const wf = mesh.getWireframe();
    assert.equal(wf.length, mesh.getNbEdges() * 2);
    assert.deepEqual(wireframePairs(wf, mesh.getVerticesDrawArrays()), edgeSetFromFaces(mesh));
    assert.strictEqual(mesh.getWireframe(), wf, 'second call returns the cached array');
  });

  it('wireframe of an open mesh includes the boundary edges', () => {
    const openTetra = [
      'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
      'f 1 2 3', 'f 1 2 4', 'f 1 3 4'
    ].join('\n');
    const mesh = loadWireMesh(openTetra, false);
    assert.deepEqual(wireframePairs(mesh.getWireframe(), mesh.getVertices()), edgeSetFromFaces(mesh));
  });
});

describe('Mesh duplicate vertices (UV seams)', () => {
  const fakeGl = {
    ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5,
    createBuffer: () => ({})
  };
  // Square made of 2 triangles; the second triangle reuses vertices 1
  // and 3 with different UVs, so both gain one duplicated slot.
  const seamOBJ = [
    'v 0 0 0', 'v 1 0 0', 'v 1 1 0', 'v 0 1 0',
    'vt 0 0', 'vt 1 0', 'vt 1 1', 'vt 0 1', 'vt 0.5 0.5', 'vt 0.6 0.6',
    'f 1/1 2/2 3/3', 'f 1/4 3/5 4/6'
  ].join('\n');

  const loadSeamMesh = () => {
    const mesh = loadMesh(seamOBJ);
    mesh.setRenderData(new RenderData(fakeGl));
    return mesh;
  };
  const setShader = (mesh, shader) => {
    mesh.getRenderData()._shaderType = shader;
  };
  // Originals that own duplicate slots (post cache-optimization ids).
  const seamedVertices = (mesh) => {
    const sc = mesh.getVerticesDuplicateStartCount();
    const out = [];
    for (let v = 0; v < mesh.getNbVertices(); v += 1) {
      if (sc[v * 2 + 1] > 0) out.push(v);
    }
    return out;
  };
  const triple = (arr, i) => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]];
  const corruptSlot = (mesh, slot) => {
    for (const arr of [mesh.getVertices(), mesh.getNormals(), mesh.getColors(), mesh.getMaterials()]) {
      arr[slot * 3] = 99; arr[slot * 3 + 1] = 98; arr[slot * 3 + 2] = 97;
    }
  };

  it('the seam square duplicates exactly two originals, slots after the uniques', () => {
    const mesh = loadSeamMesh();
    const seamed = seamedVertices(mesh);
    assert.equal(seamed.length, 2);
    const sc = mesh.getVerticesDuplicateStartCount();
    for (const v of seamed) {
      assert.equal(sc[v * 2 + 1], 1);
      const slot = sc[v * 2];
      assert.ok(slot >= mesh.getNbVertices(), 'duplicate slots live after the unique vertices');
      assert.ok(slot * 3 + 2 < mesh.getVertices().length);
    }
  });

  it('updateDuplicateGeometry copies position/normal/color/material into every duplicate slot', () => {
    const mesh = loadSeamMesh();
    setShader(mesh, Enums.Shader.UV);
    const sc = mesh.getVerticesDuplicateStartCount();
    for (const v of seamedVertices(mesh)) corruptSlot(mesh, sc[v * 2]);
    mesh.updateDuplicateGeometry();
    for (const v of seamedVertices(mesh)) {
      const slot = sc[v * 2];
      assert.deepEqual(triple(mesh.getVertices(), slot), triple(mesh.getVertices(), v));
      assert.deepEqual(triple(mesh.getNormals(), slot), triple(mesh.getNormals(), v));
      assert.deepEqual(triple(mesh.getColors(), slot), triple(mesh.getColors(), v));
      assert.deepEqual(triple(mesh.getMaterials(), slot), triple(mesh.getMaterials(), v));
    }
  });

  it('incremental updateDuplicateGeometry([v]) syncs only that vertex', () => {
    const mesh = loadSeamMesh();
    setShader(mesh, Enums.Shader.UV);
    const sc = mesh.getVerticesDuplicateStartCount();
    const [a, b] = seamedVertices(mesh);
    corruptSlot(mesh, sc[a * 2]);
    corruptSlot(mesh, sc[b * 2]);
    mesh.getVertices()[a * 3] = 0.42; // move a's original
    mesh.updateDuplicateGeometry([a]);
    assert.deepEqual(triple(mesh.getVertices(), sc[a * 2]), triple(mesh.getVertices(), a));
    assert.deepEqual(triple(mesh.getVertices(), sc[b * 2]), [99, 98, 97], 'b untouched');
  });

  it('updateDuplicateColorsAndMaterials syncs color/material only, not position', () => {
    const mesh = loadSeamMesh();
    setShader(mesh, Enums.Shader.UV);
    const sc = mesh.getVerticesDuplicateStartCount();
    const [a] = seamedVertices(mesh);
    corruptSlot(mesh, sc[a * 2]);
    const colors = mesh.getColors();
    colors[a * 3] = 0.25; colors[a * 3 + 1] = 0.5; colors[a * 3 + 2] = 0.75;
    mesh.getVertices()[a * 3] = 0.11; // also move: must NOT propagate here
    mesh.updateDuplicateColorsAndMaterials([a]);
    assert.deepEqual(triple(mesh.getColors(), sc[a * 2]), [0.25, 0.5, 0.75]);
    assert.deepEqual(triple(mesh.getVertices(), sc[a * 2]), [99, 98, 97], 'position untouched');
  });

  it('guards: no-op without the UV shader, and no-op on meshes without UVs', () => {
    const mesh = loadSeamMesh();
    setShader(mesh, Enums.Shader.MATCAP);
    const sc = mesh.getVerticesDuplicateStartCount();
    const [a] = seamedVertices(mesh);
    corruptSlot(mesh, sc[a * 2]);
    mesh.updateDuplicateGeometry();
    assert.deepEqual(triple(mesh.getVertices(), sc[a * 2]), [99, 98, 97]);

    const noUv = loadMesh(cubeOBJ);
    noUv.setRenderData(new RenderData(fakeGl));
    setShader(noUv, Enums.Shader.UV);
    const before = [...noUv.getVertices()];
    noUv.updateDuplicateGeometry(); // hasUV() false: early return, no throw
    noUv.updateDuplicateColorsAndMaterials();
    assert.deepEqual([...noUv.getVertices()], before);
  });
});

describe('Mesh UV import (initTexCoordsDataFromOBJData)', () => {
  const TRI = 0xffffffff;
  // Uninitialized mesh with raw arrays set — the method under test only
  // needs faces + the OBJ-side UV arrays (same as ImportOBJ drives it).
  const rawMesh = (faces) => {
    const mesh = new MeshStatic();
    mesh.setVertices(new Float32Array(12)); // 4 verts, positions irrelevant here
    mesh.setFaces(new Uint32Array(faces));
    return mesh;
  };
  const UVS = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0.5, 0.5, 0.6, 0.6]); // 6 uv pairs

  const round4 = (arr) => [...arr].map((x) => +x.toFixed(4));

  it('seams: first-seen UV stays on the original, repeats get appended slots', () => {
    const mesh = rawMesh([0, 1, 2, TRI, 0, 2, 3, TRI]);
    mesh.initTexCoordsDataFromOBJData(UVS, new Uint32Array([0, 1, 2, TRI, 3, 4, 5, TRI]));
    // texcoords: originals (first-seen) then duplicates for v0 (uv3) and v2 (uv4)
    assert.deepEqual(round4(mesh.getTexCoords()),
      [0, 0, 1, 0, 1, 1, 0.6, 0.6, 0, 1, 0.5, 0.5]);
    // duplicate start/count per original vertex
    assert.deepEqual([...mesh.getVerticesDuplicateStartCount()],
      [4, 1, 0, 0, 5, 1, 0, 0]);
    // facesTexCoord remaps seam slots to the duplicates; faces untouched
    assert.deepEqual([...mesh.getFacesTexCoord()], [0, 1, 2, TRI, 4, 5, 3, TRI]);
    assert.deepEqual([...mesh.getFaces()], [0, 1, 2, TRI, 0, 2, 3, TRI]);
    assert.ok(mesh.hasUV());
  });

  it('consistent UVs: no duplicates, facesTexCoord mirrors faces', () => {
    const mesh = rawMesh([0, 1, 2, TRI, 0, 2, 3, TRI]);
    mesh.initTexCoordsDataFromOBJData(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
      new Uint32Array([0, 1, 2, TRI, 0, 2, 3, TRI]));
    assert.equal(mesh.getTexCoords().length, 8);
    assert.deepEqual([...mesh.getFacesTexCoord()], [0, 1, 2, TRI, 0, 2, 3, TRI]);
    assert.deepEqual([...mesh.getVerticesDuplicateStartCount()], [0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('the same extra UV reused on a vertex yields a single duplicate slot', () => {
    const mesh = rawMesh([0, 1, 2, TRI, 0, 2, 3, TRI, 0, 3, 1, TRI]);
    const uvf = new Uint32Array([0, 1, 2, TRI, 5, 2, 3, TRI, 5, 3, 1, TRI]); // v0: uv0, then uv5 twice
    mesh.initTexCoordsDataFromOBJData(UVS, uvf);
    const sc = mesh.getVerticesDuplicateStartCount();
    assert.equal(sc[1], 1, 'one duplicate for v0');
    assert.deepEqual(round4(mesh.getTexCoords()).slice(8), [0.6, 0.6]); // uv5 slot
    const ft = mesh.getFacesTexCoord();
    assert.equal(ft[4], ft[8], 'both seam faces reference the same duplicate');
  });

  it('out-of-range UV indices are repaired in-place to the vertex id (caller array mutated)', () => {
    const mesh = rawMesh([0, 1, 2, TRI, 0, 2, 3, TRI]);
    const uvf = new Uint32Array([0, 99, 2, TRI, 0, 2, 3, TRI]); // 99 >= nbUV (6)
    mesh.initTexCoordsDataFromOBJData(UVS, uvf);
    assert.equal(uvf[1], 1, 'integrity fix writes back into the caller array');
    // v1 falls back to uv index 1 == (1, 0); every vertex appears, so no
    // slot depends on the shared temp buffer's leftover contents.
    assert.deepEqual(round4(mesh.getTexCoords()), [0, 0, 1, 0, 1, 1, 0, 1]);
    assert.deepEqual([...mesh.getFacesTexCoord()], [0, 1, 2, TRI, 0, 2, 3, TRI]);
  });

  it('length mismatch between faces and facesUV is a silent no-op', () => {
    const mesh = rawMesh([0, 1, 2, TRI, 0, 2, 3, TRI]);
    mesh.initTexCoordsDataFromOBJData(UVS, new Uint32Array([0, 1, 2, TRI])); // too short
    assert.equal(mesh.hasUV(), false);
    assert.equal(mesh.getVerticesDuplicateStartCount(), null);
  });
});
