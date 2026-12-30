// Characterization tests for src/mesh/multiresolution/Multimesh.js —
// the multiresolution level stack (push/pop/shift levels, level
// navigation, low-render selection). Written against the public
// Multimesh API before its decomposition into MultimeshStack +
// MultimeshLevels + MultimeshRender, so the refactor must keep them
// green. RENDER_HINT is module-global state: tests save/restore it.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Mesh from '../src/mesh/Mesh.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import MeshResolution from '../src/mesh/multiresolution/MeshResolution.js';
import Multimesh from '../src/mesh/multiresolution/Multimesh.js';
import RenderData from '../src/mesh/RenderData.js';
import Subdivision from '../src/editing/Subdivision.js';

console.time = () => {};
console.timeEnd = () => {};

const fakeGl = {
  ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5, LINES: 6,
  createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, bufferSubData() {}, deleteBuffer() {}
};
const CUBE_V = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
const CUBE_F = [0,3,2,1, 4,5,6,7, 0,1,5,4, 1,2,6,5, 2,3,7,6, 3,0,4,7];

function makeMulti() {
  const src = new MeshStatic(null);
  src.setVertices(new Float32Array(CUBE_V));
  src.setFaces(new Uint32Array(CUBE_F));
  src.setRenderData(new RenderData(fakeGl));
  Mesh.OPTIMIZE = false;
  src.init();
  Mesh.OPTIMIZE = true;
  return new Multimesh(src);
}

const withHint = (hint, fn) => {
  const saved = Multimesh.RENDER_HINT;
  Multimesh.RENDER_HINT = hint;
  try { return fn(); } finally { Multimesh.RENDER_HINT = saved; }
};

describe('Multimesh construction and statics', () => {
  it('wraps the source mesh in one MeshResolution level, synced mesh data', () => {
    const mm = makeMulti();
    assert.equal(mm._meshes.length, 1);
    assert.ok(mm.getCurrentMesh() instanceof MeshResolution);
    assert.equal(mm._sel, 0);
    assert.equal(mm.getMeshData(), mm.getCurrentMesh().getMeshData());
    assert.equal(mm._indexBuffer.constructor.name, 'Buffer');
    assert.equal(mm._wireframeBuffer.constructor.name, 'Buffer');
  });

  it('exposes render-hint statics with RENDER_HINT defaulting to NONE (0)', () => {
    assert.equal(Multimesh.NONE, 0);
    assert.equal(Multimesh.SCULPT, 1);
    assert.equal(Multimesh.CAMERA, 2);
    assert.equal(Multimesh.PICKING, 3);
    assert.equal(Multimesh.RENDER_HINT, 0);
  });

  it('findIndexFromMesh returns the index or undefined', () => {
    const mm = makeMulti();
    mm.addLevel();
    assert.equal(mm.findIndexFromMesh(mm._meshes[0]), 0);
    assert.equal(mm.findIndexFromMesh(mm._meshes[1]), 1);
    assert.equal(mm.findIndexFromMesh({}), undefined);
  });
});

describe('Multimesh stack operations', () => {
  it('pushMesh selects the new top level', () => {
    const mm = makeMulti();
    const lvl = new MeshResolution(mm.getCurrentMesh());
    Subdivision.fullSubdivision(mm.getCurrentMesh(), lvl);
    lvl.initTopology();
    mm.pushMesh(lvl);
    assert.equal(mm._meshes.length, 2);
    assert.equal(mm._sel, 1);
    assert.equal(mm.getCurrentMesh(), lvl);
  });

  it('popMesh drops the top level and selects the new top', () => {
    const mm = makeMulti();
    mm.addLevel();
    mm.popMesh();
    assert.equal(mm._meshes.length, 1);
    assert.equal(mm._sel, 0);
  });

  it('shiftMesh drops the bottom level and selects 0', () => {
    const mm = makeMulti();
    mm.addLevel();
    mm.shiftMesh();
    assert.equal(mm._meshes.length, 1);
    assert.equal(mm._sel, 0);
  });

  it('unshiftMesh inserts at bottom then walks selection back to 0', () => {
    const mm = makeMulti();
    const extra = new MeshResolution(mm.getCurrentMesh(), true);
    mm.unshiftMesh(extra);
    assert.equal(mm._meshes.length, 2);
    assert.equal(mm._meshes[0], extra);
    assert.equal(mm._sel, 0); // setSelection(1) + lowerLevel()
    assert.equal(mm.getCurrentMesh(), extra);
  });

  it('deleteHigher truncates above the selection', () => {
    const mm = makeMulti();
    mm.addLevel(); mm.addLevel();
    mm.selectResolution(1);
    mm.deleteHigher();
    assert.equal(mm._meshes.length, 2);
    assert.equal(mm._sel, 1);
  });

  it('deleteLower drops levels below the selection and resets to 0', () => {
    const mm = makeMulti();
    mm.addLevel(); mm.addLevel();
    mm.deleteLower(); // sel is top (2)
    assert.equal(mm._meshes.length, 1);
    assert.equal(mm._sel, 0);
  });

  it('selectResolution/selectMesh walk levels via lower/higher', () => {
    const mm = makeMulti();
    mm.addLevel(); mm.addLevel();
    mm.selectResolution(0);
    assert.equal(mm._sel, 0);
    mm.selectMesh(mm._meshes[2]);
    assert.equal(mm._sel, 2);
    mm.selectResolution(1);
    assert.equal(mm._sel, 1);
    assert.equal(mm.getCurrentMesh(), mm._meshes[1]);
  });
});

describe('Multimesh level navigation', () => {
  it('addLevel subdivides the current top level (26 verts, 24 faces)', () => {
    const mm = makeMulti();
    const lvl = mm.addLevel();
    assert.equal(mm._meshes.length, 2);
    assert.equal(mm._sel, 1);
    assert.equal(lvl, mm.getCurrentMesh());
    assert.equal(lvl.getNbVertices(), 26);
    assert.equal(lvl.getNbFaces(), 24);
    // The base level's vertex mapping is cleared for the new level.
    assert.equal(mm._meshes[0].getVerticesMapping(), undefined);
  });

  it('addLevel is a no-op returning current mesh when selection is below top', () => {
    const mm = makeMulti();
    mm.addLevel(); mm.addLevel();
    mm.lowerLevel();
    const ret = mm.addLevel();
    assert.equal(ret, mm.getCurrentMesh());
    assert.equal(mm._meshes.length, 3);
  });

  it('lowerLevel/higherLevel stop at the stack boundaries', () => {
    const mm = makeMulti();
    assert.equal(mm.lowerLevel(), mm._meshes[0]);
    assert.equal(mm._sel, 0);
    assert.equal(mm.higherLevel(), mm._meshes[0]);
    assert.equal(mm._sel, 0);
    mm.addLevel();
    assert.equal(mm.higherLevel(), mm._meshes[1]); // already top
    assert.equal(mm._sel, 1);
    assert.equal(mm.lowerLevel(), mm._meshes[0]);
    assert.equal(mm._sel, 0);
    assert.equal(mm.higherLevel(), mm._meshes[1]);
    assert.equal(mm._sel, 1);
  });
});

describe('Multimesh.getLowIndexRender', () => {
  it('returns the selection itself when levels are small', () => {
    const mm = makeMulti();
    assert.equal(mm.getLowIndexRender(), 0);
    mm.addLevel();
    assert.equal(mm.getLowIndexRender(), 1);
  });

  it('falls to a lower level when the current exceeds 500k triangles', () => {
    const mm = makeMulti();
    mm.addLevel();
    mm._meshes[1].getNbTriangles = () => 600000;
    assert.equal(mm.getLowIndexRender(), 0);
  });

  it('evenMapping below returns the level above it (sel + 1)', () => {
    const mm = makeMulti();
    mm.addLevel();
    mm._meshes[1].getNbTriangles = () => 600000;
    mm._meshes[0].setEvenMapping(true);
    assert.equal(mm.getLowIndexRender(), 1);
  });

  it('evenMapping on the current level keeps the selection', () => {
    const mm = makeMulti();
    mm.addLevel();
    mm._meshes[1].setEvenMapping(true);
    assert.equal(mm.getLowIndexRender(), 1);
  });
});

describe('Multimesh low-render dispatch', () => {
  // Two levels, top stubbed huge so the low index (0) differs from sel (1).
  const makeLowCandidate = () => {
    const mm = makeMulti();
    mm.addLevel();
    mm._meshes[1].getNbTriangles = () => 600000;
    return mm;
  };

  it('_canUseLowRender matrix over RENDER_HINT and caller identity', () => {
    const mm = makeLowCandidate();
    const other = { getMesh: () => null };
    const self = { getMesh: () => mm };
    withHint(Multimesh.NONE, () => assert.equal(mm._canUseLowRender(other), false));
    withHint(Multimesh.PICKING, () => assert.equal(mm._canUseLowRender(other), false));
    withHint(Multimesh.SCULPT, () => {
      assert.equal(mm._canUseLowRender(other), true);
      assert.equal(mm._canUseLowRender(self), false);
    });
    withHint(Multimesh.CAMERA, () => {
      assert.equal(mm._canUseLowRender(self), true);
      assert.equal(mm._canUseLowRender(other), true);
    });
    assert.equal(Multimesh.RENDER_HINT, 0); // restored
  });

  it('_canUseLowRender is false for UV shader and when low == sel', () => {
    const mm = makeLowCandidate();
    const other = { getMesh: () => null };
    withHint(Multimesh.SCULPT, () => {
      mm._renderData._shaderType = 4; // Enums.Shader.UV
      assert.equal(mm._canUseLowRender(other), false);
      mm._renderData._shaderType = 5; // MATCAP
      mm._meshes[1].getNbTriangles = () => 10;
      assert.equal(mm._canUseLowRender(other), false); // low index == sel
    });
  });

  it('_renderLow swaps selection + index buffer for the draw, then restores', () => {
    const mm = makeLowCandidate();
    const rd = mm.getRenderData();
    const origIndex = rd._indexBuffer;
    const origRender = Mesh.prototype.render;
    let seenSel = -1, seenIndex = null;
    Mesh.prototype.render = function () {
      seenSel = this._sel;
      seenIndex = this.getRenderData()._indexBuffer;
    };
    try {
      mm._renderLow({});
    } finally {
      Mesh.prototype.render = origRender;
    }
    assert.equal(seenSel, 0);
    assert.equal(seenIndex, mm._indexBuffer);
    assert.equal(mm._sel, 1);
    assert.equal(rd._indexBuffer, origIndex);
  });

  it('_renderWireframeLow swaps selection + wireframe buffer, then restores', () => {
    const mm = makeLowCandidate();
    const rd = mm.getRenderData();
    const origWire = rd._wireframeBuffer;
    const origRender = Mesh.prototype.renderWireframe;
    let seenSel = -1, seenWire = null;
    Mesh.prototype.renderWireframe = function () {
      seenSel = this._sel;
      seenWire = this.getRenderData()._wireframeBuffer;
    };
    try {
      mm._renderWireframeLow({});
    } finally {
      Mesh.prototype.renderWireframe = origRender;
    }
    assert.equal(seenSel, 0);
    assert.equal(seenWire, mm._wireframeBuffer);
    assert.equal(mm._sel, 1);
    assert.equal(rd._wireframeBuffer, origWire);
  });

  it('render/renderWireframe dispatch through _canUseLowRender', () => {
    const mm = makeMulti();
    let low = 0, lowW = 0;
    mm._renderLow = () => low++;
    mm._renderWireframeLow = () => lowW++;
    const origRender = Mesh.prototype.render;
    const origWire = Mesh.prototype.renderWireframe;
    let sup = 0, supW = 0;
    Mesh.prototype.render = () => sup++;
    Mesh.prototype.renderWireframe = () => supW++;
    try {
      mm._canUseLowRender = () => true;
      mm.render({});
      mm.renderWireframe({});
      mm._canUseLowRender = () => false;
      mm.render({});
      mm.renderWireframe({});
    } finally {
      Mesh.prototype.render = origRender;
      Mesh.prototype.renderWireframe = origWire;
    }
    assert.equal(low, 1);
    assert.equal(lowW, 1);
    assert.equal(sup, 1);
    assert.equal(supW, 1);
  });
});
