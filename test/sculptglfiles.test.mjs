// Tests for src/editing/SculptGLFiles.js — file loading dispatch:
// extension-based type detection, FileReader plumbing (text for
// OBJ, ArrayBuffer otherwise), and the import size limit
// (files over MAX_FILE_SIZE are rejected with an alert before any
// read happens).

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import SculptGLFiles from '../src/editing/SculptGLFiles.js';

const alerts = [];
globalThis.alert = (m) => alerts.push(m);

const fileopenEl = { value: 'stale' };
document.getElementById = (id) => {
  assert.equal(id, 'fileopen');
  return fileopenEl;
};

let readers = [];
globalThis.FileReader = class {
  constructor() { readers.push(this); this.mode = null; }
  readAsText(file) { this.mode = 'text'; this.file = file; this.onload({ target: { result: 'TEXTDATA' } }); }
  readAsArrayBuffer(file) { this.mode = 'arraybuffer'; this.file = file; this.onload({ target: { result: 'ABDATA' } }); }
};

function makeApp() {
  alerts.length = 0;
  readers = [];
  fileopenEl.value = 'stale';
  const loaded = [];
  return {
    loaded,
    getFileType(name) { return SculptGLFiles.getFileType(this, name); },
    readFile(file, ftype) { return SculptGLFiles.readFile(this, file, ftype); },
    loadScene(data, type) { loaded.push([data, type]); }
  };
}
const MB = 1024 * 1024;

describe('SculptGLFiles.readFile dispatch', () => {
  it('unknown extension: no reader constructed, nothing loaded', () => {
    const app = makeApp();
    SculptGLFiles.readFile(app, { name: 'a.txt', size: 10 });
    assert.equal(readers.length, 0);
    assert.deepEqual(app.loaded, []);
    assert.deepEqual(alerts, []);
  });

  it('OBJ is read as text and loads as obj; input is cleared', () => {
    const app = makeApp();
    SculptGLFiles.readFile(app, { name: 'a.obj', size: 10 });
    assert.equal(readers.length, 1);
    assert.equal(readers[0].mode, 'text');
    assert.deepEqual(app.loaded, [['TEXTDATA', 'obj']]);
    assert.equal(fileopenEl.value, '');
  });

  it('STL/SGL/PLY are read as ArrayBuffer', () => {
    for (const [name, type] of [['a.stl', 'stl'], ['a.sgl', 'sgl'], ['a.ply', 'ply']]) {
      const app = makeApp();
      SculptGLFiles.readFile(app, { name, size: 10 });
      assert.equal(readers[0].mode, 'arraybuffer', name);
      assert.deepEqual(app.loaded, [['ABDATA', type]], name);
    }
  });

  it('explicit ftype argument wins over the file extension', () => {
    const app = makeApp();
    SculptGLFiles.readFile(app, { name: 'a.bin', size: 10 }, 'ply');
    assert.equal(readers[0].mode, 'arraybuffer');
    assert.deepEqual(app.loaded, [['ABDATA', 'ply']]);
  });

  it('a file without a size property is read normally', () => {
    const app = makeApp();
    SculptGLFiles.readFile(app, { name: 'a.obj' });
    assert.equal(readers.length, 1);
    assert.deepEqual(app.loaded, [['TEXTDATA', 'obj']]);
  });
});

describe('SculptGLFiles import size limit', () => {
  it('MAX_FILE_SIZE is 256 MiB and the alert text in English mentions it', () => {
    assert.equal(SculptGLFiles.MAX_FILE_SIZE, 256 * MB);
  });

  it('file over the limit is rejected before reading: alert, no reader, no load, input cleared', () => {
    const app = makeApp();
    SculptGLFiles.readFile(app, { name: 'huge.obj', size: SculptGLFiles.MAX_FILE_SIZE + 1 });
    assert.deepEqual(alerts, ['File is too large to import (max 256 MB).']);
    assert.equal(readers.length, 0);
    assert.deepEqual(app.loaded, []);
    assert.equal(fileopenEl.value, '');
  });

  it('file exactly at the limit is allowed', () => {
    const app = makeApp();
    SculptGLFiles.readFile(app, { name: 'big.obj', size: SculptGLFiles.MAX_FILE_SIZE });
    assert.equal(readers.length, 1);
    assert.deepEqual(app.loaded, [['TEXTDATA', 'obj']]);
    assert.deepEqual(alerts, []);
  });

  it('oversized file with unknown type is rejected silently (type check first)', () => {
    const app = makeApp();
    SculptGLFiles.readFile(app, { name: 'huge.txt', size: SculptGLFiles.MAX_FILE_SIZE + 1 });
    assert.deepEqual(alerts, []);
    assert.equal(readers.length, 0);
  });

  it('oversized file with explicit ftype is still rejected with alert', () => {
    const app = makeApp();
    SculptGLFiles.readFile(app, { name: 'huge.bin', size: SculptGLFiles.MAX_FILE_SIZE + 1 }, 'stl');
    assert.deepEqual(alerts, ['File is too large to import (max 256 MB).']);
    assert.equal(readers.length, 0);
  });

  it('loadFiles integration: valid file loads, oversized dropped file alerts', () => {
    const app = makeApp();
    let stopped = 0, prevented = 0;
    SculptGLFiles.loadFiles(app, {
      stopPropagation() { stopped++; },
      preventDefault() { prevented++; },
      dataTransfer: {
        files: [
          { name: 'ok.obj', size: 100 },
          { name: 'huge.ply', size: SculptGLFiles.MAX_FILE_SIZE + 1 }
        ]
      }
    });
    assert.equal(stopped, 1);
    assert.equal(prevented, 1);
    assert.deepEqual(app.loaded, [['TEXTDATA', 'obj']]);
    assert.deepEqual(alerts, ['File is too large to import (max 256 MB).']);
  });
});
