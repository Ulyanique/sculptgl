// Voxelization stage of Remesh: signed-distance grid allocation
// (one shared ArrayBuffer for distance/color/material fields),
// triangle soup rasterization with edge-crossing tracking, and
// the flood-fill sign pass that separates interior from exterior.
// Extracted from Remesh.js. createVoxelData takes the resolution
// explicitly (the facade passes its mutable RESOLUTION static).

import Geometry from 'math3d/Geometry';
import Utils from 'misc/Utils';

function createVoxelData (box, resolution) {
  var step = Math.max((box[3] - box[0]), (box[4] - box[1]), (box[5] - box[2])) / resolution;
  var stepMin = step * 1.51;
  var stepMax = step * 1.51;
  var min = [box[0] - stepMin, box[1] - stepMin, box[2] - stepMin];
  var max = [box[3] + stepMax, box[4] + stepMax, box[5] + stepMax];

  var rx = Math.ceil((max[0] - min[0]) / step);
  var ry = Math.ceil((max[1] - min[1]) / step);
  var rz = Math.ceil((max[2] - min[2]) / step);

  var datalen = rx * ry * rz;
  var buffer = Utils.getMemory((4 * (1 + 3 + 3) + 3) * datalen);
  var distField = new Float32Array(buffer, 0, datalen);
  var colors = new Float32Array(buffer, 4 * datalen, datalen * 3);
  var materials = new Float32Array(buffer, 16 * datalen, datalen * 3);
  var crossedEdges = new Uint8Array(buffer, 28 * datalen, datalen * 3);

  // Initialize data
  for (var idf = 0; idf < datalen; ++idf)
    distField[idf] = Infinity;

  for (var ide = 0, datalene = datalen * 3; ide < datalene; ++ide)
    crossedEdges[ide] = 0;

  for (var idc = 0, datalenc = datalen * 3; idc < datalenc; ++idc)
    colors[idc] = materials[idc] = -1;

  var voxels = {};
  voxels.dims = [rx, ry, rz];
  voxels.step = step;
  voxels.min = min;
  voxels.max = max;
  voxels.crossedEdges = crossedEdges;
  voxels.distanceField = distField;
  voxels.colorField = colors;
  voxels.materialField = materials;
  return voxels;
}

function voxelize (mesh, voxels) {
  var min = voxels.min;
  var step = voxels.step;
  var dims = voxels.dims;
  var invStep = 1.0 / step;

  var vminx = min[0];
  var vminy = min[1];
  var vminz = min[2];

  var rx = dims[0];
  var ry = dims[1];
  var rxy = rx * ry;
  var distField = voxels.distanceField;
  var crossedEdges = voxels.crossedEdges;
  var colors = voxels.colorField;
  var materials = voxels.materialField;

  var iAr = mesh.getTriangles();
  var vAr = mesh.getVertices();
  var cAr = mesh.getColors();
  var mAr = mesh.getMaterials();
  var nbTriangles = mesh.getNbTriangles();

  var v1 = [0.0, 0.0, 0.0];
  var v2 = [0.0, 0.0, 0.0];
  var v3 = [0.0, 0.0, 0.0];
  var triEdge1 = [0.0, 0.0, 0.0];
  var triEdge2 = [0.0, 0.0, 0.0];
  var point = [0.0, 0.0, 0.0];
  var closest = [0.0, 0.0, 0.0, 0];
  var dirUnit = [
    [1.0, 0.0, 0.0],
    [0.0, 1.0, 0.0],
    [0.0, 0.0, 1.0]
  ];

  var inv3 = 1 / 3;
  for (var iTri = 0; iTri < nbTriangles; ++iTri) {
    var idTri = iTri * 3;

    var iv1 = iAr[idTri] * 3;
    var iv2 = iAr[idTri + 1] * 3;
    var iv3 = iAr[idTri + 2] * 3;

    var v1x = v1[0] = vAr[iv1];
    var v1y = v1[1] = vAr[iv1 + 1];
    var v1z = v1[2] = vAr[iv1 + 2];
    var v2x = v2[0] = vAr[iv2];
    var v2y = v2[1] = vAr[iv2 + 1];
    var v2z = v2[2] = vAr[iv2 + 2];
    var v3x = v3[0] = vAr[iv3];
    var v3y = v3[1] = vAr[iv3 + 1];
    var v3z = v3[2] = vAr[iv3 + 2];

    var c1x = (cAr[iv1] + cAr[iv2] + cAr[iv3]) * inv3;
    var c1y = (cAr[iv1 + 1] + cAr[iv2 + 1] + cAr[iv3 + 1]) * inv3;
    var c1z = (cAr[iv1 + 2] + cAr[iv2 + 2] + cAr[iv3 + 2]) * inv3;
    var m1x = (mAr[iv1] + mAr[iv2] + mAr[iv3]) * inv3;
    var m1y = (mAr[iv1 + 1] + mAr[iv2 + 1] + mAr[iv3 + 1]) * inv3;
    var m1z = (mAr[iv1 + 2] + mAr[iv2 + 2] + mAr[iv3 + 2]) * inv3;

    // bounding box recomputation (we already have the bbox of the quad but
    // not of the triangles...)
    var xmin = v1x < v2x ? v1x < v3x ? v1x : v3x : v2x < v3x ? v2x : v3x;
    var xmax = v1x > v2x ? v1x > v3x ? v1x : v3x : v2x > v3x ? v2x : v3x;
    var ymin = v1y < v2y ? v1y < v3y ? v1y : v3y : v2y < v3y ? v2y : v3y;
    var ymax = v1y > v2y ? v1y > v3y ? v1y : v3y : v2y > v3y ? v2y : v3y;
    var zmin = v1z < v2z ? v1z < v3z ? v1z : v3z : v2z < v3z ? v2z : v3z;
    var zmax = v1z > v2z ? v1z > v3z ? v1z : v3z : v2z > v3z ? v2z : v3z;

    // cache what can be cached for faster ray-tri and point-tri tests
    // basically edge stuffs
    var e1x = triEdge1[0] = v2x - v1x;
    var e1y = triEdge1[1] = v2y - v1y;
    var e1z = triEdge1[2] = v2z - v1z;
    var e2x = triEdge2[0] = v3x - v1x;
    var e2y = triEdge2[1] = v3y - v1y;
    var e2z = triEdge2[2] = v3z - v1z;
    var a00 = e1x * e1x + e1y * e1y + e1z * e1z;
    var a01 = e1x * e2x + e1y * e2y + e1z * e2z;
    var a11 = e2x * e2x + e2y * e2y + e2z * e2z;

    var snapMinx = Math.floor((xmin - vminx) * invStep);
    var snapMiny = Math.floor((ymin - vminy) * invStep);
    var snapMinz = Math.floor((zmin - vminz) * invStep);

    var snapMaxx = Math.ceil((xmax - vminx) * invStep);
    var snapMaxy = Math.ceil((ymax - vminy) * invStep);
    var snapMaxz = Math.ceil((zmax - vminz) * invStep);

    for (var k = snapMinz; k <= snapMaxz; ++k) {
      for (var j = snapMiny; j <= snapMaxy; ++j) {
        for (var i = snapMinx; i <= snapMaxx; ++i) {
          var x = vminx + i * step;
          var y = vminy + j * step;
          var z = vminz + k * step;
          var n = i + j * rx + k * rxy;

          point[0] = x;
          point[1] = y;
          point[2] = z;
          var newDist = Geometry.distance2PointTriangleEdges(point, triEdge1, triEdge2, v1, a00, a01, a11, closest);
          newDist = Math.sqrt(newDist);
          if (newDist < distField[n]) {
            distField[n] = newDist;
            var n3 = n * 3;
            colors[n3] = c1x;
            colors[n3 + 1] = c1y;
            colors[n3 + 2] = c1z;
            materials[n3] = m1x;
            materials[n3 + 1] = m1y;
            materials[n3 + 2] = m1z;
          }

          if (newDist > step)
            continue;

          for (var it = 0; it < 3; ++it) {
            var val = closest[it] - point[it];
            if (val < 0.0 || val > step)
              continue;

            var idEdge = n * 3 + it;
            if (crossedEdges[idEdge] === 1)
              continue;

            var dist = Geometry.intersectionRayTriangleEdges(point, dirUnit[it], triEdge1, triEdge2, v1);
            if (dist < 0.0 || dist > step)
              continue;

            crossedEdges[idEdge] = 1;
          }

        }
      }
    }
  }
}

function floodFill (voxels) {
  var step = voxels.step;
  var res = voxels.dims;
  var rx = res[0];
  var ry = res[1];
  var rxy = rx * ry;

  var crossedEdges = voxels.crossedEdges;
  var distField = voxels.distanceField;
  var datalen = distField.length;
  var tagCell = new Uint8Array(datalen); // 0 interior, 1 exterior
  var stack = new Int32Array(datalen);

  stack[0] = 0;
  var curStack = 1;

  var dirs = [-1, 1, -rx, rx, -rxy, rxy];
  var dirsEdge = [0, 0, 1, 1, 2, 2];
  var nbDir = dirs.length;
  var i = 0;
  var idNext = 0;

  while (curStack > 0) {
    var cell = stack[--curStack];
    var cellDist = distField[cell];
    if (cellDist < step) {
      // border hit
      for (i = 0; i < nbDir; ++i) {
        var off = dirs[i];
        idNext = cell + off;
        if (idNext >= datalen || idNext < 0) continue; // range check
        if (tagCell[idNext] === 1) continue; // check if already tagged as exterior
        if (distField[idNext] === Infinity) continue; // check if we are in the far exterior zone
        if (crossedEdges[(off >= 0 ? cell : idNext) * 3 + dirsEdge[i]] === 0) {
          tagCell[idNext] = 1;
          stack[curStack++] = idNext;
        }
      }
    } else {
      // exterior
      for (i = 0; i < nbDir; ++i) {
        idNext = cell + dirs[i];
        if (idNext >= datalen || idNext < 0) continue; // range check
        if (tagCell[idNext] === 1) continue; // check if already tagged as exterior
        tagCell[idNext] = 1;
        stack[curStack++] = idNext;
      }
    }
  }

  for (var id = 0; id < datalen; ++id) {
    if (tagCell[id] === 0)
      distField[id] = -distField[id];
  }
}


export default { createVoxelData, voxelize, floodFill };
