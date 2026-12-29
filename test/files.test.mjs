import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ImportOBJ from '../src/files/ImportOBJ.js';
import ExportOBJ from '../src/files/ExportOBJ.js';
import ImportSTL from '../src/files/ImportSTL.js';
import ExportSTL from '../src/files/ExportSTL.js';
import ImportPLY from '../src/files/ImportPLY.js';
import ExportPLY from '../src/files/ExportPLY.js';
import Utils from '../src/misc/Utils.js';

const TRI_INDEX = Utils.TRI_INDEX; // sentinel marking triangle faces

// A tetrahedron: 4 vertices, 4 triangle faces.
const TETRA_OBJ = [
  'v 0 0 0',
  'v 1 0 0',
  'v 0 1 0',
  'v 0 0 1',
  'f 1 2 3',
  'f 1 2 4',
  'f 1 3 4',
  'f 2 3 4'
].join('\n');

describe('OBJ import', () => {
  it('parses vertices and triangle faces (no GL context needed)', () => {
    const meshes = ImportOBJ.importOBJ(TETRA_OBJ, null);
    assert.equal(meshes.length, 1);
    assert.deepEqual(Array.from(meshes[0].getVertices()), [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
    assert.deepEqual(Array.from(meshes[0].getFaces()), [
      0, 1, 2, TRI_INDEX,
      0, 1, 3, TRI_INDEX,
      0, 2, 3, TRI_INDEX,
      1, 2, 3, TRI_INDEX
    ]);
  });

  it('parses a quad face without the triangle sentinel', () => {
    const quad = ['v 0 0 0', 'v 1 0 0', 'v 1 1 0', 'v 0 1 0', 'f 1 2 3 4'].join('\n');
    const meshes = ImportOBJ.importOBJ(quad, null);
    assert.deepEqual(Array.from(meshes[0].getFaces()), [0, 1, 2, 3]);
  });
});

describe('OBJ export/import round-trip', () => {
  it('preserves vertices and faces exactly', async () => {
    const meshes = ImportOBJ.importOBJ(TETRA_OBJ, null);
    // colorZbrush=false: meshes without vertex colors have no color array
    const text = await ExportOBJ.exportOBJ(meshes, false).text();
    assert.match(text, /^v 1 0 0$/m);
    assert.match(text, /^f 1 2 3$/m);

    const again = ImportOBJ.importOBJ(text, null);
    assert.deepEqual(Array.from(again[0].getVertices()), Array.from(meshes[0].getVertices()));
    assert.deepEqual(Array.from(again[0].getFaces()), Array.from(meshes[0].getFaces()));
  });
});

const TRIANGLE_ASCII_STL = `solid tetra
 facet normal 0 0 0
  outer loop
   vertex 0 0 0
   vertex 1 0 0
   vertex 0 1 0
  endloop
 endfacet
endsolid tetra`;

describe('STL import', () => {
  it('parses an ASCII STL (ArrayBuffer input)', () => {
    const buffer = new TextEncoder().encode(TRIANGLE_ASCII_STL).buffer;
    const meshes = ImportSTL.importSTL(buffer, null);
    assert.equal(meshes.length, 1);
    assert.deepEqual(Array.from(meshes[0].getVertices()), [0, 0, 0, 1, 0, 0, 0, 1, 0]);
    assert.deepEqual(Array.from(meshes[0].getFaces()), [0, 1, 2, TRI_INDEX]);
  });

  it('parses a binary STL', () => {
    // 80-byte header + uint32 triangle count + 50 bytes per triangle
    const buffer = new ArrayBuffer(84 + 50);
    const view = new DataView(buffer);
    view.setUint32(80, 1, true);
    // normal (0,0,0), then vertices (0,0,0) (2,0,0) (0,3,0), then uint16 attr
    const floats = [0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 3, 0];
    floats.forEach((f, i) => view.setFloat32(84 + i * 4, f, true));
    const meshes = ImportSTL.importSTL(buffer, null);
    assert.deepEqual(Array.from(meshes[0].getVertices()), [0, 0, 0, 2, 0, 0, 0, 3, 0]);
    assert.deepEqual(Array.from(meshes[0].getFaces()), [0, 1, 2, TRI_INDEX]);
  });
});

describe('STL export', () => {
  it('exports ASCII STL with a computed face normal', async () => {
    const buffer = new TextEncoder().encode(TRIANGLE_ASCII_STL).buffer;
    const meshes = ImportSTL.importSTL(buffer, null);
    meshes[0].init(); // STL exporter needs triangle index data
    const text = await ExportSTL.exportAsciiSTL(meshes).text();
    assert.match(text, /^solid /m);
    assert.match(text, /facet normal 0 0 1/);
    assert.match(text, /vertex 1 0 0/);
  });

  it('exports binary STL with the 84-byte preamble', async () => {
    const buffer = new TextEncoder().encode(TRIANGLE_ASCII_STL).buffer;
    const meshes = ImportSTL.importSTL(buffer, null);
    meshes[0].init();
    const out = await ExportSTL.exportBinarySTL(meshes).arrayBuffer();
    assert.equal(out.byteLength, 84 + 50);
    assert.equal(new DataView(out).getUint32(80, true), 1);
  });
});

describe('PLY export/import round-trip', () => {
  // mergeArrays may reorder vertices, so compare geometry as sets:
  // sorted vertex positions, and faces as sorted triples of positions.
  const geometryOf = (mesh) => {
    const v = mesh.getVertices();
    const f = mesh.getFaces();
    const pos = (i) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]].join(',');
    const vertices = [];
    for (let i = 0; i < v.length / 3; ++i) vertices.push(pos(i));
    const faces = [];
    for (let i = 0; i < f.length; i += 4) {
      faces.push([pos(f[i]), pos(f[i + 1]), pos(f[i + 2])].sort().join('|'));
    }
    return { vertices: vertices.sort(), faces: faces.sort() };
  };

  it('ASCII PLY preserves geometry', async () => {
    const meshes = ImportOBJ.importOBJ(TETRA_OBJ, null);
    meshes[0].init();
    const text = await ExportPLY.exportAsciiPLY(meshes).text();
    assert.match(text, /^ply\nformat ascii 1\.0/m);
    assert.match(text, /^element vertex 4$/m);
    assert.match(text, /^element face 4$/m);

    const back = ImportPLY.importPLY(new TextEncoder().encode(text).buffer, null);
    assert.deepEqual(geometryOf(back[0]), geometryOf(meshes[0]));
  });

  it('binary PLY re-imports with the same geometry', async () => {
    const meshes = ImportOBJ.importOBJ(TETRA_OBJ, null);
    meshes[0].init();
    const blob = ExportPLY.exportBinaryPLY(meshes);
    const buffer = await blob.arrayBuffer();
    const header = new TextDecoder().decode(buffer.slice(0, 64));
    assert.match(header, /^ply\nformat binary_little_endian/);

    const back = ImportPLY.importPLY(buffer, null);
    assert.deepEqual(geometryOf(back[0]), geometryOf(meshes[0]));
  });

  it('parses a hand-written ASCII PLY', () => {
    const ply = [
      'ply',
      'format ascii 1.0',
      'element vertex 3',
      'property float x',
      'property float y',
      'property float z',
      'element face 1',
      'property list uchar int vertex_indices',
      'end_header',
      '0 0 0',
      '2 0 0',
      '0 3 0',
      '3 0 1 2'
    ].join('\n');
    const meshes = ImportPLY.importPLY(new TextEncoder().encode(ply).buffer, null);
    assert.deepEqual(Array.from(meshes[0].getVertices()), [0, 0, 0, 2, 0, 0, 0, 3, 0]);
    assert.deepEqual(Array.from(meshes[0].getFaces()), [0, 1, 2, TRI_INDEX]);
  });
});

describe('malformed input robustness', () => {
  // Importers run on user-dropped files; they must degrade to an empty
  // mesh instead of throwing (these cases crashed before the guards).
  it('OBJ: empty and garbage input yields an empty mesh, no throw', () => {
    assert.equal(ImportOBJ.importOBJ('', null)[0].getVertices().length, 0);
    assert.equal(ImportOBJ.importOBJ('hello\nworld\nf 1 2 3', null)[0].getVertices().length, 0);
  });

  it('STL: buffers shorter than the binary preamble do not throw', () => {
    assert.equal(ImportSTL.importSTL(new ArrayBuffer(0), null)[0].getVertices().length, 0);
    const garbage = new TextEncoder().encode('not an stl').buffer;
    assert.equal(ImportSTL.importSTL(garbage, null)[0].getVertices().length, 0);
    // truncated 84-byte binary header with a bogus count
    const truncated = new ArrayBuffer(84);
    new DataView(truncated).setUint32(80, 7, true);
    assert.equal(ImportSTL.importSTL(truncated, null)[0].getVertices().length, 0);
  });

  it('PLY: empty, garbage and header-less input yields an empty mesh', () => {
    assert.equal(ImportPLY.importPLY(new ArrayBuffer(0), null)[0].getVertices().length, 0);
    const garbage = new TextEncoder().encode('garbage\nmore garbage').buffer;
    assert.equal(ImportPLY.importPLY(garbage, null)[0].getVertices().length, 0);
    const noEndHeader = new TextEncoder().encode('ply\nformat ascii 1.0\nelement vertex 1\n').buffer;
    assert.equal(ImportPLY.importPLY(noEndHeader, null)[0].getVertices().length, 0);
  });
});
