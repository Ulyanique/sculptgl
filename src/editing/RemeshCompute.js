// Worker-safe compute stage of Remesh: voxelization, flood fill
// and surface extraction (marching cubes / surface nets) over
// plain mesh data. Works on any "mesh-like" object exposing the
// getters voxelize needs (getVertices/getColors/getMaterials/
// getTriangles/getNbTriangles) — real meshes on the main thread,
// plain-data adapters inside the remesh Web Worker. Extracted
// from Remesh.js so the synchronous path and the worker share
// one implementation.

import MarchingCubes from 'editing/MarchingCubes';
import SurfaceNets from 'editing/SurfaceNets';
import RemeshVoxels from 'editing/RemeshVoxels';
import Utils from 'misc/Utils';

// Faces (quads/TRI_INDEX tris) -> triangle index list, mirroring
// MeshInit.computeTrianglesFromFaces winding: quad (v1,v2,v3) +
// (v1,v3,v4); TRI_INDEX face -> single tri (v1,v2,v3).
function facesToTriangles(faces, nbFaces) {
  var tris = [];
  for (var i = 0; i < nbFaces; ++i) {
    var id = i * 4;
    var v1 = faces[id];
    var v2 = faces[id + 1];
    var v3 = faces[id + 2];
    var v4 = faces[id + 3];
    tris.push(v1, v2, v3);
    if (v4 !== Utils.TRI_INDEX)
      tris.push(v1, v3, v4);
  }
  return new Uint32Array(tris);
}

// Plain-data mesh ({vertices, colors, materials, faces}) adapted
// to the getter surface voxelize uses. Triangles are derived
// from faces once, lazily.
function meshDataAdapter(data) {
  var triangles = null;
  return {
    getVertices: function () { return data.vertices; },
    getColors: function () { return data.colors; },
    getMaterials: function () { return data.materials; },
    getTriangles: function () {
      if (!triangles)
        triangles = facesToTriangles(data.faces, data.faces.length / 4);
      return triangles;
    },
    getNbTriangles: function () { return this.getTriangles().length / 3; }
  };
}

// Steps 2-4 of Remesh.remesh: build the voxel grid over `box`,
// rasterize every mesh, flood-fill the signs, extract the surface.
function computeSurfaceData(meshes, box, resolution, block, manifold) {
  console.time('2. voxelization');
  var voxels = RemeshVoxels.createVoxelData(box, resolution);
  for (var i = 0, l = meshes.length; i < l; ++i)
    RemeshVoxels.voxelize(meshes[i], voxels);
  console.timeEnd('2. voxelization');

  console.time('3. flood');
  RemeshVoxels.floodFill(voxels);
  console.timeEnd('3. flood');

  var res;
  if (manifold) {
    console.time('4. marchingCubes');
    MarchingCubes.BLOCK = block;
    res = MarchingCubes.computeSurface(voxels);
    console.timeEnd('4. marchingCubes');
  } else {
    console.time('4. surfaceNets');
    SurfaceNets.BLOCK = block;
    res = SurfaceNets.computeSurface(voxels);
    console.timeEnd('4. surfaceNets');
  }

  // Normalize to typed arrays (worker transfer + createMesh input).
  return {
    vertices: res.vertices instanceof Float32Array ? res.vertices : new Float32Array(res.vertices),
    faces: res.faces instanceof Uint32Array ? res.faces : new Uint32Array(res.faces),
    colors: res.colors instanceof Float32Array ? res.colors : new Float32Array(res.colors),
    materials: res.materials instanceof Float32Array ? res.materials : new Float32Array(res.materials)
  };
}

export default { facesToTriangles, meshDataAdapter, computeSurfaceData };
