// Characterization tests for src/SculptGL.js — the input/action
// layer over Scene: pointer-position mapping, the button/modifier
// -> Enums.Action decision table, device move dispatch (camera vs
// sculpt manager), mask-edit end behavior, wheel zoom lifecycle,
// touch-gesture translation into synthetic device events, double-
// tap focus, camera reset framing and file-type dispatch.
//
// SculptGL.prototype is instantiated bare (Object.create) with
// fake collaborators injected, so the decision logic under test
// runs without DOM/GL; one test constructs the real class against
// the browser stubs to pin constructor defaults.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import SculptGL from '../src/SculptGL.js';
import Enums from '../src/misc/Enums.js';
import Multimesh from '../src/mesh/multiresolution/Multimesh.js';

const A = Enums.Action;

const makeApp = () => {
  const app = Object.create(SculptGL.prototype);
  const rec = {
    gui: [], start: [], cursor: [], camStart: [], zoom: [], rotate: [],
    translate: [], render: 0, over: 0, end: 0, pre: 0, update: 0, clean: 0,
    camReset: 0, focus: null
  };
  const masking = { invert: 0, clear: 0 };
  app._pixelRatio = 1;
  app._canvasOffsetLeft = 10;
  app._canvasOffsetTop = 20;
  app._canvasHeight = 800;
  app._cameraSpeed = 800;
  app._focusGui = false;
  app._mouseX = 0; app._mouseY = 0; app._lastMouseX = 0; app._lastMouseY = 0;
  app._action = A.NOTHING;
  app._maskX = 0; app._maskY = 0;
  app._mesh = { isDynamic: false };
  app._meshes = [];
  app._eventProxy = {};
  app._lastNbPointers = 0;
  app._isWheelingIn = false;
  app._gui = {
    callFunc: (n) => rec.gui.push(n),
    updateMeshInfo: () => rec.gui.push('updateMeshInfo')
  };
  app._sculptManager = {
    _startResult: true,
    start: (shift) => { rec.start.push(shift); return app._sculptManager._startResult; },
    end: () => { rec.end++; },
    preUpdate: () => { rec.pre++; },
    update: (a) => { rec.update++; rec.updateArg = a; },
    getTool: () => ({
      invert: () => { masking.invert++; },
      clear: () => { masking.clear++; }
    })
  };
  app._camera = {
    _trans: [0, 0, 30],
    start: (x, y) => rec.camStart.push([x, y]),
    zoom: (d) => rec.zoom.push(d),
    rotate: (x, y) => rec.rotate.push([x, y]),
    translate: (x, y) => rec.translate.push([x, y]),
    resetView: () => { rec.camReset++; },
    computeFrustumFit: () => 2,
    isOrthographic: () => false,
    computePosition: () => [0, 0, 30],
    setAndFocusOnPivot: (p, z) => { rec.focus = [p, z]; }
  };
  app._picking = {
    _hit: true,
    _calls: 0,
    intersectionMouseMeshes: function () { this._calls++; return this._hit; },
    getMesh: () => ({ getMatrix: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }),
    getIntersectionPoint: () => [1, 2, 3]
  };
  app._stateManager = { cleanNoop: () => { rec.clean++; } };
  app.setCanvasCursor = (c) => rec.cursor.push(c);
  app.render = () => { rec.render++; };
  app.renderSelectOverRtt = () => { rec.over++; };
  app.computeBoundingBoxMeshes = () => [-1, -1, -1, 1, 1, 1];
  app.computeRadiusFromBoundingBox = () => 2;
  return { app, rec, masking };
};

const ev = (pageX, pageY, extra = {}) => ({
  pageX, pageY, which: 1, shiftKey: false, ctrlKey: false, altKey: false, ...extra
});

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

describe('SculptGL construction and coordinates', () => {
  it('real constructor initializes the input state machine', () => {
    const app = new SculptGL();
    assert.equal(app._action, A.NOTHING);
    assert.equal(app._mouseX, 0);
    assert.equal(app._lastScale, 0);
    assert.ok(app._gestures, 'touch gestures wired');
    assert.deepEqual(app._eventProxy, {});
  });

  it('setMousePosition applies pixel ratio and canvas offset; getSpeedFactor divides by height*ratio', () => {
    const { app } = makeApp();
    app._pixelRatio = 2;
    app.setMousePosition({ pageX: 110, pageY: 120 });
    assert.equal(app._mouseX, 200);
    assert.equal(app._mouseY, 200);
    assert.ok(near(app.getSpeedFactor(), 0.5));
  });
});

describe('SculptGL device-down decision table', () => {
  it('left button with successful sculpt start -> SCULPT_EDIT, hidden cursor', () => {
    const { app, rec } = makeApp();
    app.onDeviceDown(ev(110, 70, { which: 1, shiftKey: true }));
    assert.equal(app._action, A.SCULPT_EDIT);
    assert.deepEqual(rec.start, [true]);
    assert.deepEqual(rec.cursor, ['none']);
    assert.equal(app._lastMouseX, 100);
    assert.equal(app._lastMouseY, 50);
  });

  it('left button without sculpt start -> CAMERA_ROTATE with camera.start', () => {
    const { app, rec } = makeApp();
    app._sculptManager._startResult = false;
    app.onDeviceDown(ev(110, 70, { which: 1 }));
    assert.equal(app._action, A.CAMERA_ROTATE);
    assert.deepEqual(rec.camStart, [[100, 50]]);
    assert.deepEqual(rec.cursor, []);
  });

  it('right+ctrl -> CAMERA_ZOOM (camera.start); middle -> CAMERA_PAN (no start)', () => {
    const h1 = makeApp();
    h1.app.onDeviceDown(ev(110, 70, { which: 3, ctrlKey: true }));
    assert.equal(h1.app._action, A.CAMERA_ZOOM);
    assert.equal(h1.rec.camStart.length, 1);
    assert.deepEqual(h1.rec.start, []); // sculpt start only on left button
    const h2 = makeApp();
    h2.app.onDeviceDown(ev(110, 70, { which: 2 }));
    assert.equal(h2.app._action, A.CAMERA_PAN);
    assert.equal(h2.rec.camStart.length, 0);
  });

  it('left without start + ctrl -> MASK_EDIT recording mask origin', () => {
    const { app } = makeApp();
    app._sculptManager._startResult = false;
    app.onDeviceDown(ev(110, 70, { which: 1, ctrlKey: true }));
    assert.equal(app._action, A.MASK_EDIT);
    assert.equal(app._maskX, 100);
    assert.equal(app._maskY, 50);
  });

  it('right+alt -> CAMERA_PAN_ZOOM_ALT', () => {
    const { app } = makeApp();
    app.onDeviceDown(ev(110, 70, { which: 3, altKey: true }));
    assert.equal(app._action, A.CAMERA_PAN_ZOOM_ALT);
  });

  it('focusGui swallows device-down entirely', () => {
    const { app, rec } = makeApp();
    app._focusGui = true;
    app.onDeviceDown(ev(110, 70, { which: 1 }));
    assert.equal(app._action, A.NOTHING);
    assert.deepEqual(rec.start, []);
  });
});

describe('SculptGL device-move dispatch', () => {
  it('CAMERA_ROTATE rotates (unless shift held) and marks the CAMERA hint', () => {
    const { app, rec } = makeApp();
    app._action = A.CAMERA_ROTATE;
    app._lastMouseX = 100; app._lastMouseY = 100;
    app.onDeviceMove(ev(140, 120));
    assert.deepEqual(rec.rotate, [[130, 100]]);
    assert.equal(Multimesh.RENDER_HINT, Multimesh.CAMERA);
    app.onDeviceMove(ev(150, 130, { shiftKey: true }));
    assert.equal(rec.rotate.length, 1); // shift suppresses rotation
    assert.equal(app._lastMouseX, 140);
  });

  it('CAMERA_PAN translates by pixel delta times speed factor', () => {
    const { app, rec } = makeApp();
    app._action = A.CAMERA_PAN;
    app._lastMouseX = 100; app._lastMouseY = 100;
    app.onDeviceMove(ev(140, 110));
    assert.deepEqual(rec.translate, [[30, -10]]);
  });

  it('CAMERA_ZOOM zooms by summed delta; PAN_ZOOM_ALT with alt held pans instead', () => {
    const { app, rec } = makeApp();
    app._action = A.CAMERA_ZOOM;
    app._lastMouseX = 100; app._lastMouseY = 100;
    app.onDeviceMove(ev(140, 120));
    assert.ok(near(rec.zoom[0], 30));
    const h2 = makeApp();
    h2.app._action = A.CAMERA_PAN_ZOOM_ALT;
    h2.app._lastMouseX = 100; h2.app._lastMouseY = 100;
    h2.app.onDeviceMove(ev(140, 120, { altKey: true }));
    assert.deepEqual(h2.rec.translate, [[30, 0]]);
    assert.deepEqual(h2.rec.zoom, []);
  });

  it('SCULPT_EDIT pre-updates and updates the sculpt manager; dynamic meshes refresh info', () => {
    const { app, rec } = makeApp();
    app._action = A.SCULPT_EDIT;
    app.getMesh = () => ({ isDynamic: true });
    app.onDeviceMove(ev(140, 120));
    assert.equal(rec.pre, 1);
    assert.equal(rec.update, 1);
    assert.equal(rec.updateArg, app);
    assert.ok(rec.gui.includes('updateMeshInfo'));
    assert.equal(Multimesh.RENDER_HINT, Multimesh.SCULPT);
  });

  it('NOTHING action only pre-updates (picking hover path)', () => {
    const { app, rec } = makeApp();
    app.onDeviceMove(ev(140, 120));
    assert.equal(rec.pre, 1);
    assert.equal(rec.update, 0);
    assert.equal(Multimesh.RENDER_HINT, Multimesh.PICKING);
  });
});

describe('SculptGL device-up', () => {
  it('MASK_EDIT released at the grab point inverts the mask', () => {
    const { app, rec, masking } = makeApp();
    app._action = A.MASK_EDIT;
    app._maskX = 5; app._maskY = 6; app._lastMouseX = 5; app._lastMouseY = 6;
    app.onDeviceUp();
    assert.equal(masking.invert, 1);
    assert.equal(masking.clear, 0);
    assert.equal(app._action, A.NOTHING);
    assert.equal(rec.end, 1);
    assert.equal(rec.clean, 1);
    assert.deepEqual(rec.cursor, ['default']);
  });

  it('MASK_EDIT released after moving clears the mask', () => {
    const { app, masking } = makeApp();
    app._action = A.MASK_EDIT;
    app._maskX = 5; app._maskY = 6; app._lastMouseX = 7; app._lastMouseY = 6;
    app.onDeviceUp();
    assert.equal(masking.invert, 0);
    assert.equal(masking.clear, 1);
  });
});

describe('SculptGL wheel zoom lifecycle', () => {
  it('starts the camera once per wheel burst and ends via the 300ms timer', () => {
    const { app, rec } = makeApp();
    const realST = globalThis.setTimeout;
    const realCT = globalThis.clearTimeout;
    let endFn = null;
    let endMs = null;
    globalThis.setTimeout = (fn, ms) => { endFn = fn; endMs = ms; return 55; };
    globalThis.clearTimeout = () => {};
    try {
      app._mouseX = 42; app._mouseY = 24;
      app.onDeviceWheel(1);
      app.onDeviceWheel(1);
      assert.deepEqual(rec.camStart, [[42, 24]]);
      assert.deepEqual(rec.zoom, [0.02, 0.02]);
      assert.equal(app._isWheelingIn, true);
      assert.equal(endMs, 300);
      endFn();
      assert.equal(app._isWheelingIn, false);
      assert.equal(Multimesh.RENDER_HINT, Multimesh.NONE);
    } finally {
      globalThis.setTimeout = realST;
      globalThis.clearTimeout = realCT;
    }
    app.onDeviceWheel(-1);
    assert.ok(near(rec.zoom[2], -0.02));
  });

  it('onMouseWheel forwards gui first, then wheel dir by sign', () => {
    const { app } = makeApp();
    const dirs = [];
    app.onDeviceWheel = (d) => dirs.push(d);
    const e1 = { wheelDelta: 120, stopPropagation() {}, preventDefault() {} };
    app.onMouseWheel(e1);
    const e2 = { detail: 3, stopPropagation() {}, preventDefault() {} };
    app.onMouseWheel(e2);
    assert.deepEqual(dirs, [1, -1]);
  });
});

describe('SculptGL touch translation', () => {
  it('onPanUpdateNbPointers synthesizes the button code (1 finger after >=1 becomes right=3)', () => {
    const { app } = makeApp();
    const downs = [];
    app.onDeviceDown = (e) => downs.push(e.which);
    app.onPanUpdateNbPointers(2);
    assert.equal(app._eventProxy.which, 2);
    assert.equal(app._lastNbPointers, 2);
    app.onPanUpdateNbPointers(1);
    assert.equal(app._eventProxy.which, 3);
    assert.deepEqual(downs, [2, 3]);
  });

  it('onPanStart ignores mouse pointers and translates touch pans', () => {
    const { app } = makeApp();
    const downs = [];
    app.onDeviceDown = (e) => downs.push(e.which);
    app.onPanStart({ pointerType: 'mouse', center: { x: 1, y: 2 }, pointers: [{}] });
    assert.deepEqual(downs, []);
    app.onPanStart({ pointerType: 'touch', center: { x: 33, y: 44 }, pointers: [{}, {}] });
    assert.equal(app._focusGui, false);
    assert.equal(app._eventProxy.pageX, 33);
    assert.equal(app._eventProxy.pageY, 44);
    assert.deepEqual(downs, [2]);
  });

  it('pinch converts scale deltas to wheel amounts', () => {
    const { app } = makeApp();
    const dirs = [];
    app.onDeviceWheel = (d) => dirs.push(d);
    app.onPinchStart({ scale: 1 });
    assert.equal(app._lastScale, 1);
    app.onPinchInOut({ scale: 1.2 });
    assert.ok(near(dirs[0], 5, 1e-9), `dir=${dirs[0]}`);
    assert.equal(app._lastScale, 1.2);
  });

  it('double-tap focuses the picked pivot with clamped zoom; miss resets cameras', () => {
    const { app, rec } = makeApp();
    app.onDoubleTap({ center: { x: 50, y: 60 } });
    assert.deepEqual(rec.focus[0], [1, 2, 3]);
    assert.ok(near(rec.focus[1], Math.sqrt(734)), `zoom=${rec.focus[1]}`);
    const miss = makeApp();
    miss.app._picking._hit = false;
    let resets = 0;
    miss.app.resetCameraMeshes = () => { resets++; };
    miss.app.onDoubleTap({ center: { x: 50, y: 60 } });
    assert.equal(resets, 1);
    const gui = makeApp();
    gui.app._focusGui = true;
    gui.app.onDoubleTap({ center: { x: 50, y: 60 } });
    assert.equal(gui.app._picking._calls, 0);
  });
});

describe('SculptGL camera reset framing', () => {
  it('empty mesh list falls back to camera.resetView', () => {
    const { app, rec } = makeApp();
    app.resetCameraMeshes([]);
    assert.equal(rec.camReset, 1);
    assert.equal(rec.render, 1);
  });

  it('frames the bounding box: pivot at center, zoom 0.8 * radius * frustumFit', () => {
    const { app, rec } = makeApp();
    app.resetCameraMeshes([{}]);
    assert.deepEqual(rec.focus[0], [0, 0, 0]);
    assert.ok(near(rec.focus[1], 3.2));
  });
});

describe('SculptGL file loading dispatch', () => {
  it('getFileType maps extensions case-insensitively', () => {
    const { app } = makeApp();
    assert.equal(app.getFileType('a.OBJ'), 'obj');
    assert.equal(app.getFileType('a.sgl'), 'sgl');
    assert.equal(app.getFileType('a.stl'), 'stl');
    assert.equal(app.getFileType('a.ply'), 'ply');
    assert.equal(app.getFileType('a.txt'), undefined);
    assert.equal(app.getFileType('noext'), undefined);
  });

  it('loadFiles reads every dropped file with its detected type', () => {
    const { app } = makeApp();
    const reads = [];
    app.readFile = (f, t) => reads.push([f.name, t]);
    app.loadFiles({
      stopPropagation() {}, preventDefault() {},
      dataTransfer: { files: [{ name: 'a.obj' }, { name: 'b.txt' }] }
    });
    assert.deepEqual(reads, [['a.obj', 'obj'], ['b.txt', undefined]]);
  });
});

describe('SculptGL mouse handler gui passthrough', () => {
  const prevent = { stopPropagation() {}, preventDefault() {} };

  it('onMouseDown forwards to gui then device-down; onMouseUp to gui then device-up', () => {
    const { app, rec } = makeApp();
    const dev = [];
    app.onDeviceDown = () => dev.push('down');
    app.onDeviceUp = () => dev.push('up');
    app.onMouseDown({ ...prevent });
    assert.deepEqual(rec.gui, ['onMouseDown']);
    assert.deepEqual(dev, ['down']);
    // real onMouseUp also preventDefaults; keep the recorder for device-up
    app.onMouseUp({ preventDefault() {} });
    assert.deepEqual(rec.gui, ['onMouseDown', 'onMouseUp']);
    assert.deepEqual(dev, ['down', 'up']);
  });

  it('onMouseOver clears focusGui; onMouseOut sets it and ends the device action', () => {
    const { app, rec } = makeApp();
    const dev = [];
    app.onDeviceUp = () => dev.push('up');
    app._focusGui = true;
    app.onMouseOver({ ...prevent });
    assert.equal(app._focusGui, false);
    app.onMouseOut({ ...prevent });
    assert.equal(app._focusGui, true);
    // onMouseOut delegates to onMouseUp, which also reports to the gui
    assert.deepEqual(rec.gui, ['onMouseOver', 'onMouseOut', 'onMouseUp']);
    assert.deepEqual(dev, ['up']);
  });
});
