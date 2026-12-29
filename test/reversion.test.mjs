// Characterization tests for src/editing/Reversion.js — the
// reverse subdivision used by Multimesh.computeReverse: given a
// mesh produced by one fullSubdivision level, it reconstructs the
// coarser mesh below it (bipartite even/odd tagging of the fine
// vertices, coarse faces/vertices from the tags, data copied from
// the fine mesh's even vertices).
//
// Pinned behavior: cube/tetra round-trip counts and coarse data
// (positions are the fine level's smoothed even vertices, colors
// carried through the even mapping, UV texcoords downsampled to
// the originals), the nbFaces%4 guard, and rejection of a purely
// triangulated cube.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ImportOBJ from '../src/files/ImportOBJ.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import MeshResolution from '../src/mesh/multiresolution/MeshResolution.js';
import Subdivision from '../src/editing/Subdivision.js';
import Reversion from '../src/editing/Reversion.js';

const TRI = 0xffffffff;

const cubeOBJ = [
  'v -1 -1 -1', 'v 1 -1 -1', 'v 1 1 -1', 'v -1 1 -1',
  'v -1 -1 1', 'v 1 -1 1', 'v 1 1 1', 'v -1 1 1',
  'f 1 4 3 2', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'
].join('\n');

const tetraUVObj = [
  'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
  'vt 0 0', 'vt 1 0', 'vt 0 1', 'vt 1 1',
  'f 1/1 2/2 3/3', 'f 1/1 2/2 4/4', 'f 1/1 3/3 4/4', 'f 2/2 3/3 4/4'
].join('\n');

const twoTriOBJ = [
  'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
  'f 1 2 3', 'f 1 2 4'
].join('\n');

const triCubeOBJ = [
  'v -1 -1 -1', 'v 1 -1 -1', 'v 1 1 -1', 'v -1 1 -1',
  'v -1 -1 1', 'v 1 -1 1', 'v 1 1 1', 'v -1 1 1',
  'f 1 4 3', 'f 1 3 2', 'f 5 6 7', 'f 5 7 8', 'f 1 2 6', 'f 1 6 5',
  'f 2 3 7', 'f 2 7 6', 'f 3 4 8', 'f 3 8 7', 'f 4 1 5', 'f 4 5 8'
].join('\n');

const load = (obj) => {
  const [mesh] = ImportOBJ.importOBJ(obj, null);
  mesh.init();
  return mesh;
};

const subdivide = (base) => {
  const next = new MeshStatic();
  Subdivision.fullSubdivision(base, next);
  next.initTopology();
  return next;
};

const r3 = (v) => [0, 1, 2].map((i) => Math.round(v[i] * 1000) / 1000).join(',');
const posSet = (mesh) => {
  const v = mesh.getVertices();
  const out = [];
  for (let i = 0; i < mesh.getNbVertices(); ++i) out.push(r3([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]));
  return out.sort();
};
const colorSet = (mesh) => {
  const c = mesh.getColors();
  const out = [];
  for (let i = 0; i < mesh.getNbVertices(); ++i) out.push(r3([c[i * 3], c[i * 3 + 1], c[i * 3 + 2]]));
  return out.sort();
};

const auditClosed = (mesh) => {
  const verts = mesh.getVertices();
  const faces = mesh.getFaces();
  const P = (vi) => r3([verts[vi * 3], verts[vi * 3 + 1], verts[vi * 3 + 2]]);
  const edgeCounts = new Map();
  const used = new Set();
  for (let f = 0; f < mesh.getNbFaces(); f += 1) {
    const ring = [faces[f * 4], faces[f * 4 + 1], faces[f * 4 + 2]];
    if (faces[f * 4 + 3] !== TRI) ring.push(faces[f * 4 + 3]);
    ring.forEach((v) => used.add(v));
    for (let k = 0; k < ring.length; k += 1) {
      const x = P(ring[k]);
      const y = P(ring[(k + 1) % ring.length]);
      const key = x < y ? `${x}|${y}` : `${y}|${x}`;
      edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
    }
  }
  for (const c of edgeCounts.values()) assert.equal(c, 2, 'every edge shared by exactly 2 faces');
  assert.equal(used.size, mesh.getNbVertices(), 'every vertex referenced');
};

describe('Reversion.computeReverse', () => {
  it('cube round-trip: 8 verts / 6 quads at the smoothed corners, closed manifold', () => {
    const base = load(cubeOBJ);
    const fine = subdivide(base);
    const coarse = new MeshResolution(fine);
    assert.equal(Reversion.computeReverse(fine, coarse), true);
    assert.equal(coarse.getNbVertices(), 8);
    assert.equal(coarse.getNbFaces(), 6);
    // positions are the fine level's even vertices (CC-smoothed corners)
    const expected = [];
    for (const x of [-0.556, 0.556]) for (const y of [-0.556, 0.556]) for (const z of [-0.556, 0.556]) {
      expected.push(`${x},${y},${z}`);
    }
    assert.deepEqual(posSet(coarse), expected.sort());
    // every coarse face is a planar quad (four corners share one axis value)
    const v = coarse.getVertices();
    const f = coarse.getFaces();
    for (let i = 0; i < coarse.getNbFaces(); ++i) {
      assert.notEqual(f[i * 4 + 3], TRI);
      const corners = [0, 1, 2, 3].map((k) => {
        const id = f[i * 4 + k] * 3;
        return [v[id], v[id + 1], v[id + 2]];
      });
      const planar = [0, 1, 2].some((axis) => corners.every((c) => Math.abs(c[axis] - corners[0][axis]) < 1e-3));
      assert.ok(planar, `face ${i} not axis-planar`);
    }
    coarse.initTopology();
    auditClosed(coarse);
  });

  it('carries vertex colors through the even mapping', () => {
    const base = load(cubeOBJ);
    const c = base.getColors();
    for (let i = 0; i < base.getNbVertices(); ++i) {
      c[i * 3] = i / 10; c[i * 3 + 1] = 0.5; c[i * 3 + 2] = 1 - i / 10;
    }
    const fine = subdivide(base);
    const coarse = new MeshResolution(fine);
    assert.equal(Reversion.computeReverse(fine, coarse), true);
    assert.deepEqual(colorSet(coarse), colorSet(base));
    assert.equal(coarse.getEvenMapping(), true);
  });

  it('vertex mapping points each coarse vertex at its fine even vertex', () => {
    const base = load(cubeOBJ);
    const fine = subdivide(base);
    const coarse = new MeshResolution(fine);
    assert.equal(Reversion.computeReverse(fine, coarse), true);
    const mapping = coarse.getVerticesMapping();
    const fv = fine.getVertices();
    const cv = coarse.getVertices();
    const seen = new Set();
    for (let i = 0; i < coarse.getNbVertices(); ++i) {
      const src = mapping[i];
      assert.ok(src >= 0 && src < fine.getNbVertices(), `mapping[${i}]=${src}`);
      assert.ok(!seen.has(src), 'mapping values are distinct');
      seen.add(src);
      for (let a = 0; a < 3; ++a) {
        assert.ok(Math.abs(fv[src * 3 + a] - cv[i * 3 + a]) < 1e-6, `vertex ${i} axis ${a}`);
      }
    }
  });

  it('UV tetrahedron round-trips with downsampled texcoords', () => {
    const base = load(tetraUVObj);
    const fine = subdivide(base);
    const coarse = new MeshResolution(fine);
    assert.equal(Reversion.computeReverse(fine, coarse), true);
    assert.equal(coarse.getNbVertices(), 4);
    assert.equal(coarse.getNbFaces(), 4);
    assert.equal(coarse.hasUV(), true);
    assert.deepEqual(posSet(coarse), [
      '0.188,0.188,0.188', '0.188,0.188,0.438', '0.188,0.438,0.188', '0.438,0.188,0.188'
    ]);
    assert.equal(coarse.getNbTexCoords(), 4);
    const uv = coarse.getTexCoords();
    const uvSet = [];
    for (let i = 0; i < coarse.getNbTexCoords(); ++i) uvSet.push(`${uv[i * 2]},${uv[i * 2 + 1]}`);
    assert.deepEqual(uvSet.sort(), ['0,0', '0,1', '1,0', '1,1']);
    const fuv = coarse.getFacesTexCoord();
    assert.equal(fuv.length, coarse.getFaces().length);
    for (const id of fuv) assert.ok(id === TRI || id < 4, `uv id ${id}`);
  });

  it('rejects meshes whose face count is not divisible by 4', () => {
    const base = load(twoTriOBJ);
    const coarse = new MeshResolution(base);
    assert.equal(Reversion.computeReverse(base, coarse), false);
    assert.equal(coarse.getNbVertices(), 0);
  });

  it('rejects a purely triangulated cube', () => {
    const base = load(triCubeOBJ);
    const coarse = new MeshResolution(base);
    assert.equal(Reversion.computeReverse(base, coarse), false);
    assert.equal(coarse.getNbVertices(), 0);
  });

  it('topology round-trips: re-subdividing the coarse cube gives 26v/24f again', () => {
    const base = load(cubeOBJ);
    const fine = subdivide(base);
    const coarse = new MeshResolution(fine);
    assert.equal(Reversion.computeReverse(fine, coarse), true);
    coarse.initTopology();
    const fine2 = subdivide(coarse);
    assert.equal(fine2.getNbVertices(), 26);
    assert.equal(fine2.getNbFaces(), 24);
  });
});
