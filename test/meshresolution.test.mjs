// Characterization tests for src/mesh/multiresolution/MeshResolution.js
// — one level of a multiresolution stack: partial (positions-only)
// subdivision between levels, detail-vector analysis/synthesis, and
// vertex-mapping transfer. Written against the public MeshResolution
// API before its decomposition into MeshResolutionTransfer +
// MeshResolutionDetails, so the refactor must keep them green.
//
// Base mesh is a properly wound cube (8 verts, 6 quads, 12 edges), so
// one subdivision level has 8 + 12 + 6 = 26 vertices.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Mesh from '../src/mesh/Mesh.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import MeshResolution from '../src/mesh/multiresolution/MeshResolution.js';
import Subdivision from '../src/editing/Subdivision.js';

const CUBE_V = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
const CUBE_F = [0,3,2,1, 4,5,6,7, 0,1,5,4, 1,2,6,5, 2,3,7,6, 3,0,4,7];
const NB_UP = 26;

function cubeMesh(scale = 1) {
  const m = new MeshStatic(null);
  m.setVertices(new Float32Array(CUBE_V.map(x => x * scale)));
  m.setFaces(new Uint32Array(CUBE_F));
  Mesh.OPTIMIZE = false;
  m.init();
  Mesh.OPTIMIZE = true;
  return m;
}

// Upper level built the way Multimesh.addLevel does it.
function makeUp() {
  const base = cubeMesh();
  const up = new MeshResolution(base, false);
  Subdivision.fullSubdivision(base, up);
  up.initTopology();
  up.updateGeometry();
  return up;
}

// Down-level partial subdivision output arrays (no mapping).
function partialArrays(down) {
  const sv = new Float32Array(NB_UP * 3);
  const sc = new Float32Array(NB_UP * 3);
  const sm = new Float32Array(NB_UP * 3);
  down.computePartialSubdivision(sv, sc, sm, NB_UP);
  return { sv, sc, sm };
}

const approx3 = (a, i, expected) => {
  for (let k = 0; k < 3; k++)
    assert.ok(Math.abs(a[i * 3 + k] - expected[k]) < 1e-5,
      `idx ${i * 3 + k}: ${a[i * 3 + k]} != ${expected[k]}`);
};

describe('MeshResolution construction and accessors', () => {
  it('fresh level: null details/mapping, evenMapping false, id copied', () => {
    const src = cubeMesh();
    const lvl = new MeshResolution(src);
    assert.equal(lvl._detailsXYZ, null);
    assert.equal(lvl._detailsRGB, null);
    assert.equal(lvl._detailsPBR, null);
    assert.equal(lvl.getVerticesMapping(), null);
    assert.equal(lvl.getEvenMapping(), false);
    assert.equal(lvl.getID(), src.getID());
    assert.equal(lvl.getRenderData(), src.getRenderData());
    assert.equal(lvl.getTransformData(), src.getTransformData());
    assert.notEqual(lvl.getMeshData(), src.getMeshData());
  });

  it('keepMesh=true shares the source mesh data', () => {
    const src = cubeMesh();
    const lvl = new MeshResolution(src, true);
    assert.equal(lvl.getMeshData(), src.getMeshData());
  });

  it('optimize() is a no-op returning undefined', () => {
    const lvl = new MeshResolution(cubeMesh());
    assert.equal(lvl.optimize(), undefined);
  });

  it('mapping accessors round-trip', () => {
    const lvl = new MeshResolution(cubeMesh());
    lvl.setEvenMapping(true);
    assert.equal(lvl.getEvenMapping(), true);
    lvl.setEvenMapping(false);
    assert.equal(lvl.getEvenMapping(), false);
    const vm = new Uint32Array([3, 2, 1]);
    lvl.setVerticesMapping(vm);
    assert.equal(lvl.getVerticesMapping(), vm);
  });
});

describe('copyDataFromHigherRes', () => {
  it('non-even mapping: down receives the first nbVertices*3 of up', () => {
    const down = new MeshResolution(cubeMesh(), true);
    const up = cubeMesh(2);
    down.copyDataFromHigherRes(up);
    assert.deepEqual([...down.getVertices()], [...up.getVertices().subarray(0, 24)]);
    assert.deepEqual([...down.getColors()], [...up.getColors().subarray(0, 24)]);
    assert.deepEqual([...down.getMaterials()], [...up.getMaterials().subarray(0, 24)]);
  });

  it('even mapping: gathers through the vertex mapping', () => {
    const down = new MeshResolution(cubeMesh(), true);
    down.setEvenMapping(true);
    down.setVerticesMapping(new Uint32Array([7, 6, 5, 4, 3, 2, 1, 0]));
    const up = cubeMesh(2);
    down.copyDataFromHigherRes(up);
    assert.deepEqual([...down.getVertices().subarray(0, 3)], [...up.getVertices().subarray(21, 24)]);
    assert.deepEqual([...down.getVertices().subarray(21, 24)], [...up.getVertices().subarray(0, 3)]);
  });
});

describe('computePartialSubdivision', () => {
  it('no mapping: smoothed evens and odd vertices (Catmull-Clark)', () => {
    const down = new MeshResolution(cubeMesh(), true);
    const { sv, sc } = partialArrays(down);
    approx3(sv, 0, [-0.555556, -0.555556, -0.555556]); // smoothed corner
    approx3(sv, 8, [-0.75, 0, -0.75]); // first odd (edge) vertex
    assert.deepEqual([...sc.subarray(0, 3)], [1, 1, 1]);
  });

  it('LINEAR mode: even vertices stay at their original positions', () => {
    const down = new MeshResolution(cubeMesh(), true);
    const sv = new Float32Array(NB_UP * 3);
    const sc = new Float32Array(NB_UP * 3);
    const sm = new Float32Array(NB_UP * 3);
    Subdivision.LINEAR = true;
    try {
      down.computePartialSubdivision(sv, sc, sm, NB_UP);
    } finally {
      Subdivision.LINEAR = false;
    }
    assert.deepEqual([...sv.subarray(0, 3)], CUBE_V.slice(0, 3));
    assert.deepEqual([...sv.subarray(3, 6)], CUBE_V.slice(3, 6));
  });

  it('mapping + evenMapping=false: even block copied straight, tail remapped', () => {
    const down = new MeshResolution(cubeMesh(), true);
    const ref = partialArrays(down);
    const tailMap = new Uint32Array(NB_UP);
    for (let i = 0; i < 8; i++) tailMap[i] = i;
    for (let i = 8; i < NB_UP; i++) tailMap[i] = 8 + ((i - 8) * 7) % 18;
    down.setVerticesMapping(tailMap);
    const out = partialArrays(down);
    assert.deepEqual([...out.sv.subarray(0, 24)], [...ref.sv.subarray(0, 24)]);
    for (let i = 8; i < NB_UP; i++) {
      const dst = tailMap[i] * 3, srcI = i * 3;
      assert.deepEqual([...out.sv.subarray(dst, dst + 3)], [...ref.sv.subarray(srcI, srcI + 3)],
        `tail slot ${i}`);
    }
  });

  it('mapping + evenMapping=true: every vertex placed through the mapping', () => {
    const down = new MeshResolution(cubeMesh(), true);
    const ref = partialArrays(down);
    const revMap = new Uint32Array(NB_UP);
    for (let i = 0; i < NB_UP; i++) revMap[i] = NB_UP - 1 - i;
    down.setVerticesMapping(revMap);
    down.setEvenMapping(true);
    const out = partialArrays(down);
    for (let i = 0; i < NB_UP; i++) {
      const dst = revMap[i] * 3, srcI = i * 3;
      assert.deepEqual([...out.sv.subarray(dst, dst + 3)], [...ref.sv.subarray(srcI, srcI + 3)],
        `slot ${i}`);
    }
  });
});

describe('computeDetails', () => {
  it('stores local-frame detail deltas for perturbed vertices', () => {
    const up = makeUp();
    const down = new MeshResolution(cubeMesh(), true);
    const { sv, sc, sm } = partialArrays(down);
    up.getVertices()[0] += 0.3;
    up.getVertices()[1] += 0.2;
    up.getColors()[0] = 0.9;
    up.computeDetails(sv, sc, sm, NB_UP);
    assert.equal(up._detailsXYZ.length, NB_UP * 3);
    assert.equal(up._detailsRGB.length, NB_UP * 3);
    assert.equal(up._detailsPBR.length, NB_UP * 3);
    approx3(up._detailsXYZ, 0, [-0.288675, 0.040825, 0.212132]);
    assert.deepEqual([...up._detailsXYZ.subarray(3, 9)], [0, 0, 0, 0, 0, 0]);
    assert.equal(Math.round(up._detailsRGB[0] * 1e6) / 1e6, -0.1);
    assert.deepEqual([...up._detailsPBR.subarray(0, 3)], [0, 0, 0]);
  });
});

describe('applyDetails', () => {
  function zeroDetails(up) {
    up._detailsXYZ = new Float32Array(NB_UP * 3);
    up._detailsRGB = new Float32Array(NB_UP * 3);
    up._detailsPBR = new Float32Array(NB_UP * 3);
  }

  it('zero details leave the mesh untouched', () => {
    const up = makeUp();
    zeroDetails(up);
    const v = new Float32Array(up.getVertices());
    const c = new Float32Array(up.getColors());
    const m = new Float32Array(up.getMaterials());
    up.applyDetails();
    assert.deepEqual([...up.getVertices()], [...v]);
    assert.deepEqual([...up.getColors()], [...c]);
    assert.deepEqual([...up.getMaterials()], [...m]);
  });

  it('normal-direction detail displaces along the vertex normal', () => {
    const up = makeUp();
    zeroDetails(up);
    for (let i = 0; i < NB_UP * 3; i += 3) up._detailsXYZ[i] = 0.1;
    const before = new Float32Array(up.getVertices());
    const normals = new Float32Array(up.getNormals());
    up.applyDetails();
    for (const vi of [0, 5, 17]) {
      const j = vi * 3;
      const d = [up.getVertices()[j] - before[j], up.getVertices()[j + 1] - before[j + 1], up.getVertices()[j + 2] - before[j + 2]];
      const n = [normals[j], normals[j + 1], normals[j + 2]];
      const nLen = Math.hypot(...n);
      assert.ok(nLen > 0);
      const dot = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / nLen;
      assert.ok(Math.abs(dot - 0.1) < 1e-4, `vert ${vi} normal displacement ${dot}`);
      assert.ok(Math.abs(Math.hypot(...d) - 0.1) < 1e-4, `vert ${vi} |disp| ${Math.hypot(...d)}`);
    }
  });

  it('color/material deltas are clamped to [0, 1]', () => {
    const up = makeUp();
    zeroDetails(up);
    up._detailsRGB[0] = 5;
    up._detailsRGB[1] = -5;
    up._detailsPBR[2] = -5;
    up.applyDetails();
    assert.equal(up.getColors()[0], 1);
    assert.equal(up.getColors()[1], 0);
    assert.equal(up.getMaterials()[2], 0);
  });

  it('zero normal: vertex position skipped but colors still applied', () => {
    const up = makeUp();
    zeroDetails(up);
    up._detailsXYZ[0] = 0.05;
    up._detailsRGB[0] = -0.5;
    up.getNormals()[0] = up.getNormals()[1] = up.getNormals()[2] = 0;
    const v0 = [...up.getVertices().subarray(0, 3)];
    up.applyDetails();
    assert.deepEqual([...up.getVertices().subarray(0, 3)], v0);
    assert.equal(Math.round(up.getColors()[0] * 1e6) / 1e6, 0.5);
  });
});

describe('lowerAnalysis / higherSynthesis round-trip', () => {
  it('lower then higher reconstructs the upper level (drift < 1e-6)', () => {
    const down = new MeshResolution(cubeMesh(), true);
    const up = makeUp();
    up.getVertices()[0] += 0.11;
    up.getVertices()[5] -= 0.07;
    up.getVertices()[40] += 0.05;
    const origUp = new Float32Array(up.getVertices());
    down.lowerAnalysis(up);
    assert.ok(up._detailsXYZ !== null && up._detailsXYZ.length === NB_UP * 3);
    // Non-even copy: down now holds the first 8 upper vertices verbatim.
    assert.deepEqual([...down.getVertices().subarray(0, 24)], [...origUp.subarray(0, 24)]);
    up.higherSynthesis(down);
    let drift = 0;
    for (let i = 0; i < origUp.length; i++)
      drift = Math.max(drift, Math.abs(origUp[i] - up.getVertices()[i]));
    assert.ok(drift < 1e-6, `round-trip drift ${drift}`);
  });
});
