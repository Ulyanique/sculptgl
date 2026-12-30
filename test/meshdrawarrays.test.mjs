// Characterization tests for src/mesh/MeshDrawArrays.js — the
// non-indexed (soup) attribute expansion used by draw-arrays
// rendering: setAlreadyDrawArrays aliasing, updateDrawArrays
// (verts/normals/colors/materials, quad second-triangle fan),
// partial updates, buffer (re)allocation policy, and the texcoord
// variant — including its pinned stride quirk. Written against the
// public Mesh API before the split into MeshDrawArraysUpdate +
// MeshDrawArraysTexCoord behind the MeshDrawArrays facade.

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

function cubeMesh() {
  const m = new MeshStatic(null);
  m.setVertices(new Float32Array(CUBE_V));
  m.setFaces(new Uint32Array(CUBE_F));
  m.setRenderData(new RenderData(fakeGl));
  Mesh.OPTIMIZE = false;
  m.init();
  Mesh.OPTIMIZE = true;
  return m;
}
const round4 = (a) => [...a].map(x => Math.round(x * 10000) / 10000);

// Cube with the generator's UV layout (same as test/meshcore.test.mjs).
function rawUvCube() {
  const m = new MeshStatic(null);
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
  m.setRenderData(new RenderData(fakeGl));
  Mesh.OPTIMIZE = false;
  m.init();
  Mesh.OPTIMIZE = true;
  return m;
}

describe('setAlreadyDrawArrays', () => {
  it('aliases the DA fields to the main arrays (identity)', () => {
    const m = cubeMesh();
    m.setAlreadyDrawArrays();
    assert.equal(m._meshData._DAverticesXYZ, m.getVertices());
    assert.equal(m._meshData._DAnormalsXYZ, m.getNormals());
    assert.equal(m._meshData._DAcolorsRGB, m.getColors());
    assert.equal(m._meshData._DAmaterialsPBR, m.getMaterials());
  });
});

describe('updateDrawArrays', () => {
  it('is a no-op when draw-arrays rendering is off', () => {
    const m = cubeMesh();
    m.updateDrawArrays();
    assert.equal(m._meshData._DAverticesXYZ, null);
  });

  it('expands quads into two soup triangles (v1v2v3 + v1v3v4)', () => {
    const m = cubeMesh();
    m.setUseDrawArrays(true);
    m.updateDrawArrays();
    const dv = m.getVerticesDrawArrays();
    assert.equal(dv.length, 108); // 12 triangles * 9
    assert.deepEqual([...dv.subarray(0, 9)], [-1,-1,-1, -1,1,-1, 1,1,-1]); // V0,V3,V2
    assert.deepEqual([...dv.subarray(9, 18)], [-1,-1,-1, 1,1,-1, 1,-1,-1]); // V0,V2,V1
    assert.deepEqual([...m.getColorsDrawArrays().subarray(0, 3)], [1, 1, 1]);
    assert.equal(m.getMaterialsDrawArrays()[2], 1);
    assert.deepEqual(round4(m.getNormalsDrawArrays().subarray(0, 9)),
      [-2.6667,-2.6667,-2.6667, -2.6667,2.6667,-2.6667, 2.6667,2.6667,-2.6667]);
  });

  it('partial update refreshes only the listed faces', () => {
    const m = cubeMesh();
    m.setUseDrawArrays(true);
    m.updateDrawArrays();
    const dv = m.getVerticesDrawArrays();
    m.getVertices()[0] += 10; // V0.x: -1 -> 9
    m.updateDrawArrays([0]);
    assert.equal(dv[0], 9); // face 0 tri 0 refreshed
    assert.equal(dv[36], -1); // face 2 tri 0 (also V0) stays stale
  });

  it('reallocates undersized DA buffers, keeps oversized ones', () => {
    const m = cubeMesh();
    m.setUseDrawArrays(true);
    m._meshData._DAverticesXYZ = new Float32Array(3);
    m._meshData._DAnormalsXYZ = new Float32Array(3);
    m._meshData._DAcolorsRGB = new Float32Array(3);
    m._meshData._DAmaterialsPBR = new Float32Array(3);
    const tiny = m._meshData._DAverticesXYZ;
    m.updateDrawArrays();
    assert.notEqual(m._meshData._DAverticesXYZ, tiny);
    assert.equal(m._meshData._DAverticesXYZ.length, 108);

    const m2 = cubeMesh();
    m2.setUseDrawArrays(true);
    const big = new Float32Array(500);
    m2._meshData._DAverticesXYZ = big;
    m2._meshData._DAnormalsXYZ = new Float32Array(500);
    m2._meshData._DAcolorsRGB = new Float32Array(500);
    m2._meshData._DAmaterialsPBR = new Float32Array(500);
    m2.updateDrawArrays();
    assert.equal(m2._meshData._DAverticesXYZ, big);
  });

  it('triangles-only mesh: one soup triangle per face, in order', () => {
    const m = new MeshStatic(null);
    m.setVertices(new Float32Array([-1,-1,-1, 1,-1,-1, 0,1,-1, 0,0,1]));
    m.setFaces(new Uint32Array([0,2,1,TRI, 0,1,3,TRI, 1,2,3,TRI, 2,0,3,TRI]));
    m.setRenderData(new RenderData(fakeGl));
    Mesh.OPTIMIZE = false;
    m.init();
    Mesh.OPTIMIZE = true;
    m.setUseDrawArrays(true);
    assert.equal(m.hasOnlyTriangles(), true);
    m.updateDrawArrays();
    const dv = m.getVerticesDrawArrays();
    assert.equal(dv.length, 36);
    assert.deepEqual([...dv.subarray(0, 9)], [-1,-1,-1, 0,1,-1, 1,-1,-1]); // V0,V2,V1
    assert.deepEqual([...dv.subarray(27, 36)], [0,1,-1, -1,-1,-1, 0,0,1]); // V2,V0,V3
  });

  it('getVerticesDrawArrays lazily builds the soup', () => {
    const m = cubeMesh();
    m.setUseDrawArrays(true);
    const dv = m.getVerticesDrawArrays();
    assert.equal(dv.length, 108);
    assert.equal(m._meshData._DAverticesXYZ, dv);
  });
});

describe('updateDrawArraysTexCoord', () => {
  it('expands UVs per soup triangle (second-triangle stride quirk pinned)', () => {
    const m = rawUvCube();
    m.updateDrawArraysTexCoord();
    const dt = m._meshData._DAtexCoordsST;
    assert.equal(dt.length, 72); // 12 triangles * 6
    assert.deepEqual([...dt.subarray(0, 6)], [0.5, 1, 0.25, 1, 0.25, 0.75]);
    // Face 0 second triangle: source reads the 4th UV index with a *3
    // stride (9*3=27, past the 24-float texcoord array) -> NaN pair.
    assert.deepEqual([...dt.subarray(6, 10)], [0.5, 1, 0.25, 0.75]);
    assert.ok(Number.isNaN(dt[10]) && Number.isNaN(dt[11]));
  });

  it('updateDrawArrays also fills texcoord soup for UV-shader meshes', () => {
    const m = rawUvCube();
    m.setUseDrawArrays(true);
    m._renderData._shaderType = 4; // Enums.Shader.UV
    m.updateDrawArrays();
    const dt = m._meshData._DAtexCoordsST;
    assert.ok(dt !== null);
    assert.equal(dt.length, 72);
    assert.deepEqual([...dt.subarray(0, 6)], [0.5, 1, 0.25, 1, 0.25, 0.75]);
  });
});
