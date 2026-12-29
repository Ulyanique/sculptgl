// Characterization tests for src/editing/Subdivision.js — the
// multiresolution (Catmull-Clark style) subdivision used when a mesh
// gains a level in Multimesh. Written against the public
// Subdivision.fullSubdivision / partialSubdivision API before the
// Subdivision.js decomposition, so the refactor must keep them green.
//
// Pinned behavior: vertex counts (V + E + quads), even-vertex CC
// weights (cube corner -> 5/9), odd midpoint weights (quad edge ->
// 3/4, tri edge -> 0.375/0.125), LINEAR mode midpoints, partial ==
// full positions, and UV propagation (midpoints, face remapping).

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ImportOBJ from '../src/files/ImportOBJ.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import Subdivision from '../src/editing/Subdivision.js';

const TRI = 0xffffffff;

const cubeOBJ = [
  'v -1 -1 -1', 'v 1 -1 -1', 'v 1 1 -1', 'v -1 1 -1',
  'v -1 -1 1', 'v 1 -1 1', 'v 1 1 1', 'v -1 1 1',
  'f 1 4 3 2', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'
].join('\n');

const tetraOBJ = [
  'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
  'f 1 2 3', 'f 1 2 4', 'f 1 3 4', 'f 2 3 4'
].join('\n');

const tetraUVObj = [
  'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
  'vt 0 0', 'vt 1 0', 'vt 0 1', 'vt 1 1',
  'f 1/1 2/2 3/3', 'f 1/1 2/2 4/4', 'f 1/1 3/3 4/4', 'f 2/2 3/3 4/4'
].join('\n');

const load = (obj) => {
  const [mesh] = ImportOBJ.importOBJ(obj, null);
  mesh.init();
  return mesh;
};

const subdivide = (base) => {
  const next = new MeshStatic();
  Subdivision.fullSubdivision(base, next);
  next.initTopology(); // mirrors Multimesh.addLevel
  return next;
};

const findVert = (mesh, x, y, z) => {
  const v = mesh.getVertices();
  for (let i = 0; i < mesh.getNbVertices(); i += 1) {
    if (Math.abs(v[i * 3] - x) < 1e-4 && Math.abs(v[i * 3 + 1] - y) < 1e-4 && Math.abs(v[i * 3 + 2] - z) < 1e-4) return i;
  }
  return -1;
};
const vertPos = (mesh, i) => {
  const v = mesh.getVertices();
  return [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]];
};

// Closed-manifold audit over position pairs; returns Euler characteristic.
function auditClosed(mesh) {
  const verts = mesh.getVertices();
  const faces = mesh.getFaces();
  const P = (vi) => `${verts[vi * 3].toFixed(3)},${verts[vi * 3 + 1].toFixed(3)},${verts[vi * 3 + 2].toFixed(3)}`;
  const edgeCounts = new Map();
  const used = new Set();
  for (let f = 0; f < mesh.getNbFaces(); f += 1) {
    const a = faces[f * 4]; const b = faces[f * 4 + 1]; const c = faces[f * 4 + 2]; const d = faces[f * 4 + 3];
    const ring = d === TRI ? [a, b, c] : [a, b, c, d];
    ring.forEach((v) => used.add(v));
    for (let k = 0; k < ring.length; k += 1) {
      const x = ring[k]; const y = ring[(k + 1) % ring.length];
      const key = P(x) < P(y) ? `${P(x)}|${P(y)}` : `${P(y)}|${P(x)}`;
      edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
    }
  }
  for (const c of edgeCounts.values()) assert.equal(c, 2, 'every edge shared by exactly 2 faces');
  assert.equal(used.size, mesh.getNbVertices(), 'no orphan vertices');
  for (let i = 0; i < verts.length; i += 1) assert.ok(Number.isFinite(verts[i]));
  return mesh.getNbVertices() - edgeCounts.size + mesh.getNbFaces();
}

const withLinear = (fn) => {
  const prev = Subdivision.LINEAR;
  Subdivision.LINEAR = true;
  try {
    fn();
  } finally {
    Subdivision.LINEAR = prev;
  }
};

describe('Subdivision.fullSubdivision (multiresolution)', () => {
  it('cube (quads, Catmull-Clark): 26 verts, 24 quad faces, closed manifold', () => {
    const next = subdivide(load(cubeOBJ));
    assert.equal(next.getNbVertices(), 8 + 12 + 6);
    assert.equal(next.getNbFaces(), 24);
    const faces = next.getFaces();
    for (let f = 0; f < next.getNbFaces(); f += 1) {
      assert.notEqual(faces[f * 4 + 3], TRI, 'every subdivided cube face stays a quad');
    }
    assert.equal(auditClosed(next), 2);
  });

  it('cube corners take the CC weighted position (5/9), face centers are centroids', () => {
    const next = subdivide(load(cubeOBJ));
    assert.ok(findVert(next, 5 / 9, 5 / 9, 5 / 9) >= 0, 'corner (1,1,1) smoothed to (5/9,5/9,5/9)');
    assert.ok(findVert(next, 0, 0, 1) >= 0, 'face center of the +z face');
    assert.ok(findVert(next, 0, 0.75, 0.75) >= 0, 'odd midpoint of the top x-edge (0.375 weights + opposites)');
  });

  it('LINEAR mode: corners unchanged, odd vertices at exact midpoints', () => {
    withLinear(() => {
      const next = subdivide(load(cubeOBJ));
      assert.equal(next.getNbVertices(), 26);
      assert.ok(findVert(next, 1, 1, 1) >= 0, 'corner stays');
      assert.ok(findVert(next, 0, 1, 1) >= 0, 'edge midpoint');
      assert.ok(findVert(next, 0, 0, 1) >= 0, 'face center');
      assert.equal(auditClosed(next), 2);
    });
  });

  it('tetrahedron (tris): 10 verts, 16 tris, warren-weighted corners', () => {
    const next = subdivide(load(tetraOBJ));
    assert.equal(next.getNbVertices(), 4 + 6);
    assert.equal(next.getNbFaces(), 16);
    const faces = next.getFaces();
    for (let f = 0; f < next.getNbFaces(); f += 1) {
      assert.equal(faces[f * 4 + 3], TRI, 'tri faces stay triangles');
    }
    assert.equal(auditClosed(next), 2);
    // corner (0,0,0): warren weights alpha=0.4375, beta=0.1875 over 3 neighbors
    assert.ok(findVert(next, 0.1875, 0.1875, 0.1875) >= 0, 'even vertex smoothed');
    // odd midpoint of edge (0,0,0)-(1,0,0): 0.375*(ends) + 0.125*(opposites)
    assert.ok(findVert(next, 0.375, 0.125, 0.125) >= 0, 'odd vertex CC position');
  });

  it('even colors/materials are copied by index; odd colors average the endpoints (LINEAR)', () => {
    const base = load(cubeOBJ);
    const bv = base.getVertices();
    const colors = new Float32Array(bv.length);
    const materials = new Float32Array(bv.length);
    for (let i = 0; i < base.getNbVertices(); i += 1) {
      colors[i * 3] = (bv[i * 3] + 1) / 2;
      colors[i * 3 + 1] = (bv[i * 3 + 1] + 1) / 2;
      colors[i * 3 + 2] = (bv[i * 3 + 2] + 1) / 2;
      materials[i * 3] = 0.1 * i;
      materials[i * 3 + 1] = 0.2;
      materials[i * 3 + 2] = 0.3;
    }
    base.setColors(colors);
    base.setMaterials(materials);
    withLinear(() => {
      const next = subdivide(base);
      const nc = next.getColors();
      const nm = next.getMaterials();
      // NOTE: subdivide() runs initTopology (like Multimesh.addLevel),
      // whose cache optimization remaps vertex ids — compare by
      // position (LINEAR evens keep their original positions), not index.
      for (let i = 0; i < base.getNbVertices(); i += 1) {
        const id = findVert(next, bv[i * 3], bv[i * 3 + 1], bv[i * 3 + 2]);
        assert.ok(id >= 0, `even vertex ${i} found at its position`);
        assert.deepEqual([...nc.slice(id * 3, id * 3 + 3)], [...colors.slice(i * 3, i * 3 + 3)], `even color ${i}`);
        assert.deepEqual([...nm.slice(id * 3, id * 3 + 3)], [...materials.slice(i * 3, i * 3 + 3)], `even material ${i}`);
      }
      // odd vertex at (0,1,1): midpoint of (1,1,1)=color(1,1,1) and (-1,1,1)=color(0,1,1)
      const mid = findVert(next, 0, 1, 1);
      assert.ok(mid >= 0);
      assert.deepEqual([...nc.slice(mid * 3, mid * 3 + 3)].map((x) => +x.toFixed(4)), [0.5, 1, 1]);
    });
  });

  it('partialSubdivision reproduces fullSubdivision vertex data exactly', () => {
    const base = load(cubeOBJ);
    const nv = base.getNbVertices() + base.getNbEdges() + base.getNbQuads();
    const vo = new Float32Array(nv * 3);
    const co = new Float32Array(nv * 3);
    const mo = new Float32Array(nv * 3);
    Subdivision.partialSubdivision(base, vo, co, mo);
    // Raw fullSubdivision (no initTopology): Multimesh's initTopology
    // remaps vertex ids via cache optimization, which would hide the
    // array-for-array equivalence of the two entry points.
    const next = new MeshStatic();
    Subdivision.fullSubdivision(base, next);
    assert.deepEqual([...vo], [...next.getVertices()]);
    assert.deepEqual([...co], [...next.getColors()]);
    assert.deepEqual([...mo], [...next.getMaterials()]);
  });

  it('UV tetrahedron: texcoords propagated (originals + edge midpoints), faces remapped', () => {
    const base = load(tetraUVObj);
    assert.ok(base.hasUV());
    const next = subdivide(base);
    assert.ok(next.hasUV());
    assert.equal(next.getNbVertices(), 10);
    assert.equal(next.getNbTexCoords(), 10);
    const ftc = next.getFacesTexCoord();
    assert.equal(ftc.length, next.getFaces().length);
    for (const id of ftc) {
      assert.ok(id === TRI || (id >= 0 && id < 10), `facesTexCoord id ${id} in range`);
    }
    // Every texcoord is an original UV or a pairwise midpoint of originals.
    const orig = [[0, 0], [1, 0], [0, 1], [1, 1]];
    const allowed = new Set();
    const key = (u, v) => `${u.toFixed(4)},${v.toFixed(4)}`;
    for (const [u, v] of orig) allowed.add(key(u, v));
    for (let a = 0; a < orig.length; a += 1) {
      for (let b = a + 1; b < orig.length; b += 1) {
        allowed.add(key((orig[a][0] + orig[b][0]) / 2, (orig[a][1] + orig[b][1]) / 2));
      }
    }
    const tAr = next.getTexCoords();
    for (let i = 0; i < 10; i += 1) {
      assert.ok(allowed.has(key(tAr[i * 2], tAr[i * 2 + 1])), `texcoord ${i} is original or pairwise midpoint`);
    }
  });
});
