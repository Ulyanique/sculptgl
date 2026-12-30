// Asynchronous remesh driver: preparation (hole filling, matrix
// baking, union box) runs on the main thread because it needs
// real mesh objects; the heavy voxel compute stage
// (RemeshCompute) runs in a Web Worker over serialized copies of
// the prepared arrays; mesh construction/align/smoothing finish
// on the main thread (GL). Any worker failure silently falls back
// to the synchronous compute stage on the prepared meshes, so
// callers only ever see a resolved mesh or a preparation error.

import RemeshCompute from 'editing/RemeshCompute';
import RemeshMerge from 'editing/RemeshMerge';
import RemeshPrepare from 'editing/RemeshPrepare';

var worker = null;
var nextJobId = 1;
var pending = {}; // job id -> { resolve, reject }

function serializeMesh(mesh) {
  return {
    vertices: mesh.getVertices().slice(),
    colors: mesh.getColors().slice(),
    materials: mesh.getMaterials().slice(),
    faces: mesh.getFaces().slice()
  };
}

function onWorkerMessage(e) {
  var job = pending[e.data.id];
  if (!job)
    return;
  delete pending[e.data.id];
  job.resolve(e.data.result);
}

function failAllPending(err) {
  var jobs = pending;
  pending = {};
  for (var id in jobs)
    jobs[id].reject(err);
  if (worker) {
    worker.terminate();
    worker = null;
  }
}

function getWorker() {
  if (!worker) {
    // Classic (non-module) worker: webpack emits a classic
    // bundle chunk which lazy-loads via importScripts.
    worker = new Worker(new URL('../worker/remeshWorker.js', import.meta.url));
    worker.onmessage = onWorkerMessage;
    worker.onerror = function (e) { failAllPending(e); };
  }
  return worker;
}

function computeViaWorker(prepared, box, options, manifold) {
  var data = prepared.map(serializeMesh);
  var transfer = [];
  for (var i = 0; i < data.length; ++i) {
    transfer.push(data[i].vertices.buffer, data[i].colors.buffer,
      data[i].materials.buffer, data[i].faces.buffer);
  }
  var id = nextJobId++;
  return new Promise(function (resolve, reject) {
    pending[id] = { resolve: resolve, reject: reject };
    try {
      getWorker().postMessage({
        id: id, meshes: data, box: box,
        resolution: options.resolution, block: options.block, manifold: manifold
      }, transfer);
    } catch (err) {
      delete pending[id];
      reject(err);
    }
  });
}

function remeshAsync(meshes, baseMesh, manifold, options) {
  return Promise.resolve().then(function () {
    console.time('remesh total');

    console.time('1. prepareMeshes');
    var prepared = meshes.slice();
    var box = RemeshPrepare.prepareMeshes(prepared);
    console.timeEnd('1. prepareMeshes');

    var compute;
    if (typeof Worker !== 'undefined') {
      compute = computeViaWorker(prepared, box, options, manifold).catch(function () {
        // Worker unavailable/failed: synchronous compute on the
        // already-prepared meshes (preparation is not repeated).
        return RemeshCompute.computeSurfaceData(prepared, box, options.resolution, options.block, manifold);
      });
    } else {
      compute = Promise.resolve(RemeshCompute.computeSurfaceData(prepared, box, options.resolution, options.block, manifold));
    }

    return compute.then(function (res) {
      var nmesh = RemeshMerge.finishMesh(baseMesh, res, box, manifold, options.smoothing);
      console.timeEnd('remesh total');
      return nmesh;
    });
  });
}


export default { serializeMesh, remeshAsync };
