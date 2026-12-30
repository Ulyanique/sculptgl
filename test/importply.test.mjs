// Characterization tests for src/files/ImportPLY.js: ASCII and
// binary PLY parsing incl. the divergences between the two paths
// (face-array truncation vs zero tail, broken binary element
// skipping), type-driven value scaling (/255 for integer types,
// untouched floats), header quirks, and malformed-input throws.
// Written against the original module before decomposition, so
// the refactor must keep them green. (Basic happy-path round-trips
// and empty-input guards live in test/files.test.mjs.)

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ImportPLY from '../src/files/ImportPLY.js';
import Utils from '../src/misc/Utils.js';

const TRI_INDEX = Utils.TRI_INDEX;
const round4 = (a) => Array.from(a).map((x) => Math.round(x * 1e4) / 1e4);
const enc = (s) => new TextEncoder().encode(s).buffer;
const importText = (body) => ImportPLY.importPLY(enc(body), null)[0];

function catBytes(...parts) {
  const total = parts.reduce((a, p) => a + p.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(new Uint8Array(p), off); off += p.byteLength; }
  return out.buffer;
}
function floatBuf(vals) {
  const b = new ArrayBuffer(vals.length * 4);
  const dv = new DataView(b);
  vals.forEach((v, i) => dv.setFloat32(i * 4, v, true));
  return b;
}
const binHeader = (elemLines) =>
  ['ply', 'format binary_little_endian 1.0', ...elemLines, 'end_header'].join('\n') + '\n';
const VERT3 = ['element vertex 3', 'property float x', 'property float y', 'property float z'];

describe('ImportPLY ASCII', () => {
  it('property order matters: ids follow declaration order; uchar colors scale /255', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0',
      'element vertex 2',
      'property float z', 'property float y', 'property float x',
      'property uchar red', 'property uchar green', 'property uchar blue',
      'property float nx',
      'element face 1',
      'property list uchar int vertex_index',
      'end_header',
      '3 2 1 255 128 0 9',
      '4 5 6 0 64 255 9',
      '3 0 1 0'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getVertices()), [1, 2, 3, 6, 5, 4]);
    assert.deepEqual(Array.from(mesh.getFaces()), [0, 1, 0, TRI_INDEX]);
    assert.deepEqual(round4(mesh.getColors()), [1, 0.502, 0, 0, 0.251, 1]);
  });

  it('faces with nbVert not in {3,4} are skipped and compacted; zero tail kept (no truncation)', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0', ...VERT3,
      'element face 3',
      'property list uchar int vertex_index',
      'end_header',
      '0 0 0', '1 0 0', '0 1 0',
      '3 0 1 2',
      '5 0 1 2 0 1',
      '3 2 1 0'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getFaces()), [
      0, 1, 2, TRI_INDEX,
      2, 1, 0, TRI_INDEX,
      0, 0, 0, 0
    ]);
  });

  it('negative face index wraps to the TRI_INDEX sentinel in Uint32', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0', ...VERT3,
      'element face 1',
      'property list uchar int vertex_index',
      'end_header',
      '0 0 0', '1 0 0', '0 1 0',
      '3 0 -1 2'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getFaces()), [0, TRI_INDEX, 2, TRI_INDEX]);
  });

  it('unknown elements are skipped by line count', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0', ...VERT3,
      'element edge 1',
      'property int vertex1', 'property int vertex2',
      'element face 1',
      'property list uchar int vertex_index',
      'end_header',
      '0 0 0', '1 0 0', '0 1 0',
      '7 8',
      '3 0 1 2'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getFaces()), [0, 1, 2, TRI_INDEX]);
  });

  it('vertex_indices (plural name) works; quad has no sentinel', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0', ...VERT3,
      'element face 1',
      'property list uchar int vertex_indices',
      'end_header',
      '0 0 0', '1 0 0', '0 1 0',
      '4 0 1 2 0'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getFaces()), [0, 1, 2, 0]);
  });

  it('face element before vertex element still parses both', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0',
      'element face 1',
      'property list uchar int vertex_index',
      'element vertex 3',
      'property float x', 'property float y', 'property float z',
      'end_header',
      '3 0 1 2',
      '0 0 0', '1 0 0', '0 1 0'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getVertices()), [0, 0, 0, 1, 0, 0, 0, 1, 0]);
    assert.deepEqual(Array.from(mesh.getFaces()), [0, 1, 2, TRI_INDEX]);
  });

  it('a second vertex element overwrites the first', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0',
      'element vertex 1',
      'property float x', 'property float y', 'property float z',
      'element vertex 2',
      'property float x', 'property float y', 'property float z',
      'end_header',
      '9 9 9',
      '1 2 3', '4 5 6'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getVertices()), [1, 2, 3, 4, 5, 6]);
  });

  it('scientific notation and tabs parse; CRLF line endings work', () => {
    const sci = importText('ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n1e2\t-2.5e-1  3\n');
    assert.deepEqual(Array.from(sci.getVertices()), [100, -0.25, 3]);
    const crlf = importText('ply\r\nformat ascii 1.0\r\nelement vertex 1\r\nproperty float x\r\nproperty float y\r\nproperty float z\r\nelement face 1\r\nproperty list uchar int vertex_index\r\nend_header\r\n1 2 3\r\n3 0 0 0\r\n');
    assert.deepEqual(Array.from(crlf.getVertices()), [1, 2, 3]);
    assert.deepEqual(Array.from(crlf.getFaces()), [0, 0, 0, TRI_INDEX]);
  });

  it('uchar position types scale /255; unknown prop type parses identity (string coerced by Float32Array)', () => {
    const mesh = importText('ply\nformat ascii 1.0\nelement vertex 1\nproperty uchar x\nproperty uchar y\nproperty uchar z\nend_header\n255 128 0\n');
    assert.deepEqual(round4(mesh.getVertices()), [1, 0.502, 0]);
    const weird = importText('ply\nformat ascii 1.0\nelement vertex 1\nproperty weird x\nproperty float y\nproperty float z\nend_header\n7 1 2\n');
    assert.deepEqual(Array.from(weird.getVertices()), [7, 1, 2]);
  });

  it('red-only vertex colors allocate the array with zero green/blue', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0',
      'element vertex 1',
      'property float x', 'property float y', 'property float z',
      'property uchar red',
      'end_header',
      '1 2 3 255'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getColors()), [1, 0, 0]);
  });

  it('header tolerates comment/blank lines, double spaces, property before any element', () => {
    const mesh = importText([
      'ply',
      'format ascii 1.0',
      'comment generated by a test',
      'property float x',
      '',
      'element  vertex  1',
      'property float x', 'property float y', 'property float z',
      'end_header',
      '1 2 3'
    ].join('\n'));
    assert.deepEqual(Array.from(mesh.getVertices()), [1, 2, 3]);
  });

  it('zero-count vertex/face elements give empty arrays', () => {
    const mesh = importText([
      'ply', 'format ascii 1.0',
      'element vertex 0',
      'property float x', 'property float y', 'property float z',
      'element face 0',
      'property list uchar int vertex_index',
      'end_header'
    ].join('\n'));
    assert.equal(mesh.getVertices().length, 0);
    assert.equal(mesh.getFaces().length, 0);
  });
});

describe('ImportPLY binary', () => {
  it('float32 verts, uchar colors /255, uint8 count + uint32 indices (tri + quad)', () => {
    const hdr = binHeader([
      'element vertex 2',
      'property float x', 'property float y', 'property float z',
      'property uchar red', 'property uchar green', 'property uchar blue',
      'element face 2',
      'property list uchar uint vertex_index'
    ]);
    // vertex records are interleaved xyz+rgb per vertex
    const vrec = new ArrayBuffer(2 * 15);
    const rv = new DataView(vrec);
    rv.setFloat32(0, 1.5, true); rv.setFloat32(4, -2, true); rv.setFloat32(8, 3, true);
    rv.setUint8(12, 255); rv.setUint8(13, 128); rv.setUint8(14, 0);
    rv.setFloat32(15, 0, true); rv.setFloat32(19, 0, true); rv.setFloat32(23, 0, true);
    rv.setUint8(27, 0); rv.setUint8(28, 64); rv.setUint8(29, 255);
    const fbuf = new ArrayBuffer(1 + 12 + 1 + 16);
    const df = new DataView(fbuf);
    df.setUint8(0, 3);
    df.setUint32(1, 0, true); df.setUint32(5, 1, true); df.setUint32(9, 0, true);
    df.setUint8(13, 4);
    df.setUint32(14, 0, true); df.setUint32(18, 1, true); df.setUint32(22, 1, true); df.setUint32(26, 0, true);
    const mesh = ImportPLY.importPLY(catBytes(enc(hdr), vrec, fbuf), null)[0];
    assert.deepEqual(Array.from(mesh.getVertices()), [1.5, -2, 3, 0, 0, 0]);
    assert.deepEqual(round4(mesh.getColors()), [1, 0.502, 0, 0, 0.251, 1]);
    assert.deepEqual(Array.from(mesh.getFaces()), [0, 1, 0, TRI_INDEX, 0, 1, 1, 0]);
  });

  it('binary faces truncate at the last valid face (unlike ASCII zero tail)', () => {
    const hdr = binHeader([...VERT3,
      'element face 3',
      'property list uchar int vertex_index']);
    const fbuf = new ArrayBuffer((1 + 12) + (1 + 20) + (1 + 12));
    const df = new DataView(fbuf);
    let o = 0;
    df.setUint8(o, 3); o += 1;
    df.setInt32(o, 0, true); df.setInt32(o + 4, 1, true); df.setInt32(o + 8, 2, true); o += 12;
    df.setUint8(o, 5); o += 1;
    for (let i = 0; i < 5; i++) df.setInt32(o + i * 4, i, true);
    o += 20;
    df.setUint8(o, 3); o += 1;
    df.setInt32(o, 2, true); df.setInt32(o + 4, 1, true); df.setInt32(o + 8, 0, true);
    const mesh = ImportPLY.importPLY(catBytes(enc(hdr), floatBuf([0, 0, 0, 0, 0, 0, 0, 0, 0]), fbuf), null)[0];
    assert.deepEqual(Array.from(mesh.getFaces()), [0, 1, 2, TRI_INDEX, 2, 1, 0, TRI_INDEX]);
  });

  it('binary skip of a plain element poisons offsets: later faces read as empty', () => {
    const hdr = binHeader([...VERT3,
      'element edge 1',
      'property int vertex1', 'property int vertex2',
      'element face 1',
      'property list uchar int vertex_index']);
    const ed = new ArrayBuffer(8);
    const de = new DataView(ed);
    de.setInt32(0, 7, true); de.setInt32(4, 8, true);
    const fbuf = new ArrayBuffer(1 + 12);
    const df = new DataView(fbuf);
    df.setUint8(0, 3); df.setInt32(1, 0, true); df.setInt32(5, 1, true); df.setInt32(9, 2, true);
    const mesh = ImportPLY.importPLY(catBytes(enc(hdr), floatBuf([0, 0, 0, 0, 0, 0, 0, 0, 0]), ed, fbuf), null)[0];
    assert.equal(mesh.getVertices().length, 9);
    assert.equal(mesh.getFaces().length, 0);
  });

  it('binary skip of a list element poisons offsets the same way', () => {
    const hdr = binHeader([...VERT3,
      'element thing 1',
      'property list uchar int inds',
      'element face 1',
      'property list uchar int vertex_index']);
    const td = new ArrayBuffer(1 + 8);
    const dt = new DataView(td);
    dt.setUint8(0, 2); dt.setInt32(1, 7, true); dt.setInt32(5, 8, true);
    const fbuf = new ArrayBuffer(1 + 12);
    const df = new DataView(fbuf);
    df.setUint8(0, 3); df.setInt32(1, 0, true); df.setInt32(5, 1, true); df.setInt32(9, 2, true);
    const mesh = ImportPLY.importPLY(catBytes(enc(hdr), floatBuf([0, 0, 0, 0, 0, 0, 0, 0, 0]), td, fbuf), null)[0];
    assert.equal(mesh.getFaces().length, 0);
  });

  it('int16 positions scale /255 but float colors do not', () => {
    const hdr = binHeader([
      'element vertex 1',
      'property int16 x', 'property int16 y', 'property int16 z',
      'property float red', 'property float green', 'property float blue'
    ]);
    const vd = new ArrayBuffer(6 + 12);
    const dv = new DataView(vd);
    dv.setInt16(0, 255, true); dv.setInt16(2, -510, true); dv.setInt16(4, 0, true);
    dv.setFloat32(6, 0.5, true); dv.setFloat32(10, 1, true); dv.setFloat32(14, 0.25, true);
    const mesh = ImportPLY.importPLY(catBytes(enc(hdr), vd), null)[0];
    assert.deepEqual(Array.from(mesh.getVertices()), [1, -2, 0]);
    assert.deepEqual(Array.from(mesh.getColors()), [0.5, 1, 0.25]);
  });

  it('CRLF binary header offsets are correct', () => {
    const hdr = ['ply', 'format binary_little_endian 1.0', 'element vertex 1',
      'property float x', 'property float y', 'property float z', 'end_header'].join('\r\n') + '\r\n';
    const mesh = ImportPLY.importPLY(catBytes(enc(hdr), floatBuf([7, 8, 9])), null)[0];
    assert.deepEqual(Array.from(mesh.getVertices()), [7, 8, 9]);
  });

  it('vertex_indices plural + uint16 indices', () => {
    const hdr = binHeader([...VERT3,
      'element face 1',
      'property list uchar ushort vertex_indices']);
    const fbuf = new ArrayBuffer(1 + 6);
    const df = new DataView(fbuf);
    df.setUint8(0, 3); df.setUint16(1, 0, true); df.setUint16(3, 1, true); df.setUint16(5, 2, true);
    const mesh = ImportPLY.importPLY(catBytes(enc(hdr), floatBuf([0, 0, 0, 0, 0, 0, 0, 0, 0]), fbuf), null)[0];
    assert.deepEqual(Array.from(mesh.getFaces()), [0, 1, 2, TRI_INDEX]);
  });

  it('format binary_big_endian is read as little-endian anyway (prefix match only)', () => {
    const hdr = ['ply', 'format binary_big_endian 1.0', 'element vertex 1',
      'property float x', 'property float y', 'property float z', 'end_header'].join('\n') + '\n';
    const vd = new ArrayBuffer(12);
    const dv = new DataView(vd);
    dv.setFloat32(0, 1.0, false); dv.setFloat32(4, 2.0, false); dv.setFloat32(8, 3.0, false);
    const mesh = ImportPLY.importPLY(catBytes(enc(hdr), vd), null)[0];
    for (const v of mesh.getVertices()) assert.ok(Math.abs(v) < 1e-30, `expected ~0, got ${v}`);
  });

  it('truncated binary vertex data throws RangeError from DataView', () => {
    const hdr = binHeader(['element vertex 2',
      'property float x', 'property float y', 'property float z']);
    assert.throws(
      () => ImportPLY.importPLY(catBytes(enc(hdr), floatBuf([1, 2, 3])), null),
      RangeError
    );
  });
});

describe('ImportPLY malformed headers', () => {
  it('uppercase PLY magic yields an empty mesh (no throw)', () => {
    const mesh = importText('PLY\nformat ascii 1.0\nelement vertex 1\nproperty float x\nend_header\n0\n');
    assert.equal(mesh.getVertices().length, 0);
    assert.equal(mesh.getFaces().length, 0);
  });

  it('truncated header with x/y/z declared but no data throws TypeError', () => {
    assert.throws(
      () => importText('ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\n'),
      TypeError
    );
  });

  it('element without count poisons offsets and throws TypeError downstream', () => {
    assert.throws(
      () => importText('ply\nformat ascii 1.0\nelement vertex\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_index\nend_header\n3 0 0 0\n'),
      TypeError
    );
  });

  it('face element without vertex_index/vertex_indices throws TypeError', () => {
    assert.throws(
      () => importText([
        'ply', 'format ascii 1.0', ...VERT3,
        'element face 1',
        'property int foo',
        'end_header',
        '0 0 0', '1 0 0', '0 1 0',
        '42'
      ].join('\n')),
      TypeError
    );
  });

  it('always returns a one-element array with a MeshStatic', () => {
    const out = ImportPLY.importPLY(enc('ply\nend_header\n'), null);
    assert.equal(out.length, 1);
    assert.equal(out[0].getVertices().length, 0);
  });
});
