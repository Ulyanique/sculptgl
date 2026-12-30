// Remesh facade: voxel remeshing pipeline driver plus the merge
// entry points. Mutable statics (RESOLUTION/BLOCK/SMOOTHING) are
// bound directly by the GUI (sliders/checkboxes), so they live on
// this namespace object exactly as before. Stages delegate to:
//
//   RemeshPrepare  hole filling, world baking, align, smoothing
//   RemeshVoxels   distance grid, rasterization, flood-fill signs
//   RemeshMerge    mergeArrays / mergeMeshes / createMesh
//
// Public API unchanged (Remesh.remesh/mergeArrays/mergeMeshes).

import MarchingCubes from 'editing/MarchingCubes';
import SurfaceNets from 'editing/SurfaceNets';
import RemeshMerge from 'editing/RemeshMerge';
import RemeshPrepare from 'editing/RemeshPrepare';
import RemeshVoxels from 'editing/RemeshVoxels';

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

  console.time('2. voxelization');
  var voxels = RemeshVoxels.createVoxelData(box, Remesh.RESOLUTION);
  for (var i = 0, l = meshes.length; i < l; ++i)
    RemeshVoxels.voxelize(meshes[i], voxels);
  console.timeEnd('2. voxelization');

  console.time('3. flood');
  RemeshVoxels.floodFill(voxels);
  console.timeEnd('3. flood');

  var res;
  if (manifold) {
    console.time('4. marchingCubes');
    MarchingCubes.BLOCK = Remesh.BLOCK;
    res = MarchingCubes.computeSurface(voxels);
    console.timeEnd('4. marchingCubes');
  } else {
    console.time('4. surfaceNets');
    SurfaceNets.BLOCK = Remesh.BLOCK;
    res = SurfaceNets.computeSurface(voxels);
    console.timeEnd('4. surfaceNets');
  }

  console.time('5. createMesh');
  var nmesh = RemeshMerge.createMesh(baseMesh, res.faces, res.vertices, res.colors, res.materials);
  console.timeEnd('5. createMesh');

  RemeshPrepare.alignMeshBound(nmesh, box);

  if (manifold && Remesh.SMOOTHING) {
    console.time('6. tangential smoothing');
    RemeshPrepare.tangentialSmoothing(nmesh);
    console.timeEnd('6. tangential smoothing');
  }

  console.timeEnd('remesh total');
  return nmesh;
};

Remesh.mergeArrays = function (meshes, arr) {
  return RemeshMerge.mergeArrays(meshes, arr);
};

Remesh.mergeMeshes = function (meshes, baseMesh) {
  return RemeshMerge.mergeMeshes(meshes, baseMesh);
};

export default Remesh;
