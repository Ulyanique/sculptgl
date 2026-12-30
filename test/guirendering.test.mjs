// Characterization tests for src/gui/GuiRendering.js — the Rendering
// panel: menu construction, shader/material handlers, UI sync from
// the current mesh, visibility rules per shader type, file inputs
// (UV texture / matcap import), and the wireframe key toggle.
// Written against the public GuiRendering API before its split into
// GuiRenderingBuild + Handlers + Files + Sync, so the refactor must
// keep them green. ShaderLib globals are saved/restored per test.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import GuiRendering from '../src/gui/GuiRendering.js';
import Shader from '../src/render/ShaderLib.js';
import Enums from '../src/misc/Enums.js';

const MERGE = Shader[Enums.Shader.MERGE];
const PBR = Shader[Enums.Shader.PBR];
const MATCAPSH = Shader[Enums.Shader.MATCAP];
const UVSH = Shader[Enums.Shader.UV];

const alerts = [];
globalThis.alert = (m) => alerts.push(m);

const elems = {};
document.getElementById = (id) => (elems[id] ??= {
  id, listeners: [], removed: [], clicks: 0, value: 'x',
  addEventListener(t, cb) { this.listeners.push([t, cb]); },
  removeEventListener(t, cb) { this.removed.push([t, cb]); },
  click() { this.clicks++; }
});

function fakeCtrl(name, log) {
  return {
    _name: name, _value: undefined, _visible: undefined, _options: [], _silent: [],
    setValue(v, silent) { this._value = v; this._silent.push(!!silent); log.push(`${name}.setValue(${v})`); },
    getValue() { return this._value; },
    setVisibility(v) { this._visible = v; log.push(`${name}.vis(${v})`); },
    addOptions(o) { this._options.push(o); log.push(`${name}.addOptions`); }
  };
}
function fakeMenu(log) {
  const mk = (kind, name) => { const c = fakeCtrl(kind + ':' + name, log); c._kind = kind; return c; };
  return {
    _closed: false,
    close() { this._closed = true; log.push('menu.close'); },
    setVisibility(v) { log.push(`menu.vis(${v})`); },
    addTitle(t) { log.push(`addTitle(${t})`); return mk('title', t); },
    addCombobox(label, val, cb, opts) { log.push(`addCombobox(${label},${val})`); const c = mk('combo', label); c._value = val; c._cb = cb; c._opts = opts; return c; },
    addSlider(label, val, cb, min, max, step) { log.push(`addSlider(${label},${val},${min},${max},${step})`); const c = mk('slider', label); c._value = val; c._cb = cb; return c; },
    addCheckbox(label, val, cb) { log.push(`addCheckbox(${label},${val})`); const c = mk('check', label); c._value = val; c._cb = cb; return c; },
    addButton(label, obj, method) { log.push(`addButton(${label},${method})`); return mk('btn', label); }
  };
}

function fakeMesh(over = {}) {
  return {
    _curv: 0.5, _opacity: 0.8, _shader: Enums.Shader.MATCAP, _flat: false, _wire: true, _matcapId: 3, _uv: false,
    calls: [],
    getShaderType() { return this._shader; },
    setShaderType(v) { this.calls.push('setShaderType:' + v); this._shader = v; },
    hasUV() { return this._uv; },
    setCurvature(v) { this.calls.push('setCurvature:' + v); },
    getCurvature() { return this._curv; },
    setOpacity(v) { this.calls.push('setOpacity:' + v); this._opacity = v; },
    getOpacity() { return this._opacity; },
    setMatcap(v) { this.calls.push('setMatcap:' + v); },
    getMatcap() { return this._matcapId; },
    setFlatShading(v) { this.calls.push('setFlatShading:' + v); this._flat = v; },
    getFlatShading() { return this._flat; },
    setShowWireframe(v) { this.calls.push('setShowWireframe:' + v); this._wire = v; },
    getShowWireframe() { return this._wire; },
    ...over
  };
}

function makeHarness() {
  alerts.length = 0;
  const log = [];
  const renders = [];
  let selected = [], current = null;
  const main = {
    _gl: {},
    render() { renders.push('render'); },
    getMesh() { return current; },
    getSelectedMeshes() { return selected; }
  };
  const menu = fakeMenu(log);
  const guiParent = { addMenu: (t) => { log.push('addMenu(' + t + ')'); return menu; } };
  const gr = new GuiRendering(guiParent, { _main: main });
  return {
    gr, main, menu, log, renders,
    setSelected(s) { selected = s; },
    setCurrent(c) { current = c; }
  };
}

// Save/restore ShaderLib globals mutated by handlers/imports.
function withShaderState(fn) {
  const saved = {
    filmic: MERGE.FILMIC, idEnv: PBR.idEnv, exposure: PBR.exposure,
    texPath: UVSH.texPath, texture0: UVSH.texture0,
    matcapsLen: MATCAPSH.matcaps.length, createTexture: MATCAPSH.createTexture
  };
  try { return fn(); } finally {
    MERGE.FILMIC = saved.filmic;
    PBR.idEnv = saved.idEnv;
    PBR.exposure = saved.exposure;
    UVSH.texPath = saved.texPath;
    UVSH.texture0 = saved.texture0;
    MATCAPSH.matcaps.length = saved.matcapsLen;
    MATCAPSH.createTexture = saved.createTexture;
  }
}

describe('GuiRendering construction', () => {
  it('builds the Rendering menu with all controls in order', () => {
    const { gr, menu, log } = makeHarness();
    assert.equal(gr._main._menu, undefined); // menu tracked below
    assert.equal(gr._menu, menu);
    assert.equal(menu._closed, true);
    assert.deepEqual(log.slice(0, 12), [
      'addMenu(Rendering)',
      'menu.close',
      'addTitle(Shader)',
      `addCombobox(,${Enums.Shader.MATCAP})`,
      'addSlider(Curvature,20,0,100,1)',
      'addCheckbox(Filmic tonemapping,false)',
      'addTitle(Environment)',
      `addCombobox(,${PBR.idEnv})`,
      'addTitle(Material)',
      'addCombobox(Matcap,0)',
      'addButton(Import (jpg, png...),importMatcap)',
      'addButton(Import (jpg, png...),importTexture)'
    ]);
    // Exposure slider is then synced to the active environment.
    assert.ok(log.includes(`slider:Exposure.setValue(${PBR.environments[PBR.idEnv].exposure})`));
    assert.equal(gr._ctrlShaders._value, Enums.Shader.MATCAP);
    assert.deepEqual(Object.keys(gr._ctrlShaders._opts).sort(),
      [Enums.Shader.NORMAL, Enums.Shader.UV, Enums.Shader.MATCAP, Enums.Shader.PBR].map(String).sort());
    assert.equal(Object.keys(gr._ctrlEnv._opts).length, PBR.environments.length);
    assert.equal(Object.keys(gr._ctrlMatcap._opts).length, MATCAPSH.matcaps.length);
  });

  it('registers change listeners on the hidden file inputs', () => {
    const tBefore = elems.textureopen?.listeners.length ?? 0;
    const mBefore = elems.matcapopen?.listeners.length ?? 0;
    makeHarness();
    assert.equal(elems.textureopen.listeners.length, tBefore + 1);
    assert.equal(elems.textureopen.listeners.at(-1)[0], 'change');
    assert.equal(elems.matcapopen.listeners.length, mBefore + 1);
    assert.equal(elems.matcapopen.listeners.at(-1)[0], 'change');
  });
});

describe('GuiRendering shader handlers', () => {
  it('onFilmic sets MERGE.FILMIC and renders', () => withShaderState(() => {
    const { gr, renders } = makeHarness();
    gr.onFilmic(true);
    assert.equal(MERGE.FILMIC, true);
    assert.equal(renders.length, 1);
    gr.onFilmic(false);
    assert.equal(MERGE.FILMIC, false);
    assert.equal(renders.length, 2);
  }));

  it('onCurvatureChanged: no mesh -> nothing; mesh -> curvature/20 + render', () => {
    const { gr, renders, setCurrent } = makeHarness();
    gr.onCurvatureChanged(40);
    assert.equal(renders.length, 0);
    const m = fakeMesh();
    setCurrent(m);
    gr.onCurvatureChanged(40);
    assert.deepEqual(m.calls, ['setCurvature:2']);
    assert.equal(renders.length, 1);
  });

  it('onEnvironmentChanged sets idEnv, syncs exposure slider, renders', () => withShaderState(() => {
    const { gr, renders } = makeHarness();
    gr.onEnvironmentChanged(2);
    assert.equal(PBR.idEnv, 2);
    assert.equal(gr._ctrlExposure.getValue(), PBR.environments[2].exposure);
    assert.equal(renders.length, 1);
  }));

  it('onExposureChanged writes ShaderPBR.exposure and renders', () => withShaderState(() => {
    const { gr, renders } = makeHarness();
    gr.onExposureChanged(3.25);
    assert.equal(PBR.exposure, 3.25);
    assert.equal(renders.length, 1);
  }));

  it('onTransparencyChanged maps slider 0..100 to opacity 1..0 for all selected', () => {
    const { gr, renders, setSelected } = makeHarness();
    const a = fakeMesh(), b = fakeMesh();
    setSelected([a, b]);
    gr.onTransparencyChanged(25);
    assert.deepEqual(a.calls, ['setOpacity:0.75']);
    assert.deepEqual(b.calls, ['setOpacity:0.75']);
    assert.equal(renders.length, 1);
  });

  it('onShaderChanged applies the shader to UV-capable meshes', () => {
    const { gr, renders, setSelected, setCurrent } = makeHarness();
    const m = fakeMesh({ _uv: true });
    setSelected([m]); setCurrent(m);
    gr.onShaderChanged(Enums.Shader.UV);
    assert.deepEqual(m.calls, [`setShaderType:${Enums.Shader.UV}`]);
    assert.equal(renders.length, 1);
    assert.deepEqual(alerts, []);
  });

  it('onShaderChanged warns once for UV-less meshes and resyncs per mesh (quirk)', () => {
    const { gr, renders, setSelected, setCurrent } = makeHarness();
    const noUv = fakeMesh();
    const withUv = fakeMesh({ _uv: true });
    setSelected([noUv, withUv]);
    setCurrent(withUv);
    let updMesh = 0, updVis = 0;
    gr.updateMesh = () => updMesh++;
    gr.updateVisibility = () => updVis++;
    gr.onShaderChanged(Enums.Shader.UV);
    assert.deepEqual(alerts, ['No UV on the mesh.']); // once, despite the loop
    assert.deepEqual(noUv.calls, []); // skipped entirely
    assert.deepEqual(withUv.calls, [`setShaderType:${Enums.Shader.UV}`]);
    assert.equal(renders.length, 1);
    // Quirk pinned: updateMesh() runs inside the loop after every mesh
    // once the warning flag is set (2 meshes -> 2 calls).
    assert.equal(updMesh, 2);
    assert.equal(updVis, 1);
  });

  it('onMatcapChanged forces MATCAP only when needed, then sets the matcap', () => {
    const { gr, renders, setSelected } = makeHarness();
    const already = fakeMesh(); // MATCAP
    const pbr = fakeMesh({ _shader: Enums.Shader.PBR });
    setSelected([already, pbr]);
    gr.onMatcapChanged(2);
    assert.deepEqual(already.calls, ['setMatcap:2']);
    assert.deepEqual(pbr.calls, [`setShaderType:${Enums.Shader.MATCAP}`, 'setMatcap:2']);
    assert.equal(renders.length, 1);
  });

  it('onFlatShading / onShowWireframe fan out to selected meshes + render', () => {
    const { gr, renders, setSelected } = makeHarness();
    const a = fakeMesh(), b = fakeMesh();
    setSelected([a, b]);
    gr.onFlatShading(true);
    gr.onShowWireframe(false);
    assert.deepEqual(a.calls, ['setFlatShading:true', 'setShowWireframe:false']);
    assert.deepEqual(b.calls, ['setFlatShading:true', 'setShowWireframe:false']);
    assert.equal(renders.length, 2);
  });
});

describe('GuiRendering UI sync', () => {
  it('updateMesh with no mesh hides the menu', () => {
    const { gr, log } = makeHarness();
    gr.updateMesh();
    assert.ok(log.includes('menu.vis(false)'));
  });

  it('updateMesh pushes mesh state into controls (silent) and shows menu', () => {
    const { gr, log, setCurrent } = makeHarness();
    const m = fakeMesh({ _shader: Enums.Shader.PBR, _opacity: 0.8, _curv: 0.5, _wire: true, _matcapId: 3 });
    setCurrent(m);
    log.length = 0;
    gr.updateMesh();
    assert.ok(log.includes('menu.vis(true)'));
    assert.equal(gr._ctrlShaders.getValue(), Enums.Shader.PBR);
    assert.equal(gr._ctrlFlatShading.getValue(), false);
    assert.equal(gr._ctrlShowWireframe.getValue(), true);
    assert.equal(gr._ctrlMatcap.getValue(), 3);
    assert.equal(gr._ctrlTransparency.getValue(), 20); // 100 - 100*0.8
    assert.equal(gr._ctrlCurvature.getValue(), 10); // 20 * 0.5
    // All control writes are silent (second arg true).
    for (const c of [gr._ctrlShaders, gr._ctrlFlatShading, gr._ctrlShowWireframe,
                     gr._ctrlMatcap, gr._ctrlTransparency, gr._ctrlCurvature])
      assert.equal(c._silent[c._silent.length - 1], true, c._name);
  });

  it('updateVisibility matrix per shader type', () => {
    const { gr, setCurrent } = makeHarness();
    const m = fakeMesh();
    setCurrent(m);
    const vis = () => ({
      matTitle: gr._ctrlMatcapTitle._visible, mat: gr._ctrlMatcap._visible, matBtn: gr._ctrlImportMatcap._visible,
      exp: gr._ctrlExposure._visible, envTitle: gr._ctrlEnvTitle._visible, env: gr._ctrlEnv._visible,
      uv: gr._ctrlUV._visible
    });
    m._shader = Enums.Shader.MATCAP;
    gr.updateVisibility();
    assert.deepEqual(vis(), { matTitle: true, mat: true, matBtn: true, exp: false, envTitle: false, env: false, uv: false });
    m._shader = Enums.Shader.PBR;
    gr.updateVisibility();
    assert.deepEqual(vis(), { matTitle: false, mat: false, matBtn: false, exp: true, envTitle: true, env: true, uv: false });
    m._shader = Enums.Shader.UV;
    gr.updateVisibility();
    assert.deepEqual(vis(), { matTitle: false, mat: false, matBtn: false, exp: false, envTitle: false, env: false, uv: true });
  });

  it('getters read control values; W key toggles wireframe (not with Ctrl)', () => {
    const { gr } = makeHarness();
    gr._ctrlFlatShading._value = true;
    assert.equal(gr.getFlatShading(), true);
    gr._ctrlShaders._value = Enums.Shader.UV;
    assert.equal(gr.getShaderName(), Enums.Shader.UV);
    gr._ctrlShowWireframe._value = false;
    gr.onKeyUp({ which: 'W'.charCodeAt(0), ctrlKey: false });
    assert.equal(gr._ctrlShowWireframe.getValue(), true);
    assert.equal(gr.getWireframe(), true);
    gr.onKeyUp({ which: 'W'.charCodeAt(0), ctrlKey: true }); // Ctrl held: no toggle
    assert.equal(gr._ctrlShowWireframe.getValue(), true);
    gr.onKeyUp({ which: 'X'.charCodeAt(0), ctrlKey: false }); // other key
    assert.equal(gr._ctrlShowWireframe.getValue(), true);
  });
});

describe('GuiRendering file inputs', () => {
  it('importTexture/importMatcap click the hidden inputs; removeEvents detaches', () => {
    const { gr } = makeHarness();
    const t0 = elems.textureopen.clicks, m0 = elems.matcapopen.clicks;
    gr.importTexture();
    gr.importMatcap();
    assert.equal(elems.textureopen.clicks, t0 + 1);
    assert.equal(elems.matcapopen.clicks, m0 + 1);
    const before = elems.textureopen.removed.length;
    gr.removeEvents();
    assert.equal(elems.textureopen.removed.length, before + 1);
    assert.equal(elems.textureopen.removed[before][0], 'change');
  });

  it('loadTextureUV: empty/non-image ignored; image sets texPath and clears texture0', () => withShaderState(() => {
    globalThis.FileReader = class {
      readAsDataURL() { this.onload({ target: { result: 'data:image/png;base64,XX' } }); }
    };
    const { gr, renders } = makeHarness();
    const before = UVSH.texPath;
    gr.loadTextureUV({ target: { files: [] } });
    gr.loadTextureUV({ target: { files: [{ type: 'text/plain' }] } });
    assert.equal(UVSH.texPath, before);
    assert.equal(renders.length, 0);
    gr.loadTextureUV({ target: { files: [{ type: 'image/png' }] } });
    assert.equal(UVSH.texPath, 'data:image/png;base64,XX');
    assert.equal(UVSH.texture0, undefined);
    assert.equal(elems.textureopen.value, '');
    assert.equal(renders.length, 1);
  }));

  it('loadMatcap: registers the new matcap, creates texture, selects it', () => withShaderState(() => {
    globalThis.FileReader = class {
      readAsDataURL() { this.onload({ target: { result: 'data:image/png;base64,YY' } }); }
    };
    const imgs = [];
    globalThis.Image = class {
      set src(v) { this._src = v; imgs.push(this); }
      get src() { return this._src; }
    };
    let createArgs = null;
    MATCAPSH.createTexture = (...a) => { createArgs = a; };
    const { gr, renders, main } = makeHarness();
    const lenBefore = MATCAPSH.matcaps.length;
    gr.loadMatcap({ target: { files: [{ type: 'image/png', name: 'mymat.png' }] } });
    assert.equal(imgs.length, 1);
    assert.equal(MATCAPSH.matcaps.length, lenBefore); // pushed only after img load
    imgs[0].onload();
    assert.equal(MATCAPSH.matcaps.length, lenBefore + 1);
    assert.deepEqual(MATCAPSH.matcaps[lenBefore], { name: 'mymat.png' });
    assert.equal(createArgs[0], main._gl);
    assert.equal(createArgs[1], imgs[0]);
    assert.equal(createArgs[2], lenBefore);
    assert.deepEqual(gr._ctrlMatcap._options.at(-1), { [lenBefore]: 'mymat.png' });
    assert.equal(gr._ctrlMatcap.getValue(), lenBefore);
    assert.equal(elems.matcapopen.value, '');
    assert.equal(renders.length, 1);
  }));
});
