// Characterization tests for the Mesh.js core clusters that remain
// in the facade after the earlier slice extractions: element
// counts, the init pipeline (colors/materials defaults, array
// allocation incl. the UV expansion quirk, triangle building),
// transform/bounds math, render-config + buffer updates + release,
// and copy/optimize helpers. Written against the original class
// before decomposition, so the refactor must keep them green.
// (Neighborhood/octree/draw-arrays/wireframe/duplicate/UV slices
// are covered by test/mesh.test.mjs.)

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mat4 } from 'gl-matrix';
import Mesh from '../src/mesh/Mesh.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import ImportOBJ from '../src/files/ImportOBJ.js';
import Primitives from '../src/drawables/Primitives.js';
import Enums from '../src/misc/Enums.js';
import ShaderLib from '../src/render/ShaderLib.js';
import RenderData from '../src/mesh/RenderData.js';
import Utils from '../src/misc/Utils.js';

const TRI_INDEX = Utils.TRI_INDEX;
const r5 = (x) => +x.toFixed(5);
const round5 = (a) => Array.from(a).map(r5);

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

const cubeOBJ = [
  'v -1 -1 -1', 'v 1 -1 -1', 'v 1 1 -1', 'v -1 1 -1',
  'v -1 -1 1', 'v 1 -1 1', 'v 1 1 1', 'v -1 1 1',
  'f 1 4 3 2', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'
].join('\n');

function makeCube(g = gl) {
  const m = ImportOBJ.importOBJ(cubeOBJ, g)[0];
  m.initColorsAndMaterials();
  m.allocateArrays();
  m.initTopology();
  m.updateGeometry();
  return m;
}
function rawCube(g) {
  const src = ImportOBJ.importOBJ(cubeOBJ, g ?? null)[0];
  const m = new MeshStatic(g ?? null);
  m.setVertices(src.getVertices().slice());
  m.setFaces(src.getFaces().slice());
  return m;
}
// Cube with the generator's UV layout (±1 corners, 6 quads, 14 texcoords)
function rawUvCube(g = null) {
  const m = new MeshStatic(g);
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
  return m;
}
function spyOrder(mesh, names) {
  const rec = [];
  for (const k of names) {
    const orig = mesh[k].bind(mesh);
    mesh[k] = (...a) => { rec.push(k); return orig(...a); };
  }
  return rec;
}

describe('Mesh element counts', () => {
  it('fresh mesh: counts are 0 but getNbTriangles/getNbQuads throw (_trianglesABC null)', () => {
    const m = new MeshStatic(null);
    assert.equal(m.getNbVertices(), 0);
    assert.equal(m.getNbFaces(), 0);
    assert.equal(m.getNbTexCoords(), 0);
    assert.equal(m.hasUV(), false);
    assert.throws(() => m.getNbTriangles(), TypeError);
    assert.throws(() => m.getNbQuads(), TypeError);
    m.setVertices(new Float32Array(9));
    m.setFaces(new Uint32Array([0, 1, 2, TRI_INDEX]));
    assert.equal(m.getNbVertices(), 3);
    assert.equal(m.getNbFaces(), 1);
    assert.throws(() => m.getNbTriangles(), TypeError); // still no initTopology
  });

  it('cube: 8 verts / 6 faces / 12 tris / 6 quads; tetra: 4 tri / 0 quads', () => {
    const c = makeCube();
    assert.equal(c.getNbVertices(), 8);
    assert.equal(c.getNbFaces(), 6);
    assert.equal(c.getNbTriangles(), 12);
    assert.equal(c.getNbQuads(), 6);
    const t = ImportOBJ.importOBJ('v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 2 3\nf 1 2 4\nf 1 3 4\nf 2 3 4', gl)[0];
    t.initColorsAndMaterials(); t.allocateArrays(); t.initTopology();
    assert.equal(t.getNbTriangles(), 4);
    assert.equal(t.getNbQuads(), 0);
  });

  it('mixed tri+quad mesh: facesToTriangles offsets accumulate 2 per quad', () => {
    const m = new MeshStatic(null);
    m.setVertices(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 2, 0, 0]));
    m.setFaces(new Uint32Array([0, 1, 2, 3, 1, 4, 2, TRI_INDEX]));
    m.initColorsAndMaterials(); m.allocateArrays(); m.initTopology();
    assert.equal(m.getNbFaces(), 2);
    assert.equal(m.getNbTriangles(), 3);
    assert.equal(m.getNbQuads(), 1);
    assert.deepEqual(Array.from(m.getFacesToTriangles()), [0, 2]);
    assert.deepEqual(Array.from(m.getTriangles()), [0, 1, 2, 0, 2, 3, 1, 4, 2]);
  });

  it('cube facesToTriangles are [0,2,4,6,8,10] and quads split (a,b,c)(a,c,d)', () => {
    const m = makeCube();
    assert.deepEqual(Array.from(m.getFacesToTriangles()), [0, 2, 4, 6, 8, 10]);
    const tris = m.getTriangles();
    const f = m.getFaces();
    assert.deepEqual(Array.from(tris.subarray(0, 6)), [f[0], f[1], f[2], f[0], f[2], f[3]]);
  });
});

describe('MeshInit: colors/materials defaults', () => {
  it('colors default to 1.0; materials to (0.18, 0.08, mask=1)', () => {
    const m = rawCube(null);
    m.initColorsAndMaterials();
    assert.equal(m.getColors().length, 24);
    assert.ok(Array.from(m.getColors()).every((x) => x === 1.0));
    const mt = m.getMaterials();
    assert.deepEqual(round5(mt.subarray(0, 6)), [0.18, 0.08, 1, 0.18, 0.08, 1]);
    assert.ok(Array.from({ length: 8 }, (_, i) => mt[i * 3 + 2]).every((x) => x === 1.0));
  });

  it('re-init with matching length preserves edited values; length mismatch reallocates defaults', () => {
    const m = rawCube(null);
    m.initColorsAndMaterials();
    m.getColors()[0] = 0.25;
    m.getMaterials()[2] = 0.5;
    m.initColorsAndMaterials();
    assert.equal(m.getColors()[0], 0.25);
    assert.equal(m.getMaterials()[2], 0.5);
    m.setVertices(new Float32Array(6)); // nbVertices 8 -> 2
    m.initColorsAndMaterials();
    assert.equal(m.getColors().length, 6);
    assert.equal(m.getColors()[0], 1.0);
    assert.equal(m.getMaterials()[2], 1.0);
  });
});

describe('MeshInit: allocateArrays', () => {
  it('non-UV: allocates missing arrays, keeps preset ones (identity), resets faceLeaf to nulls', () => {
    const m = rawCube(null);
    const preset = new Float32Array(24).fill(0.5);
    m.setColors(preset);
    m.allocateArrays();
    assert.equal(m.getColors(), preset);
    assert.equal(m.getNormals().length, 24);
    assert.equal(m.getMaterials().length, 24);
    assert.equal(m.getVerticesOnEdge().length, 8);
    assert.equal(m.getFaceLeaf().length, 6);
    assert.ok(Array.from(m.getFaceLeaf()).every((x) => x === null));
  });

  it('UV branch: vertex/color/material arrays expand to nbTexCoords*3 with zero tail', () => {
    const m = rawUvCube(null);
    assert.equal(m.hasUV(), true);
    assert.equal(m.getNbTexCoords(), 12); // expanded texcoord count for this raw UV cube
    assert.equal(m.getVertices().length, 24);
    const before = m.getVertices().slice();
    m.setColors(new Float32Array(24).fill(0.5));
    m.allocateArrays();
    assert.equal(m.getVertices().length, 36); // nbTexCoords * 3
    assert.deepEqual(Array.from(m.getVertices().subarray(0, 24)), Array.from(before));
    assert.deepEqual(Array.from(m.getVertices().subarray(24)), new Array(12).fill(0));
    assert.equal(m.getColors().length, 36);
    assert.ok(Array.from(m.getColors().subarray(0, 24)).every((x) => x === 0.5));
    assert.ok(Array.from(m.getColors().subarray(24)).every((x) => x === 0));
    assert.equal(m.getNormals().length, 36);
    assert.equal(m.getMaterials().length, 36);
  });
});

describe('MeshInit: init() pipeline', () => {
  it('order without GL: colors > allocate > topology > geometry > center (no duplicate update)', () => {
    const m = rawCube(null);
    const rec = spyOrder(m, ['initColorsAndMaterials', 'allocateArrays', 'initTopology', 'updateGeometry', 'updateDuplicateColorsAndMaterials', 'updateCenter']);
    m.init();
    assert.deepEqual(rec, ['initColorsAndMaterials', 'allocateArrays', 'initTopology', 'updateGeometry', 'updateCenter']);
    assert.equal(m.getNbTriangles(), 12);
    assert.ok(Array.from(m.getNormals()).some((x) => x !== 0));
    assert.deepEqual(round5(m.getCenter()), [0, 0, 0]);
  });

  it('order with GL: duplicate colors/materials refreshed between geometry and center', () => {
    const m = rawCube(gl);
    const rec = spyOrder(m, ['initColorsAndMaterials', 'allocateArrays', 'initTopology', 'updateGeometry', 'updateDuplicateColorsAndMaterials', 'updateCenter']);
    m.init();
    assert.deepEqual(rec, ['initColorsAndMaterials', 'allocateArrays', 'initTopology', 'updateGeometry', 'updateDuplicateColorsAndMaterials', 'updateCenter']);
  });

  it('getLocalBound throws before the first updateGeometry (octree not built yet)', () => {
    const m = rawCube(null);
    m.initColorsAndMaterials();
    m.allocateArrays();
    m.initTopology();
    assert.throws(() => m.getLocalBound(), TypeError);
    m.updateGeometry();
    assert.deepEqual(round5(m.getLocalBound()), [-1, -1, -1, 1, 1, 1]);
  });

  it('partial updateGeometry([face],[vert]) recomputes that face normal', () => {
    const m = makeCube();
    const before = round5(m.getFaceNormals().subarray(0, 3));
    assert.deepEqual(before, [-8, 0, 0]);
    m.getVertices()[1] += 3; // move vert 0 along y
    m.updateGeometry(new Uint32Array([0]), new Uint32Array([0]));
    assert.deepEqual(round5(m.getFaceNormals().subarray(0, 3)), [-14, 0, 0]);
  });
});

describe('MeshTransform', () => {
  it('updateCenter sets center to the local bound midpoint', () => {
    const m = makeCube();
    const v = m.getVertices();
    for (let i = 0; i < 8; i++) v[i * 3] += 4;
    m.updateGeometry();
    m.updateCenter();
    assert.deepEqual(round5(m.getCenter()), [4, 0, 0]);
    assert.deepEqual(round5(m.getLocalBound()), [3, -1, -1, 5, 1, 1]);
  });

  it('computeLocalRadius is half the local-bound diagonal', () => {
    assert.equal(r5(makeCube().computeLocalRadius()), 1.73205); // sqrt(3)
  });

  it('normalizeSize scales the matrix so the radius becomes SCALE/2', () => {
    const m = makeCube();
    m.normalizeSize();
    const M = m.getMatrix();
    assert.deepEqual([r5(M[0]), r5(M[5]), r5(M[10])], [28.86751, 28.86751, 28.86751]);
  });

  it('computeWorldBound rotates the local bound by the matrix basis', () => {
    const quad = new MeshStatic(gl);
    quad.setVertices(new Float32Array([0, 0, 0, 2, 0, 0, 2, 4, 0, 0, 4, 0]));
    quad.setFaces(new Uint32Array([0, 1, 2, 3]));
    quad.initColorsAndMaterials(); quad.allocateArrays(); quad.initTopology(); quad.updateGeometry();
    assert.deepEqual(round5(quad.computeWorldBound()), [0, 0, -0.89443, 2, 4, 0.89443]);
    const R = quad.getMatrix();
    mat4.identity(R);
    R[0] = 0; R[1] = 1; R[4] = -1; R[5] = 0; // rotZ 90°
    assert.deepEqual(round5(quad.computeWorldBound()), [-4, 0, -0.89443, 0, 2, 0.89443]);
  });

  it('updateMatrices: MV = V·M, N/EN normal matrices, depth from MVP row 2', () => {
    const m = makeCube();
    const M = m.getMatrix();
    mat4.identity(M); M[12] = 10; M[13] = 20;
    const E = m.getEditMatrix();
    mat4.identity(E); E[0] = 2; E[5] = 3; E[10] = 4;
    const cam = { getView: () => mat4.create(), getProjection: () => mat4.create() };
    m.updateMatrices(cam);
    assert.deepEqual(round5(m.getMV().subarray(12, 15)), [10, 20, 0]);
    assert.deepEqual([r5(m.getEN()[0]), r5(m.getEN()[4]), r5(m.getEN()[8])], [0.5, 0.33333, 0.25]);
    assert.deepEqual([r5(m.getN()[0]), r5(m.getN()[4]), r5(m.getN()[8])], [1, 1, 1]);
    assert.equal(m.getDepth(), 0);
    m.getCenter().set([1, 2, 3]);
    mat4.identity(M);
    m.updateMatrices(cam);
    assert.equal(m.getDepth(), 3);
    M[14] = 10;
    m.updateMatrices(cam);
    assert.equal(m.getDepth(), 13);
  });

  it('getScale2/getScale read the matrix basis lengths (translation ignored)', () => {
    const m = makeCube();
    const M = m.getMatrix();
    mat4.identity(M);
    M[0] = 2; M[4] = 3; M[8] = 4; M[12] = 9; // first basis column (2,3,4)
    assert.equal(r5(m.getScale2()), 29); // 4+9+16 — length of column 0 squared
    assert.equal(r5(m.getScale()), 5.38516); // sqrt(29)
  });

  it('getSymmetryOrigin = center + normal · offset · radius', () => {
    const m = makeCube();
    assert.deepEqual(round5(m.getSymmetryOrigin()), [0, 0, 0]);
    m.setSymmetryOffset(0.5);
    assert.deepEqual(round5(m.getSymmetryOrigin()), [0.86603, 0, 0]); // 0.5 * sqrt(3) along +X
  });
});

describe('MeshRender: shader type rules', () => {
  it('UV shader on a UV-less mesh is a no-op (early return, no buffer updates)', () => {
    const m = makeCube();
    const rec = spyOrder(m, ['updateDuplicateGeometry', 'updateDrawArrays', 'updateBuffers']);
    const before = m.getShaderType();
    m.setShaderType(Enums.Shader.UV);
    assert.equal(m.getShaderType(), before);
    assert.deepEqual(rec, []);
  });

  it('forced UV state falls back to MATCAP on re-set, with buffer update only', () => {
    const m = makeCube();
    m._renderData._shaderType = Enums.Shader.UV;
    const rec = spyOrder(m, ['updateDuplicateGeometry', 'updateDrawArrays', 'updateBuffers']);
    m.setShaderType(Enums.Shader.UV);
    assert.equal(m.getShaderType(), Enums.Shader.MATCAP);
    assert.deepEqual(rec, ['updateBuffers']);
  });

  it('non-UV shader change updates buffers only', () => {
    const m = makeCube();
    const rec = spyOrder(m, ['updateDuplicateGeometry', 'updateDrawArrays', 'updateBuffers']);
    m.setShaderType(Enums.Shader.NORMAL);
    assert.equal(m.getShaderType(), Enums.Shader.NORMAL);
    assert.deepEqual(rec, ['updateBuffers']);
  });

  it('UV mesh accepts UV shader: duplicate geometry + draw arrays + buffers', () => {
    const m = Primitives.createCube(gl, 1);
    const rec = spyOrder(m, ['updateDuplicateGeometry', 'updateDrawArrays', 'updateBuffers']);
    m.setShaderType(Enums.Shader.UV);
    assert.equal(m.getShaderType(), Enums.Shader.UV);
    assert.deepEqual(rec, ['updateDuplicateGeometry', 'updateDrawArrays', 'updateBuffers']);
    assert.equal(m.isUsingTexCoords(), true);
    m._renderData._shaderType = Enums.Shader.PAINTUV;
    assert.equal(m.isUsingTexCoords(), true);
    m._renderData._shaderType = Enums.Shader.MATCAP;
    assert.equal(m.isUsingTexCoords(), false);
  });

  it('isTransparent boundary: alpha < 0.99 (0.99 itself is opaque)', () => {
    const m = makeCube();
    assert.equal(m.isTransparent(), false);
    m.setOpacity(0.99);
    assert.equal(m.isTransparent(), false);
    m.setOpacity(0.98);
    assert.equal(m.isTransparent(), true);
  });
});

describe('MeshRender: counts and buffer updates', () => {
  it('getCount by mode: TRIANGLES -> tris*3, LINES -> verts, other -> 0', () => {
    const m = makeCube();
    assert.equal(m.getCount(), 36);
    m.setMode(gl.LINES);
    assert.equal(m.getCount(), 8);
    m.setMode('SOMETHING_ELSE');
    assert.equal(m.getCount(), 0);
  });

  it('getRenderNbVertices: draw-arrays wins, then UV texcoords, then vertices', () => {
    const m = makeCube();
    m.setMode(gl.LINES);
    assert.equal(m.getRenderNbVertices(), 8);
    m.setMode(gl.TRIANGLES);
    assert.equal(m.getRenderNbVertices(), 8);
    m.setUseDrawArrays(true);
    assert.equal(m.getRenderNbVertices(), 36);
    m.setUseDrawArrays(false);
    RenderData.ONLY_DRAW_ARRAYS = true;
    try {
      assert.equal(m.isUsingDrawArrays(), true);
      assert.equal(m.getRenderNbVertices(), 36);
    } finally {
      RenderData.ONLY_DRAW_ARRAYS = false;
    }
    const uv = Primitives.createCube(gl, 1);
    uv.setShaderType(Enums.Shader.UV);
    assert.equal(uv.getRenderNbVertices(), 14); // nbTexCoords
  });

  it('updateBuffers dispatches geometry > color > material > texcoord > index > wireframe', () => {
    const m = makeCube();
    const rec = spyOrder(m, ['updateGeometryBuffers', 'updateVertexBuffer', 'updateNormalBuffer', 'updateColorBuffer', 'updateMaterialBuffer', 'updateTexCoordBuffer', 'updateIndexBuffer', 'updateWireframeBuffer']);
    m.updateBuffers();
    assert.deepEqual(rec, [
      'updateGeometryBuffers', 'updateVertexBuffer', 'updateNormalBuffer',
      'updateColorBuffer', 'updateMaterialBuffer', 'updateTexCoordBuffer',
      'updateIndexBuffer', 'updateWireframeBuffer'
    ]);
  });

  it('buffer guards: texcoord only for UV shader, index skipped in draw-arrays, wireframe only when shown', () => {
    const m = makeCube();
    m.updateTexCoordBuffer();
    assert.equal(m.getTexCoordBuffer()._size, 0); // MATCAP: no-op
    m.updateIndexBuffer();
    assert.equal(m.getIndexBuffer()._size, 36); // nbTriangles*3
    m.getIndexBuffer()._size = 0;
    m.setUseDrawArrays(true);
    m.updateIndexBuffer();
    assert.equal(m.getIndexBuffer()._size, 0);
    m.setUseDrawArrays(false);
    m.updateWireframeBuffer();
    assert.equal(m.getWireframeBuffer()._size, 0); // hidden: no-op
    m.setShowWireframe(true);
    m.updateWireframeBuffer();
    assert.equal(m.getWireframeBuffer()._size, 24); // 12 edges * 2
  });

  it('release deletes texture0 first, then all six buffers, and nulls buffer handles', () => {
    const deleted = [];
    const recGl = {
      ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5,
      createBuffer: () => ({}),
      deleteBuffer: () => deleted.push('buf'),
      bindBuffer: () => {}, bufferData: () => {}, bufferSubData: () => {},
      deleteTexture: (t) => deleted.push('tex:' + t)
    };
    const m = new MeshStatic(recGl);
    m.setTexture0('TEX0');
    m.release();
    assert.deepEqual(deleted, ['tex:TEX0', 'buf', 'buf', 'buf', 'buf', 'buf', 'buf']);
    assert.equal(m.getVertexBuffer()._buffer, null);
    assert.equal(m.getVertexBuffer()._size, 0);
    deleted.length = 0;
    new MeshStatic(recGl).release();
    assert.deepEqual(deleted, ['buf', 'buf', 'buf', 'buf', 'buf', 'buf']);
  });

  it('render draws only when visible, via the current shader', () => {
    const m = makeCube();
    const shader = ShaderLib[Enums.Shader.MATCAP];
    const orig = shader.getOrCreate;
    const draws = [];
    shader.getOrCreate = () => ({ draw: (mesh, main) => draws.push([mesh === m, main]) });
    try {
      const fakeMain = { tag: 'main' };
      m.render(fakeMain);
      m.setVisible(false);
      m.render(fakeMain);
    } finally {
      shader.getOrCreate = orig;
    }
    assert.deepEqual(draws, [[true, { tag: 'main' }]]);
  });
});

describe('MeshCopy', () => {
  it('copyData deep-copies geometry/colors/materials and copies transform + render config', () => {
    const src = makeCube();
    mat4.identity(src.getMatrix());
    src.getMatrix()[12] = 7;
    src.setOpacity(0.5);
    src.setMatcap(3);
    const dst = new MeshStatic(gl);
    dst.copyData(src);
    assert.equal(dst.getNbVertices(), 8);
    assert.equal(dst.getNbFaces(), 6);
    assert.equal(dst.getNbTriangles(), 12);
    assert.equal(dst.getMatrix()[12], 7);
    assert.equal(dst.getOpacity(), 0.5);
    assert.equal(dst.getMatcap(), 3);
    src.getVertices()[0] = 999;
    assert.notEqual(dst.getVertices()[0], 999);
  });

  it('copyData preserves UV data', () => {
    const src = Primitives.createCube(gl, 1);
    const dst = new MeshStatic(gl);
    dst.copyData(src);
    assert.equal(dst.hasUV(), true);
    assert.equal(dst.getTexCoords().length, 28);
    assert.equal(dst.getNbTriangles(), 12);
  });

  it('copyRenderConfig copies flat/wireframe/matcap/texture/curvature/opacity', () => {
    const src = makeCube();
    src.setFlatShading(true);
    src.setShowWireframe(true);
    src.setMatcap(7);
    src.setTexture0('TEX');
    src.setCurvature(2.5);
    src.setOpacity(0.33);
    const dst = rawCube(gl);
    dst.initColorsAndMaterials(); dst.allocateArrays(); dst.initTopology(); dst.updateGeometry();
    dst.copyRenderConfig(src);
    assert.equal(dst.getFlatShading(), true);
    assert.equal(dst.getShowWireframe(), true);
    assert.equal(dst.getMatcap(), 7);
    assert.equal(dst.getTexture0(), 'TEX');
    assert.equal(dst.getCurvature(), 2.5);
    assert.equal(dst.getOpacity(), 0.33);
  });

  it('copyRenderConfig onto an uninitialized mesh throws (wireframe update hits null edges)', () => {
    const src = makeCube();
    src.setShowWireframe(true);
    const dst = new MeshStatic(gl);
    assert.throws(() => dst.copyRenderConfig(src), TypeError);
  });

  it('copyTransformData copies center/matrix/edit/symmetry-normal but NOT symmetry offset', () => {
    const src = makeCube();
    src.setSymmetryOffset(0.7);
    const n = src.getSymmetryNormal();
    n[0] = 0; n[1] = 1; n[2] = 0;
    mat4.identity(src.getMatrix()); src.getMatrix()[13] = 9;
    mat4.identity(src.getEditMatrix()); src.getEditMatrix()[14] = 3;
    src.getCenter().set([1, 2, 3]);
    const dst = new MeshStatic(gl);
    dst.copyTransformData(src);
    assert.deepEqual(Array.from(dst.getCenter()), [1, 2, 3]);
    assert.equal(dst.getMatrix()[13], 9);
    assert.equal(dst.getEditMatrix()[14], 3);
    assert.deepEqual(Array.from(dst.getSymmetryNormal()), [0, 1, 0]);
    assert.equal(dst.getSymmetryOffset(), 0); // src had 0.7 — deliberately not copied
  });
});

describe('Mesh optimize and sorting', () => {
  it('optimize is a no-op when Mesh.OPTIMIZE is false', () => {
    const m = makeCube();
    const before = Array.from(m.getVertices());
    Mesh.OPTIMIZE = false;
    try {
      m.optimize();
    } finally {
      Mesh.OPTIMIZE = true;
    }
    assert.deepEqual(Array.from(m.getVertices()), before);
  });

  it('optimize on an empty mesh does not throw', () => {
    const m = new MeshStatic(gl);
    m.optimize();
    assert.equal(m.getNbFaces(), 0);
  });

  it('optimize order: post-transform > pre-transform > face rings', () => {
    const m = makeCube();
    const rec = spyOrder(m, ['optimizePostTransform', 'optimizePreTransform', 'initFaceRings']);
    m.optimize();
    assert.deepEqual(rec, ['optimizePostTransform', 'optimizePreTransform', 'initFaceRings']);
  });

  it('computeCacheScore on the cube', () => {
    const score = makeCube().computeCacheScore();
    assert.deepEqual(Object.keys(score).sort(), ['ACMR', 'ACTVR']);
    assert.equal(+score.ACMR.toFixed(4), 1.3333);
    assert.equal(+score.ACTVR.toFixed(4), 1);
  });

  it('sortFunction: opaque before transparent; both-transparent by depth (b-a)', () => {
    const opaque = makeCube(); opaque.setOpacity(1);
    const transp = makeCube(); transp.setOpacity(0.5);
    assert.equal(Mesh.sortFunction(opaque, transp), -1);
    assert.equal(Mesh.sortFunction(transp, opaque), 1);
    const t1 = makeCube(); t1.setOpacity(0.4);
    const t2 = makeCube(); t2.setOpacity(0.4);
    t1._transformData._lastComputedDepth = 5;
    t2._transformData._lastComputedDepth = 10;
    assert.equal(Mesh.sortFunction(t1, t2), 5);
    assert.equal(Mesh.sortFunction(t2, t1), -5);
  });
});
