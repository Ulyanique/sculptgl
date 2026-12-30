// Remesh Web Worker entry point: receives serialized (already
// prepared/baked) meshes plus the union box and remesh settings,
// runs the voxel compute stage off the main thread, and posts
// back the extracted surface arrays (transferred, not copied).
// Mesh construction (GL) stays on the main thread.

import RemeshCompute from 'editing/RemeshCompute';

self.onmessage = function (e) {
  var d = e.data;
  var meshes = d.meshes.map(RemeshCompute.meshDataAdapter);
  var res = RemeshCompute.computeSurfaceData(meshes, d.box, d.resolution, d.block, d.manifold);
  self.postMessage({ id: d.id, result: res },
    [res.vertices.buffer, res.faces.buffer, res.colors.buffer, res.materials.buffer]);
};
