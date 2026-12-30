// Characterization tests for src/gui/GuiSculpting.js — the Sculpting
// panel: menu construction, tool switching, modifier-key tool
// overrides (Shift→Smooth, Ctrl→Masking, Alt→invert sign) with
// restore-on-release, modal brush radius/intensity keyboard+mouse
// gestures, picker/negative/delete keys, and alpha-image import.
// Written against the public GuiSculpting API before its split into
// GuiSculptingBuild + Tool + Alpha + Keys + Modal, so the refactor
// must keep them green.
//
// Note: GuiSculptingTools widgets are module singletons; each
// construction re-inits them (controls accumulate). Tests always use
// the most recent harness's widgets via GuiSculptingTools.tools.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import GuiSculpting from '../src/gui/GuiSculpting.js';
import GuiSculptingTools from '../src/gui/GuiSculptingTools.js';
import Enums from '../src/misc/Enums.js';

const elems = {};
document.getElementById = (id) => (elems[id] ??= {
  id, listeners: [], removed: [], clicks: 0, value: 'x',
  addEventListener(t, cb) { this.listeners.push([t, cb]); },
  removeEventListener(t, cb) { this.removed.push([t, cb]); },
  click() { this.clicks++; }
});

// yagui-like fake control. Two binding forms:
//  - value+callback: (value, cb)      -> setValue stores + fires cb
//  - object+property: (obj, 'prop')   -> setValue writes obj[prop]
// setValue(v, true) is silent (no callback), as in real yagui.
function fakeCtrl(kind, label) {
  return {
    _kind: kind, _label: label, _value: undefined, _cb: null, _obj: null, _prop: null,
    _visible: undefined, _options: [], _opts: undefined,
    setValue(v, silent) {
      if (this._obj) { this._obj[this._prop] = v; this._value = v; }
      else {
        this._value = v;
        if (!silent && this._cb) this._cb(v);
      }
    },
    getValue() { return this._obj ? this._obj[this._prop] : this._value; },
    setVisibility(v) { this._visible = v; },
    addOptions(o) { this._options.push(o); }
  };
}
function bindCtrl(c, a, b) {
  if (typeof b === 'function') { c._value = a; c._cb = b; }
  else if (b && typeof b === 'object' || typeof b === 'string') { c._obj = a; c._prop = b; }
  return c;
}
function fakeMenu(log) {
  return {
    _opened: false, _visibility: undefined,
    open() { this._opened = true; },
    setVisibility(v) { this._visibility = v; },
    addTitle(t) { log.push('addTitle(' + t + ')'); return fakeCtrl('title', t); },
    addCombobox(label, a, b, opts) { log.push('addCombobox(' + label + ')'); const c = bindCtrl(fakeCtrl('combo', label), a, b); c._opts = opts; return c; },
    addSlider(label, a, b) { return bindCtrl(fakeCtrl('slider', label), a, b); },
    addCheckbox(label, a, b) { log.push('addCheckbox(' + label + ')'); return bindCtrl(fakeCtrl('check', label), a, b); },
    addButton(label) { return fakeCtrl('btn', label); },
    addColor(label, val, cb) { const c = fakeCtrl('color', label); c._value = val; c._cb = cb; return c; },
    addDualButton(l1, l2) { return [fakeCtrl('dual', l1), fakeCtrl('dual', l2)]; }
  };
}

function makeHarness({ toolIndex = Enums.Tools.BRUSH, canCont = true, symmetry = false } = {}) {
  const log = [];
  const selCalls = [];
  const selection = {
    calls: selCalls,
    setOffsetX(v) { selCalls.push('setOffsetX:' + v); },
    setIsEditMode(v) { selCalls.push('setIsEditMode:' + v); }
  };
  const tools = Array.from({ length: 13 }, () => ({
    _radius: 100, _intensity: 0.5, _hardness: 0.5, _negative: false,
    _color: [1, 0, 0], _material: [0.4, 0.2], _pickColor: false, _idAlpha: 0,
    _writeAlbedo: true, _writeRoughness: false, _writeMetalness: false,
    setPickCallback() {}
  }));
  const sculptCalls = [];
  let curTool = toolIndex;
  const sculptManager = {
    _symmetry: symmetry, _continuous: false, _canCont: canCont,
    getToolIndex() { return curTool; },
    setToolIndex(v) { sculptCalls.push('setToolIndex:' + v); curTool = v; },
    canBeContinuous() { return this._canCont; },
    getSelection() { return selection; },
    getTool(i) { return tools[i]; }
  };
  const pickCalls = [];
  const main = {
    _action: Enums.Action.NOTHING, _focusGui: false, _mesh: null,
    renders: 0, rendersOver: 0, deleted: 0, cursor: null, mousePos: null,
    alphaLoaded: null,
    getSculptManager() { return sculptManager; },
    render() { this.renders++; },
    renderSelectOverRtt() { this.rendersOver++; },
    getPicking() { return {
      updateLocalAndWorldRadius2() { pickCalls.push('updateLocalAndWorldRadius2'); },
      intersectionMouseMeshes() { pickCalls.push('intersectionMouseMeshes'); }
    }; },
    getMesh() { return this._mesh; },
    getPixelRatio() { return 2; },
    setMousePosition(e) { this.mousePos = [e.pageX, e.pageY]; },
    setCanvasCursor(c) { this.cursor = c; },
    deleteCurrentSelection() { this.deleted++; },
    onLoadAlphaImage(img, name, tool) { this.alphaLoaded = { src: img.src, name, tool }; }
  };
  const menu = fakeMenu(log);
  const guiParent = { addMenu: (t) => { log.push('addMenu(' + t + ')'); return menu; } };
  const alphaBefore = elems.alphaopen?.listeners.length ?? 0;
  const gs = new GuiSculpting(guiParent, { _main: main });
  return { gs, main, sculptManager, sculptCalls, selection, selCalls, pickCalls, tools, menu, log, alphaBefore };
}

const widget = (i) => GuiSculptingTools.tools[i];
const keyEv = (which, over = {}) => ({
  which, shiftKey: false, altKey: false, ctrlKey: false,
  stopped: 0, prevented: 0,
  stopPropagation() { this.stopped++; },
  preventDefault() { this.prevented++; },
  ...over
});

describe('GuiSculpting construction', () => {
  it('defaults and menu build; init selects current tool once', () => {
    const h = makeHarness();
    const { gs, sculptManager, menu, pickCalls } = h;
    assert.equal(gs._sculptManager, sculptManager);
    assert.equal(gs._toolOnRelease, -1);
    assert.equal(gs._invertSign, false);
    assert.equal(gs._modalBrushRadius, false);
    assert.equal(gs._modalBrushIntensity, false);
    assert.equal(gs._lastPageX, 0);
    assert.equal(gs._refX, 0);
    assert.equal(gs._menu, menu);
    assert.equal(menu._opened, true);
    assert.ok(h.log.includes('addMenu(Sculpting & Painting)'));
    assert.equal(gs._ctrlSculpt.getValue(), Enums.Tools.BRUSH);
    assert.equal(gs._ctrlSculpt._opts.length, 13);
    assert.equal(gs._ctrlSculpt._opts[Enums.Tools.BRUSH], 'Brush');
    assert.equal(gs._ctrlSculpt._opts[Enums.Tools.TRANSFORM], 'Transform (E)');
    assert.equal(gs._ctrlSymmetry.getValue(), false);
    // continuous checkbox is object-bound to the sculpt manager
    assert.equal(gs._ctrlContinuous.getValue(), sculptManager._continuous);
    // initial visibility from onChangeTool during init
    assert.equal(gs._ctrlContinuous._visible, true);
    assert.equal(gs._ctrlSymmetry._visible, true);
    assert.equal(gs._ctrlTitleCommon._visible, true);
    assert.deepEqual(pickCalls, ['updateLocalAndWorldRadius2']);
    // alpha input listener registered
    assert.equal(elems.alphaopen.listeners.length, h.alphaBefore + 1);
    assert.equal(elems.alphaopen.listeners.at(-1)[0], 'change');
    // brush widget built with radius/intensity/alpha controls
    assert.equal(widget(Enums.Tools.BRUSH)._ctrlRadius.getValue(), 100);
    assert.equal(widget(Enums.Tools.BRUSH)._ctrlIntensity.getValue(), 50);
    assert.ok(widget(Enums.Tools.BRUSH)._ctrlAlpha);
    assert.equal(widget(Enums.Tools.TRANSFORM)._ctrls.length >= 0, true);
    assert.equal(widget(Enums.Tools.TRANSFORM)._ctrlRadius, undefined);
  });

  it('removeEvents detaches the alpha listener', () => {
    const h = makeHarness();
    const before = elems.alphaopen.removed.length;
    h.gs.removeEvents();
    assert.equal(elems.alphaopen.removed.length, before + 1);
    assert.equal(elems.alphaopen.removed.at(-1)[0], 'change');
  });
});

describe('GuiSculpting tool switching', () => {
  it('onChangeTool: visibility matrix and widget show/hide', () => {
    const h = makeHarness({ canCont: false });
    const { gs, sculptManager, sculptCalls, pickCalls } = h;
    sculptCalls.length = 0; // init already recorded setToolIndex:<initial>
    gs.onChangeTool(Enums.Tools.TRANSFORM);
    assert.deepEqual(sculptCalls, ['setToolIndex:12']);
    assert.equal(sculptManager.getToolIndex(), Enums.Tools.TRANSFORM);
    assert.equal(gs._ctrlContinuous._visible, false); // canBeContinuous false
    assert.equal(gs._ctrlSymmetry._visible, false); // TRANSFORM hides symmetry
    assert.equal(gs._ctrlTitleCommon._visible, false);
    // BRUSH widget controls all hidden; called updateLocalAndWorldRadius2
    assert.ok(widget(Enums.Tools.BRUSH)._ctrls.every(c => c._visible === false));
    assert.equal(pickCalls.at(-1), 'updateLocalAndWorldRadius2');

    sculptManager._canCont = true;
    gs.onChangeTool(Enums.Tools.BRUSH);
    assert.equal(gs._ctrlContinuous._visible, true);
    assert.equal(gs._ctrlSymmetry._visible, true);
    assert.equal(gs._ctrlTitleCommon._visible, true);
    assert.ok(widget(Enums.Tools.BRUSH)._ctrls.every(c => c._visible === true));
  });

  it('combobox setValue drives onChangeTool (getSelectedTool)', () => {
    const h = makeHarness();
    h.gs._ctrlSculpt.setValue(Enums.Tools.SMOOTH);
    assert.equal(h.gs.getSelectedTool(), Enums.Tools.SMOOTH);
    assert.equal(h.sculptManager.getToolIndex(), Enums.Tools.SMOOTH);
  });

  it('onSymmetryChange writes manager flag and renders', () => {
    const h = makeHarness();
    h.gs.onSymmetryChange(true);
    assert.equal(h.sculptManager._symmetry, true);
    assert.equal(h.main.renders, 1);
  });

  it('updateMesh mirrors current-mesh presence to menu visibility', () => {
    const h = makeHarness();
    h.gs.updateMesh();
    assert.equal(h.menu._visibility, false);
    h.main._mesh = {};
    h.gs.updateMesh();
    assert.equal(h.menu._visibility, true);
  });

  it('addAlphaOptions reaches every tool widget except TRANSFORM', () => {
    const h = makeHarness();
    const opts = { 0: 'None' };
    h.gs.addAlphaOptions(opts);
    let count = 0;
    for (let i = 0; i < 13; ++i) {
      const w = widget(i);
      if (i === Enums.Tools.TRANSFORM) {
        assert.equal(w._ctrlAlpha, undefined);
      } else {
        assert.ok(w._ctrlAlpha._options.includes(opts), 'tool ' + i);
        count++;
      }
    }
    assert.equal(count, 12);
  });
});

describe('GuiSculpting modifier-key tool overrides', () => {
  it('Shift swaps to SMOOTH and mouse-up restores; re-shift while SMOOTH is a no-op', () => {
    const h = makeHarness();
    const { gs, sculptCalls } = h;
    assert.equal(gs._checkModifierKey({ shiftKey: true, altKey: false, ctrlKey: false }), false);
    assert.equal(gs._toolOnRelease, Enums.Tools.BRUSH);
    assert.equal(gs.getSelectedTool(), Enums.Tools.SMOOTH);
    sculptCalls.length = 0;
    gs._checkModifierKey({ shiftKey: true, altKey: false, ctrlKey: false });
    assert.equal(gs._toolOnRelease, Enums.Tools.BRUSH); // unchanged
    assert.deepEqual(sculptCalls, []); // no re-set
    gs.onMouseUp({ ctrlKey: false, shiftKey: false });
    assert.equal(gs.getSelectedTool(), Enums.Tools.BRUSH);
    assert.equal(gs._toolOnRelease, -1);
  });

  it('Ctrl swaps to MASKING; mouse-up with Ctrl held does not restore', () => {
    const h = makeHarness();
    const { gs } = h;
    gs._checkModifierKey({ shiftKey: false, altKey: false, ctrlKey: true });
    assert.equal(gs._toolOnRelease, Enums.Tools.BRUSH);
    assert.equal(gs.getSelectedTool(), Enums.Tools.MASKING);
    gs.onMouseUp({ ctrlKey: true, shiftKey: false });
    assert.equal(gs.getSelectedTool(), Enums.Tools.MASKING);
    assert.equal(gs._toolOnRelease, Enums.Tools.BRUSH);
    gs.onMouseUp({ ctrlKey: false, shiftKey: false });
    assert.equal(gs.getSelectedTool(), Enums.Tools.BRUSH);
  });

  it('Alt inverts sign once; repeated Alt is a no-op; releaseInvertSign flips back', () => {
    const h = makeHarness();
    const { gs, tools } = h;
    assert.equal(gs._checkModifierKey({ shiftKey: false, altKey: true, ctrlKey: false }), true);
    assert.equal(gs._invertSign, true);
    assert.equal(tools[Enums.Tools.BRUSH]._negative, true);
    // already inverted: returns true without toggling again
    assert.equal(gs._checkModifierKey({ shiftKey: false, altKey: true, ctrlKey: false }), true);
    assert.equal(tools[Enums.Tools.BRUSH]._negative, true);
    gs.releaseInvertSign();
    assert.equal(gs._invertSign, false);
    assert.equal(tools[Enums.Tools.BRUSH]._negative, false);
    // release when not inverted: no-op
    gs.releaseInvertSign();
    assert.equal(tools[Enums.Tools.BRUSH]._negative, false);
  });

  it('Shift+Alt returns true without inverting or swapping (quirk)', () => {
    const h = makeHarness();
    const { gs, tools } = h;
    assert.equal(gs._checkModifierKey({ shiftKey: true, altKey: true, ctrlKey: false }), true);
    assert.equal(gs._invertSign, false);
    assert.equal(tools[Enums.Tools.BRUSH]._negative, false);
    assert.equal(gs.getSelectedTool(), Enums.Tools.BRUSH);
    assert.equal(gs._toolOnRelease, -1);
  });

  it('busy action: Shift/Ctrl swaps blocked, Alt invert still works', () => {
    const h = makeHarness();
    const { gs } = h;
    h.main._action = Enums.Action.SCULPT_EDIT;
    assert.equal(gs._checkModifierKey({ shiftKey: true, altKey: false, ctrlKey: false }), false);
    assert.equal(gs.getSelectedTool(), Enums.Tools.BRUSH);
    assert.equal(gs._checkModifierKey({ shiftKey: false, altKey: false, ctrlKey: true }), false);
    assert.equal(gs.getSelectedTool(), Enums.Tools.BRUSH);
    assert.equal(gs._checkModifierKey({ shiftKey: false, altKey: true, ctrlKey: false }), true);
    assert.equal(gs._invertSign, true);
    gs.releaseInvertSign();
  });

  it('key-up with Alt held still restores tool when a release is pending', () => {
    const h = makeHarness();
    const { gs } = h;
    gs._checkModifierKey({ shiftKey: true, altKey: false, ctrlKey: false }); // -> SMOOTH, pending BRUSH
    // Alt press while on SMOOTH: sets _invertSign (SMOOTH widget has no toggleNegative)
    gs._checkModifierKey({ shiftKey: false, altKey: true, ctrlKey: false });
    assert.equal(gs._invertSign, true);
    gs.onKeyUp({ which: 0, altKey: true, ctrlKey: false, shiftKey: false });
    assert.equal(gs.getSelectedTool(), Enums.Tools.BRUSH);
    assert.equal(gs._toolOnRelease, -1);
    assert.equal(gs._invertSign, false); // released despite Alt held (releaseTool clause)
  });

  it('key-up without Alt releases the invert sign', () => {
    const h = makeHarness();
    const { gs, tools } = h;
    gs._checkModifierKey({ shiftKey: false, altKey: true, ctrlKey: false });
    assert.equal(tools[Enums.Tools.BRUSH]._negative, true);
    gs.onKeyUp({ which: 0, altKey: false, ctrlKey: false, shiftKey: false });
    assert.equal(gs._invertSign, false);
    assert.equal(tools[Enums.Tools.BRUSH]._negative, false);
  });
});

describe('GuiSculpting keyboard events', () => {
  it('already-handled event returns immediately (no stopPropagation)', () => {
    const h = makeHarness();
    const ev = keyEv('1'.charCodeAt(0), { handled: true });
    h.gs.onKeyDown(ev);
    assert.equal(ev.stopped, 0);
    assert.equal(h.gs.getSelectedTool(), Enums.Tools.BRUSH);
  });

  it(' digit shortcut switches tool via combobox; unknown key un-handles', () => {
    const h = makeHarness();
    const { gs } = h;
    const ev = keyEv('4'.charCodeAt(0));
    gs.onKeyDown(ev);
    assert.equal(ev.handled, true);
    assert.equal(ev.stopped, 1);
    assert.equal(ev.prevented, 1); // !focusGui
    assert.equal(gs.getSelectedTool(), Enums.Tools.SMOOTH);
    const ev2 = keyEv('Z'.charCodeAt(0));
    gs.onKeyDown(ev2);
    assert.equal(ev2.handled, false);
  });

  it('busy action: key handled but tool not switched', () => {
    const h = makeHarness();
    h.main._action = Enums.Action.CAMERA_ROTATE;
    const ev = keyEv('2'.charCodeAt(0));
    h.gs.onKeyDown(ev);
    assert.equal(ev.handled, true);
    assert.equal(h.gs.getSelectedTool(), Enums.Tools.BRUSH);
  });

  it('DELETE key calls deleteCurrentSelection (no preventDefault when GUI focused)', () => {
    const h = makeHarness();
    h.main._focusGui = true;
    const ev = keyEv(46);
    h.gs.onKeyDown(ev);
    assert.equal(h.main.deleted, 1);
    assert.equal(ev.prevented, 0);
    assert.equal(ev.handled, true);
  });

  it('NEGATIVE key toggles the current tool sign', () => {
    const h = makeHarness();
    h.gs.onKeyDown(keyEv('N'.charCodeAt(0)));
    assert.equal(h.tools[Enums.Tools.BRUSH]._negative, true);
    h.gs.onKeyDown(keyEv('N'.charCodeAt(0)));
    assert.equal(h.tools[Enums.Tools.BRUSH]._negative, false);
  });

  it('PICKER key raises/lowers PAINT picker; harmless on BRUSH', () => {
    const h = makeHarness();
    const { gs } = h;
    const paintW = widget(Enums.Tools.PAINT);
    gs._ctrlSculpt.setValue(Enums.Tools.PAINT);
    assert.equal(paintW._ctrlPicker.getValue(), false);
    gs.onKeyDown(keyEv('S'.charCodeAt(0)));
    assert.equal(paintW._ctrlPicker.getValue(), true);
    assert.equal(h.tools[Enums.Tools.PAINT]._pickColor, true);
    h.main._action = Enums.Action.NOTHING; // picker cb sets SCULPT_EDIT
    gs.onKeyUp({ which: 'S'.charCodeAt(0), altKey: false, ctrlKey: false, shiftKey: false });
    assert.equal(paintW._ctrlPicker.getValue(), false);
    // keyup again with picker already false: stays false
    gs.onKeyUp({ which: 'S'.charCodeAt(0), altKey: false, ctrlKey: false, shiftKey: false });
    assert.equal(paintW._ctrlPicker.getValue(), false);
    // BRUSH has no _ctrlPicker
    gs._ctrlSculpt.setValue(Enums.Tools.BRUSH);
    const ev = keyEv('S'.charCodeAt(0));
    gs.onKeyDown(ev);
    assert.equal(ev.handled, true);
  });
});

describe('GuiSculpting modal brush gestures', () => {
  it('X key starts radius modal; mouse-move sets radius; mouse-over re-anchors; X up ends', () => {
    const h = makeHarness();
    const { gs, main, selCalls, pickCalls } = h;
    gs._lastPageX = 300; gs._lastPageY = 400;
    const ev = keyEv('X'.charCodeAt(0));
    gs.onKeyDown(ev);
    assert.equal(gs._modalBrushRadius, true);
    assert.equal(main._focusGui, true);
    assert.equal(ev.prevented, 1); // RADIUS always preventDefaults
    assert.equal(gs._refX, 200); // 300 - ctrlRadius(100)
    assert.equal(gs._refY, 400);
    assert.deepEqual(selCalls, ['setOffsetX:-200']); // -100 * pixelRatio(2)
    assert.equal(main.rendersOver, 1);

    // mouse move: distance from (200,400) to (260,400) = 60.
    // Radius slider callback also renders => +2 renderSelectOverRtt.
    gs.onMouseMove({ pageX: 260, pageY: 400 });
    assert.equal(widget(Enums.Tools.BRUSH)._ctrlRadius.getValue(), 60);
    assert.equal(main.rendersOver, 3);
    assert.equal(gs._lastPageX, 260);
    assert.equal(gs._lastPageY, 400);

    // mouse over re-anchors the modal at the new position
    selCalls.length = 0;
    gs.onMouseOver({ pageX: 500, pageY: 600 });
    assert.equal(gs._refX, 440); // 500 - 60
    assert.equal(gs._refY, 600);
    assert.deepEqual(selCalls, ['setOffsetX:-120']);

    // key up ends modal, rewrites event coords to last known page pos
    selCalls.length = 0; pickCalls.length = 0;
    const up = { which: 'X'.charCodeAt(0), altKey: false, ctrlKey: false, shiftKey: false };
    gs.onKeyUp(up);
    assert.equal(gs._modalBrushRadius, false);
    assert.equal(main._focusGui, false);
    assert.deepEqual(selCalls, ['setOffsetX:0']);
    assert.equal(up.pageX, 260);
    assert.equal(up.pageY, 400);
    assert.deepEqual(main.mousePos, [260, 400]);
    assert.deepEqual(pickCalls, ['intersectionMouseMeshes']);

    // mouse over with modal off: no re-anchor
    selCalls.length = 0;
    gs.onMouseOver({ pageX: 1, pageY: 2 });
    assert.deepEqual(selCalls, []);
    assert.equal(gs._refX, 440);
  });

  it('C key starts intensity modal; mouse-move applies dx without render; C up ends', () => {
    const h = makeHarness();
    const { gs, main } = h;
    const ev = keyEv('C'.charCodeAt(0));
    gs.onKeyDown(ev);
    assert.equal(gs._modalBrushIntensity, true);
    assert.equal(main._focusGui, true);
    assert.equal(ev.prevented, 1); // INTENSITY always preventDefaults
    const ctrl = widget(Enums.Tools.BRUSH)._ctrlIntensity;
    ctrl.setValue(50);
    gs._lastPageX = 100; gs._lastPageY = 0;
    const rendersBefore = main.rendersOver;
    gs.onMouseMove({ pageX: 130, pageY: 7 });
    assert.equal(ctrl.getValue(), 80); // 50 + (130-100)
    assert.equal(main.rendersOver, rendersBefore); // no render on intensity path
    assert.equal(gs._lastPageX, 130);
    assert.equal(gs._lastPageY, 7);
    gs.onKeyUp({ which: 'C'.charCodeAt(0), altKey: false, ctrlKey: false, shiftKey: false });
    assert.equal(gs._modalBrushIntensity, false);
    assert.equal(main._focusGui, false);
  });

  it('_startModalBrushRadius on TRANSFORM (no radius ctrl) only sets refs', () => {
    const h = makeHarness();
    const { gs, main, selCalls } = h;
    gs._ctrlSculpt.setValue(Enums.Tools.TRANSFORM);
    main.rendersOver = 0;
    gs._startModalBrushRadius(10, 20);
    assert.equal(gs._refX, 10);
    assert.equal(gs._refY, 20);
    assert.deepEqual(selCalls.filter(c => c.startsWith('setOffsetX')), []);
    assert.equal(main.rendersOver, 0);
  });

  it('mouse-move without modals only tracks page position', () => {
    const h = makeHarness();
    h.gs.onMouseMove({ pageX: 42, pageY: 24 });
    assert.equal(h.gs._lastPageX, 42);
    assert.equal(h.gs._lastPageY, 24);
    assert.equal(h.main.rendersOver, 0);
  });
});

describe('GuiSculpting alpha import', () => {
  function stubImageIO() {
    globalThis.FileReader = class {
      readAsDataURL() { this.onload({ target: { result: 'data:image/png;base64,ZZ' } }); }
    };
    const imgs = [];
    globalThis.Image = class {
      set src(v) { this._src = v; imgs.push(this); }
      get src() { return this._src; }
    };
    return imgs;
  }

  it('empty or non-image file is ignored', () => {
    const imgs = stubImageIO();
    const h = makeHarness();
    h.gs.loadAlpha({ target: { files: [] } });
    h.gs.loadAlpha({ target: { files: [{ type: 'text/plain', name: 'x.txt' }] } });
    assert.equal(imgs.length, 0);
    assert.equal(h.main.alphaLoaded, null);
  });

  it('image file loads via FileReader+Image and reports (img, name, uiWidget)', () => {
    const imgs = stubImageIO();
    const h = makeHarness();
    elems.alphaopen.value = 'x';
    h.gs.loadAlpha({ target: { files: [{ type: 'image/png', name: 'a.png' }] } });
    assert.equal(imgs.length, 1);
    assert.equal(elems.alphaopen.value, '');
    assert.equal(h.main.alphaLoaded, null); // until img onload
    imgs[0].onload();
    assert.equal(h.main.alphaLoaded.src, 'data:image/png;base64,ZZ');
    assert.equal(h.main.alphaLoaded.name, 'a.png');
    assert.equal(h.main.alphaLoaded.tool, widget(Enums.Tools.BRUSH));
  });

  it('missing file name falls back to "new alpha"', () => {
    const imgs = stubImageIO();
    const h = makeHarness();
    h.gs.loadAlpha({ target: { files: [{ type: 'image/png' }] } });
    imgs.at(-1).onload();
    assert.equal(h.main.alphaLoaded.name, 'new alpha');
  });
});
