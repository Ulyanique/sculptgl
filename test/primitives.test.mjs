// Characterization tests for src/drawables/Primitives.js: the
// procedural mesh generators (plane/cube/cylinder/torus/grid/
// arrow/line) as observable through createMesh+init() — counts,
// vertex sets, faces, UV handling, singular-cap degeneracies,
// partial-arc torus caps, and GL-mode flags for line geometry.
// Written against the original module before decomposition, so
// the refactor must keep them green. init() cache-optimization
// reorders vertices/faces, so exact arrays below are the
// post-init observable state (deterministic).

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Primitives from '../src/drawables/Primitives.js';
import Utils from '../src/misc/Utils.js';

const TRI_INDEX = Utils.TRI_INDEX;
const r4 = (x) => +x.toFixed(4);
const round4 = (a) => Array.from(a).map(r4);

function proxyGl() {
  return new Proxy({}, {
    get: (t, p) => {
      if (typeof p === 'string' && p === p.toUpperCase()) return p;
      if (p === 'getSupportedExtensions') return () => [];
      if (p === 'getExtension') return () => null;
      return () => undefined;
    },
    set: () => true
  });
}
const gl = proxyGl();

function vertSet(mesh) {
  const v = mesh.getVertices();
  const out = [];
  const n = Math.floor(v.length / 3);
  for (let i = 0; i < n; i++)
    out.push([r4(v[i * 3]), r4(v[i * 3 + 1]), r4(v[i * 3 + 2])].join(','));
  return out.sort();
}
const hasVert = (mesh, x, y, z) => vertSet(mesh).includes([r4(x), r4(y), r4(z)].join(','));

describe('Primitives.createPlane', () => {
  it('defaults: unit quad in XZ at y=0, verts in generator order', () => {
    const m = Primitives.createPlane(null);
    assert.equal(m.getNbVertices(), 4);
    assert.equal(m.getNbFaces(), 1);
    assert.deepEqual(round4(m.getVertices()), [
      -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5
    ]);
    assert.deepEqual(Array.from(m.getFaces()), [0, 1, 2, 3]);
  });

  it('custom origin/width/height vectors form a parallelogram', () => {
    const m = Primitives.createPlane(null, 1, 2, 3, 1, 0, 0, 0, 1, 0);
    assert.deepEqual(round4(m.getVertices()), [1, 2, 3, 2, 2, 3, 2, 3, 3, 1, 3, 3]);
    assert.deepEqual(Array.from(m.getFaces()), [0, 1, 2, 3]);
  });
});

describe('Primitives.createCube', () => {
  it('8 corners, 6 quads; vertex array keeps a zero tail from UV expansion (42 floats)', () => {
    const m = Primitives.createCube(null, 2);
    assert.equal(m.getNbVertices(), 8);
    assert.equal(m.getNbFaces(), 6);
    assert.equal(m.getVertices().length, 42);
    assert.deepEqual(round4(m.getVertices().subarray(0, 24)), [
      1, 1, -1, 1, -1, -1, -1, -1, -1, -1, 1, -1,
      1, 1, 1, 1, -1, 1, -1, -1, 1, -1, 1, 1
    ]);
    assert.deepEqual(Array.from(m.getVertices().subarray(24)), new Array(18).fill(0));
    assert.deepEqual(Array.from(m.getFaces()), [
      0, 1, 2, 3, 1, 0, 4, 5, 1, 5, 6, 2,
      0, 3, 7, 4, 6, 7, 3, 2, 5, 4, 7, 6
    ]);
  });

  it('default side is 1 (corners at ±0.5)', () => {
    const m = Primitives.createCube(null);
    assert.ok(hasVert(m, 0.5, 0.5, 0.5));
    assert.ok(hasVert(m, -0.5, -0.5, -0.5));
  });

  it('UVs: 14 texcoords as generated, facesTexCoord remapped by init()', () => {
    const m = Primitives.createCube(null, 2);
    assert.equal(m.hasUV(), true);
    assert.deepEqual(round4(m.getTexCoords()), [
      0.5, 0.25, 0.5, 1, 0.5, 0.75, 0.5, 0.5, 0.25, 0.25, 0.25, 1,
      0.25, 0.75, 0.25, 0.5, 0.5, 0, 0.75, 0.75, 0.25, 0, 0, 0.75,
      0.75, 0.5, 0, 0.5
    ]);
    assert.deepEqual(Array.from(m.getFacesTexCoord()), [
      12, 9, 2, 3, 8, 0, 4, 10, 1, 5, 6, 2,
      0, 3, 7, 4, 6, 7, 3, 2, 11, 13, 7, 6
    ]);
  });
});

describe('Primitives.createCylinder', () => {
  it('small capped cylinder: 8 ring verts + 2 cap centers, 4 quads + 8 fan tris', () => {
    const m = Primitives.createCylinder(null, 0.5, 0.5, 2, 4, 1, true, true);
    assert.equal(m.getNbVertices(), 10);
    assert.equal(m.getNbFaces(), 12);
    assert.deepEqual(vertSet(m), [
      '-0.5,-1,0', '-0.5,1,0', '0,-1,-0.5', '0,-1,0', '0,-1,0.5',
      '0,1,-0.5', '0,1,0', '0,1,0.5', '0.5,-1,0', '0.5,1,0'
    ].sort());
    assert.deepEqual(Array.from(m.getFaces()).map((x) => (x === TRI_INDEX ? -1 : x)), [
      0, 1, 2, -1, 1, 3, 2, -1, 0, 4, 5, 1,
      1, 5, 6, 3, 7, 0, 2, -1, 7, 8, 4, 0,
      3, 7, 2, -1, 3, 6, 8, 7, 8, 6, 9, -1,
      6, 5, 9, -1, 5, 4, 9, -1, 4, 8, 9, -1
    ]);
  });

  it('singular top (radiusTop=0): apex replaces top ring, hSeg=1 leaves no side band', () => {
    const m = Primitives.createCylinder(null, 0.0, 0.5, 2, 4, 1, true, true);
    assert.equal(m.getNbVertices(), 6);
    assert.equal(m.getNbFaces(), 8);
    assert.ok(hasVert(m, 0, 1, 0)); // apex
    assert.deepEqual(Array.from(m.getFaces()).map((x) => (x === TRI_INDEX ? -1 : x)), [
      0, 1, 2, -1, 3, 0, 2, -1, 1, 0, 4, -1, 0, 3, 4, -1,
      1, 5, 2, -1, 5, 1, 4, -1, 5, 3, 2, -1, 3, 5, 4, -1
    ]);
  });

  it('singular bottom (radiusBottom=0): apex at -height/2', () => {
    const m = Primitives.createCylinder(null, 0.5, 0.0, 2, 4, 1, true, true);
    assert.equal(m.getNbVertices(), 6);
    assert.equal(m.getNbFaces(), 8);
    assert.ok(hasVert(m, 0, -1, 0)); // bottom apex
    assert.ok(hasVert(m, 0, 1, 0)); // top cap center
    assert.deepEqual(Array.from(m.getFaces()).map((x) => (x === TRI_INDEX ? -1 : x)), [
      0, 1, 2, -1, 3, 0, 2, -1, 1, 0, 4, -1, 0, 3, 4, -1,
      1, 5, 2, -1, 5, 1, 4, -1, 5, 3, 2, -1, 3, 5, 4, -1
    ]);
  });

  it('both caps singular: degenerate output quirk — mostly zero verts and 4 zero faces', () => {
    const m = Primitives.createCylinder(null, 0.0, 0.0, 2, 4, 2, true, true);
    assert.equal(m.getNbVertices(), 6);
    assert.equal(m.getVertices().length, 30);
    const expectedVerts = new Array(30).fill(0);
    expectedVerts[7] = -1; // bottom cap center y
    expectedVerts[13] = 1; // top cap center y — the only non-zero coords in the mesh
    assert.deepEqual(round4(m.getVertices()), expectedVerts);
    assert.deepEqual(Array.from(m.getFaces()).map((x) => (x === TRI_INDEX ? -1 : x)), [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 1, 2, -1, 3, 0, 2, -1, 1, 0, 4, -1, 0, 3, 4, -1,
      1, 5, 2, -1, 5, 1, 4, -1, 5, 3, 2, -1, 3, 5, 4, -1
    ]);
  });

  it('no caps: open tube of quads only', () => {
    const m = Primitives.createCylinder(null, 0.5, 0.5, 2, 4, 1, false, false);
    assert.equal(m.getNbVertices(), 8);
    assert.equal(m.getNbFaces(), 4);
    assert.deepEqual(Array.from(m.getFaces()), [
      0, 1, 2, 3, 3, 2, 4, 5, 6, 7, 1, 0, 5, 4, 7, 6
    ]);
  });

  it('top cap only: one center vert, one fan', () => {
    const m = Primitives.createCylinder(null, 0.5, 0.5, 2, 4, 1, true, false);
    assert.equal(m.getNbVertices(), 9);
    assert.equal(m.getNbFaces(), 8);
  });

  it('radius interpolates linearly along height (taper)', () => {
    const m = Primitives.createCylinder(null, 0.5, 1.0, 2, 4, 2, false, false);
    const v = m.getVertices();
    const byY = {};
    for (let i = 0; i < m.getNbVertices(); i++) {
      const y = r4(v[i * 3 + 1]);
      (byY[y] = byY[y] || []).push(Math.hypot(v[i * 3], v[i * 3 + 2]));
    }
    assert.deepEqual(Object.keys(byY).sort(), ['-1', '0', '1']);
    for (const [y, e] of [['1', 0.5], ['0', 0.75], ['-1', 1.0]])
      for (const r of byY[y]) assert.ok(Math.abs(r - e) < 1e-6, `y=${y} r=${r} expected ${e}`);
  });

  it('defaults: 64x64 segments + caps = 4162 verts / 4224 faces', () => {
    const m = Primitives.createCylinder(null);
    assert.equal(m.getNbVertices(), 4162);
    assert.equal(m.getNbFaces(), 4224);
  });
});

function torusExpected(rOut, rWidth, arc, nbRadial, nbTubular) {
  const isFull = Math.PI * 2 - arc < 1e-2;
  const endTubular = isFull ? nbTubular : nbTubular - 1;
  const pts = [];
  for (let i = 0; i < nbTubular; i++) {
    for (let j = 0; j < nbRadial; j++) {
      const u = (i / endTubular) * arc;
      const v = (j / nbRadial) * Math.PI * 2;
      pts.push([
        r4((rOut + rWidth * Math.cos(v)) * Math.cos(u)),
        r4(rWidth * Math.sin(v)),
        r4((rOut + rWidth * Math.cos(v)) * Math.sin(u))
      ].join(','));
    }
  }
  if (!isFull) {
    pts.push([r4(rOut), 0, 0].join(','));
    pts.push([r4(rOut * Math.cos(arc)), 0, r4(rOut * Math.sin(arc))].join(','));
  }
  return pts.sort();
}

describe('Primitives.createTorus', () => {
  it('full small torus: verts on the (R+r·cos v)(cos u, sin u) lattice', () => {
    const m = Primitives.createTorus(null, 0.5, 0.1, Math.PI * 2, 3, 4);
    assert.equal(m.getNbVertices(), 12);
    assert.equal(m.getNbFaces(), 12);
    assert.deepEqual(vertSet(m), torusExpected(0.5, 0.1, Math.PI * 2, 3, 4));
    assert.deepEqual(Array.from(m.getFaces()), [
      0, 1, 2, 3, 1, 4, 5, 2, 3, 2, 6, 7,
      2, 5, 8, 6, 4, 0, 3, 5, 9, 10, 1, 0,
      11, 9, 0, 4, 10, 11, 4, 1, 7, 6, 10, 9,
      6, 8, 11, 10, 8, 7, 9, 11, 5, 3, 7, 8
    ]);
  });

  it('partial arc π: +2 cap centers and +2·nbRadial fan faces', () => {
    const m = Primitives.createTorus(null, 0.5, 0.1, Math.PI, 3, 4);
    assert.equal(m.getNbVertices(), 14);
    assert.equal(m.getNbFaces(), 15);
    assert.deepEqual(vertSet(m), torusExpected(0.5, 0.1, Math.PI, 3, 4));
    assert.ok(hasVert(m, 0.5, 0, 0));
    assert.ok(hasVert(m, -0.5, 0, 0));
  });

  it('arc within 1e-2 of full circle is treated as full (no caps)', () => {
    const m = Primitives.createTorus(null, 0.5, 0.1, Math.PI * 2 - 0.005, 3, 4);
    assert.equal(m.getNbVertices(), 12);
    assert.equal(m.getNbFaces(), 12);
  });

  it('arc 0.02 short of full circle is partial', () => {
    const m = Primitives.createTorus(null, 0.5, 0.1, Math.PI * 2 - 0.02, 3, 4);
    assert.equal(m.getNbVertices(), 14);
    assert.equal(m.getNbFaces(), 15);
  });

  it('defaults: 32 radial × 128 tubular = 4096 verts/faces', () => {
    const m = Primitives.createTorus(null);
    assert.equal(m.getNbVertices(), 4096);
    assert.equal(m.getNbFaces(), 4096);
  });
});

describe('Primitives.createGrid / createLine2D', () => {
  it('grid small: (res1+2 + res2+2)·2 verts, line pairs along width then height', () => {
    const m = Primitives.createGrid(null, -0.5, 0, -0.5, 1, 0, 0, 0, 0, 1, 2, 3);
    assert.equal(m.getNbVertices(), 18);
    assert.equal(m.getNbFaces(), 0);
    assert.equal(m.getFaces(), null);
    assert.deepEqual(round4(m.getVertices()), [
      -0.5, 0, -0.5, -0.5, 0, 0.5, -0.1667, 0, -0.5, -0.1667, 0, 0.5,
      0.1667, 0, -0.5, 0.1667, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5,
      -0.5, 0, -0.5, 0.5, 0, -0.5, -0.5, 0, -0.25, 0.5, 0, -0.25,
      -0.5, 0, 0, 0.5, 0, 0, -0.5, 0, 0.25, 0.5, 0, 0.25,
      -0.5, 0, 0.5, 0.5, 0, 0.5
    ]);
  });

  it('grid defaults: res 20 -> 88 verts', () => {
    const m = Primitives.createGrid(null);
    assert.equal(m.getNbVertices(), 88);
  });

  it('grid res2 defaults to res1 (default param)', () => {
    const m = Primitives.createGrid(null, -0.5, 0, -0.5, 1, 0, 0, 0, 0, 1, 2);
    assert.equal(m.getNbVertices(), 16); // (4+4)*2
  });

  it('grid with GL: LINES mode + draw-arrays flags', () => {
    const m = Primitives.createGrid(gl, -0.5, 0, -0.5, 1, 0, 0, 0, 0, 1, 2, 3);
    assert.equal(m.getMode(), 'LINES');
    assert.equal(m.isUsingDrawArrays(), true);
  });

  it('line2d: two verts at z=0; GL gives LINES mode + draw arrays', () => {
    const plain = Primitives.createLine2D(null, 1, 2, 3, 4);
    assert.deepEqual(Array.from(plain.getVertices()), [1, 2, 0, 3, 4, 0]);
    const withGl = Primitives.createLine2D(gl, 1, 2, 3, 4);
    assert.equal(withGl.getMode(), 'LINES');
    assert.equal(withGl.isUsingDrawArrays(), true);
  });
});

describe('Primitives.createArrow', () => {
  it('merges shaft + cone: 16 verts / 20 faces, cone apex above shaft top', () => {
    const m = Primitives.createArrow(null, 0.5, 2, 5, 0.2, 4, 1);
    assert.equal(m.getNbVertices(), 16);
    assert.equal(m.getNbFaces(), 20);
    const v = m.getVertices();
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < m.getNbVertices(); i++) {
      mn = Math.min(mn, v[i * 3 + 1]);
      mx = Math.max(mx, v[i * 3 + 1]);
    }
    assert.deepEqual([r4(mn), r4(mx)], [-1, 1.2]);
    assert.ok(hasVert(m, 0, 1.2, 0)); // cone apex: height/2 + coneHeight/2
  });

  it('defaults are the small-arrow parameters (4 radial segs)', () => {
    const m = Primitives.createArrow(null);
    assert.equal(m.getNbVertices(), 16);
    assert.equal(m.getNbFaces(), 20);
  });

  it('apex height scales with height: h=4 -> apex y=2.4, base y=-2', () => {
    const m = Primitives.createArrow(null, 0.5, 4, 5, 0.2, 4, 1);
    assert.ok(hasVert(m, 0, 2.4, 0));
    assert.ok(hasVert(m, 0, -2, 0.5));
  });
});
