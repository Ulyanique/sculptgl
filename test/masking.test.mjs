// Characterization tests for src/editing/tools/Masking.js: the mask
// painting falloff (incl. hardness quirks), blur/sharpen/clear/invert
// material ops with their state-push patterns, and the mask-extract
// pipeline (face mirroring + bridges, vertex layering along normals,
// border smoothing) incl. its typed-array capacity quirk.
// Written against the original class before decomposition, so the
// refactor must keep them green. Meshes are real MeshStatic cubes
// (initTopology reorders vertices, so tests locate them by position).

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Masking from '../src/editing/tools/Masking.js';
import Paint from '../src/editing/tools/Paint.js';
import ImportOBJ from '../src/files/ImportOBJ.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import Utils from '../src/misc/Utils.js';

const TRI_INDEX = Utils.TRI_INDEX;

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
const tetraOBJ = [
  'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
  'f 1 2 3', 'f 1 2 4', 'f 1 3 4', 'f 2 3 4'
].join('\n');

function prepare(mesh) {
  mesh.initColorsAndMaterials();
  mesh.allocateArrays();
  mesh.initTopology();
  mesh.updateGeometry();
  return mesh;
}
const makeCube = () => prepare(ImportOBJ.importOBJ(cubeOBJ, gl)[0]);
const makeTetra = () => prepare(ImportOBJ.importOBJ(tetraOBJ, gl)[0]);

function findVert(mesh, x, y, z) {
  const v = mesh.getVertices();
  for (let i = 0; i < mesh.getNbVertices(); i++) {
    if (v[i * 3] === x && v[i * 3 + 1] === y && v[i * 3 + 2] === z) return i;
  }
  throw new Error('vertex not found');
}
const maskAt = (mesh, i) => mesh.getMaterials()[i * 3 + 2];
const maskPos = (mesh, x, y, z) => maskAt(mesh, findVert(mesh, x, y, z));
function setMaskPos(mesh, pos, val) {
  mesh.getMaterials()[findVert(mesh, pos[0], pos[1], pos[2]) * 3 + 2] = val;
}
const round4 = (a) => Array.from(a).map((x) => Math.round(x * 1e4) / 1e4);

function fakeMain(mesh) {
  const rec = [];
  const sm = {
    pushStateColorAndMaterial(m) { rec.push(['pushStateColorAndMaterial', m === mesh]); },
    pushVertices(v) { rec.push(['pushVertices', Array.from(v)]); },
    pushStateCustom(cb) { rec.push(['pushStateCustom']); this._cb = cb; }
  };
  return {
    _rec: rec, _sm: sm, _mesh: mesh,
    getMesh() { return this._mesh; },
    getStateManager() { return sm; },
    render() { rec.push('render'); },
    addNewMesh(m) { rec.push(['addNewMesh', m.getNbVertices(), m.getNbFaces()]); this._added = m; },
    setMesh(m) { rec.push(['setMesh', m === mesh]); }
  };
}

function instrument(mesh) {
  mesh._counts = {};
  for (const k of ['updateDuplicateColorsAndMaterials', 'updateDrawArrays', 'updateBuffers', 'updateMaterialBuffer', 'updateGeometryBuffers']) {
    const orig = mesh[k].bind(mesh);
    mesh[k] = (...a) => { mesh._counts[k] = (mesh._counts[k] || 0) + 1; return orig(...a); };
  }
}

const alpha1 = { getAlpha: () => 1 };

describe('Masking construction and routing', () => {
  it('defaults: radius 50, hardness .25, intensity 1, negative, thickness 1', () => {
    const tool = new Masking(fakeMain(makeCube()));
    assert.equal(tool._radius, 50);
    assert.equal(tool._hardness, 0.25);
    assert.equal(tool._intensity, 1.0);
    assert.equal(tool._negative, true);
    assert.equal(tool._culling, false);
    assert.equal(tool._idAlpha, 0);
    assert.equal(tool._lockPosition, false);
    assert.equal(tool._thickness, 1.0);
  });

  it('pushState pushes color+material state (not geometry)', () => {
    const main = fakeMain(makeCube());
    const tool = new Masking(main);
    tool.pushState();
    assert.deepEqual(main._rec, [['pushStateColorAndMaterial', true]]);
  });

  it('updateMeshBuffers: static mesh updates material buffer only', () => {
    const mesh = makeCube();
    instrument(mesh);
    const tool = new Masking(fakeMain(mesh));
    tool.updateMeshBuffers();
    assert.deepEqual(mesh._counts, { updateMaterialBuffer: 1 });
  });

  it('updateMeshBuffers: dynamic mesh updates all buffers', () => {
    const mesh = makeCube();
    instrument(mesh);
    mesh.isDynamic = true;
    const tool = new Masking(fakeMain(mesh));
    tool.updateMeshBuffers();
    assert.equal(mesh._counts.updateBuffers, 1);
    // Mesh.updateBuffers() itself refreshes the material buffer internally
    assert.equal(mesh._counts.updateMaterialBuffer, 1);
  });

  it('dynamicTopology returns the picked vertices unchanged (no dyn topo)', () => {
    const tool = new Masking(fakeMain(makeCube()));
    const verts = [3, 1];
    assert.equal(tool.dynamicTopology({ getPickedVertices: () => verts }), verts);
  });

  it('stroke delegates to Paint.prototype.stroke with this === tool', () => {
    const tool = new Masking(fakeMain(makeCube()));
    const picking = { _tag: 'p' };
    let seen = null;
    const orig = Paint.prototype.stroke;
    Paint.prototype.stroke = function (pk) { seen = [this, pk]; };
    try {
      tool.stroke(picking);
    } finally {
      Paint.prototype.stroke = orig;
    }
    assert.equal(seen[0], tool);
    assert.equal(seen[1], picking);
  });

  it('Paint.stroke flow: pushVertices, paint via alpha, duplicate update, no draw-arrays', () => {
    const mesh = makeCube();
    instrument(mesh);
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    tool._intensity = 0.5; // negative by default, hardness .25
    const cIdx = findVert(mesh, -1, -1, -1);
    const alphaCalls = [];
    const picking = {
      getPickedVertices: () => [cIdx],
      getIntersectionPoint: () => [-1, -1, -1],
      getLocalRadius2: () => 4,
      updateAlpha(lock) { alphaCalls.push(['updateAlpha', lock]); },
      setIdAlpha(id) { alphaCalls.push(['setIdAlpha', id]); },
      getAlpha(x, y, z) { alphaCalls.push(['getAlpha', x, y, z]); return 1; }
    };
    tool.stroke(picking);
    assert.equal(maskPos(mesh, -1, -1, -1), 0.5); // 1 - 0.5*1*1
    assert.deepEqual(main._rec, [['pushVertices', [cIdx]]]);
    assert.deepEqual(alphaCalls, [['updateAlpha', false], ['setIdAlpha', 0], ['getAlpha', -1, -1, -1]]);
    assert.equal(mesh._counts.updateDuplicateColorsAndMaterials, 1);
    assert.equal(mesh._counts.updateDrawArrays, undefined);
  });
});

describe('Masking.paint falloff', () => {
  it('positive paint: center 1, edge 0.3536, face-diag 0.1585, opposite 0.049 (r=4, h=.25)', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._negative = false;
    mesh.getMaterials().fill(0);
    tool.paint([0, 1, 2, 3, 4, 5, 6, 7], [-1, -1, -1], 16, 1.0, 0.25, alpha1);
    assert.deepEqual(round4([maskPos(mesh, -1, -1, -1)]), [1]);
    for (const p of [[-1, 1, -1], [-1, -1, 1], [1, -1, -1]])
      assert.deepEqual(round4([maskPos(mesh, p[0], p[1], p[2])]), [0.3536]);
    for (const p of [[-1, 1, 1], [1, -1, 1], [1, 1, -1]])
      assert.deepEqual(round4([maskPos(mesh, p[0], p[1], p[2])]), [0.1585]);
    assert.deepEqual(round4([maskPos(mesh, 1, 1, 1)]), [0.049]);
  });

  it('negative paint subtracts intensity*falloff*alpha', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._negative = true;
    const cIdx = findVert(mesh, -1, -1, -1);
    const nIdx = findVert(mesh, -1, 1, -1);
    tool.paint([cIdx, nIdx], [-1, -1, -1], 16, 0.8, 0.25, { getAlpha: () => 0.5 });
    assert.deepEqual(round4([maskAt(mesh, cIdx)]), [0.6]); // 1 - 0.8*1*0.5
    assert.deepEqual(round4([maskAt(mesh, nIdx)]), [0.8586]); // 1 - 0.8*0.3536*0.5
  });

  it('hardness=1 quirk: softness 0 makes even far-away picked verts take full falloff', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._negative = false;
    mesh.getMaterials().fill(0.5);
    const far = findVert(mesh, 1, 1, 1);
    tool.paint([far], [-1, -1, -1], 4, 0.4, 1.0, alpha1); // dist 3.46 > r 2
    assert.deepEqual(round4([maskAt(mesh, far)]), [0.9]);
  });

  it('hardness=0: vertex exactly at radius gets zero falloff, center gets full', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._negative = false;
    mesh.getMaterials().fill(0.2);
    const edge = findVert(mesh, 1, -1, -1);
    tool.paint([edge], [-1, -1, -1], 4, 1.0, 0.0, alpha1); // dist == r
    assert.deepEqual(round4([maskAt(mesh, edge)]), [0.2]);
    const cIdx = findVert(mesh, -1, -1, -1);
    tool.paint([cIdx], [-1, -1, -1], 4, 1.0, 0.0, alpha1);
    assert.deepEqual(round4([maskAt(mesh, cIdx)]), [1]); // 0.2 + 1*1, clamped to 1
  });

  it('clamps results to [0, 1]', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    const cIdx = findVert(mesh, -1, -1, -1);
    tool._negative = false;
    setMaskPos(mesh, [-1, -1, -1], 0.9);
    tool.paint([cIdx], [-1, -1, -1], 4, 5.0, 0.5, alpha1);
    assert.equal(maskAt(mesh, cIdx), 1.0);
    tool._negative = true;
    setMaskPos(mesh, [-1, -1, -1], 0.1);
    tool.paint([cIdx], [-1, -1, -1], 4, 5.0, 0.5, alpha1);
    assert.equal(maskAt(mesh, cIdx), 0.0);
  });

  it('vertices beyond radius (hardness < 1) are unchanged', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._negative = false;
    mesh.getMaterials().fill(0.3);
    const far = findVert(mesh, 1, 1, 1);
    tool.paint([far], [-1, -1, -1], 4, 1.0, 0.25, alpha1);
    assert.deepEqual(round4([maskAt(mesh, far)]), [0.3]);
  });
});

describe('Masking blur/sharpen/clear/invert', () => {
  it('clear: masked verts (mask<1) back to 1, pushes color/material + vertices', () => {
    const mesh = makeCube();
    instrument(mesh);
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    setMaskPos(mesh, [-1, -1, -1], 0);
    setMaskPos(mesh, [1, 1, 1], 0.25);
    tool.clear();
    assert.equal(maskPos(mesh, -1, -1, -1), 1);
    assert.equal(maskPos(mesh, 1, 1, 1), 1);
    const masked = [findVert(mesh, -1, -1, -1), findVert(mesh, 1, 1, 1)].sort((a, b) => a - b);
    assert.deepEqual(main._rec, [
      ['pushStateColorAndMaterial', true],
      ['pushVertices', masked],
      'render'
    ]);
    assert.equal(mesh._counts.updateDuplicateColorsAndMaterials, 1);
    assert.equal(mesh._counts.updateDrawArrays, 1);
    assert.equal(mesh._counts.updateMaterialBuffer, 1);
  });

  it('sharpen: mask<=0.5 snaps to 0 (even exactly 0.5), mask>0.5 gains 0.1 clamped', () => {
    const mesh = makeCube();
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    setMaskPos(mesh, [-1, -1, -1], 0.4);
    setMaskPos(mesh, [1, -1, -1], 0.5);
    setMaskPos(mesh, [1, 1, -1], 0.5001);
    setMaskPos(mesh, [1, 1, 1], 0.9);
    setMaskPos(mesh, [-1, 1, 1], 0.3);
    tool.sharpen();
    assert.equal(maskPos(mesh, -1, -1, -1), 0);
    assert.equal(maskPos(mesh, 1, -1, -1), 0);
    assert.deepEqual(round4([maskPos(mesh, 1, 1, -1)]), [0.6001]);
    assert.equal(maskPos(mesh, 1, 1, 1), 1);
    assert.equal(maskPos(mesh, -1, 1, 1), 0);
    assert.deepEqual(main._rec[0], ['pushStateColorAndMaterial', true]);
    assert.equal(main._rec[2], 'render');
  });

  it('blur: laplacian over expanded ring, bottom 0/top 1 -> thirds', () => {
    const mesh = makeCube();
    instrument(mesh);
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    for (const p of [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]])
      setMaskPos(mesh, p, 0);
    tool.blur();
    assert.deepEqual(round4([maskPos(mesh, -1, -1, -1), maskPos(mesh, 1, 1, 1)]), [0.3333, 0.6667]);
    assert.deepEqual(main._rec, [
      ['pushStateColorAndMaterial', true],
      ['pushVertices', [1, 2, 4, 5, 0, 3, 6, 7]],
      'render'
    ]);
    assert.equal(mesh._counts.updateMaterialBuffer, 1);
  });

  it('blur/sharpen/clear on empty mask are silent no-ops (no state push)', () => {
    const mesh = makeCube();
    instrument(mesh);
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    tool.blur();
    tool.sharpen();
    tool.clear();
    assert.deepEqual(main._rec, []);
    assert.deepEqual(mesh._counts, {});
  });

  it('invert: 1-m for all verts, only pushStateCustom; callback re-inverts', () => {
    const mesh = makeCube();
    instrument(mesh);
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    setMaskPos(mesh, [-1, -1, -1], 0.25);
    setMaskPos(mesh, [1, 1, 1], 0.75);
    tool.invert();
    assert.equal(maskPos(mesh, -1, -1, -1), 0.75);
    assert.equal(maskPos(mesh, 1, 1, 1), 0.25);
    assert.equal(maskPos(mesh, 1, -1, -1), 0);
    assert.deepEqual(main._rec, [['pushStateCustom'], 'render']);
    main._sm._cb();
    assert.equal(maskPos(mesh, -1, -1, -1), 0.25);
    assert.equal(maskPos(mesh, 1, 1, 1), 0.75);
    assert.deepEqual(main._rec, [['pushStateCustom'], 'render', 'render']);
  });

  it('invert with explicit meshState inverts that mesh but re-renders the current one', () => {
    const mesh = makeCube();
    const other = makeCube();
    instrument(mesh);
    instrument(other);
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    tool.invert(false, other);
    assert.deepEqual(Array.from({ length: 8 }, (_, i) => maskAt(other, i)), [0, 0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(Array.from({ length: 8 }, (_, i) => maskAt(mesh, i)), [1, 1, 1, 1, 1, 1, 1, 1]);
    assert.equal(mesh._counts.updateDuplicateColorsAndMaterials, 1);
    assert.equal(other._counts.updateDuplicateColorsAndMaterials, undefined);
  });
});

describe('Masking extract helpers', () => {
  it('invertFaces swaps corner 0 and 2 of every face', () => {
    const tool = new Masking(fakeMain(makeCube()));
    const f = new Uint32Array([0, 1, 2, 3, 4, 5, 6, TRI_INDEX]);
    tool.invertFaces(f);
    assert.deepEqual(Array.from(f), [2, 1, 0, 3, 6, 5, 4, TRI_INDEX]);
  });

  it('remapAndMirrorIndices: orig offset 0, mirror offset nbVerts, sentinel kept in first layers', () => {
    const tool = new Masking(fakeMain(makeCube()));
    const f = new Uint32Array([
      2, 0, 1, TRI_INDEX,
      3, 1, 2, 0,
      2, 0, 1, TRI_INDEX,
      3, 1, 2, 0,
      0, 1, 1, 0,
      1, 2, 2, 1
    ]);
    tool.remapAndMirrorIndices(f, 2, new Uint32Array([1, 2, 3]));
    assert.deepEqual(Array.from(f), [
      1, 0, 0, TRI_INDEX,
      2, 0, 1, 0,
      4, 3, 3, TRI_INDEX,
      5, 3, 4, 3,
      0, 0, 3, 3,
      0, 1, 4, 3
    ]);
  });

  it('remapAndMirrorIndices: sentinel in bridge segment becomes 0 (NaN written to Uint32)', () => {
    const tool = new Masking(fakeMain(makeCube()));
    const f = new Uint32Array([
      1, 2, 3, TRI_INDEX,
      1, 2, 3, TRI_INDEX,
      1, 2, TRI_INDEX, TRI_INDEX
    ]);
    tool.remapAndMirrorIndices(f, 1, new Uint32Array([1, 2, 3]));
    assert.deepEqual(Array.from(f), [0, 1, 2, TRI_INDEX, 3, 4, 5, TRI_INDEX, 0, 1, 0, 0]);
  });

  it('extractFaces quad thick=1: mirror layer + one bridge, all inverted, sentinel-free', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = 1.0;
    // face 0 is the x=-1 quad [0,1,2,3] in mesh indices
    setMaskPos(mesh, [-1, 1, -1], 0); // iv1 masked-in
    setMaskPos(mesh, [-1, -1, -1], 0); // iv2 masked-in
    const ef = tool.extractFaces(new Uint32Array([0]), new Uint32Array([0, 1, 2, 3]), 0.5);
    assert.deepEqual(Array.from(ef), [2, 1, 0, 3, 4, 5, 6, 7, 6, 2, 3, 7]);
  });

  it('extractFaces thickness=0: plain copy+remap, no mirror/bridge/invert', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = 0;
    const ef = tool.extractFaces(new Uint32Array([0]), new Uint32Array([0, 1, 2, 3]), 0.5);
    assert.deepEqual(Array.from(ef), [0, 1, 2, 3]);
  });

  it('extractFaces thickness<0: mirror+bridges created but faces NOT inverted', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = -2;
    setMaskPos(mesh, [-1, 1, -1], 0);
    setMaskPos(mesh, [-1, -1, -1], 0);
    const ef = tool.extractFaces(new Uint32Array([0]), new Uint32Array([0, 1, 2, 3]), 0.5);
    assert.deepEqual(Array.from(ef), [0, 1, 2, 3, 6, 5, 4, 7, 3, 2, 6, 7]);
  });

  it('extractFaces tri: mirror only when bridge conditions miss', () => {
    const mesh = makeTetra();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = 1.0;
    const mAr = mesh.getMaterials();
    mAr[0 * 3 + 2] = 0; mAr[1 * 3 + 2] = 0; mAr[2 * 3 + 2] = 1; mAr[3 * 3 + 2] = 1;
    const ef = tool.extractFaces(new Uint32Array([0]), new Uint32Array([0, 1, 2]), 0.5);
    assert.deepEqual(Array.from(ef), [2, 1, 0, TRI_INDEX, 3, 4, 5, TRI_INDEX]);
  });

  it('extractFaces capacity quirk: single face keeps orig+mirror+first bridge only (3*nbFaces slots)', () => {
    const mesh = makeTetra();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = 1.0;
    mesh.getMaterials().fill(1);
    const ef = tool.extractFaces(new Uint32Array([0]), new Uint32Array([0, 1, 2]), 0.5);
    assert.deepEqual(Array.from(ef), [2, 1, 0, TRI_INDEX, 3, 4, 5, TRI_INDEX, 3, 0, 1, 4]);
  });

  it('extractFaces clamp boundary is inclusive: mask == clamp counts as outside', () => {
    const mesh = makeTetra();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = 1.0;
    const mAr = mesh.getMaterials();
    mAr[0 * 3 + 2] = 0.4999; mAr[1 * 3 + 2] = 1; mAr[2 * 3 + 2] = 1;
    let ef = tool.extractFaces(new Uint32Array([0]), new Uint32Array([0, 1, 2]), 0.5);
    assert.deepEqual(Array.from(ef), [2, 1, 0, TRI_INDEX, 3, 4, 5, TRI_INDEX, 4, 1, 2, 5]);
    mAr[0 * 3 + 2] = 0.5;
    ef = tool.extractFaces(new Uint32Array([0]), new Uint32Array([0, 1, 2]), 0.5);
    assert.deepEqual(Array.from(ef), [2, 1, 0, TRI_INDEX, 3, 4, 5, TRI_INDEX, 3, 0, 1, 4]);
  });

  it('extractFaces: on-edge vertices count as outside even with mask 0', () => {
    const quad = new MeshStatic(gl);
    quad.setVertices(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]));
    quad.setFaces(new Uint32Array([0, 1, 2, 3]));
    prepare(quad);
    assert.deepEqual(Array.from(quad.getVerticesOnEdge()), [1, 1, 1, 1]);
    const tool = new Masking(fakeMain(quad));
    tool._thickness = 1.0;
    quad.getMaterials().fill(0);
    const ef = tool.extractFaces(new Uint32Array([0]), new Uint32Array([0, 1, 2, 3]), 0.5);
    assert.deepEqual(Array.from(ef), [2, 1, 0, 3, 4, 5, 6, 7, 4, 0, 1, 5]);
  });

  it('extractVertices: layer0 = world pos + unitNormal*0.01, layer1 += unitNormal*thickness', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = 1.0;
    const ev = tool.extractVertices(new Uint32Array([1, 4]));
    assert.deepEqual(round4(ev), [
      -1.0058, -1.0058, -1.0058,
      1.0058, -1.0058, -1.0058,
      -1.5831, -1.5831, -1.5831,
      1.5831, -1.5831, -1.5831
    ]);
  });

  it('extractVertices thickness=0: both layers identical (eps still applied)', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = 0;
    const ev = tool.extractVertices(new Uint32Array([1]));
    assert.deepEqual(round4(ev), [-1.0058, -1.0058, -1.0058, -1.0058, -1.0058, -1.0058]);
  });

  it('extractVertices thickness<0 flips the eps offset sign', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = -1;
    const ev = tool.extractVertices(new Uint32Array([1]));
    assert.deepEqual(round4(ev), [-0.9942, -0.9942, -0.9942, -0.4169, -0.4169, -0.4169]);
  });

  it('extractVertices under scaled matrix: positions transformed, normals unit-normalized', () => {
    const mesh = makeCube();
    const tool = new Masking(fakeMain(mesh));
    tool._thickness = 1.0;
    const mat = mesh.getMatrix();
    mat[0] = 2; mat[5] = 2; mat[10] = 2;
    const ev = tool.extractVertices(new Uint32Array([1]));
    assert.deepEqual(round4(ev), [-2.0058, -2.0058, -2.0058, -2.5831, -2.5831, -2.5831]);
  });
});

describe('Masking.extract end-to-end', () => {
  function extractScenario(thickness) {
    const mesh = makeCube();
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    tool._thickness = thickness;
    setMaskPos(mesh, [-1, -1, -1], 0);
    setMaskPos(mesh, [1, -1, -1], 0);
    tool.extract();
    return { mesh, main, tool };
  }

  it('empty mask (< 0.5 nowhere) returns without adding a mesh', () => {
    const mesh = makeCube();
    const main = fakeMain(mesh);
    const tool = new Masking(main);
    assert.equal(tool.extract(), undefined);
    assert.deepEqual(main._rec, []);
    setMaskPos(mesh, [-1, -1, -1], 0.5); // exactly at clamp: filter is strict <
    tool.extract();
    assert.deepEqual(main._rec, []);
  });

  it('thickness=1: adds 16-vert/12-face mesh, re-selects the source mesh', () => {
    const { mesh, main } = extractScenario(1.0);
    assert.deepEqual(main._rec, [['addNewMesh', 16, 12], ['setMesh', true]]);
    const nm = main._added;
    assert.equal(nm.getNbFaces(), 12);
    assert.deepEqual(Array.from(nm.getFaces()), [
      0, 1, 2, 3, 4, 5, 1, 0, 6, 2, 1, 5, 7, 0, 3, 8,
      9, 4, 0, 7, 8, 3, 2, 10, 10, 2, 6, 11, 12, 6, 5, 4,
      13, 11, 14, 9, 15, 10, 11, 13, 15, 13, 9, 7, 10, 15, 7, 8
    ]);
    assert.deepEqual(Array.from({ length: 16 }, (_, i) => maskAt(nm, i)),
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    // border smoothing (3x Smooth.smooth on bridge ring) moved verts
    assert.deepEqual(round4(nm.getVertices()), [
      -0.2671, -0.0961, 0.1733, -1.0058, -1.0058, -1.0058, -0.2671, 0.1733, -0.0961,
      -0.5364, 0.0628, 0.0628, 1.2223, 0.8265, 1.2223, 1.0058, -1.0058, -1.0058,
      1.2223, 1.2223, 0.8265, -0.0092, 0.0734, 0.4512, -0.5102, 0.1371, 0.1371,
      1.3666, 1.1152, 1.3666, -0.0092, 0.4512, 0.0734, 1.3666, 1.3666, 1.1152,
      1.0058, 1.0058, 1.0058, 0.874, 0.6367, 0.6367, 1.5831, 1.5831, 1.5831,
      0.0172, 0.2171, 0.2171
    ]);
    assert.ok(mesh !== nm);
  });

  it('thickness=0: single layer kept by topology compaction, dead layer stays as zero tail', () => {
    const { main } = extractScenario(0);
    assert.deepEqual(main._rec, [['addNewMesh', 8, 4], ['setMesh', true]]);
    const nm = main._added;
    assert.deepEqual(Array.from(nm.getFaces()), [0, 1, 2, 3, 1, 4, 5, 2, 1, 0, 6, 4, 4, 6, 7, 5]);
    const verts = nm.getVertices();
    assert.equal(verts.length, 48); // both layers allocated...
    assert.deepEqual(round4(verts.subarray(0, 24)), [
      -1.0058, 1.0058, -1.0058, -1.0058, -1.0058, -1.0058, -1.0058, -1.0058, 1.0058,
      -1.0058, 1.0058, 1.0058, 1.0058, -1.0058, -1.0058, 1.0058, -1.0058, 1.0058,
      1.0058, 1.0058, -1.0058, 1.0058, 1.0058, 1.0058
    ]);
    assert.deepEqual(Array.from(verts.subarray(24)), new Array(24).fill(0)); // ...but unreferenced layer zeroed by compaction
  });
});
