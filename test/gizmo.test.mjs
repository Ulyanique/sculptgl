// Characterization tests for src/editing/Gizmo.js.
//
// Gizmo construction goes through Primitives drawables, which only
// need a permissive fake GL (no-op methods) — geometry construction,
// per-frame matrices and the edit-session math then run CPU-side
// against a fake main/camera. The camera is the identity
// project/unproject, so screen pixels map 1:1 to world units and
// drag expectations come out as exact numbers.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mat4 } from 'gl-matrix';
import Gizmo from '../src/editing/Gizmo.js';
import GizmoData from '../src/editing/GizmoData.js';

const noop = () => ({});
const fakeGl = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop) });
fakeGl.createBuffer = () => ({});
fakeGl.ARRAY_BUFFER = 1;

const makeCamera = () => ({
  computePosition: () => [0, 0, 10],
  getConstantScreen: () => 100,
  project: (v) => [v[0], v[1], v[2]],
  unproject: (x, y, z) => [x, y, z],
  getView: () => mat4.create(),
  getProjection: () => mat4.create()
});

const makeMesh = (center = [0, 0, 0], matrix = null) => {
  const edit = mat4.create();
  const mat = matrix ? mat4.clone(matrix) : mat4.create();
  return {
    _edit: edit,
    getCenter: () => [...center],
    getEditMatrix: () => edit,
    getMatrix: () => mat
  };
};

const makeHarness = () => {
  const state = { meshes: [], renders: 0 };
  const picking = {
    _mesh: null,
    _inter: [0.3, 0.4, 0.5],
    _call: null,
    intersectionMouseMeshes(pickables, mx, my) { this._call = [pickables.length, mx, my]; },
    getMesh() { return this._mesh; },
    getIntersectionPoint() { return this._inter; }
  };
  const main = {
    _gl: fakeGl,
    _mouseX: 100,
    _mouseY: 50,
    getCamera: () => makeCamera(),
    getSelectedMeshes: () => state.meshes,
    getMesh: () => state.meshes[0],
    getCanvasWidth: () => 200,
    getCanvasHeight: () => 100,
    render: () => { state.renders++; },
    getPicking: () => picking
  };
  return { gizmo: new Gizmo(main), main, state, picking };
};

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const vecNear = (assert_, actual, expected, eps = 1e-6) => {
  for (let i = 0; i < expected.length; ++i) {
    assert.ok(near(actual[i], expected[i], eps), `[${i}] ${actual[i]} != ${expected[i]}`);
  }
};
const transOf = (m) => [m[12], m[13], m[14]];

describe('Gizmo edit masks', () => {
  it('exposes the bit flags and combinations', () => {
    assert.equal(Gizmo.TRANS_X, 1);
    assert.equal(Gizmo.TRANS_Y, 2);
    assert.equal(Gizmo.TRANS_Z, 4);
    assert.equal(Gizmo.ROT_X, 8);
    assert.equal(Gizmo.ROT_Y, 16);
    assert.equal(Gizmo.ROT_Z, 32);
    assert.equal(Gizmo.ROT_W, 64);
    assert.equal(Gizmo.PLANE_X, 128);
    assert.equal(Gizmo.PLANE_Y, 256);
    assert.equal(Gizmo.PLANE_Z, 512);
    assert.equal(Gizmo.SCALE_X, 1024);
    assert.equal(Gizmo.SCALE_Y, 2048);
    assert.equal(Gizmo.SCALE_Z, 4096);
    assert.equal(Gizmo.SCALE_W, 8192);
    assert.equal(Gizmo.TRANS_XYZ, 7);
    assert.equal(Gizmo.ROT_XYZ, 56);
    assert.equal(Gizmo.PLANE_XYZ, 896);
    assert.equal(Gizmo.SCALE_XYZW, 15360);
  });

  it('defaults to all gizmos activated (16383) with 13 pickables', () => {
    const { gizmo } = makeHarness();
    assert.equal(gizmo._activatedType, 16383);
    assert.equal(gizmo._pickables.length, 13); // ROT_W has no pick geo
    assert.equal(gizmo._pickables[0], gizmo._transX._pickGeo);
  });
});

describe('Gizmo construction', () => {
  it('builds two geometries per gizmo with back-references, colors and base offsets', () => {
    const { gizmo } = makeHarness();
    const elts = ['_transX', '_transY', '_transZ', '_planeX', '_planeY', '_planeZ',
      '_rotX', '_rotY', '_rotZ', '_rotW', '_scaleX', '_scaleY', '_scaleZ', '_scaleW'];
    for (const key of elts) {
      assert.ok(gizmo[key]._drawGeo, `${key} drawGeo`);
      assert.ok(gizmo[key]._pickGeo, `${key} pickGeo`);
      assert.equal(gizmo[key]._pickGeo._gizmo, gizmo[key], `${key} backref`);
    }
    vecNear(assert, gizmo._transX._color, [0.7, 0.2, 0.2]);
    vecNear(assert, gizmo._transY._color, [0.2, 0.7, 0.2]);
    vecNear(assert, gizmo._transZ._color, [0.2, 0.2, 0.7]);
    vecNear(assert, gizmo._scaleW._color, [0.8, 0.4, 0.2]);
    vecNear(assert, gizmo._rotW._color, [0.4, 0.4, 0.4]);
    vecNear(assert, transOf(gizmo._transX._baseMatrix), [1.25, 0, 0]);
    vecNear(assert, transOf(gizmo._transY._baseMatrix), [0, 1.25, 0]);
    vecNear(assert, transOf(gizmo._transZ._baseMatrix), [0, 0, 1.25]);
    vecNear(assert, transOf(gizmo._scaleY._baseMatrix), [0, 1.5, 0]);
  });

  it('setActivatedType rebuilds the pickable list', () => {
    const { gizmo } = makeHarness();
    gizmo.setActivatedType(Gizmo.TRANS_X);
    assert.equal(gizmo._pickables.length, 1);
    assert.equal(gizmo._pickables[0], gizmo._transX._pickGeo);
    gizmo.setActivatedType(Gizmo.TRANS_X | Gizmo.SCALE_W);
    assert.equal(gizmo._pickables.length, 2);
    assert.equal(gizmo._pickables[1], gizmo._scaleW._pickGeo);
  });
});

describe('Gizmo frame matrices', () => {
  it('_computeCenterGizmo averages transformed mesh centers', () => {
    const { gizmo, state } = makeHarness();
    state.meshes = [makeMesh([0, 0, 0]), makeMesh([2, 0, 0])];
    vecNear(assert, gizmo._computeCenterGizmo(), [1, 0, 0]);
    mat4.translate(state.meshes[0]._edit, state.meshes[0]._edit, [1, 0, 0]);
    vecNear(assert, gizmo._computeCenterGizmo(), [1.5, 0, 0]);
  });

  it('_updateMatrices scales by eye distance and orients arcs to the eye', () => {
    const { gizmo, state } = makeHarness();
    state.meshes = [makeMesh([0, 0, 0])];
    gizmo._updateMatrices();
    assert.ok(near(gizmo._lastDistToEye, 10));
    // scaleFactor = 10 * 80 / 100 = 8; transX base offset (1.25,0,0) -> (10,0,0)
    vecNear(assert, transOf(gizmo._transX._finalMatrix), [10, 0, 0]);
    // eye direction +Z: full-arc base is a -90deg X rotation
    assert.ok(near(gizmo._rotW._baseMatrix[6], -1), `m6=${gizmo._rotW._baseMatrix[6]}`);
    assert.ok(near(gizmo._rotW._baseMatrix[9], 1), `m9=${gizmo._rotW._baseMatrix[9]}`);
  });

  it('_saveEditMatrices caches center, local and stripped scale-rotation parts', () => {
    const { gizmo, state } = makeHarness();
    const shifted = mat4.create();
    mat4.translate(shifted, shifted, [5, 0, 0]);
    state.meshes = [makeMesh([0, 0, 0], shifted)];
    gizmo._saveEditMatrices();
    vecNear(assert, transOf(gizmo._editTrans), [5, 0, 0]);
    vecNear(assert, transOf(gizmo._editLocalInv[0]), [-5, 0, 0]);
    vecNear(assert, transOf(gizmo._editScaleRot[0]), [0, 0, 0]);
  });

  it('_updateLineHelper maps pixels to NDC', () => {
    const { gizmo } = makeHarness();
    gizmo._updateLineHelper(0, 0, 200, 100);
    const v = gizmo._lineHelper.getVertices();
    vecNear(assert, [v[0], v[1], v[3], v[4]], [-1, 1, 1, -1], 1e-9);
  });
});

describe('Gizmo edit sessions (identity camera: px == world units)', () => {
  it('translate drag moves the edit matrix along the axis by the pixel delta', () => {
    const { gizmo, main, state } = makeHarness();
    const mesh = makeMesh([0, 0, 0]);
    state.meshes = [mesh];
    gizmo._selected = gizmo._transX;
    main._mouseX = 100; main._mouseY = 50;
    assert.equal(gizmo.onMouseDown(), true);
    assert.equal(gizmo._isEditing, true);
    vecNear(assert, gizmo._editLineDirection, [1, 0, 0], 1e-9);
    vecNear(assert, gizmo._editOffset, [100, 50, 0], 1e-9);
    main._mouseX = 120; main._mouseY = 50;
    assert.equal(gizmo.onMouseOver(), true);
    vecNear(assert, transOf(mesh._edit), [20, 0, 0], 1e-9);
    assert.equal(state.renders, 1);
    gizmo.onMouseUp();
    assert.equal(gizmo._isEditing, false);
  });

  it('rotate drag rotates around the axis by 7 * dist / min(canvas)', () => {
    const { gizmo, main, state } = makeHarness();
    const mesh = makeMesh([0, 0, 0]);
    state.meshes = [mesh];
    gizmo._updateMatrices();
    gizmo._selected = gizmo._rotX;
    gizmo._rotX._lastInter = [0.2, 0.3, 0.4];
    main._mouseX = 100; main._mouseY = 50;
    assert.equal(gizmo.onMouseDown(), true);
    vecNear(assert, gizmo._editLineDirection, [-0.6, 0.8, -1.6]);
    main._mouseX = 110; main._mouseY = 50;
    assert.equal(gizmo.onMouseOver(), true);
    // dist = dot((10,0), (-0.6,0.8)) = -6 -> angle = -0.42 -> edit = rotateX(0.42)
    const e = mesh._edit;
    assert.ok(near(e[0], 1, 1e-9));
    assert.ok(near(e[5], Math.cos(0.42)), `e5=${e[5]}`);
    assert.ok(near(e[6], Math.sin(0.42)), `e6=${e[6]}`);
    assert.ok(near(e[9], -Math.sin(0.42)), `e9=${e[9]}`);
    assert.ok(near(e[10], Math.cos(0.42)), `e10=${e[10]}`);
    gizmo.onMouseUp();
  });

  it('scale drag scales the axis relative to the grab offset length', () => {
    const { gizmo, main, state } = makeHarness();
    const mesh = makeMesh([0, 0, 0]);
    state.meshes = [mesh];
    gizmo._selected = gizmo._scaleX;
    main._mouseX = 100; main._mouseY = 50;
    assert.equal(gizmo.onMouseDown(), true);
    assert.ok(near(Math.hypot(...gizmo._editOffset), 111.80339887498948, 1e-9));
    main._mouseX = 120; main._mouseY = 50;
    assert.equal(gizmo.onMouseOver(), true);
    assert.ok(near(mesh._edit[0], 1.0733126401901245, 1e-9), `e0=${mesh._edit[0]}`);
    assert.ok(near(mesh._edit[5], 1, 1e-9));
    assert.ok(near(mesh._edit[10], 1, 1e-9));
    gizmo.onMouseUp();
  });

  it('plane drag translates in the picked plane', () => {
    const { gizmo, main, state } = makeHarness();
    const mesh = makeMesh([0, 0, 0]);
    state.meshes = [mesh];
    gizmo._selected = gizmo._planeZ;
    main._mouseX = 100; main._mouseY = 50;
    assert.equal(gizmo.onMouseDown(), true);
    main._mouseX = 130; main._mouseY = 70;
    assert.equal(gizmo.onMouseOver(), true);
    vecNear(assert, transOf(mesh._edit), [30, 20, 0], 1e-9);
    gizmo.onMouseUp();
  });
});

describe('Gizmo hover picking', () => {
  it('selects the gizmo under the cursor and clears on miss', () => {
    const { gizmo, main, picking } = makeHarness();
    picking._mesh = gizmo._transY._pickGeo;
    main._mouseX = 33; main._mouseY = 44;
    assert.equal(gizmo.onMouseOver(), true);
    assert.equal(gizmo._selected, gizmo._transY);
    assert.equal(gizmo._transY._isSelected, true);
    vecNear(assert, gizmo._transY._lastInter, [0.3, 0.4, 0.5], 1e-9);
    assert.deepEqual(picking._call, [13, 33, 44]);
    picking._mesh = null;
    assert.equal(gizmo.onMouseOver(), false);
    assert.equal(gizmo._selected, null);
    assert.equal(gizmo._transY._isSelected, false);
    assert.equal(gizmo.onMouseDown(), false);
  });
});

describe('Gizmo scene registration and render dispatch', () => {
  it('addGizmoToScene pushes the 14 draw geometries in fixed order', () => {
    const { gizmo } = makeHarness();
    const scene = [];
    assert.equal(gizmo.addGizmoToScene(scene), scene);
    assert.equal(scene.length, 14);
    assert.equal(scene[0], gizmo._transX._drawGeo);
    assert.equal(scene[3], gizmo._planeX._drawGeo);
    assert.equal(scene[6], gizmo._rotX._drawGeo);
    assert.equal(scene[9], gizmo._rotW._drawGeo);
    assert.equal(scene[13], gizmo._scaleW._drawGeo);
  });

  it('render draws the activated set, or only the selected gizmo while editing', () => {
    const { gizmo, state } = makeHarness();
    state.meshes = [makeMesh([0, 0, 0])];
    const drawn = [];
    for (const key of ['_transX', '_transY', '_transZ', '_planeX', '_planeY', '_planeZ',
      '_rotX', '_rotY', '_rotZ', '_rotW', '_scaleX', '_scaleY', '_scaleZ', '_scaleW']) {
      gizmo[key]._drawGeo.render = () => drawn.push(key);
    }
    let lineRenders = 0;
    gizmo._lineHelper.render = () => { lineRenders++; };
    gizmo.render();
    assert.deepEqual(drawn, ['_rotW', '_transX', '_transY', '_transZ', '_planeX', '_planeY',
      '_planeZ', '_rotX', '_rotY', '_rotZ', '_scaleX', '_scaleY', '_scaleZ', '_scaleW']);
    assert.equal(lineRenders, 0);
    drawn.length = 0;
    gizmo._isEditing = true;
    gizmo._selected = gizmo._transX;
    gizmo.render();
    assert.deepEqual(drawn, ['_transX']);
    assert.equal(lineRenders, 1);
  });
});

describe('Gizmo constructor state', () => {
  it('initializes editing state fields', () => {
    const { gizmo } = makeHarness();
    assert.equal(gizmo._isEditing, false);
    assert.equal(gizmo._selected, null);
    assert.equal(gizmo._lastDistToEye, 0);
    assert.deepEqual(gizmo._editLineOrigin, [0, 0, 0]);
    assert.deepEqual(gizmo._editLineDirection, [0, 0, 0]);
    assert.deepEqual(gizmo._editOffset, [0, 0, 0]);
    assert.equal(gizmo._editLocal.length, 0);
    assert.equal(gizmo._editLocalInv.length, 0);
    assert.equal(gizmo._editScaleRot.length, 0);
    assert.equal(gizmo._editScaleRotInv.length, 0);
    assert.deepEqual([...gizmo._editTrans], [...mat4.create()]);
    assert.deepEqual([...gizmo._editTransInv], [...mat4.create()]);
    assert.ok(gizmo._lineHelper);
    assert.equal(gizmo._lineHelper.getShaderType(), 1); // Enums.Shader.FLAT
  });
});

describe('Gizmo facade argument quirks', () => {
  it('_computeCenterGizmo ignores its argument (fresh zero vector each call)', () => {
    const { gizmo } = makeHarness();
    const arg = [9, 9, 9];
    const ret = gizmo._computeCenterGizmo(arg);
    assert.notEqual(ret, arg);
    assert.deepEqual(arg, [9, 9, 9]);
    // No selected meshes: average divides by zero -> NaNs.
    assert.ok(ret.every(Number.isNaN));
  });

  it('_createCircle ignores custom radius/thickness arguments', () => {
    const { gizmo } = makeHarness();
    const extent = (rot) => {
      let mx = 0;
      for (const x of rot._drawGeo.getVertices()) mx = Math.max(mx, Math.abs(x));
      return mx;
    };
    const custom = GizmoData.createGizmo(Gizmo.ROT_X, 0);
    gizmo._createCircle(custom, Math.PI, [1, 0, 0], 999, 7);
    const dflt = GizmoData.createGizmo(Gizmo.ROT_X, 0);
    gizmo._createCircle(dflt, Math.PI, [1, 0, 0]);
    assert.equal(extent(custom), extent(dflt));
  });
});

describe('Gizmo mouse dispatch', () => {
  const spyOn = (gizmo, names) => {
    const calls = [];
    for (const k of names) gizmo[k] = () => calls.push(k);
    return calls;
  };

  it('onMouseDown saves matrices then starts the matching edit (ROT > TRANS > PLANE > SCALE)', () => {
    const { gizmo } = makeHarness();
    const calls = spyOn(gizmo, ['_saveEditMatrices', '_startRotateEdit',
      '_startTranslateEdit', '_startPlaneEdit', '_startScaleEdit']);
    const cases = [
      [Gizmo.ROT_X, '_startRotateEdit'],
      [Gizmo.TRANS_Y, '_startTranslateEdit'],
      [Gizmo.PLANE_Z, '_startPlaneEdit'],
      [Gizmo.SCALE_W, '_startScaleEdit'],
      [Gizmo.TRANS_XYZ | Gizmo.ROT_XYZ, '_startRotateEdit'],
      [Gizmo.TRANS_X | Gizmo.PLANE_X | Gizmo.SCALE_X, '_startTranslateEdit']
    ];
    for (const [type, expected] of cases) {
      calls.length = 0;
      gizmo._selected = { _type: type };
      gizmo._isEditing = false;
      assert.equal(gizmo.onMouseDown(), true);
      assert.equal(gizmo._isEditing, true);
      assert.deepEqual(calls, ['_saveEditMatrices', expected], `type ${type}`);
    }
  });

  it('onMouseDown with a typeless selection still edits (save only)', () => {
    const { gizmo } = makeHarness();
    const calls = spyOn(gizmo, ['_saveEditMatrices', '_startRotateEdit',
      '_startTranslateEdit', '_startPlaneEdit', '_startScaleEdit']);
    gizmo._selected = { _type: 0 };
    assert.equal(gizmo.onMouseDown(), true);
    assert.equal(gizmo._isEditing, true);
    assert.deepEqual(calls, ['_saveEditMatrices']);
  });

  it('onMouseOver while editing dispatches the matching update', () => {
    const { gizmo } = makeHarness();
    const calls = spyOn(gizmo, ['_updateRotateEdit', '_updateTranslateEdit',
      '_updatePlaneEdit', '_updateScaleEdit']);
    const cases = [
      [Gizmo.SCALE_W, '_updateScaleEdit'],
      [Gizmo.PLANE_Y, '_updatePlaneEdit'],
      [Gizmo.TRANS_X, '_updateTranslateEdit'],
      [Gizmo.TRANS_X | Gizmo.ROT_X, '_updateRotateEdit']
    ];
    for (const [type, expected] of cases) {
      calls.length = 0;
      gizmo._isEditing = true;
      gizmo._selected = { _type: type };
      assert.equal(gizmo.onMouseOver(), true);
      assert.deepEqual(calls, [expected], `type ${type}`);
    }
    calls.length = 0;
    gizmo._selected = { _type: 0 };
    assert.equal(gizmo.onMouseOver(), true);
    assert.deepEqual(calls, []);
  });

  it('onMouseUp clears the editing flag', () => {
    const { gizmo } = makeHarness();
    gizmo._isEditing = true;
    gizmo.onMouseUp();
    assert.equal(gizmo._isEditing, false);
  });
});
