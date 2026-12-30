// Tests for lazy locale loading in GuiTR: english is bundled as
// the always-available fallback, other locales load on demand
// (loadLanguage) and register into GuiTR.languages. TR() must
// never throw for a not-yet-loaded selected locale. GuiConfig
// language switching applies the new locale only once loaded,
// and rapid successive switches resolve to the last choice.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it, afterEach } from 'node:test';
import TR from '../src/gui/GuiTR.js';
import GuiConfig from '../src/gui/GuiConfig.js';
import english from '../src/gui/tr/english.js';
import russian from '../src/gui/tr/russian.js';

const flush = async () => {
  for (let i = 0; i < 3; ++i)
    await new Promise((resolve) => setImmediate(resolve));
};
const until = async (fn) => {
  for (let i = 0; i < 500 && !fn(); ++i)
    await new Promise((resolve) => setImmediate(resolve));
};

afterEach(() => { TR.select = 'english'; });

describe('GuiTR.names', () => {
  it('lists all 10 locales in combobox order, english first', () => {
    assert.deepEqual(TR.names,
      ['english', '日本語', '中文', '한국어', 'русский', 'turkish', 'svenska', 'français', 'deutsch', 'italiano']);
  });

  it('english is bundled and loaded from the start', () => {
    assert.equal(TR.languages.english, english);
    assert.equal(TR.isLoaded('english'), true);
  });
});

describe('GuiTR fallback before load', () => {
  it('unloaded selected locale falls back to english strings, never throws', () => {
    delete TR.languages['русский'];
    TR.select = 'русский';
    assert.equal(TR.isLoaded('русский'), false);
    assert.equal(TR('cameraReset'), english.cameraReset);
    // unknown key: returns the key instead of throwing on the missing dict
    const origError = console.error;
    console.error = () => {};
    try {
      assert.equal(TR('noSuchKeyXYZ'), 'noSuchKeyXYZ');
    } finally { console.error = origError; }
  });
});

describe('GuiTR.loadLanguage', () => {
  it('loads russian on demand and TR() picks it up (incl. function values)', async () => {
    const dict = await TR.loadLanguage('русский');
    assert.equal(dict, russian);
    assert.equal(TR.languages['русский'], russian);
    assert.equal(TR.isLoaded('русский'), true);
    TR.select = 'русский';
    assert.equal(TR('cameraReset'), russian.cameraReset);
    assert.equal(TR('multiresWarnBigMesh', 42), russian.multiresWarnBigMesh(42));
  });

  it('second load returns the cached dict', async () => {
    const a = await TR.loadLanguage('русский');
    const b = await TR.loadLanguage('русский');
    assert.equal(a, b);
  });

  it('english resolves immediately to the bundled dict', async () => {
    assert.equal(await TR.loadLanguage('english'), english);
  });

  it('unknown language rejects', async () => {
    await assert.rejects(TR.loadLanguage('klingon'), /Unknown language/);
  });

  it('ensureSelected resolves (never rejects) and loads the selected locale', async () => {
    delete TR.languages['中文'];
    TR.select = '中文';
    await TR.ensureSelected();
    assert.equal(TR.isLoaded('中文'), true);
    assert.equal(TR('cameraReset'), TR.languages['中文'].cameraReset);
  });
});

describe('GuiConfig language switching (lazy)', () => {
  function makeConfig() {
    const calls = { initGui: 0 };
    let combo = null;
    const menu = {
      addCombobox: (label, idx, cb, opts) => { combo = { label, idx, cb, opts }; }
    };
    const parent = { addMenu: () => menu };
    const ctrlGui = { initGui: () => { calls.initGui++; } };
    const cfg = new GuiConfig(parent, ctrlGui);
    return { cfg, calls, combo: () => combo };
  }

  it('combobox lists TR.names with the current selection', () => {
    TR.select = 'english';
    const h = makeConfig();
    assert.deepEqual(h.cfg._langs, TR.names);
    assert.equal(h.combo().idx, 0);
    assert.deepEqual(h.combo().opts, TR.names);
  });

  it('switching loads the locale first, then rebuilds the GUI', async () => {
    delete TR.languages['русский'];
    TR.select = 'english';
    const h = makeConfig();
    h.combo().cb(String(TR.names.indexOf('русский')));
    await until(() => h.calls.initGui >= 1);
    await flush();
    assert.equal(TR.select, 'русский');
    assert.equal(TR.isLoaded('русский'), true);
    assert.equal(h.calls.initGui, 1);
  });

  it('rapid successive switches apply only the last choice', async () => {
    TR.select = 'english';
    const h = makeConfig();
    h.combo().cb(String(TR.names.indexOf('turkish')));
    h.combo().cb(String(TR.names.indexOf('svenska')));
    await until(() => h.calls.initGui >= 1);
    await flush();
    assert.equal(TR.select, 'svenska');
    assert.equal(h.calls.initGui, 1);
  });
});
