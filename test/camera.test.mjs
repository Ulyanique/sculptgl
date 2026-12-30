// Characterization tests for src/math3d/Camera.js.
//
// The Camera constructor schedules 200ms animation timers through
// window timers (window === globalThis in the stubs, i.e. real
// Node timers). The harness neuters setInterval during construction
// so no animation ever fires and state stays deterministic; the
// delay machinery itself is exercised separately with captured
// fake timers.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mat4 } from 'gl-matrix';
import Camera from '../src/math3d/Camera.js';
import Enums from '../src/misc/Enums.js';

const withQuietTimers = (fn) => {
  const realSI = globalThis.setInterval;
  const realCI = globalThis.clearInterval;
  globalThis.setInterval = () => 4242;
  globalThis.clearInterval = () => {};
  try {
    return fn();
  } finally {
    globalThis.setInterval = realSI;
    globalThis.clearInterval = realCI;
  }
};

const makeCam = () => {
  const state = { renders: 0 };
  const picking = {
    _mesh: null,
    _inter: [1, 2, 3],
    _calls: 0,
    intersectionMouseMeshes() { this._calls++; },
    getMesh() { return this._mesh; },
    getIntersectionPoint() { return this._inter; }
  };
  const main = {
    getCanvas: () => ({ clientWidth: 800 }),
    getPicking: () => picking,
    getMeshes: () => [],
    render: () => { state.renders++; }
  };
  const cam = withQuietTimers(() => new Camera(main));
  return { cam, main, state, picking };
};

// Camera resized to 200x100 with a valid (updated) view matrix.
const sized = () => {
  const h = makeCam();
  h.cam.onResize(200, 100);
  h.cam.updateView();
  return h;
};

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const vecNear = (actual, expected, eps = 1e-6) => {
  for (let i = 0; i < expected.length; ++i) {
    assert.ok(near(actual[i], expected[i], eps), `[${i}] ${actual[i]} != ${expected[i]}`);
  }
};

describe('Camera defaults', () => {
  it('starts in orbit perspective mode with fov 45 and trans z=30', () => {
    const { cam } = makeCam();
    assert.equal(cam.getMode(), Enums.CameraMode.ORBIT);
    assert.equal(cam.getProjectionType(), Enums.Projection.PERSPECTIVE);
    assert.equal(cam.isOrthographic(), false);
    assert.equal(cam.getFov(), 45);
    assert.equal(cam._speed, 150);
    assert.equal(cam.getUsePivot(), true);
    assert.deepEqual(cam._trans, [0, 0, 30]);
    assert.equal(cam.getTransZ(), 30);
    // ctor only *schedules* the reset animation: view stays identity
    assert.equal(cam._view[14], 0);
    assert.deepEqual(Object.keys(cam._timers).sort(), ['center', 'offset', 'quat', 'translate']);
  });

  it('setFov stores the raw value (clamping happens only via URL opts)', () => {
    const { cam } = makeCam();
    cam.setFov(200);
    assert.equal(cam.getFov(), 200);
    cam.setFov(60);
    assert.equal(cam.getFov(), 60);
  });
});

describe('Camera matrices', () => {
  it('onResize builds the viewport matrix and perspective projection', () => {
    const { cam } = makeCam();
    cam.onResize(200, 100);
    assert.equal(cam._width, 200);
    assert.equal(cam._height, 100);
    vecNear([cam._viewport[0], cam._viewport[5], cam._viewport[10],
      cam._viewport[12], cam._viewport[13], cam._viewport[14]], [100, 50, 0.5, 100, 50, 0.5], 1e-9);
    assert.ok(near(cam._proj[0], 1 / (Math.tan(Math.PI / 8) * 2)), `proj0=${cam._proj[0]}`);
    assert.ok(near(cam._proj[5], 1 / Math.tan(Math.PI / 8)), `proj5=${cam._proj[5]}`);
    assert.equal(cam._proj[10], -1); // patched after mat4.perspective
    assert.ok(near(cam._proj[14], -0.1, 1e-7), `proj14=${cam._proj[14]}`); // -2 * near quirk
  });

  it('computePosition and getConstantScreen reflect the default view', () => {
    const { cam } = sized();
    vecNear(cam.computePosition(), [0, 0, 30], 1e-9);
    assert.ok(near(cam.getConstantScreen(), 965.6854629516602), `cs=${cam.getConstantScreen()}`);
  });

  it('project maps world points to screen pixels', () => {
    const { cam } = sized();
    const origin = cam.project([0, 0, 0]);
    assert.ok(near(origin[0], 100, 1e-9) && near(origin[1], 50, 1e-9), `origin=${origin}`);
    assert.ok(near(origin[2], 0.99833, 1e-4), `z=${origin[2]}`);
    assert.ok(near(cam.project([1, 0, 0])[0], 104.02369, 1e-4));
  });

  it('unproject inverts project (round-trip)', () => {
    const { cam } = sized();
    const p = cam.project([0.5, -0.25, 2]);
    vecNear(cam.unproject(p[0], p[1], p[2]), [0.5, -0.25, 2], 1e-4);
    vecNear(cam.unproject(100, 50, 0), [0, 0, 29.95], 1e-4);
  });

  it('optimizeNearFar frames the bounding box; computeFrustumFit is stable', () => {
    const { cam } = sized();
    assert.ok(near(cam.computeFrustumFit(), 2.6131260175269033, 1e-9));
    cam.optimizeNearFar([-1, -1, -1, 1, 1, 1]);
    assert.ok(near(cam._near, 30 - Math.sqrt(3), 1e-9), `near=${cam._near}`);
    assert.ok(near(cam._far, 30 + Math.sqrt(3), 1e-9), `far=${cam._far}`);
  });
});

describe('Camera rotation input', () => {
  it('ORBIT rotate maps pixel delta to orbit angles and quaternion', () => {
    const { cam, picking } = sized();
    cam.start(100, 50);
    assert.equal(picking._calls, 1); // pivot on: start raycasts
    cam.rotate(150, 50);
    assert.ok(near(cam._rotX, 0, 1e-12));
    assert.ok(near(cam._rotY, 1, 1e-12));
    vecNear(cam._quatRot, [0, Math.sin(0.5), 0, Math.cos(0.5)], 1e-9);
  });

  it('setOrbit clamps the X angle to +/- pi*0.49', () => {
    const { cam } = makeCam();
    cam.setOrbit(10, 0);
    assert.ok(near(cam._rotX, Math.PI * 0.49, 1e-12));
    cam.setOrbit(-10, 0);
    assert.ok(near(cam._rotX, -Math.PI * 0.49, 1e-12));
  });

  it('PLANE rotate spins around the drag-perpendicular axis', () => {
    const { cam } = sized();
    cam.setMode(Enums.CameraMode.PLANE);
    cam.start(100, 50);
    cam.rotate(150, 50);
    vecNear(cam._quatRot, [0, Math.sin(0.5), 0, Math.cos(0.5)], 1e-9);
  });

  it('SPHERICAL rotate spins around the sphere-cross axis', () => {
    const { cam } = sized();
    cam.setMode(Enums.CameraMode.SPHERICAL);
    cam.start(100, 50);
    cam.rotate(150, 50);
    vecNear(cam._quatRot, [0, 0.5, 0, 0.8660254], 1e-6);
  });
});

describe('Camera pivot', () => {
  it('start() with a picked mesh sets pivot, offset and zoom', () => {
    const { cam, picking } = sized();
    picking._mesh = { getMatrix: () => mat4.create() };
    cam.start(100, 50);
    assert.equal(picking._calls, 1);
    assert.deepEqual(cam._center, [1, 2, 3]);
    vecNear(cam._offset, [1, 2, Math.sqrt(734) - 27], 1e-9);
    assert.ok(near(cam._trans[2], Math.sqrt(734), 1e-9), `trans2=${cam._trans[2]}`);
  });

  it('start() without pivot only records the normalized mouse', () => {
    const { cam, picking } = sized();
    cam.setUsePivot(false);
    cam.start(150, 50);
    assert.equal(picking._calls, 0);
    vecNear(cam._lastNormalizedMouseXY, [0.5, 0], 1e-12);
  });
});

describe('Camera translation and zoom', () => {
  it('translate scales pixels by speed * transZ / 54', () => {
    const { cam } = sized();
    cam.translate(10, 5);
    vecNear(cam._trans, [-10 * 150 * 30 / 54, 5 * 150 * 30 / 54, 30], 1e-9);
  });

  it('zoom dollys along offset->trans, symmetric in sign', () => {
    const { cam } = sized();
    cam.zoom(0.1);
    assert.ok(near(cam._trans[2], 30 - 30 * 0.1 * 150 / 54, 1e-9), `z=${cam._trans[2]}`);
    const other = sized().cam;
    other.zoom(-0.1);
    assert.ok(near(other._trans[2], 30 + 30 * 0.1 * 150 / 54, 1e-9), `z=${other._trans[2]}`);
  });

  it('updateTranslation strafes with moveX/moveZ', () => {
    const { cam } = sized();
    cam._moveX = 1;
    cam._moveZ = 1;
    cam.updateTranslation();
    vecNear(cam._trans, [0.225, 0, 30.375], 1e-9);
  });
});

describe('Camera orthographic mode', () => {
  it('uses ortho zoom scaling and fixed transZ', () => {
    const { cam } = sized();
    cam.setProjectionType(Enums.Projection.ORTHOGRAPHIC);
    assert.equal(cam.isOrthographic(), true);
    assert.ok(near(cam._proj[0], 1 / 3.3, 1e-7), `p0=${cam._proj[0]}`);
    assert.ok(near(cam._proj[5], 1 / 1.65, 1e-7), `p5=${cam._proj[5]}`);
    assert.equal(cam.getTransZ(), 1000);
    assert.ok(near(cam.getConstantScreen(), 800 / 0.0165, 1e-6));
    assert.ok(near(cam.computeFrustumFit(), 1.0000005, 1e-6));
  });
});

describe('Camera reset views (immediate-delay seam)', () => {
  const immediate = (cam) => { cam.delay = (cb) => cb(1.0); };

  it('resetView lands at trans z=80 with identity rotation', () => {
    const { cam } = sized();
    immediate(cam);
    cam.resetView();
    vecNear(cam._trans, [0, 0, 80], 1e-9);
    vecNear(cam._quatRot, [0, 0, 0, 1], 1e-9);
    assert.deepEqual(cam._center, [0, 0, 0]);
    assert.deepEqual(cam._offset, [0, 0, 0]);
  });

  it('resetViewTop/Back target the exact snap quaternions; toggles flip', () => {
    const { cam } = sized();
    immediate(cam);
    cam.resetViewTop();
    vecNear(cam._quatRot, [Math.SQRT1_2, 0, 0, Math.SQRT1_2], 1e-9);
    cam.resetViewFront();
    vecNear(cam._quatRot, [0, 0, 0, 1], 1e-9);
    cam.toggleViewFront();
    vecNear(cam._quatRot, [0, 1, 0, 0], 1e-9);
    cam.toggleViewFront();
    vecNear(cam._quatRot, [0, 0, 0, 1], 1e-9);
  });

  it('snapClosestRotation snaps rotY=1.0 to the 90-degree component', () => {
    const { cam } = sized();
    immediate(cam);
    cam.setOrbit(0, 1.0);
    cam.snapClosestRotation();
    vecNear(cam._quatRot, [0, Math.SQRT1_2, 0, Math.SQRT1_2], 1e-9);
    assert.ok(near(cam._rotY, Math.PI / 2, 1e-9), `rotY=${cam._rotY}`);
  });
});

describe('Camera delay machinery', () => {
  it('delay with duration 0 applies immediately; negative never fires', () => {
    const { cam } = makeCam();
    const calls = [];
    cam.delay((dr, r) => calls.push([dr, r]), 0);
    cam.delay((dr, r) => calls.push([dr, r]), -1);
    assert.deepEqual(calls, [[1, undefined]]);
  });

  it('timed delay eases out quart, ticks every 16.6ms and clears itself', () => {
    const { cam } = makeCam();
    const RealDate = globalThis.Date;
    let savedFn = null;
    let savedMs = null;
    let cleared = null;
    let fakeNow = 1000000;
    const realSI = globalThis.setInterval;
    const realCI = globalThis.clearInterval;
    globalThis.setInterval = (fn, ms) => { savedFn = fn; savedMs = ms; return 777; };
    globalThis.clearInterval = (id) => { cleared = id; };
    globalThis.Date = class extends RealDate { getTime() { return fakeNow; } };
    try {
      const seq = [];
      cam.delay((dr, r) => seq.push([dr, r]), 100, 'testtimer');
      assert.equal(savedMs, 16.6);
      assert.equal(cam._timers.testtimer, 777);
      fakeNow += 50; savedFn();
      fakeNow += 50; savedFn();
      // easeOutQuart(0.5) = 0.9375, then the remaining 0.0625 to reach 1
      assert.deepEqual(seq, [[0.9375, 0.9375], [0.0625, 1]]);
      assert.equal(cleared, 777);
      assert.equal(cam._timers.testtimer, 0);
    } finally {
      globalThis.Date = RealDate;
      globalThis.setInterval = realSI;
      globalThis.clearInterval = realCI;
    }
  });

  it('prefers-reduced-motion makes timed delays jump straight to the end state', () => {
    const { cam } = makeCam();
    const realMM = globalThis.matchMedia;
    const realSI = globalThis.setInterval;
    let intervalScheduled = false;
    globalThis.matchMedia = (q) => ({ matches: q === '(prefers-reduced-motion: reduce)' });
    globalThis.setInterval = () => { intervalScheduled = true; return 1; };
    try {
      const calls = [];
      cam.delay((dr, r) => calls.push([dr, r]), 200, 'snap');
      assert.deepEqual(calls, [[1, undefined]]); // applied immediately, like duration=0
      assert.equal(intervalScheduled, false);
      assert.ok(!cam._timers.snap);
    } finally {
      globalThis.matchMedia = realMM;
      globalThis.setInterval = realSI;
    }
  });

  it('without reduced-motion preference the timed path still schedules ticks', () => {
    const { cam } = makeCam();
    const realMM = globalThis.matchMedia;
    const realSI = globalThis.setInterval;
    let intervalScheduled = false;
    globalThis.matchMedia = () => ({ matches: false });
    globalThis.setInterval = () => { intervalScheduled = true; return 55; };
    try {
      const calls = [];
      cam.delay((dr, r) => calls.push([dr, r]), 200, 'snap');
      assert.deepEqual(calls, []); // not applied synchronously
      assert.equal(intervalScheduled, true);
      assert.equal(cam._timers.snap, 55);
      cam.clearTimerN('snap');
    } finally {
      globalThis.matchMedia = realMM;
      globalThis.setInterval = realSI;
    }
  });

  it('missing matchMedia (older engines) falls back to timed delays', () => {
    const { cam } = makeCam();
    const realMM = globalThis.matchMedia;
    const realSI = globalThis.setInterval;
    let intervalScheduled = false;
    delete globalThis.matchMedia;
    globalThis.setInterval = () => { intervalScheduled = true; return 56; };
    try {
      cam.delay(() => {}, 200, 'snap');
      assert.equal(intervalScheduled, true);
      cam.clearTimerN('snap');
    } finally {
      globalThis.matchMedia = realMM;
      globalThis.setInterval = realSI;
    }
  });

  it('delta appliers accumulate, update the view and render', () => {
    const { cam, state } = sized();
    cam._translateDelta([2, 0, 0], 0.5);
    vecNear(cam._trans, [1, 0, 30], 1e-9);
    assert.equal(state.renders, 1);
    cam._rotDelta([0.1, 0.2], 1);
    assert.ok(near(cam._rotX, 0.1, 1e-12) && near(cam._rotY, 0.2, 1e-12));
    const plane = sized().cam;
    plane.setMode(Enums.CameraMode.PLANE);
    plane._rotDelta([0, 1, 0, 0.5], 1);
    vecNear(plane._quatRot, [0, Math.sin(0.25), 0, Math.cos(0.25)], 1e-9);
    cam._centerDelta([0, 2, 0], 0.5);
    assert.deepEqual(cam._center, [0, 1, 0]);
    cam._offsetDelta([4, 0, 0], 0.25);
    assert.deepEqual(cam._offset, [1, 0, 0]);
  });
});
