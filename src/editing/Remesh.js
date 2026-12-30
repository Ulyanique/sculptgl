// Remesh facade: voxel remeshing pipeline driver plus the merge
// entry points. Mutable statics (RESOLUTION/BLOCK/SMOOTHING) are
// bound directly by the GUI (sliders/checkboxes), so they live on
// this namespace object exactly as before. Stages delegate to:
//
//   RemeshPrepare  hole filling, world baking, align, smoothing
//   RemeshVoxels   distance grid, rasterization, flood-fill signs
//   RemeshCompute  voxelize+flood+surface extraction (worker-safe)
//   RemeshMerge    mergeArrays / mergeMeshes / createMesh
//   RemeshWorker   remeshAsync: compute stage in a Web Worker
//
// Public API unchanged (Remesh.remesh/mergeArrays/mergeMeshes),
// plus Remesh.remeshAsync (Promise-based, worker-backed).

import RemeshCompute from 'editing/RemeshCompute';
import RemeshMerge from 'editing/RemeshMerge';
import RemeshPrepare from 'editing/RemeshPrepare';
import RemeshWorker from 'editing/RemeshWorker';

var Remesh = {};
Remesh.RESOLUTION = 150;
Remesh.BLOCK = false;
Remesh.SMOOTHING = true;

Remesh.remesh = function (meshes, baseMesh, manifold) {
  console.time('remesh total');

  console.time('1. prepareMeshes');
  meshes = meshes.slice();
  var box = RemeshPrepare.prepareMeshes(meshes);
  console.timeEnd('1. prepareMeshes');

  var res = RemeshCompute.computeSurfaceData(meshes, box, Remesh.RESOLUTION, Remesh.BLOCK, manifold);
  var nmesh = RemeshMerge.finishMesh(baseMesh, res, box, manifold, Remesh.SMOOTHING);

  console.timeEnd('remesh total');
  return nmesh;
};

// Async variant: same result as remesh(), but the voxel compute
// stage runs in a Web Worker (see RemeshWorker). Falls back to
// the synchronous compute internally on any worker failure.
Remesh.remeshAsync = function (meshes, baseMesh, manifold) {
  return RemeshWorker.remeshAsync(meshes, baseMesh, manifold, {
    resolution: Remesh.RESOLUTION, block: Remesh.BLOCK, smoothing: Remesh.SMOOTHING
  });
};

Remesh.mergeArrays = function (meshes, arr) {
  return RemeshMerge.mergeArrays(meshes, arr);
};

Remesh.mergeMeshes = function (meshes, baseMesh) {
  return RemeshMerge.mergeMeshes(meshes, baseMesh);
};

export default Remesh;
