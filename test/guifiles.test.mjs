// Tests for src/gui/GuiFiles.js save paths — specifically the zip
// branch of _save(): it must pass a real error callback to
// zip.createWriter (it previously passed the bare global `onerror`,
// i.e. null in the browser / a ReferenceError risk in Node), set up
// the web-worker zip pipeline, and stream the blob through
// add -> close -> saveAs. The loader's zip/saveAs stubs are
// monkeypatched here to observe the flow.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import GuiFiles from '../src/gui/GuiFiles.js';
import { zip } from 'zip';

function fakeCtrl() {
  return {
    _value: undefined, domInputText: { value: '' },
    setValue(v) { this._value = v; },
    getValue() { return this._value; },
    setVisibility() {}
  };
}
function fakeMenu() {
  return {
    _buttons: [],
    addTitle() { return fakeCtrl(); },
    addButton(...args) { this._buttons.push(args); return fakeCtrl(); },
    addCheckbox() { return fakeCtrl(); },
    addSlider() { return fakeCtrl(); }
  };
}

function makeGuiFiles() {
  const main = {
    _focusGui: false,
    getMesh() { return null; },
    getMeshes() { return []; },
    getSelectedMeshes() { return []; },
    clearScene() {}
  };
  const ctrlGui = { _main: main, exportSketchfab() {} };
  return new GuiFiles({ addMenu: () => fakeMenu() }, ctrlGui);
}

describe('GuiFiles construction', () => {
  it('import/export buttons carry their keyboard shortcut hints', () => {
    const gf = makeGuiFiles();
    const byMethod = (m) => gf._menu._buttons.find((a) => a[2] === m);
    assert.equal(byMethod('addFile')[3], 'CTRL+O/I');
    assert.equal(byMethod('saveFileAsOBJ')[3], 'CTRL+E');
    // buttons without shortcuts pass no hint
    assert.equal(byMethod('saveFileAsSGL')[3], undefined);
    assert.equal(byMethod('saveFileAsPLY')[3], undefined);
  });
});

describe('GuiFiles._save zip path', () => {
  it('wires worker zip writer, streams add->close, and passes a function error callback', () => {
    const gf = makeGuiFiles();
    const events = [];
    let capturedErr = null;
    let capturedWriterType = null;
    const fakeBlob = { fake: 'zipblob' };
    const fakeWriter = {
      add(name, reader, cb) { events.push(['add', name, reader]); cb(); },
      close(cb) { events.push(['close']); cb(fakeBlob); }
    };
    const saved = {
      createWriter: zip.createWriter,
      BlobWriter: zip.BlobWriter,
      BlobReader: zip.BlobReader,
      useWebWorkers: zip.useWebWorkers,
      workerScriptsPath: zip.workerScriptsPath
    };
    const FakeBlobWriter = class { constructor(type) { capturedWriterType = type; } };
    const FakeBlobReader = class { constructor(data) { this.data = data; } };
    zip.BlobWriter = FakeBlobWriter;
    zip.BlobReader = FakeBlobReader;
    zip.createWriter = (writer, onOk, onErr) => {
      events.push(['createWriter', writer instanceof zip.BlobWriter]);
      capturedErr = onErr;
      onOk(fakeWriter);
    };
    try {
      gf._save('DATA', 'yourMesh.obj', true);
    } finally {
      zip.createWriter = saved.createWriter;
      zip.BlobWriter = saved.BlobWriter;
      zip.BlobReader = saved.BlobReader;
    }
    assert.equal(zip.useWebWorkers, true);
    assert.equal(zip.workerScriptsPath, 'worker/');
    assert.equal(capturedWriterType, 'application/zip');
    assert.deepEqual(events.map(e => e[0]), ['createWriter', 'add', 'close']);
    assert.equal(events[1][1], 'yourMesh.obj');
    assert.ok(events[1][2] instanceof FakeBlobReader);
    assert.equal(events[1][2].data, 'DATA');
    // The fixed bug: error callback must be a function that logs.
    assert.equal(typeof capturedErr, 'function');
    const errors = [];
    const origError = console.error;
    console.error = (e) => errors.push(e);
    try { capturedErr(new Error('boom')); } finally { console.error = origError; }
    assert.equal(errors.length, 1);
    assert.equal(errors[0].message, 'boom');
  });

  it('non-zip save does not touch the zip pipeline', () => {
    const gf = makeGuiFiles();
    let createWriterCalls = 0;
    const saved = zip.createWriter;
    zip.createWriter = () => { createWriterCalls++; };
    try { gf._save('DATA', 'yourMesh.obj'); }
    finally { zip.createWriter = saved; }
    assert.equal(createWriterCalls, 0);
  });
});
