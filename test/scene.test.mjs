// Characterization tests for src/Scene.js: selection state machine,
// bounding-box math, mesh list operations, primitive creation,
// loadScene dispatch, render scheduling and the multipass draw calls,
// resize/WebGL init wiring, and start() composition.
// Written against the original monolith before decomposition, so the
// refactor must keep them green.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mat4 } from 'gl-matrix';
import Scene from '../src/Scene.js';
import Import from '../src/files/Import.js';
import ImportOBJ from '../src/files/ImportOBJ.js';
import Picking from '../src/math3d/Picking.js';
import RenderData from '../src/mesh/RenderData.js';
import Enums from '../src/misc/Enums.js';
import Subdivision from '../src/editing/Subdivision.js';
import FrameProfiler from '../src/render/FrameProfiler.js';

const tetraOBJ = [
  'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
  'f 1 2 3', 'f 1 2 4', 'f 1 3 4', 'f 2 3 4'
].join('\n');

// Fake GL: uppercase names resolve to stable numeric codes, methods are
// recorders. getSupportedExtensions/getExtension are special-cased so
// WebGLCaps sees an extension-less context.
function proxyGl(rec = []) {
  const codes = new Map();
  return new Proxy({}, {
    get: (t, p) => {
      if (typeof p !== 'string') return undefined;
      if (p === p.toUpperCase()) {
        if (!codes.has(p)) codes.set(p, codes.size + 1);
        return codes.get(p);
      }
      if (p === 'getSupportedExtensions') return () => [];
      if (p === 'getExtension') return () => null;
      return (...a) => { rec.push([p, ...a]); return undefined; };
    },
    set: () => true
  });
}

function base() {
  const app = Object.create(Scene.prototype);
  app._meshes = [];
  app._selectMeshes = [];
  app._mesh = null;
  app._rec = [];
  app._gui = {
    updateMesh: () => app._rec.push('gui.updateMesh'),
    addAlphaOptions: () => {},
    initGui: () => {}
  };
  app._stateManager = {
    pushes: [],
    pushStateAdd(x) { this.pushes.push(x); },
    pushStateRemove() {},
    reset() {}
  };
  app.render = () => app._rec.push('render');
  return app;
}

function fakeMesh(id, box, opts = {}) {
  return {
    _id: id,
    getID() { return this._id; },
    isVisible() { return opts.visible !== false; },
    computeWorldBound() { return box; },
    isTransparent() { return !!opts.transparent; },
    getDepth() { return opts.depth || 0; },
    getMatrix() { return this._m || (this._m = mat4.create()); },
    render() {},
    renderWireframe() {},
    renderFlatColor() {}
  };
}

const approx = (a) => Array.from(a).map((x) => Math.round(x * 1e5) / 1e5);

describe('Scene constructor defaults', () => {
  it('pins field defaults under the Node stubs (timers neutered)', () => {
    const realSI = globalThis.setInterval;
    globalThis.setInterval = () => 4242;
    try {
      const app = new Scene();
      assert.equal(app._cameraSpeed, 0.25);
      assert.deepEqual(
        [app._torusLength, app._torusWidth, app._torusRadius, app._torusRadial, app._torusTubular],
        [0.5, 0.1, Math.PI * 2, 32, 128]);
      assert.deepEqual(app._meshes, []);
      assert.equal(app._mesh, null);
      assert.equal(app._vertexSRGB, true);
      assert.equal(app._preventRender, false);
      assert.equal(app._drawFullScene, false);
      assert.equal(app._focusGui, false);
      assert.equal(app._pixelRatio, 1);
      assert.equal(app._gl, null);
      assert.equal(app._sculptManager, null);
      assert.ok(app._camera && app._picking && app._pickingSym);
      assert.equal(app._showGrid, true);
      assert.equal(app._showContour, false);
      assert.equal(app._autoMatrix, false);
      // getters return the live fields
      assert.equal(app.getMeshes(), app._meshes);
      assert.equal(app.getMesh(), null);
      assert.equal(app.getSelectedMeshes(), app._selectMeshes);
      assert.equal(app.getCamera(), app._camera);
      assert.equal(app.getPicking(), app._picking);
      assert.equal(app.getPickingSymmetry(), app._pickingSym);
      assert.equal(app.getStateManager(), app._stateManager);
      assert.equal(app.getGui(), app._gui);
    } finally {
      globalThis.setInterval = realSI;
    }
  });
});

describe('Scene selection (setOrUnsetMesh / setMesh)', () => {
  it('single-select replaces; multi-select toggles with first-remaining fallback', () => {
    const app = base();
    const a = fakeMesh(1);
    const b = fakeMesh(2);
    const c = fakeMesh(3);
    const ids = () => app._selectMeshes.map((m) => m._id);

    app.setOrUnsetMesh(a);
    assert.deepEqual([ids(), app._mesh._id], [[1], 1]);

    app.setOrUnsetMesh(b, true);
    assert.deepEqual([ids(), app._mesh._id], [[1, 2], 2]);

    // toggling off while >1 selected falls back to the first remaining
    app.setOrUnsetMesh(b, true);
    assert.deepEqual([ids(), app._mesh._id], [[1], 1]);

    // toggling the only selected mesh keeps it (length > 1 guard)
    app.setOrUnsetMesh(a, true);
    assert.deepEqual([ids(), app._mesh._id], [[1], 1]);

    app.setOrUnsetMesh(null);
    assert.deepEqual([app._selectMeshes.length, app._mesh], [0, null]);

    app.setMesh(c);
    assert.deepEqual([ids(), app._mesh._id], [[3], 3]);

    // every call reports to the gui and schedules a render
    assert.equal(app._rec.filter((r) => r === 'gui.updateMesh').length, 6);
    assert.equal(app._rec.filter((r) => r === 'render').length, 6);
  });
});

describe('Scene bounding boxes', () => {
  it('empty and all-invisible inputs keep the inverted sentinel box', () => {
    const app = base();
    const sentinel = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    assert.deepEqual(app.computeBoundingBoxMeshes([]), sentinel);
    assert.deepEqual(
      app.computeBoundingBoxMeshes([fakeMesh(1, [0, 0, 0, 1, 1, 1], { visible: false })]),
      sentinel);
  });

  it('unions visible mesh boxes, skipping invisible ones', () => {
    const app = base();
    const box = app.computeBoundingBoxMeshes([
      fakeMesh(1, [-1, 0, 2, 3, 4, 5]),
      fakeMesh(2, [0, -2, 1, 1, 9, 3]),
      fakeMesh(3, [-9, -9, -9, 9, 9, 9], { visible: false })
    ]);
    assert.deepEqual(box, [-1, -2, 1, 3, 9, 5]);
  });

  it('computeRadiusFromBoundingBox is half the diagonal', () => {
    const app = base();
    assert.equal(app.computeRadiusFromBoundingBox([0, 0, 0, 3, 4, 0]), 2.5);
  });

  it('computeBoundingBoxScene feeds meshes + grid copy to the sculpt manager hook', () => {
    const app = base();
    app._grid = fakeMesh(90, [10, 10, 10, 12, 12, 12]);
    app._meshes = [fakeMesh(1, [0, 0, 0, 1, 1, 1])];
    let seenIds = null;
    app._sculptManager = {
      addSculptToScene(scene) {
        seenIds = scene.map((m) => m._id);
        scene.push(fakeMesh(91, [-5, -5, -5, -4, -4, -4]));
      }
    };
    assert.deepEqual(app.computeBoundingBoxScene(), [-5, -5, -5, 12, 12, 12]);
    assert.deepEqual(seenIds, [1, 90]); // meshes slice, then grid appended
  });

  it('normalizeAndCenterMeshes premultiplies scale-about-center', () => {
    const app = base();
    const m = fakeMesh(1, [-1, -2, -3, 3, 2, 5]);
    app.normalizeAndCenterMeshes([m]);
    // diagonal sqrt(4^2+4^2+8^2) = sqrt(96); scale = 100/sqrt(96)
    assert.deepEqual(approx(m._m), [
      10.20621, 0, 0, 0, 0, 10.20621, 0, 0, 0, 0, 10.20621, 0, -10.20621, 0, -10.20621, 1
    ]);
  });
});

describe('Scene mesh list operations', () => {
  it('getIndexMesh matches by identity, falls back to getID, -1 when absent', () => {
    const app = base();
    const a = fakeMesh(7);
    app._meshes = [fakeMesh(1), a];
    app._selectMeshes = [a];
    assert.equal(app.getIndexMesh(a), 1);
    assert.equal(app.getIndexMesh(fakeMesh(7)), 1); // different object, same id
    assert.equal(app.getIndexMesh(fakeMesh(99)), -1);
    assert.equal(app.getIndexMesh(a, true), 0);
    assert.equal(app.getIndexSelectMesh(fakeMesh(99)), -1);
  });

  it('replaceMesh swaps in place and re-selects only when replacing the current mesh', () => {
    const app = base();
    const mk = (id) => fakeMesh(id);
    const a = mk(1);
    const b = mk(2);
    app._meshes = [a, b];
    app.setOrUnsetMesh(b);

    app.replaceMesh(a, mk(3));
    assert.deepEqual(app._meshes.map((m) => m._id), [3, 2]);
    assert.equal(app._mesh._id, 2);
    assert.deepEqual(app._selectMeshes.map((m) => m._id), [2]);

    const bNew = mk(22);
    app.replaceMesh(b, bNew);
    assert.deepEqual(app._meshes.map((m) => m._id), [3, 22]);
    assert.equal(app._mesh, bNew);
    assert.deepEqual(app._selectMeshes.map((m) => m._id), [22]);

    app.replaceMesh(mk(99), mk(100));
    assert.deepEqual(app._meshes.map((m) => m._id), [3, 22]);
    assert.equal(app._mesh, bNew);
  });

  it('deleteCurrentSelection removes meshes before pushing the remove state', () => {
    const app = base();
    const a = fakeMesh(1);
    const b = fakeMesh(2);
    app._meshes = [a, b, fakeMesh(3)];
    app._selectMeshes = [a];
    app._mesh = a;
    const seen = [];
    app._stateManager.pushStateRemove = (sel) => {
      seen.push({ selIds: sel.map((m) => m._id), meshesLen: app._meshes.length, selLen: app._selectMeshes.length });
    };
    app.deleteCurrentSelection();
    // at push time: meshes already spliced (2), selection not yet cleared (1)
    assert.deepEqual(seen, [{ selIds: [1], meshesLen: 2, selLen: 1 }]);
    assert.deepEqual(app._meshes.map((m) => m._id), [2, 3]);
    assert.equal(app._selectMeshes.length, 0);
    assert.equal(app._mesh, null);
  });

  it('deleteCurrentSelection is a no-op without a current mesh', () => {
    const app = base();
    app._meshes = [fakeMesh(1)];
    app.deleteCurrentSelection();
    assert.equal(app._meshes.length, 1);
    assert.deepEqual(app._rec, []);
  });

  it('clearScene resets state/camera/selection and the action after re-render', () => {
    const app = base();
    app._meshes = [fakeMesh(1), fakeMesh(2)];
    app._action = 5;
    let actionDuringRender = 'unset';
    app.render = () => { actionDuringRender = app._action; };
    const order = [];
    app._stateManager.reset = () => order.push('sm.reset');
    app._camera = { resetView: () => order.push('cam.resetView') };
    app.clearScene();
    assert.deepEqual(order, ['sm.reset', 'cam.resetView']);
    assert.equal(actionDuringRender, 5); // _action reset happens after setMesh's render
    assert.equal(app._action, Enums.Action.NOTHING);
    assert.equal(app._meshes.length, 0);
    assert.equal(app._mesh, null);
    assert.equal(app._selectMeshes.length, 0);
  });

  it('addNewMesh pushes, records undo and selects', () => {
    const app = base();
    const m = fakeMesh(1);
    const ret = app.addNewMesh(m);
    assert.equal(ret, m);
    assert.deepEqual(app._meshes, [m]);
    assert.equal(app._stateManager.pushes[0], m);
    assert.equal(app._mesh, m);
    assert.deepEqual(app._selectMeshes, [m]);
  });

  it('duplicateSelection copies each selected mesh and re-selects the originals', () => {
    const gl = proxyGl();
    const [src] = ImportOBJ.importOBJ(tetraOBJ, gl);
    src.init();
    const app = base();
    app._meshes = [src];
    app._selectMeshes = [src];
    app._mesh = src;
    app.duplicateSelection();
    assert.equal(app._meshes.length, 2);
    const copy = app._meshes[1];
    assert.equal(copy.constructor.name, 'MeshStatic');
    assert.equal(copy.getNbVertices(), src.getNbVertices());
    assert.equal(copy.getNbFaces(), src.getNbFaces());
    assert.equal(app._stateManager.pushes.length, 1);
    assert.equal(app._mesh, src); // final setMesh(original)
    assert.deepEqual(app._selectMeshes, [src]);
  });
});

describe('Scene primitive creation', () => {
  it('subdivideClamp grows levels to >= 50000 faces, keeps last 4, restores LINEAR', () => {
    const app = base();
    const linearDuring = [];
    const fake = {
      faces: 10,
      _meshes: [0, 1, 2, 3, 4, 5],
      _sel: -1,
      getNbFaces() { return this.faces; },
      addLevel() {
        linearDuring.push(Subdivision.LINEAR);
        this.faces *= 4;
        this._meshes.push(this._meshes.length);
      }
    };
    app.subdivideClamp(fake, true);
    assert.equal(fake.faces, 163840); // 10 * 4^7, first value >= 50000
    assert.equal(fake._meshes.length, 9); // 6 + 7 levels, first 4 spliced off
    assert.equal(fake._sel, 8);
    assert.deepEqual(linearDuring, [true, true, true, true, true, true, true]);
    assert.equal(Subdivision.LINEAR, false);
  });

  it('addSphere/addCube/addCylinder normalize, scale (cube/cylinder 0.7) and clamp', () => {
    const gl = proxyGl();
    const scales = {};
    const clampArgs = {};
    for (const [name, call] of [['sphere', 'addSphere'], ['cube', 'addCube'], ['cylinder', 'addCylinder']]) {
      const app = base();
      app._gl = gl;
      app.subdivideClamp = (mesh, linear) => {
        clampArgs[name] = linear;
        scales[name] = mesh.getMatrix()[0];
      };
      const mesh = app[call]();
      assert.equal(app._meshes.length, 1);
      assert.equal(app._meshes[0], mesh);
      assert.equal(app._mesh, mesh);
    }
    assert.equal(clampArgs.sphere, undefined);
    assert.equal(clampArgs.cube, true);
    assert.equal(clampArgs.cylinder, undefined);
    // sphere/cube share the unit-cube primitive: normalize gives
    // 100/sqrt(3); cube then scales by 0.7. Cylinder primitive has a
    // sqrt(6) diagonal, so its normalized scale differs before the 0.7.
    assert.ok(Math.abs(scales.sphere - 100 / Math.sqrt(3)) < 1e-4); // float32 matrix storage
    assert.ok(Math.abs(scales.cube / scales.sphere - 0.7) < 1e-6);
    assert.ok(Math.abs(scales.cylinder - 0.7 * 100 / Math.sqrt(6)) < 1e-4);
  });

  it('addTorus(preview) only sets the wireframe preview mesh scaled to 0.3*SCALE', () => {
    const app = base();
    app._gl = proxyGl();
    app._torusLength = 0.5;
    app._torusWidth = 0.1;
    app._torusRadius = Math.PI * 2;
    app._torusRadial = 32;
    app._torusTubular = 128;
    const ret = app.addTorus(true);
    assert.equal(ret, undefined);
    assert.ok(app._meshPreview);
    assert.equal(app._meshPreview.getShowWireframe(), true);
    assert.equal(app._meshPreview.getMatrix()[0], 30);
    assert.equal(app._meshes.length, 0);
  });

  it('addTorus() clamps and adds a real mesh', () => {
    const app = base();
    app._gl = proxyGl();
    app._torusLength = 0.5;
    app._torusWidth = 0.1;
    app._torusRadius = Math.PI * 2;
    app._torusRadial = 32;
    app._torusTubular = 128;
    const clampCalls = [];
    app.subdivideClamp = (mesh, linear) => clampCalls.push(linear);
    app.addTorus(false);
    assert.equal(app._meshes.length, 1);
    assert.equal(app._mesh, app._meshes[0]);
    assert.deepEqual(clampCalls, [undefined]);
    assert.ok(!app._meshPreview);
  });
});

describe('Scene.loadScene', () => {
  const colorCols = [0.25, 0.5, 0.75, 0.1, 0.2, 0.3, 0.9, 0.8, 0.7, 0.0, 1.0, 0.5];
  const sortedTriples = (arr) => {
    const a = Array.from(arr).map((x) => Math.round(x * 1e4) / 1e4);
    const triples = [];
    for (let i = 0; i < a.length; i += 3) triples.push(a.slice(i, i + 3).join(','));
    return triples.sort();
  };

  function loadApp(importer) {
    const app = base();
    app._gl = proxyGl();
    app._vertexSRGB = true;
    app._autoMatrix = false;
    app.resetCalls = [];
    app.resetCameraMeshes = (m) => app.resetCalls.push(m);
    Import.importOBJ = importer;
    return app;
  }

  it('wraps imports in Multimesh, pushes state once, selects last, resets camera', () => {
    const app = loadApp((data, g) => {
      const [mesh] = ImportOBJ.importOBJ(data, g);
      mesh.setColors(new Float32Array(colorCols));
      return [mesh];
    });
    const res = app.loadScene(tetraOBJ, 'obj');
    assert.ok(Array.isArray(res));
    assert.equal(res.length, 1);
    assert.equal(app._meshes.length, 1);
    assert.equal(app._meshes[0], res[0]);
    assert.equal(app._mesh, res[0]);
    assert.equal(app._stateManager.pushes.length, 1);
    assert.equal(app._stateManager.pushes[0], res); // the wrapped array itself
    assert.equal(app.resetCalls[0], res);
    assert.equal(res[0].getNbVertices(), 4);
  });

  it('empty import is a silent no-op', () => {
    const app = loadApp(() => []);
    const ret = app.loadScene(tetraOBJ, 'obj');
    assert.equal(ret, undefined);
    assert.equal(app._meshes.length, 0);
    assert.equal(app._stateManager.pushes.length, 0);
    assert.equal(app._mesh, null);
    assert.deepEqual(app.resetCalls, []);
  });

  it('converts vertex colors to sRGB only when _vertexSRGB is false', () => {
    const importer = (data, g) => {
      const [mesh] = ImportOBJ.importOBJ(data, g);
      mesh.setColors(new Float32Array(colorCols));
      return [mesh];
    };
    const linear = loadApp(importer);
    const resLin = linear.loadScene(tetraOBJ, 'obj');
    assert.deepEqual(sortedTriples(resLin[0].getColors()),
      ['0,1,0.5', '0.1,0.2,0.3', '0.25,0.5,0.75', '0.9,0.8,0.7']);

    const srgb = loadApp(importer);
    srgb._vertexSRGB = false;
    const resS = srgb.loadScene(tetraOBJ, 'obj');
    assert.deepEqual(sortedTriples(resS[0].getColors()),
      ['0,1,0.7354', '0.3492,0.4845,0.5838', '0.5371,0.7354,0.8808', '0.9547,0.9063,0.8543']);
  });

  it('applies normalize-and-center when _autoMatrix is set', () => {
    const app = loadApp((data, g) => ImportOBJ.importOBJ(data, g));
    app._autoMatrix = true;
    const res = app.loadScene(tetraOBJ, 'obj');
    assert.deepEqual(approx(res[0].getMatrix()), [
      57.73503, 0, 0, 0, 0, 57.73503, 0, 0, 0, 0, 57.73503, 0, -28.86751, -28.86751, -28.86751, 1
    ]);
  });

  it('dispatches sgl/stl/ply to the matching importer (sgl gets the scene)', () => {
    const calls = [];
    const mkImporter = (name) => (data, g, scene) => {
      calls.push([name, g !== undefined, scene === appRef]);
      const [mesh] = ImportOBJ.importOBJ(tetraOBJ, g);
      return [mesh];
    };
    const app = base();
    app._gl = proxyGl();
    app._vertexSRGB = true;
    app._autoMatrix = false;
    app.resetCameraMeshes = () => {};
    const appRef = app;
    Import.importSGL = mkImporter('sgl');
    Import.importSTL = mkImporter('stl');
    Import.importPLY = mkImporter('ply');
    app.loadScene('x', 'sgl');
    app.loadScene('x', 'stl');
    app.loadScene('x', 'ply');
    assert.deepEqual(calls, [
      ['sgl', true, true],
      ['stl', true, false],
      ['ply', true, false]
    ]);
    assert.equal(app._meshes.length, 3);
  });
});

describe('Scene render scheduling', () => {
  function rAFApp() {
    const app = base();
    delete app.render;
    const cbs = [];
    const old = window.requestAnimationFrame;
    window.requestAnimationFrame = (cb) => { cbs.push(cb); return cbs.length; };
    return { app, cbs, restore: () => { window.requestAnimationFrame = old; } };
  }

  it('render() coalesces to a single rAF and marks the full scene dirty', () => {
    const { app, cbs, restore } = rAFApp();
    try {
      app._preventRender = false;
      app._drawFullScene = false;
      app.render();
      assert.deepEqual([app._drawFullScene, app._preventRender, cbs.length], [true, true, 1]);
      app.render();
      assert.deepEqual([app._preventRender, cbs.length], [true, 1]);

      let umsCalls = 0;
      app.updateMatricesAndSort = () => { umsCalls++; };
      app._gl = null;
      cbs[0]();
      assert.equal(app._preventRender, false);
      assert.equal(umsCalls, 1); // matrices update runs even without GL
    } finally { restore(); }
  });

  it('renderSelectOverRtt clears drawFullScene only when a frame was scheduled', () => {
    const { app, cbs, restore } = rAFApp();
    try {
      app._drawFullScene = true;
      app._preventRender = false;
      app.renderSelectOverRtt();
      assert.deepEqual([app._drawFullScene, cbs.length], [false, 1]);

      app._drawFullScene = true; // render still pending (_preventRender true)
      app.renderSelectOverRtt();
      assert.deepEqual([app._drawFullScene, cbs.length], [true, 1]);
    } finally { restore(); }
  });

  it('applyRender merges, FXAAs and post-renders; skips drawScene when not dirty', () => {
    const app = base();
    delete app.render;
    const order = [];
    const glCalls = [];
    app._gl = proxyGl(glCalls);
    app._meshes = [];
    app._grid = null;
    app._meshPreview = null;
    app._camera = { optimizeNearFar() {} };
    app._showGrid = false;
    app._showContour = false;
    app._background = { render: () => order.push('bg') };
    app._rttMerge = { getFramebuffer: () => 'MERGE_FB', render: () => order.push('merge.render') };
    app._rttOpaque = { getFramebuffer: () => 'OPAQUE_FB', render: () => order.push('opaque.render') };
    app._rttTransparent = { getFramebuffer: () => 'T_FB', render: () => order.push('transp.render') };
    app._rttContour = { getFramebuffer: () => 'C_FB', render: () => order.push('contour.render') };
    app._sculptManager = { postRender: () => order.push('postRender'), addSculptToScene() {} };

    app._drawFullScene = true;
    app.applyRender();
    assert.deepEqual(order, ['bg', 'merge.render', 'opaque.render', 'postRender']);
    assert.deepEqual(
      glCalls.filter((c) => c[0] === 'bindFramebuffer').map((c) => c[2]),
      ['OPAQUE_FB', 'T_FB', 'MERGE_FB', null]);

    order.length = 0;
    glCalls.length = 0;
    app._drawFullScene = false;
    app.applyRender();
    assert.deepEqual(order, ['merge.render', 'opaque.render', 'postRender']);
    assert.deepEqual(
      glCalls.filter((c) => c[0] === 'bindFramebuffer').map((c) => c[2]),
      ['MERGE_FB', null]);
  });
  it('applyRender records FrameProfiler zones when enabled', () => {
    const app = base();
    delete app.render;
    app._gl = proxyGl([]);
    app._meshes = [];
    app._grid = null;
    app._meshPreview = null;
    app._camera = { optimizeNearFar() {} };
    app._showGrid = false;
    app._showContour = false;
    app._background = { render: () => {} };
    app._rttMerge = { getFramebuffer: () => 'MERGE_FB', render: () => {} };
    app._rttOpaque = { getFramebuffer: () => 'OPAQUE_FB', render: () => {} };
    app._rttTransparent = { getFramebuffer: () => 'T_FB', render: () => {} };
    app._rttContour = { getFramebuffer: () => 'C_FB', render: () => {} };
    app._sculptManager = { postRender: () => {}, addSculptToScene() {} };

    FrameProfiler.enabled = true;
    FrameProfiler.reset();
    try {
      app._drawFullScene = true;
      app.applyRender();
      const zones = FrameProfiler.snapshot().zones;
      for (const z of ['frame', 'matrices', 'contour', 'opaque', 'transparent', 'merge', 'fxaa', 'gizmo'])
        assert.equal(zones[z].count, 1, z);
      assert.equal(zones.contourComposite, undefined); // contour off: no composite zone
    } finally {
      FrameProfiler.enabled = false;
      FrameProfiler.reset();
    }
  });
});

describe('Scene._drawScene multipass order', () => {
  function drawApp(showContour) {
    const app = base();
    const events = [];
    const gl = proxyGl([]);
    const rawRec = [];
    const glRec = new Proxy({}, {
      get: (t, p) => {
        if (typeof p !== 'string') return undefined;
        if (p === p.toUpperCase()) return gl[p];
        if (p === 'getSupportedExtensions') return () => [];
        if (p === 'getExtension') return () => null;
        return (...a) => { events.push([String(p), ...a]); rawRec.push(String(p)); };
      },
      set: () => true
    });
    const mesh = (id, tr, wf) => ({
      _id: id,
      isTransparent: () => tr,
      getShowWireframe: () => wf,
      render() { events.push(['render' + id]); },
      renderWireframe() { events.push(['wire' + id]); },
      renderFlatColor() { events.push(['flat' + id]); },
      updateMatrices() {},
      getID: () => id
    });
    app._gl = glRec;
    app._meshes = [mesh(1, false, true), mesh(2, false, false), mesh(3, true, true), mesh(4, true, false)];
    app._selectMeshes = [app._meshes[0]];
    app._showContour = showContour;
    app._showGrid = true;
    app._grid = { render() { events.push(['grid.render']); } };
    app._meshPreview = { render: () => events.push(['preview.render']), updateMatrices() {} };
    app._background = { render: () => events.push(['bg.render']) };
    app._rttContour = { getFramebuffer: () => 'C_FB', render: () => events.push(['contour.render']) };
    app._rttOpaque = { getFramebuffer: () => 'OPAQUE_FB', render: () => events.push(['opaque.render']) };
    app._rttTransparent = { getFramebuffer: () => 'T_FB', render: () => events.push(['transp.render']) };
    return { app, events };
  }

  it('contour flat pass, opaque-until-transparent, preview, wireframes, double-sided transparents', () => {
    const { app, events } = drawApp(true);
    app._drawScene();
    const names = events.map((e) => e[0]);
    assert.deepEqual(names, [
      'disable', 'bindFramebuffer', 'clear', 'flat1', 'enable',
      'bindFramebuffer', 'clear', 'grid.render', 'render1', 'render2', 'preview.render', 'bg.render',
      'bindFramebuffer', 'clear', 'enable', 'depthFunc', 'wire1', 'wire3', 'depthFunc',
      'depthMask', 'enable', 'cullFace', 'render3', 'cullFace', 'render3',
      'cullFace', 'render4', 'cullFace', 'render4', 'disable', 'contour.render', 'depthMask', 'disable'
    ]);
    const binds = events.filter((e) => e[0] === 'bindFramebuffer').map((e) => e[2]);
    assert.deepEqual(binds, ['C_FB', 'OPAQUE_FB', 'T_FB']);
    const culls = events.filter((e) => e[0] === 'cullFace').map((e) => e[1]);
    assert.equal(new Set(culls).size, 2); // FRONT then BACK per transparent mesh
    assert.deepEqual([culls[0] === culls[2], culls[1] === culls[3], culls[0] !== culls[1]], [true, true, true]);
  });

  it('no contour pass when outline is disabled', () => {
    const { app, events } = drawApp(false);
    app._drawScene();
    const names = events.map((e) => e[0]);
    assert.ok(!names.includes('flat1'));
    assert.ok(!names.includes('contour.render'));
    assert.ok(names.includes('render1'));
    assert.ok(names.includes('bg.render'));
  });
});

describe('Scene.updateMatricesAndSort', () => {
  it('optimizes near/far, updates matrices in order, sorts opaque-first then depth', () => {
    const app = base();
    const order = [];
    const mk = (id, tr, d) => ({
      _id: id,
      isTransparent: () => tr,
      getDepth: () => d,
      isVisible: () => true,
      computeWorldBound: () => [0, 0, 0, 1, 1, 1],
      updateMatrices(cam) { order.push('upd' + id + ':' + !!cam); },
      getID: () => id
    });
    app._meshes = [mk(1, true, 5), mk(2, false, 1), mk(3, true, 9)];
    app._camera = { optimizeNearFar: (box) => order.push('optNF:' + JSON.stringify(box)) };
    app._meshPreview = { updateMatrices: () => order.push('updPreview') };
    app._grid = {
      isVisible: () => true,
      computeWorldBound: () => [0, 0, 0, 1, 1, 1],
      updateMatrices: () => order.push('updGrid')
    };
    app._sculptManager = { addSculptToScene() {} };
    app.updateMatricesAndSort();
    assert.deepEqual(order, ['optNF:[0,0,0,1,1,1]', 'upd1:true', 'upd2:true', 'upd3:true', 'updPreview', 'updGrid']);
    assert.deepEqual(app._meshes.map((m) => m._id), [2, 3, 1]);
  });

  it('empty scene skips optimizeNearFar but still updates preview/grid', () => {
    const app = base();
    const order = [];
    app._meshes = [];
    app._camera = { optimizeNearFar: () => order.push('optNF') };
    app._meshPreview = { updateMatrices: () => order.push('updPreview') };
    app._grid = { updateMatrices: () => order.push('updGrid') };
    app._sculptManager = { addSculptToScene: () => order.push('addSculpt') };
    app.updateMatricesAndSort();
    assert.deepEqual(order, ['updPreview', 'updGrid']);
  });
});

describe('Scene canvas / grid / WebGL init', () => {
  it('onCanvasResize applies pixel ratio and resizes camera, background, RTTs in order', () => {
    const app = base();
    const rec = [];
    app._pixelRatio = 2;
    app._viewport = { clientWidth: 400, clientHeight: 300, offsetLeft: 7, offsetTop: 9 };
    app._canvas = {};
    app._gl = { viewport: (...a) => rec.push(['viewport', ...a]) };
    app._camera = { onResize: (w, h) => rec.push(['cam', w, h]) };
    app._background = { onResize: (w, h) => rec.push(['bg', w, h]) };
    for (const n of ['_rttContour', '_rttMerge', '_rttOpaque', '_rttTransparent'])
      app[n] = { onResize: (w, h) => rec.push([n, w, h]) };
    app.onCanvasResize();
    assert.deepEqual([app._canvasWidth, app._canvasHeight], [800, 600]);
    assert.deepEqual([app._canvasOffsetLeft, app._canvasOffsetTop], [7, 9]);
    assert.deepEqual([app._canvas.width, app._canvas.height], [800, 600]);
    assert.deepEqual(rec, [
      ['viewport', 0, 0, 800, 600],
      ['cam', 800, 600], ['bg', 800, 600],
      ['_rttContour', 800, 600], ['_rttMerge', 800, 600],
      ['_rttOpaque', 800, 600], ['_rttTransparent', 800, 600]
    ]);
    assert.deepEqual(app._rec, ['render']);
  });

  it('initGrid normalizes, translates then scales the grid matrix, sets FLAT shader', () => {
    const app = base();
    const gm = mat4.create();
    const rec = [];
    app._grid = {
      normalizeSize: () => rec.push('normalize'),
      getMatrix: () => gm,
      setShaderType: (t) => rec.push(['shaderType', t]),
      setFlatColor: (c) => rec.push(['flat', c])
    };
    app.initGrid();
    assert.deepEqual(approx(gm), [2.5, 0, 0, 0, 0, 2.5, 0, 0, 0, 0, 2.5, 0, 0, -0.45, 0, 1]);
    assert.deepEqual(rec, ['normalize', ['shaderType', Enums.Shader.FLAT], ['flat', [0.04, 0.04, 0.04]]]);
  });

  it('initWebGL alerts and leaves _gl null when no webgl2 context is available', () => {
    const app = base();
    const prevGet = document.getElementById;
    const prevAlert = window.alert;
    let alertMsg = null;
    document.getElementById = () => ({ getContext: () => null });
    window.alert = (m) => { alertMsg = m; };
    try {
      app.initWebGL();
      assert.equal(app._gl, null);
      assert.equal(alertMsg, 'Could not initialise WebGL2. No WebGL2, no SculptGL. Sorry.');
    } finally {
      document.getElementById = prevGet;
      window.alert = prevAlert;
    }
  });

  it('initWebGL requests webgl2, sets pixel-store/state, flags missing uint extension', () => {
    const app = base();
    const prevGet = document.getElementById;
    const ctxRec = [];
    const gl = proxyGl(ctxRec);
    document.getElementById = () => ({
      getContext: (kind, attrs) => { ctxRec.push(['ctx', kind, attrs]); return gl; }
    });
    const prevFlag = RenderData.ONLY_DRAW_ARRAYS;
    try {
      app.initWebGL();
      assert.equal(app._gl, gl);
      assert.deepEqual(ctxRec[0], ['ctx', 'webgl2', { antialias: false, stencil: true }]);
      assert.deepEqual(ctxRec.map((c) => c[0]), [
        'ctx', 'pixelStorei', 'pixelStorei', 'pixelStorei',
        'disable', 'frontFace', 'cullFace', 'disable', 'blendFunc',
        'disable', 'depthFunc', 'depthMask', 'clearColor', 'clear'
      ]);
      assert.equal(ctxRec.filter((c) => c[0] === 'pixelStorei').length, 3);
      assert.equal(RenderData.ONLY_DRAW_ARRAYS, true); // no OES_element_index_uint
    } finally {
      document.getElementById = prevGet;
      RenderData.ONLY_DRAW_ARRAYS = prevFlag;
    }
  });

  it('initAlphaTextures registers lazy alphas; re-registering suffixes duplicates', () => {
    const app = base();
    const keys = () => Object.keys(Picking.ALPHAS_NAMES || {}).sort();
    const before = keys();
    app.initAlphaTextures();
    const after1 = keys();
    const initNames = Picking.INIT_ALPHAS_NAMES;
    for (const n of initNames) assert.ok(after1.includes(n), n + ' registered');
    assert.equal(after1.length, before.length + initNames.length);
    const firstPath = Picking.ALPHAS[initNames[0]]._path;
    assert.equal(firstPath, 'resources/alpha/' + Picking.INIT_ALPHAS_PATHS[0]);
    assert.equal(Picking.ALPHAS[initNames[0]]._texture, null); // lazy placeholder

    app.initAlphaTextures();
    const after2 = keys();
    assert.equal(after2.length, after1.length + initNames.length);
    for (const n of initNames) assert.ok(after2.includes(n + '1'), n + '1 suffixed duplicate');
  });
});

describe('Scene.addModelURL / onLoadAlphaImage', () => {
  it('fetches obj as text and others as arraybuffer; loads only on HTTP 200', () => {
    const app = base();
    const rec = [];
    let inst = null;
    const prevXHR = globalThis.XMLHttpRequest;
    globalThis.XMLHttpRequest = class {
      constructor() { inst = this; }
      open(...a) { rec.push(['open', ...a]); }
      send(x) { rec.push(['send', x, this.responseType]); }
    };
    app.getFileType = (u) => (u.endsWith('.obj') ? 'obj' : (u.endsWith('.stl') ? 'stl' : undefined));
    app.loadScene = (d, t) => rec.push(['loadScene', d, t]);
    try {
      app.addModelURL('http://x/y.obj');
      inst.status = 200;
      inst.response = 'OBJDATA';
      inst.onload();

      app.addModelURL('http://x/y.stl');
      inst.status = 404;
      inst.onload();

      app.addModelURL('http://x/y.xyz'); // unknown type: no request at all
    } finally {
      globalThis.XMLHttpRequest = prevXHR;
    }
    assert.deepEqual(rec, [
      ['open', 'GET', 'http://x/y.obj', true],
      ['send', null, 'text'],
      ['loadScene', 'OBJDATA', 'obj'],
      ['open', 'GET', 'http://x/y.stl', true],
      ['send', null, 'arraybuffer']
    ]);
  });

  it('onLoadAlphaImage converts, registers, announces and pushes to the tool control', () => {
    const app = base();
    const rec = [];
    const origLum = Picking.imageToLuminance;
    const origAdd = Picking.addAlpha;
    Picking.imageToLuminance = (img) => { rec.push(['lum', img.width, img.height]); return 'LUMDATA'; };
    Picking.addAlpha = (lum, w, h, name) => {
      rec.push(['addAlpha', lum, w, h, name]);
      return { _name: 'alphaImported' };
    };
    app._gui.addAlphaOptions = (e) => rec.push(['addAlphaOptions', e]);
    const tool = { _ctrlAlpha: { setValue: (v) => rec.push(['setValue', v]) } };
    try {
      app.onLoadAlphaImage({ width: 4, height: 2 }, 'myimg', tool);
      app.onLoadAlphaImage({ width: 1, height: 1 }, 'noTool', null);
    } finally {
      Picking.imageToLuminance = origLum;
      Picking.addAlpha = origAdd;
    }
    assert.deepEqual(rec, [
      ['lum', 4, 2],
      ['addAlpha', 'LUMDATA', 4, 2, 'myimg'],
      ['addAlphaOptions', { alphaImported: 'alphaImported' }],
      ['setValue', 'alphaImported'],
      ['lum', 1, 1],
      ['addAlpha', 'LUMDATA', 1, 1, 'noTool'],
      ['addAlphaOptions', { alphaImported: 'alphaImported' }]
    ]);
  });
});

describe('Scene.start composition', () => {
  function startableApp() {
    const app = Object.create(Scene.prototype);
    app._gl = null;
    app._cameraSpeed = 0.25;
    app._pixelRatio = 1;
    app._viewport = {
      clientWidth: 100, clientHeight: 80, offsetLeft: 0, offsetTop: 0,
      addEventListener() {}, style: {}
    };
    app._canvas = { width: 0, height: 0 };
    app._canvasWidth = 0;
    app._canvasHeight = 0;
    app._canvasOffsetLeft = 0;
    app._canvasOffsetTop = 0;
    app._stateManager = { pushes: [], pushStateAdd(x) { this.pushes.push(x); }, reset() {} };
    app._sculptManager = null;
    app._meshes = [];
    app._selectMeshes = [];
    app._mesh = null;
    app._meshPreview = null;
    app._torusLength = 0.5;
    app._torusWidth = 0.1;
    app._torusRadius = Math.PI * 2;
    app._torusRadial = 32;
    app._torusTubular = 128;
    app._showContour = false;
    app._showGrid = true;
    app._grid = null;
    app._background = null;
    app._rttContour = null;
    app._rttMerge = null;
    app._rttOpaque = null;
    app._rttTransparent = null;
    app._focusGui = false;
    app._preventRender = false;
    app._drawFullScene = false;
    app._autoMatrix = false;
    app._vertexSRGB = true;
    app._action = 0;
    app._guiCalls = [];
    app._gui = { initGui: () => app._guiCalls.push('initGui'), updateMesh() {} };
    app.render = () => {};
    return app;
  }

  async function withCanvas(parent, fn) {
    const { default: Camera } = await import('../src/math3d/Camera.js');
    const { default: PickingModule } = await import('../src/math3d/Picking.js');
    parent._camera = new Camera(parent);
    parent._picking = new PickingModule(parent);
    parent._pickingSym = new PickingModule(parent, true);
    const gl = proxyGl();
    const canvasEl = { getContext: () => gl, addEventListener() {}, style: {}, width: 0, height: 0 };
    parent._canvas = canvasEl;
    const prevGet = document.getElementById;
    const realSI = globalThis.setInterval;
    globalThis.setInterval = () => 4242;
    document.getElementById = (id) => (id === 'canvas' ? canvasEl : parent._viewport);
    try {
      await fn(gl);
    } finally {
      document.getElementById = prevGet;
      globalThis.setInterval = realSI;
    }
  }

  it('boots GL, managers, RTTs, grid and GUI, then adds the default sphere', async () => {
    const app = startableApp();
    let sphereCalls = 0;
    app.addSphere = () => { sphereCalls++; };
    await withCanvas(app, () => {
      app.start();
      assert.ok(app._gl);
      assert.ok(app._sculptManager);
      assert.ok(app._background);
      assert.ok(app._grid);
      assert.ok(app._rttContour && app._rttMerge && app._rttOpaque && app._rttTransparent);
      assert.deepEqual(app._guiCalls, ['initGui']);
      assert.equal(sphereCalls, 1);
      assert.deepEqual([app._canvas.width, app._canvas.height], [100, 80]);
    });
  });

  // getOptionsURL caches its parse at import time, so the ?modelurl=
  // branch cannot be re-pointed mid-process; pin the else-branch wiring
  // (default options -> sphere, addModelURL untouched) here instead.
  it('without a modelurl option, adds the sphere and never fetches a URL', async () => {
    const app = startableApp();
    let sphereCalls = 0;
    const urls = [];
    app.addSphere = () => { sphereCalls++; };
    app.addModelURL = (u) => urls.push(u);
    await withCanvas(app, () => {
      app.start();
      assert.equal(sphereCalls, 1);
      assert.deepEqual(urls, []);
    });
  });
});
