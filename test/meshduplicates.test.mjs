// Characterization tests for src/mesh/MeshDuplicates.js — mirroring
// original-vertex attributes into UV-seam duplicate slots. Basic
// full/partial sync and both guards are already pinned in
// test/mesh.test.mjs; this file covers the remaining branches:
// a vertex with TWO duplicate slots, full colors-only sync, and
// mixed/duplicate partial-update lists. Written before the split
// into MeshDuplicatesGeometry + MeshDuplicatesColors behind the
// MeshDuplicates facade.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import Enums from '../src/misc/Enums.js';

const fakeGl = {
  ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5, LINES: 6,
  createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, bufferSubData() {}, deleteBuffer() {}
};

// Cube with the generator's UV layout (same as test/meshcore.test.mjs).
function rawUvCube() {
  const m = new MeshStatic(fakeGl);
  const v = new Float32Array(24);
  for (const idx of [1, 2, 4, 6, 7, 9, 10, 11, 14, 18, 21, 23]) v[idx] = -1;
  for (let i = 0; i < 24; i++) if (v[i] === 0) v[i] = 1;
  m.setVertices(v);
  const f = new Uint32Array(24);
  f[0] = f[8] = f[21] = 0; f[1] = f[11] = f[12] = 1; f[2] = f[15] = f[16] = 2;
  f[3] = f[19] = f[22] = 3; f[4] = f[9] = f[20] = 4; f[7] = f[10] = f[13] = 5;
  f[6] = f[14] = f[17] = 6; f[5] = f[18] = f[23] = 7;
  m.setFaces(f);
  const uv = new Float32Array(28);
  uv[0] = uv[6] = uv[8] = uv[10] = uv[11] = uv[13] = uv[16] = uv[23] = uv[25] = 0.5;
  uv[1] = uv[3] = 1.0;
  uv[2] = uv[4] = uv[9] = uv[12] = uv[14] = uv[15] = uv[18] = 0.25;
  uv[5] = uv[7] = uv[21] = uv[24] = uv[26] = uv[27] = 0.75;
  uv[17] = uv[19] = uv[20] = uv[22] = 0.0;
  const ft = new Uint32Array(24);
  ft[0] = 0; ft[1] = 1; ft[2] = 2; ft[3] = 3; ft[4] = 4; ft[5] = 7; ft[6] = 6; ft[7] = 5;
  ft[8] = 0; ft[9] = 4; ft[10] = 5; ft[11] = 1; ft[12] = 1; ft[13] = 5; ft[14] = 6; ft[15] = 2;
  ft[16] = 2; ft[17] = 3; ft[18] = 7; ft[19] = 0; ft[20] = 12; ft[21] = 0; ft[22] = 3; ft[23] = 7;
  m.initTexCoordsDataFromOBJData(uv, ft);
  m.init();
  m.setShaderType(Enums.Shader.UV);
  return m;
}

const triple = (arr, v) => [arr[v * 3], arr[v * 3 + 1], arr[v * 3 + 2]];
function dupVertices(m) {
  const sc = m.getVerticesDuplicateStartCount();
  const out = [];
  for (let v = 0; v < m.getNbVertices(); v++)
    if (sc[v * 2 + 1] > 0) out.push({ v, start: sc[v * 2], count: sc[v * 2 + 1] });
  return out;
}
function corrupt(m, slot, val = 99) {
  for (const arr of [m.getVertices(), m.getNormals(), m.getColors(), m.getMaterials()]) {
    arr[slot * 3] = val; arr[slot * 3 + 1] = val + 1; arr[slot * 3 + 2] = val + 2;
  }
}
const assertMirrored = (m, orig, slot) => {
  assert.deepEqual(triple(m.getVertices(), slot), triple(m.getVertices(), orig));
  assert.deepEqual(triple(m.getNormals(), slot), triple(m.getNormals(), orig));
  assert.deepEqual(triple(m.getColors(), slot), triple(m.getColors(), orig));
  assert.deepEqual(triple(m.getMaterials(), slot), triple(m.getMaterials(), orig));
};

describe('updateDuplicateGeometry with multiple duplicates', () => {
  it('a vertex with two duplicate slots gets both mirrored (full update)', () => {
    const m = rawUvCube();
    const multi = dupVertices(m).find(d => d.count === 2);
    assert.ok(multi, 'generator cube layout has one 2-duplicate vertex');
    for (let k = 0; k < multi.count; k++) corrupt(m, multi.start + k);
    m.updateDuplicateGeometry();
    for (let k = 0; k < multi.count; k++)
      assertMirrored(m, multi.v, multi.start + k);
  });

  it('partial list with a non-duplicate vertex mixed in only syncs duplicates', () => {
    const m = rawUvCube();
    const dups = dupVertices(m);
    const [a, b] = dups;
    const plain = [...Array(m.getNbVertices()).keys()].find(v => !dups.some(d => d.v === v));
    corrupt(m, a.start);
    corrupt(m, b.start);
    m.updateDuplicateGeometry([plain, a.v]);
    assertMirrored(m, a.v, a.start);
    assert.deepEqual(triple(m.getVertices(), b.start), [99, 100, 101]); // untouched
  });

  it('repeated indices in the partial list are harmless (idempotent)', () => {
    const m = rawUvCube();
    const [a] = dupVertices(m);
    corrupt(m, a.start);
    m.updateDuplicateGeometry([a.v, a.v, a.v]);
    assertMirrored(m, a.v, a.start);
  });
});

describe('updateDuplicateColorsAndMaterials full sync', () => {
  it('syncs colors/materials of every duplicate, leaves positions corrupt', () => {
    const m = rawUvCube();
    const dups = dupVertices(m);
    for (const d of dups) for (let k = 0; k < d.count; k++) corrupt(m, d.start + k);
    m.updateDuplicateColorsAndMaterials();
    for (const d of dups) {
      for (let k = 0; k < d.count; k++) {
        const slot = d.start + k;
        assert.deepEqual(triple(m.getColors(), slot), triple(m.getColors(), d.v));
        assert.deepEqual(triple(m.getMaterials(), slot), triple(m.getMaterials(), d.v));
        assert.deepEqual(triple(m.getVertices(), slot), [99, 100, 101]); // not synced
      }
    }
  });

  it('partial colors update syncs only the listed duplicate vertex', () => {
    const m = rawUvCube();
    const [a, b] = dupVertices(m);
    corrupt(m, a.start);
    corrupt(m, b.start);
    m.updateDuplicateColorsAndMaterials([a.v]);
    assert.deepEqual(triple(m.getColors(), a.start), triple(m.getColors(), a.v));
    assert.deepEqual(triple(m.getColors(), b.start), [99, 100, 101]); // stale
  });
});
