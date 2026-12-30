// Characterization tests for src/editing/Remesh.js: array merging
// (counts, index offsets, matrix baking, TRI_INDEX preservation),
// mesh merging, and the full voxel remesh pipeline in both modes
// (SurfaceNets / MarchingCubes) including alignment, BLOCK
// propagation, tangential smoothing and the UV-shader side effect.
// Written against the original module before decomposition, so the
// refactor must keep them green.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mat4 } from 'gl-matrix';
import Remesh from '../src/editing/Remesh.js';
import ImportOBJ from '../src/files/ImportOBJ.js';
import Multimesh from '../src/mesh/multiresolution/Multimesh.js';
import MarchingCubes from '../src/editing/MarchingCubes.js';
import Enums from '../src/misc/Enums.js';
import Utils from '../src/misc/Utils.js';

function proxyGl() {
  return new Proxy({}, {
    get: (t, p) => {
      if (typeof p === 'string' && p === p.toUpperCase()) return p;
      if (p === 'getSupportedExtensions') return () => [];
      if (p === 'getExtension') return () => null;
      return () => undefined;
    },
    set: () => true
  });
}
const gl = proxyGl();

const tetraOBJ = [
  'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
  'f 1 2 3', 'f 1 2 4', 'f 1 3 4', 'f 2 3 4'
].join('\n');
const cubeOBJ = [
  'v -1 -1 -1', 'v 1 -1 -1', 'v 1 1 -1', 'v -1 1 -1',
  'v -1 -1 1', 'v 1 -1 1', 'v 1 1 1', 'v -1 1 1',
  'f 1 4 3 2', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'
].join('\n');

// Multimesh over an imported static mesh (the shape remesh callers pass).
function mm(obj, matrix, colors) {
  const [m] = ImportOBJ.importOBJ(obj, gl);
  if (colors) m.setColors(new Float32Array(colors));
  const multi = new Multimesh(m);
  multi.init();
  if (matrix) mat4.copy(multi.getMatrix(), matrix);
  return multi;
}
const mulMat = mat4.create();
mat4.translate(mulMat, mulMat, [10, 0, 0]);
mat4.scale(mulMat, mulMat, [2, 2, 2]); // M = T * S

const approx = (a) => Array.from(a).map((x) => Math.round(x * 1e4) / 1e4);
const sortedTriples = (arr) => {
  const a = Array.from(arr);
  const triples = [];
  for (let i = 0; i < a.length; i += 3) triples.push(a.slice(i, i + 3).join(','));
  return triples.sort();
};

// Runs fn with the given Remesh statics, always restoring defaults.
function withSettings(settings, fn) {
  const saved = { RESOLUTION: Remesh.RESOLUTION, BLOCK: Remesh.BLOCK, SMOOTHING: Remesh.SMOOTHING };
  Object.assign(Remesh, settings);
  try {
    return fn();
  } finally {
    Object.assign(Remesh, saved);
  }
}

describe('Remesh statics', () => {
  it('pins defaults (GuiTopology sliders/checkboxes bind to these)', () => {
    assert.deepEqual(
      [Remesh.RESOLUTION, Remesh.BLOCK, Remesh.SMOOTHING],
      [150, false, true]);
  });
});

describe('Remesh.mergeArrays', () => {
  it('merges counts, bakes matrices, offsets indices, preserves TRI_INDEX', () => {
    const a = mm(tetraOBJ);
    const b = mm(cubeOBJ, mulMat);
    const arr = { vertices: null, colors: null, materials: null, faces: null, triangles: null };
    const ret = Remesh.mergeArrays([a, b], arr);
    assert.equal(ret, arr);
    assert.deepEqual([arr.nbVertices, arr.nbFaces, arr.nbQuads, arr.nbTriangles], [12, 10, 6, 16]);
    assert.deepEqual([arr.vertices.length, arr.faces.length, arr.triangles.length], [36, 40, 48]);
    assert.ok(arr.vertices instanceof Float32Array);
    assert.ok(arr.faces instanceof Uint32Array);
    assert.ok(arr.triangles instanceof Uint32Array);

    // tetra vertices untouched (identity), cube corners transformed by T*S
    const verts = sortedTriples(arr.vertices);
    for (const t of ['0,0,0', '1,0,0', '0,1,0', '0,0,1',
      '8,-2,-2', '8,-2,2', '8,2,-2', '8,2,2', '12,-2,-2', '12,-2,2', '12,2,-2', '12,2,2'])
      assert.ok(verts.includes(t), t);

    // tetra faces (first 4 slots): indices < 4 with TRI_INDEX padding
    const tetraRegion = Array.from(arr.faces.slice(0, 16));
    assert.equal(tetraRegion.filter((v) => v === Utils.TRI_INDEX).length, 4);
    assert.ok(tetraRegion.every((v) => v === Utils.TRI_INDEX || v < 4));
    // cube faces: indices offset by the tetra vertex count
    const cubeRegion = Array.from(arr.faces.slice(16));
    assert.ok(cubeRegion.every((v) => v >= 4 && v < 12));
    // triangle indices likewise partitioned at the offset
    const tris = Array.from(arr.triangles);
    assert.ok(tris.slice(0, 12).every((v) => v < 4));
    assert.ok(tris.slice(12).every((v) => v >= 4 && v < 12));
  });

  it('copies vertex colors through the merge', () => {
    const cols = [1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0];
    const a = mm(tetraOBJ, null, cols);
    const arr = { vertices: null, colors: null };
    Remesh.mergeArrays([a], arr);
    assert.deepEqual(sortedTriples(arr.colors), ['0,0,1', '0,1,0', '1,0,0', '1,1,0']);
  });

  it('absent keys (undefined) stay null; counts are always written (PLY-export shape)', () => {
    const arr = { vertices: null, colors: null, faces: null };
    Remesh.mergeArrays([mm(tetraOBJ)], arr);
    assert.ok(arr.vertices instanceof Float32Array);
    assert.equal(arr.triangles, null);
    assert.equal(arr.materials, null);
    assert.deepEqual([arr.nbVertices, arr.nbFaces, arr.nbTriangles], [4, 4, 4]);
  });

  it('empty input yields zero counts and zero-length arrays without throwing', () => {
    const arr = Remesh.mergeArrays([], { vertices: null, faces: null });
    assert.deepEqual([arr.nbVertices, arr.nbFaces, arr.nbQuads, arr.nbTriangles], [0, 0, 0, 0]);
    assert.equal(arr.vertices.length, 0);
    assert.equal(arr.faces.length, 0);
  });
});

describe('Remesh.mergeMeshes', () => {
  it('builds a MeshStatic carrying the base mesh id, with merged geometry', () => {
    const a = mm(tetraOBJ);
    const b = mm(tetraOBJ);
    const merged = Remesh.mergeMeshes([a, b], a);
    assert.equal(merged.constructor.name, 'MeshStatic');
    assert.equal(merged.getID(), a.getID());
    assert.equal(merged.getNbVertices(), 8);
    assert.equal(merged.getNbFaces(), 8);
    assert.ok(merged.getColors());
  });
});

describe('Remesh.remesh (SurfaceNets)', () => {
  it('remeshes a unit cube at RES 12: counts, alignment matrix, source untouched', () => {
    const cube = mm(cubeOBJ);
    const vertsBefore = Array.from(cube.getVertices());
    const input = [cube];
    const res = withSettings({ RESOLUTION: 12 }, () => Remesh.remesh(input, cube, false));
    assert.equal(res.constructor.name, 'MeshStatic');
    assert.equal(res.getID(), cube.getID());
    assert.deepEqual([res.getNbVertices(), res.getNbFaces(), res.getNbQuads(), res.getNbTriangles()],
      [866, 864, 864, 1728]);
    assert.deepEqual(approx(res.getMatrix()), [
      0.1667, 0, 0, 0, 0, 0.1667, 0, 0, 0, 0, 0.1667, 0, -1.2517, -1.2517, -1.2517, 1
    ]);
    // prepareMeshes works on HoleFilling copies: caller mesh + array intact
    assert.deepEqual(Array.from(cube.getVertices()), vertsBefore);
    assert.equal(input[0], cube);
    assert.equal(input.length, 1);
  });

  it('aligns the result back onto the transformed source world box', () => {
    const cube = mm(cubeOBJ, mulMat); // world box [8,-2,-2] .. [12,2,2]
    const res = withSettings({ RESOLUTION: 12 }, () => Remesh.remesh([cube], cube, false));
    assert.equal(res.getNbQuads(), 864);
    const m = res.getMatrix();
    const lb = res.getLocalBound();
    const diag = [0, 5, 10];
    const world = [0, 1, 2, 3, 4, 5].map((axis) => {
      const a = axis % 3;
      return m[diag[a]] * lb[axis] + m[12 + a];
    });
    assert.ok(Math.abs(world[0] - 8) < 0.05, 'xmin ' + world[0]);
    assert.ok(Math.abs(world[1] + 2) < 0.05, 'ymin ' + world[1]);
    assert.ok(Math.abs(world[2] + 2) < 0.05, 'zmin ' + world[2]);
    assert.ok(Math.abs(world[3] - 12) < 0.05, 'xmax ' + world[3]);
    assert.ok(Math.abs(world[4] - 2) < 0.05, 'ymax ' + world[4]);
    assert.ok(Math.abs(world[5] - 2) < 0.05, 'zmax ' + world[5]);
  });

  it('two offset cubes share one voxel grid (resolution spans the union box)', () => {
    const shift = mat4.create();
    mat4.translate(shift, shift, [5, 0, 0]);
    const a = mm(cubeOBJ);
    const b = mm(cubeOBJ, shift);
    const res = withSettings({ RESOLUTION: 12 }, () => Remesh.remesh([a, b], a, false));
    assert.equal(res.getNbQuads(), 108); // union width 7 -> step 7/12
    assert.equal(res.getID(), a.getID());
  });

  it('result id comes from baseMesh even when it is not an input', () => {
    const a = mm(cubeOBJ);
    const base = mm(tetraOBJ);
    const res = withSettings({ RESOLUTION: 10 }, () => Remesh.remesh([a], base, false));
    assert.equal(res.getID(), base.getID());
  });

  it('face count grows with RESOLUTION (8 -> 384 quads, 16 -> 1536)', () => {
    const quadsAt = (r) => withSettings({ RESOLUTION: r }, () => {
      const cube = mm(cubeOBJ);
      return Remesh.remesh([cube], cube, false).getNbQuads();
    });
    assert.equal(quadsAt(8), 384);
    assert.equal(quadsAt(16), 1536);
  });

  it('forces MATCAP shader when the source renders with the UV shader', () => {
    // setShaderType(UV) only sticks on meshes that actually carry UV
    // data (Mesh.setShaderType guards on hasUV), hence the UV tetra.
    const tetraUVObj = [
      'v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'v 0 0 1',
      'vt 0 0', 'vt 1 0', 'vt 0 1', 'vt 1 1',
      'f 1/1 2/2 3/3', 'f 1/1 2/2 4/4', 'f 1/1 3/3 4/4', 'f 2/2 3/3 4/4'
    ].join('\n');
    const cube = mm(tetraUVObj);
    cube.setShaderType(Enums.Shader.UV);
    assert.ok(cube.isUsingTexCoords());
    const calls = [];
    const orig = cube.setShaderType.bind(cube);
    cube.setShaderType = (t) => { calls.push(t); return orig(t); };
    withSettings({ RESOLUTION: 10 }, () => Remesh.remesh([cube], cube, false));
    assert.deepEqual(calls, [Enums.Shader.MATCAP]);

    // default-shader mesh: no forced switch
    const plain = mm(cubeOBJ);
    const plainCalls = [];
    const orig2 = plain.setShaderType.bind(plain);
    plain.setShaderType = (t) => { plainCalls.push(t); return orig2(t); };
    withSettings({ RESOLUTION: 10 }, () => Remesh.remesh([plain], plain, false));
    assert.deepEqual(plainCalls, []);
  });
});

describe('Remesh.remesh (MarchingCubes)', () => {
  it('propagates BLOCK to MarchingCubes and produces a triangle soup', () => {
    const prevBlock = MarchingCubes.BLOCK;
    try {
      const cube = mm(cubeOBJ);
      const res = withSettings({ RESOLUTION: 12, BLOCK: true, SMOOTHING: false },
        () => Remesh.remesh([cube], cube, true));
      assert.equal(MarchingCubes.BLOCK, true);
      assert.deepEqual([res.getNbVertices(), res.getNbFaces(), res.getNbTriangles()], [864, 1724, 1724]);
      assert.equal(res.getNbQuads(), 0);
    } finally {
      MarchingCubes.BLOCK = prevBlock;
    }
  });

  it('tangential smoothing (default on) moves vertices but keeps topology', () => {
    const run = (smoothing) => withSettings({ RESOLUTION: 12, SMOOTHING: smoothing }, () => {
      const cube = mm(cubeOBJ);
      return Remesh.remesh([cube], cube, true);
    });
    const raw = run(false);
    const smoothed = run(true);
    assert.equal(smoothed.getNbVertices(), raw.getNbVertices());
    assert.equal(smoothed.getNbFaces(), raw.getNbFaces());
    const smooth6 = approx(smoothed.getVertices().slice(0, 6));
    const raw6 = approx(raw.getVertices().slice(0, 6));
    assert.deepEqual(raw6, [2, 1.51, 2, 3, 1.51, 3]);
    assert.deepEqual(smooth6, [2.0601, 1.4208, 2.3526, 3, 1.51, 3]);
    assert.notDeepEqual(smooth6, raw6);
  });

  it('smoothing does not apply to SurfaceNets mode', () => {
    const run = (smoothing) => withSettings({ RESOLUTION: 12, SMOOTHING: smoothing }, () => {
      const cube = mm(cubeOBJ);
      return Remesh.remesh([cube], cube, false);
    });
    const a = run(false);
    const b = run(true);
    assert.deepEqual(approx(a.getVertices().slice(0, 6)), approx(b.getVertices().slice(0, 6)));
  });
});
