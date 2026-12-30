// Characterization tests for src/gui/GuiTopology.js (class
// GuiMultiresolution) — the Topology panel: menu construction,
// multiresolution level operations (subdivide/reverse/delete
// lower+higher/resolution slider), dynamic-topology conversion
// both ways, voxel/MC remesh dispatch, and the R-key remesh
// shortcut. Written against the public API before its split into
// GuiTopologyBuild + Remesh + Dynamic + Multires, so the refactor
// must keep them green. Remesh.remesh is monkeypatched where the
// test targets GuiTopology's dispatch (not the remesher itself).

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it, beforeEach, afterEach } from 'node:test';
import GuiMultiresolution from '../src/gui/GuiTopology.js';
import Mesh from '../src/mesh/Mesh.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import MeshDynamic from '../src/mesh/dynamic/MeshDynamic.js';
import Multimesh from '../src/mesh/multiresolution/Multimesh.js';
import RenderData from '../src/mesh/RenderData.js';
import Remesh from '../src/editing/Remesh.js';
import StateMultiresolution from '../src/states/StateMultiresolution.js';

console.time = () => {};
console.timeEnd = () => {};

const alerts = [], confirms = [];
let confirmResult = false;
const stubAlert = (m) => alerts.push(m);
const stubConfirm = (m) => { confirms.push(m); return confirmResult; };
globalThis.alert = stubAlert;
globalThis.confirm = stubConfirm;
beforeEach(() => { alerts.length = 0; confirms.length = 0; confirmResult = false; });
afterEach(() => {
  // keep the recording stubs installed (window === globalThis here)
  globalThis.alert = stubAlert;
  globalThis.confirm = stubConfirm;
});

function fakeCtrl(kind, label) {
  return {
    _kind: kind, _label: label, _value: undefined, _cb: null, _obj: null, _prop: null,
    _visible: undefined, _enable: undefined, _max: undefined, _min: undefined, _silent: [],
    domButton: { style: {} },
    setValue(v, silent) {
      this._silent.push(!!silent);
      if (this._obj) { this._obj[this._prop] = v; this._value = v; }
      else { this._value = v; if (!silent && this._cb) this._cb(v); }
    },
    getValue() { return this._obj ? this._obj[this._prop] : this._value; },
    setVisibility(v) { this._visible = v; },
    setEnable(v) { this._enable = v; },
    setMax(v) { this._max = v; }
  };
}
function bindCtrl(c, a, b) {
  if (typeof b === 'function') { c._value = a; c._cb = b; }
  else if (b && typeof b === 'object' || typeof b === 'string') { c._obj = a; c._prop = b; }
  return c;
}
function fakeMenu(log) {
  return {
    _closed: false, _visibility: undefined, _sliders: [], _checks: [], _buttons: [],
    close() { this._closed = true; log.push('menu.close'); },
    setVisibility(v) { this._visibility = v; },
    addTitle(t) { log.push('addTitle(' + t + ')'); return fakeCtrl('title', t); },
    addSlider(label, a, b, min, max) {
      const c = bindCtrl(fakeCtrl('slider', label), a, b);
      c._min = min; c._max = max; this._sliders.push(c); return c;
    },
    addCheckbox(label, a, b) { const c = bindCtrl(fakeCtrl('check', label), a, b); this._checks.push(c); return c; },
    addButton(label, a, b, shortcut) { this._buttons.push({ label, shortcut }); return fakeCtrl('btn', label); },
    addDualButton(l1, l2) { return [fakeCtrl('dual', l1), fakeCtrl('dual', l2)]; }
  };
}

const fakeGl = {
  ARRAY_BUFFER: 1, ELEMENT_ARRAY_BUFFER: 2, STATIC_DRAW: 3, DYNAMIC_DRAW: 4, TRIANGLES: 5, LINES: 6,
  createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, bufferSubData() {}, deleteBuffer() {}
};
const CUBE_V = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
const CUBE_F_MULTI = [0,3,2,1, 4,5,6,7, 0,1,5,4, 1,2,6,5, 2,3,7,6, 3,0,4,7];
const CUBE_F_DYN = [0,1,2,3, 4,6,5,7, 2,6,7,3, 0,4,5,1, 1,5,6,2, 7,4,0,3];

function makeStatic(faces) {
  const src = new MeshStatic(null);
  src.setVertices(new Float32Array(CUBE_V));
  src.setFaces(new Uint32Array(faces));
  src.setRenderData(new RenderData(fakeGl));
  Mesh.OPTIMIZE = false;
  src.init();
  Mesh.OPTIMIZE = true;
  return src;
}
function makeDynamic() {
  const src = new MeshStatic();
  src.setVertices(new Float32Array(CUBE_V));
  src.setFaces(new Uint32Array(CUBE_F_DYN));
  src.setRenderData(new RenderData(fakeGl));
  src.init();
  return new MeshDynamic(src);
}
function makeMulti(levels = 1) {
  const mm = new Multimesh(makeStatic(CUBE_F_MULTI));
  for (let i = 1; i < levels; ++i) mm.addLevel();
  return mm;
}

function makeHarness() {
  const log = [];
  const states = [], addRemoves = [];
  const main = {
    _mesh: null, _meshes: [], _selected: [],
    renders: 0, replaced: [], meshSets: [],
    getMesh() { return this._mesh; },
    getMeshes() { return this._meshes; },
    getSelectedMeshes() { return this._selected; },
    getIndexMesh(m) { return this._meshes.indexOf(m); },
    replaceMesh(oldM, newM) { this.replaced.push([oldM, newM]); },
    setMesh(m) { this.meshSets.push(m); this._mesh = m; },
    render() { this.renders++; },
    getStateManager() { return {
      pushState(s) { states.push(s); },
      pushStateAddRemove(n, o, third) { addRemoves.push([n, o, third]); }
    }; }
  };
  const menu = fakeMenu(log);
  const guiParent = { addMenu: (t) => { log.push('addMenu(' + t + ')'); return menu; } };
  let infoCalls = 0;
  const ctrlGui = { _main: main, updateMeshInfo() { infoCalls++; } };
  const gt = new GuiMultiresolution(guiParent, ctrlGui);
  return { gt, main, menu, log, states, addRemoves, infoCalls: () => infoCalls };
}

const enables = (gt) => [gt._ctrlReverse._enable, gt._ctrlSubdivide._enable, gt._ctrlDelLower._enable, gt._ctrlDelHigher._enable];
const dynVis = (gt) => [gt._ctrlDynSubd._visible, gt._ctrlDynDec._visible, gt._ctrlDynLin._visible];

describe('GuiTopology construction', () => {
  it('builds the Topology menu: resolution slider, dual buttons, remesh + dynamic sections', () => {
    const resBefore = Remesh.RESOLUTION;
    const h = makeHarness();
    const { gt, menu, log } = h;
    assert.equal(log[0], 'addMenu(Topology)');
    assert.equal(menu._closed, true);
    assert.ok(log.includes('addTitle(Multiresolution)'));
    assert.ok(log.includes('addTitle(Voxel remeshing (quads))'));
    assert.ok(log.includes('addTitle(Dynamic Topology)'));
    // resolution slider starts pinned at 1..1
    assert.equal(gt._ctrlResolution.getValue(), 1);
    assert.equal(gt._ctrlResolution._min, 1);
    assert.equal(gt._ctrlResolution._max, 1);
    // dual buttons stored, delete buttons are red-tinted
    assert.ok(gt._ctrlReverse && gt._ctrlSubdivide && gt._ctrlDelLower && gt._ctrlDelHigher);
    assert.equal(gt._dualButtonDel[0], gt._ctrlDelLower);
    assert.equal(gt._dualButtonDel[1], gt._ctrlDelHigher);
    assert.equal(gt._ctrlDelLower.domButton.style.background, 'rgba(230,53,59,0.35)');
    assert.equal(gt._ctrlDelHigher.domButton.style.background, 'rgba(230,53,59,0.35)');
    // both remesh sliders seeded from Remesh.RESOLUTION, range 8..400
    assert.equal(gt._ctrlRes1.getValue(), resBefore);
    assert.equal(gt._ctrlRes2.getValue(), resBefore);
    assert.equal(gt._ctrlRes1._min, 8);
    assert.equal(gt._ctrlRes1._max, 400);
    // object-bound checkboxes point at the right owners
    const boundTo = (obj, prop) => menu._checks.find(c => c._obj === obj && c._prop === prop);
    assert.ok(boundTo(Remesh, 'BLOCK'));
    assert.ok(boundTo(Remesh, 'SMOOTHING'));
    assert.ok(boundTo(MeshDynamic, 'LINEAR'));
    const dynSlider = (prop) => menu._sliders.find(c => c._obj === MeshDynamic && c._prop === prop);
    assert.ok(dynSlider('SUBDIVISION_FACTOR'));
    assert.ok(dynSlider('DECIMATION_FACTOR'));
    // dynamic checkbox starts off, dynamic sub-controls hidden after init
    assert.equal(gt._ctrlDynamic.getValue(), false);
    assert.deepEqual(dynVis(gt), [false, false, false]);
    // voxel remesh button advertises the R shortcut; MC remesh has none
    // (both are labelled 'Remesh' in English, so check call order)
    assert.equal(menu._buttons.length, 2);
    assert.equal(menu._buttons[0].shortcut, 'R');
    assert.equal(menu._buttons[1].shortcut, undefined);
  });

  it('updateDynamicVisibility toggles the three dynamic sub-controls', () => {
    const h = makeHarness();
    h.gt.updateDynamicVisibility(true);
    assert.deepEqual(dynVis(h.gt), [true, true, true]);
    h.gt.updateDynamicVisibility(false);
    assert.deepEqual(dynVis(h.gt), [false, false, false]);
  });
});

describe('GuiTopology conversions', () => {
  it('isMultimesh is truthiness of mesh._meshes', () => {
    const { gt } = makeHarness();
    assert.equal(gt.isMultimesh(null), false);
    assert.equal(gt.isMultimesh({}), false);
    assert.equal(gt.isMultimesh({ _meshes: [] }), true); // empty array is truthy
    assert.equal(gt.isMultimesh({ _meshes: null }), false);
  });

  it('convertToStaticMesh: static identity; dynamic becomes MeshStatic with same id/counts', () => {
    const { gt } = makeHarness();
    const st = makeStatic(CUBE_F_DYN);
    assert.equal(gt.convertToStaticMesh(st), st);
    const dyn = makeDynamic();
    const conv = gt.convertToStaticMesh(dyn);
    assert.ok(conv instanceof MeshStatic);
    assert.equal(conv.isDynamic, undefined);
    assert.equal(conv.getNbVertices(), 8);
    assert.equal(conv.getNbFaces(), 12);
    assert.equal(conv.getNbTriangles(), 12);
    assert.equal(conv.getID(), dyn.getID());
    assert.equal(Mesh.OPTIMIZE, true); // restored after init
  });

  it('convertToMultimesh: multimesh identity; static wrapped in one-level Multimesh', () => {
    const { gt } = makeHarness();
    const mm = makeMulti();
    assert.equal(gt.convertToMultimesh(mm), mm);
    const wrapped = gt.convertToMultimesh(makeStatic(CUBE_F_MULTI));
    assert.ok(wrapped instanceof Multimesh);
    assert.equal(wrapped._meshes.length, 1);
    assert.equal(wrapped._sel, 0);
  });

  it('dynamicToggleActivate: no mesh is a no-op', () => {
    const h = makeHarness();
    h.gt.dynamicToggleActivate();
    assert.deepEqual(h.addRemoves, []);
    assert.deepEqual(h.main.replaced, []);
  });

  it('dynamicToggleActivate converts static->MeshDynamic and pushes state', () => {
    const h = makeHarness();
    const cube = makeStatic(CUBE_F_DYN);
    h.main._mesh = cube;
    h.gt.dynamicToggleActivate();
    const [oldM, newM] = h.main.replaced.at(-1);
    assert.equal(oldM, cube);
    assert.ok(newM instanceof MeshDynamic);
    assert.equal(newM.isDynamic, true);
    assert.deepEqual(dynVis(h.gt), [true, true, true]);
    assert.equal(h.addRemoves.length, 1);
    assert.equal(h.addRemoves[0][0], newM);
    assert.equal(h.addRemoves[0][1], cube);
  });

  it('dynamicToggleActivate converts dynamic->MeshStatic and hides dynamic controls', () => {
    const h = makeHarness();
    const dyn = makeDynamic();
    h.main._mesh = dyn;
    h.gt.dynamicToggleActivate();
    const [oldM, newM] = h.main.replaced.at(-1);
    assert.equal(oldM, dyn);
    assert.ok(newM instanceof MeshStatic);
    assert.equal(newM.isDynamic, undefined);
    assert.deepEqual(dynVis(h.gt), [false, false, false]);
    assert.equal(h.addRemoves[0][0], newM);
    assert.equal(h.addRemoves[0][1], dyn);
  });
});

describe('GuiTopology remesh dispatch', () => {
  it('remeshResolution sets Remesh.RESOLUTION and syncs both sliders silently', () => {
    const saved = Remesh.RESOLUTION;
    try {
      const { gt } = makeHarness();
      gt.remeshResolution(42);
      assert.equal(Remesh.RESOLUTION, 42);
      assert.equal(gt._ctrlRes1.getValue(), 42);
      assert.equal(gt._ctrlRes2.getValue(), 42);
      assert.equal(gt._ctrlRes1._silent.at(-1), true);
      assert.equal(gt._ctrlRes2._silent.at(-1), true);
    } finally { Remesh.RESOLUTION = saved; }
  });

  function withRemeshStub(retLayers, fn) {
    // GUI remesh dispatch is async (worker-backed): stub
    // remeshAsync with an immediately-resolved promise.
    const orig = Remesh.remeshAsync;
    const calls = [];
    Remesh.remeshAsync = (sel, mesh, manifold) => { calls.push([sel, mesh, manifold]); return Promise.resolve(retLayers()); };
    try { return fn(calls); } finally { Remesh.remeshAsync = orig; }
  }

  it('remesh with no mesh never calls the remesher', async () => {
    await withRemeshStub(() => null, async (calls) => {
      const h = makeHarness();
      await h.gt.remesh();
      assert.equal(calls.length, 0);
    });
  });

  it('remesh splices selected meshes out, pushes the new one, and records state', async () => {
    const ret = makeStatic(CUBE_F_MULTI);
    await withRemeshStub(() => ret, async (calls) => {
      const h = makeHarness();
      const a = makeStatic(CUBE_F_MULTI), b = makeStatic(CUBE_F_MULTI);
      h.main._mesh = a;
      h.main._meshes = [a, b];
      h.main._selected = [a, b];
      await h.gt.remesh();
      assert.equal(calls.length, 1);
      assert.equal(calls[0][2], undefined); // manifold undefined for voxel remesh
      assert.equal(calls[0][0][0], a);
      assert.equal(calls[0][0][1], b);
      assert.equal(calls[0][1], a); // current mesh argument
      assert.deepEqual(h.main._meshes, [ret]); // both spliced, result pushed
      assert.equal(h.main.meshSets.at(-1), ret);
      assert.equal(h.addRemoves.length, 1);
      assert.equal(h.addRemoves[0][0], ret);
      assert.deepEqual(h.addRemoves[0][1], [a, b]);
    });
  });

  it('remeshMC passes manifold=true', async () => {
    const ret = makeStatic(CUBE_F_MULTI);
    await withRemeshStub(() => ret, async (calls) => {
      const h = makeHarness();
      const a = makeStatic(CUBE_F_MULTI);
      h.main._mesh = a;
      h.main._meshes = [a];
      h.main._selected = [a];
      await h.gt.remeshMC();
      assert.equal(calls[0][2], true);
    });
  });

  it('remesh wraps the result back into MeshDynamic when the current mesh was dynamic', async () => {
    const ret = makeStatic(CUBE_F_MULTI);
    await withRemeshStub(() => ret, async (calls) => {
      const h = makeHarness();
      const dyn = makeDynamic();
      h.main._mesh = dyn;
      h.main._meshes = [dyn];
      h.main._selected = [dyn];
      await h.gt.remesh();
      // the dynamic selected mesh was converted to static before remeshing
      assert.ok(calls[0][0][0] instanceof MeshStatic);
      assert.notEqual(calls[0][0][0], dyn);
      const wrapped = h.main.meshSets.at(-1);
      assert.ok(wrapped instanceof MeshDynamic);
      assert.equal(wrapped.isDynamic, true);
    });
  });

  it('remesh ignores repeat triggers while a job is in flight', async () => {
    const ret = makeStatic(CUBE_F_MULTI);
    let release;
    const orig = Remesh.remeshAsync;
    const calls = [];
    Remesh.remeshAsync = (sel, mesh, manifold) => {
      calls.push([sel, mesh, manifold]);
      return new Promise((resolve) => { release = () => resolve(ret); });
    };
    try {
      const h = makeHarness();
      const a = makeStatic(CUBE_F_MULTI);
      h.main._mesh = a;
      h.main._meshes = [a];
      h.main._selected = [a];
      const p = h.gt.remesh();
      assert.equal(h.gt._remeshing, true);
      await h.gt.remesh(); // ignored while in flight
      assert.equal(calls.length, 1);
      release();
      await p;
      assert.equal(h.gt._remeshing, false);
      assert.equal(h.main.meshSets.at(-1), ret);
    } finally { Remesh.remeshAsync = orig; }
  });

  it('onKeyUp: handled events ignored; R remeshes; other keys only stopPropagation', async () => {
    const ret = makeStatic(CUBE_F_MULTI);
    await withRemeshStub(() => ret, async (calls) => {
      const h = makeHarness();
      let stopped = 0;
      const mk = (which, over = {}) => ({ which, stopPropagation() { stopped++; }, ...over });
      h.gt.onKeyUp(mk('R'.charCodeAt(0), { handled: true }));
      assert.equal(stopped, 0);
      h.gt.onKeyUp(mk('Z'.charCodeAt(0)));
      assert.equal(stopped, 1);
      assert.equal(calls.length, 0);
      const a = makeStatic(CUBE_F_MULTI);
      h.main._mesh = a;
      h.main._meshes = [a];
      h.main._selected = [a];
      h.gt.onKeyUp(mk('R'.charCodeAt(0)));
      await Promise.resolve();
      assert.equal(stopped, 2);
      assert.equal(calls.length, 1);
      assert.equal(h.main.meshSets.at(-1), ret);
    });
  });
});

describe('GuiTopology multiresolution operations', () => {
  it('subdivide with no mesh is a no-op', () => {
    const h = makeHarness();
    h.gt.subdivide();
    assert.deepEqual(h.main.replaced, []);
    assert.deepEqual(h.states, []);
    assert.deepEqual(alerts, []);
  });

  it('subdivide on a plain mesh wraps it in a Multimesh, adds a level, records states', () => {
    const h = makeHarness();
    const cube = makeStatic(CUBE_F_MULTI);
    h.main._mesh = cube;
    h.gt.subdivide();
    const mul = h.main.replaced.at(-1)[1];
    assert.equal(h.main.replaced.at(-1)[0], cube);
    assert.ok(mul instanceof Multimesh);
    assert.equal(mul._meshes.length, 2); // addLevel ran
    assert.equal(mul._sel, 1);
    assert.equal(h.addRemoves.length, 1);
    assert.equal(h.addRemoves[0][0], mul);
    assert.equal(h.addRemoves[0][1], cube);
    assert.equal(h.addRemoves[0][2], true);
    assert.equal(h.states.length, 1);
    assert.ok(h.states[0] instanceof StateMultiresolution);
    assert.equal(h.states[0]._type, StateMultiresolution.SUBDIVISION);
    assert.equal(h.main.meshSets.at(-1), mul);
    assert.equal(h.main.renders, 1);
  });

  it('subdivide below the top level alerts and does nothing', () => {
    const h = makeHarness();
    const mm = makeMulti(2);
    mm.selectResolution(0);
    h.main._mesh = mm;
    h.gt.subdivide();
    assert.deepEqual(alerts, ['Select the highest resolution before subdividing.']);
    assert.equal(mm._meshes.length, 2);
    assert.deepEqual(h.main.replaced, []);
    assert.deepEqual(h.states, []);
  });

  it('subdivide over 400k triangles asks first; cancelling aborts', () => {
    const h = makeHarness();
    const mm = makeMulti();
    mm.getNbTriangles = () => 400001;
    h.main._mesh = mm;
    confirmResult = false;
    h.gt.subdivide();
    assert.equal(confirms.length, 1);
    assert.ok(confirms[0].includes('will reach 24 faces')); // getNbFaces()*4 of the cube
    assert.equal(mm._meshes.length, 1);
    assert.deepEqual(h.states, []);
    confirmResult = true;
    h.gt.subdivide();
    assert.equal(mm._meshes.length, 2);
  });

  it('reverse above the lowest level alerts', () => {
    const h = makeHarness();
    const mm = makeMulti(2); // sel = 1 (top)
    h.main._mesh = mm;
    h.gt.reverse();
    assert.deepEqual(alerts, ['Select the lowest resolution before reversing.']);
    assert.deepEqual(h.states, []);
  });

  it('reverse at level 0 of a non-reversible mesh alerts (computeReverse undefined)', () => {
    const h = makeHarness();
    const mm = makeMulti();
    h.main._mesh = mm;
    h.gt.reverse();
    assert.equal(alerts.length, 1);
    assert.ok(alerts[0].startsWith('Sorry it is not possile to reverse this mesh.'));
    assert.deepEqual(h.main.replaced, []);
    assert.deepEqual(h.states, []);
    assert.equal(h.main.renders, 0);
  });

  it('reverse success path (computeReverse stubbed): state, setMesh, render; replace only when wrapping', () => {
    const orig = Multimesh.prototype.computeReverse;
    Multimesh.prototype.computeReverse = function () { return { fake: true }; };
    try {
      // current mesh already the multimesh: no replaceMesh
      const h = makeHarness();
      const mm = makeMulti(2);
      mm.selectResolution(0);
      h.main._mesh = mm;
      h.gt.reverse();
      assert.deepEqual(alerts, []);
      assert.deepEqual(h.main.replaced, []);
      assert.equal(h.states.length, 1);
      assert.equal(h.states[0]._type, StateMultiresolution.REVERSION);
      assert.equal(h.main.meshSets.at(-1), mm);
      assert.equal(h.main.renders, 1);

      // current mesh plain: wrapped first (replace + addRemove), then reverse flow
      const h2 = makeHarness();
      const cube = makeStatic(CUBE_F_MULTI);
      h2.main._mesh = cube;
      h2.gt.reverse();
      const mul = h2.main.replaced.at(-1)[1];
      assert.equal(h2.main.replaced.at(-1)[0], cube);
      assert.ok(mul instanceof Multimesh);
      assert.equal(h2.addRemoves.length, 1);
      assert.equal(h2.addRemoves[0][2], true);
      assert.equal(h2.states.length, 1);
      assert.equal(h2.main.meshSets.at(-1), mul);
    } finally { Multimesh.prototype.computeReverse = orig; }
  });

  it('deleteLower: alert without multimesh or at level 0; otherwise truncates and resyncs slider', () => {
    const h = makeHarness();
    h.gt.deleteLower();
    assert.deepEqual(alerts, ['There is no lower resolution level.']);
    alerts.length = 0;
    const mm = makeMulti(2);
    mm.selectResolution(0);
    h.main._mesh = mm;
    h.gt.deleteLower();
    assert.deepEqual(alerts, ['There is no lower resolution level.']);
    assert.equal(mm._meshes.length, 2);
    alerts.length = 0;
    mm.selectResolution(1);
    h.gt.deleteLower();
    assert.deepEqual(alerts, []);
    assert.equal(mm._meshes.length, 1);
    assert.equal(mm._sel, 0);
    assert.equal(h.states.length, 1);
    assert.equal(h.states[0]._type, StateMultiresolution.DELETE_LOWER);
    assert.equal(h.gt._ctrlResolution._max, 1);
    assert.equal(h.gt._ctrlResolution.getValue(), 1);
  });

  it('deleteHigher: alert without multimesh or at top; otherwise truncates and resyncs slider', () => {
    const h = makeHarness();
    h.main._mesh = makeStatic(CUBE_F_MULTI);
    h.gt.deleteHigher();
    assert.deepEqual(alerts, ['There is no higher resolution level.']);
    alerts.length = 0;
    const mm = makeMulti(2); // sel = top
    h.main._mesh = mm;
    h.gt.deleteHigher();
    assert.deepEqual(alerts, ['There is no higher resolution level.']);
    assert.equal(mm._meshes.length, 2);
    alerts.length = 0;
    mm.selectResolution(0);
    h.gt.deleteHigher();
    assert.deepEqual(alerts, []);
    assert.equal(mm._meshes.length, 1);
    assert.equal(h.states.length, 1);
    assert.equal(h.states[0]._type, StateMultiresolution.DELETE_HIGHER);
    assert.equal(h.gt._ctrlResolution._max, 1);
    assert.equal(h.gt._ctrlResolution.getValue(), 1);
  });

  it('onResolutionChanged: no mesh leaves button enables untouched', () => {
    const h = makeHarness();
    h.gt.onResolutionChanged(1);
    assert.deepEqual(enables(h.gt), [undefined, undefined, undefined, undefined]);
  });

  it('onResolutionChanged on a static mesh enables reverse+subdivide only', () => {
    const h = makeHarness();
    h.main._mesh = makeStatic(CUBE_F_MULTI);
    h.gt.onResolutionChanged(1);
    assert.deepEqual(enables(h.gt), [true, true, false, false]);
    assert.deepEqual(h.states, []);
    assert.equal(h.main.renders, 0);
  });

  it('onResolutionChanged enable matrix for multimesh; selection change pushes state + renders', () => {
    const h = makeHarness();
    const mm = makeMulti(2);
    mm.selectResolution(0);
    h.main._mesh = mm;
    h.gt.onResolutionChanged(1); // uiRes 0 == sel: enables only
    assert.deepEqual(enables(h.gt), [true, false, false, true]);
    assert.deepEqual(h.states, []);
    assert.equal(h.main.renders, 0);
    assert.equal(h.infoCalls(), 0);
    h.gt.onResolutionChanged(2); // uiRes 1: switch level
    assert.deepEqual(enables(h.gt), [false, true, true, false]);
    assert.equal(mm._sel, 1);
    assert.equal(h.states.length, 1);
    assert.equal(h.states[0]._type, StateMultiresolution.SELECTION);
    assert.equal(h.infoCalls(), 1);
    assert.equal(h.main.renders, 1);
  });

  it('updateMeshResolution matrix: (max,value)', () => {
    const h = makeHarness();
    const res = () => [h.gt._ctrlResolution._max, h.gt._ctrlResolution.getValue()];
    h.gt.updateMeshResolution();
    assert.deepEqual(res(), [1, 0]);
    h.main._mesh = makeStatic(CUBE_F_MULTI);
    h.gt.updateMeshResolution();
    assert.deepEqual(res(), [1, 0]);
    const mm = makeMulti(2);
    mm.selectResolution(0);
    h.main._mesh = mm;
    h.gt.updateMeshResolution();
    assert.deepEqual(res(), [2, 1]);
    mm.selectResolution(1);
    h.gt.updateMeshResolution();
    assert.deepEqual(res(), [2, 2]);
  });

  it('updateMesh: hides menu without mesh; syncs resolution + dynamic state with mesh', () => {
    const h = makeHarness();
    h.gt.updateMesh();
    assert.equal(h.menu._visibility, false);
    assert.equal(h.gt._ctrlResolution.getValue(), 1); // untouched (early return)

    h.main._mesh = makeStatic(CUBE_F_DYN);
    h.gt.updateMesh();
    assert.equal(h.menu._visibility, true);
    assert.deepEqual([h.gt._ctrlResolution._max, h.gt._ctrlResolution.getValue()], [1, 0]);
    // static meshes have isDynamic === undefined: propagated verbatim
    assert.deepEqual(dynVis(h.gt), [undefined, undefined, undefined]);
    assert.equal(h.gt._ctrlDynamic.getValue(), undefined);
    assert.equal(h.gt._ctrlDynamic._silent.at(-1), true);

    h.main._mesh = makeDynamic();
    h.gt.updateMesh();
    assert.deepEqual(dynVis(h.gt), [true, true, true]);
    assert.equal(h.gt._ctrlDynamic.getValue(), true);
  });
});
