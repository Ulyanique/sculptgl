// Tests for the async remesh path: RemeshCompute (worker-safe
// compute stage), RemeshWorker serialization, and
// Remesh.remeshAsync plumbing (sync fallback when Worker is
// unavailable, singleton worker with job routing when present).
// The worker-path simulation must produce results identical to
// the synchronous Remesh.remesh (same code, serialized inputs).

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Remesh from '../src/editing/Remesh.js';
import RemeshCompute from '../src/editing/RemeshCompute.js';
import RemeshMerge from '../src/editing/RemeshMerge.js';
import RemeshPrepare from '../src/editing/RemeshPrepare.js';
import RemeshWorker from '../src/editing/RemeshWorker.js';
import ImportOBJ from '../src/files/ImportOBJ.js';
import MeshStatic from '../src/mesh/meshStatic/MeshStatic.js';
import Multimesh from '../src/mesh/multiresolution/Multimesh.js';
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
const cubeOBJ = [
  'v -1 -1 -1', 'v 1 -1 -1', 'v 1 1 -1', 'v -1 1 -1',
  'v -1 -1 1', 'v 1 -1 1', 'v 1 1 1', 'v -1 1 1',
  'f 1 4 3 2', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'
].join('\n');
const mmCube = () => {
  const m = new Multimesh(ImportOBJ.importOBJ(cubeOBJ, gl)[0]);
  m.init();
  return m;
};
const approx = (a) => Array.from(a).map((x) => Math.round(x * 1e4) / 1e4);

function withSettings(settings, fn) {
  const saved = { RESOLUTION: Remesh.RESOLUTION, BLOCK: Remesh.BLOCK, SMOOTHING: Remesh.SMOOTHING };
  Object.assign(Remesh, settings);
  try { return fn(); } finally { Object.assign(Remesh, saved); }
}

describe('RemeshCompute.facesToTriangles', () => {
  it('quad splits (v1,v2,v3)+(v1,v3,v4); TRI_INDEX stays single', () => {
    const tris = RemeshCompute.facesToTriangles(
      new Uint32Array([0, 1, 2, 3, 4, 5, 6, Utils.TRI_INDEX]), 2);
    assert.deepEqual([...tris], [0, 1, 2, 0, 2, 3, 4, 5, 6]);
  });
});

describe('RemeshCompute.meshDataAdapter', () => {
  it('exposes voxelize getters; triangles derived from faces', () => {
    const data = {
      vertices: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
      colors: new Float32Array(12).fill(0.5),
      materials: new Float32Array(12).fill(0.25),
      faces: new Uint32Array([0, 1, 2, 3])
    };
    const ad = RemeshCompute.meshDataAdapter(data);
    assert.equal(ad.getVertices(), data.vertices);
    assert.equal(ad.getColors(), data.colors);
    assert.equal(ad.getMaterials(), data.materials);
    assert.deepEqual([...ad.getTriangles()], [0, 1, 2, 0, 2, 3]);
    assert.equal(ad.getNbTriangles(), 2);
    // derived once, cached
    assert.equal(ad.getTriangles(), ad.getTriangles());
  });
});

describe('RemeshWorker.serializeMesh', () => {
  it('copies arrays (later mutation of the source does not leak)', () => {
    const verts = new Float32Array([1, 2, 3]);
    const faces = new Uint32Array([0, 1, 2, Utils.TRI_INDEX]);
    const fake = {
      getVertices: () => verts,
      getColors: () => new Float32Array([1]),
      getMaterials: () => new Float32Array([2]),
      getFaces: () => faces
    };
    const data = RemeshWorker.serializeMesh(fake);
    verts[0] = 99; faces[0] = 99;
    assert.equal(data.vertices[0], 1);
    assert.equal(data.faces[0], 0);
    assert.notEqual(data.vertices, verts);
  });
});

describe('worker-path equivalence with synchronous remesh', () => {
  function viaSerializedWorkerPath(mesh, manifold) {
    const prepared = [mesh];
    const box = RemeshPrepare.prepareMeshes(prepared);
    const data = prepared.map(RemeshWorker.serializeMesh);
    const res = RemeshCompute.computeSurfaceData(
      data.map(RemeshCompute.meshDataAdapter), box, Remesh.RESOLUTION, Remesh.BLOCK, manifold);
    return RemeshMerge.finishMesh(mesh, res, box, manifold, Remesh.SMOOTHING);
  }

  it('SurfaceNets: identical counts, vertices and faces', () => withSettings({ RESOLUTION: 12 }, () => {
    const a = mmCube();
    const sync = Remesh.remesh([a], a, false);
    const b = mmCube();
    const asyncSim = viaSerializedWorkerPath(b, false);
    assert.equal(asyncSim.getNbVertices(), sync.getNbVertices());
    assert.equal(asyncSim.getNbFaces(), sync.getNbFaces());
    assert.deepEqual(approx(asyncSim.getVertices()), approx(sync.getVertices()));
    const n = sync.getNbFaces() * 4;
    assert.deepEqual([...asyncSim.getFaces().subarray(0, n)], [...sync.getFaces().subarray(0, n)]);
  }));

  it('MarchingCubes: identical counts and vertices', () => withSettings({ RESOLUTION: 12, SMOOTHING: false }, () => {
    const a = mmCube();
    const sync = Remesh.remesh([a], a, true);
    const b = mmCube();
    const asyncSim = viaSerializedWorkerPath(b, true);
    assert.equal(asyncSim.getNbVertices(), sync.getNbVertices());
    assert.equal(asyncSim.getNbFaces(), sync.getNbFaces());
    assert.deepEqual(approx(asyncSim.getVertices()), approx(sync.getVertices()));
  }));
});

describe('Remesh.remeshAsync', () => {
  it('without Worker global falls back to synchronous compute and resolves a mesh', async () => {
    assert.equal(typeof Worker, 'undefined');
    await withSettingsAsync({ RESOLUTION: 12 }, async () => {
      const a = mmCube();
      const expected = withSettings({ RESOLUTION: 12 }, () => Remesh.remesh([mmCube()], a, false));
      const out = await Remesh.remeshAsync([a], a, false);
      assert.ok(out instanceof MeshStatic);
      assert.equal(out.getID(), a.getID());
      assert.equal(out.getNbVertices(), expected.getNbVertices());
      assert.equal(out.getNbFaces(), expected.getNbFaces());
    });
  });

  it('with a Worker-like global: singleton worker, job routing, transferred buffers', async () => {
    const instances = [];
    class FakeWorker {
      constructor(url, opts) { this.url = url; this.opts = opts; instances.push(this); }
      postMessage(msg, transfer) {
        this.lastMsg = msg;
        this.lastTransfer = transfer;
        queueMicrotask(() => {
          const res = RemeshCompute.computeSurfaceData(
            msg.meshes.map(RemeshCompute.meshDataAdapter), msg.box,
            msg.resolution, msg.block, msg.manifold);
          this.onmessage({ data: { id: msg.id, result: res } });
        });
      }
      terminate() { this.terminated = true; }
    }
    globalThis.Worker = FakeWorker;
    try {
      await withSettingsAsync({ RESOLUTION: 12 }, async () => {
        const a = mmCube();
        const out = await Remesh.remeshAsync([a], a, false);
        assert.ok(out instanceof MeshStatic);
        assert.equal(instances.length, 1);
        assert.ok(String(instances[0].url).includes('remeshWorker'));
        // serialized payload: one mesh, 4 transferable buffers, settings snapshot
        assert.equal(instances[0].lastMsg.meshes.length, 1);
        assert.equal(instances[0].lastTransfer.length, 4);
        assert.equal(instances[0].lastMsg.resolution, 12);
        assert.equal(instances[0].lastMsg.block, false);
        assert.equal(instances[0].lastMsg.manifold, false);
        const expected = withSettings({ RESOLUTION: 12 }, () => Remesh.remesh([mmCube()], a, false));
        assert.equal(out.getNbVertices(), expected.getNbVertices());
        assert.equal(out.getNbFaces(), expected.getNbFaces());
        // second call reuses the singleton
        const b = mmCube();
        await Remesh.remeshAsync([b], b, true);
        assert.equal(instances.length, 1);
      });
    } finally {
      delete globalThis.Worker;
    }
  });
});

async function withSettingsAsync(settings, fn) {
  const saved = { RESOLUTION: Remesh.RESOLUTION, BLOCK: Remesh.BLOCK, SMOOTHING: Remesh.SMOOTHING };
  Object.assign(Remesh, settings);
  try { return await fn(); } finally { Object.assign(Remesh, saved); }
}
