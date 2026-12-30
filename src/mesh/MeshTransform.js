// Mesh transform and bounds: center/radius from the octree
// loose AABB, world-bound rotation, MV/MVP/normal matrix
// precomputation per frame, size normalization, symmetry origin.

import { vec3, mat3, mat4 } from 'gl-matrix';
import Utils from 'misc/Utils';

/////////////////
// TRANSFORM DATA
/////////////////
function updateCenter(mesh) {
  var box = mesh.getLocalBound();
  vec3.set(mesh._transformData._center, (box[0] + box[3]) * 0.5, (box[1] + box[4]) * 0.5, (box[2] + box[5]) * 0.5);
}

function updateMatrices(mesh, camera) {
  mat3.normalFromMat4(mesh._transformData._lastComputedEN, mesh._transformData._editMatrix);
  mat4.mul(mesh._transformData._lastComputedMV, camera.getView(), mesh._transformData._matrix);
  mat3.normalFromMat4(mesh._transformData._lastComputedN, mesh._transformData._lastComputedMV);
  mat4.mul(mesh._transformData._lastComputedMVP, camera.getProjection(), mesh._transformData._lastComputedMV);
  var cen = mesh._transformData._center;
  var m = mesh._transformData._lastComputedMVP;
  mesh._transformData._lastComputedDepth = m[2] * cen[0] + m[6] * cen[1] + m[10] * cen[2] + m[14];
}

function computeLocalRadius(mesh) {
  var box = mesh.getLocalBound();
  return 0.5 * vec3.dist([box[0], box[1], box[2]], [box[3], box[4], box[5]]);
}

function normalizeSize(mesh) {
  var scale = Utils.SCALE / (2.0 * mesh.computeLocalRadius());
  mat4.scale(mesh._transformData._matrix, mesh._transformData._matrix, [scale, scale, scale]);
}

function computeWorldBound(mesh) {
  var worldb = mesh._meshData._worldBound;
  var localb = mesh.getLocalBound();
  var mat = mesh.getMatrix();

  // trans
  worldb[0] = worldb[3] = mat[12];
  worldb[1] = worldb[4] = mat[13];
  worldb[2] = worldb[5] = mat[14];

  // rotate per component
  for (var i = 0; i < 3; ++i) {
    var i4 = i * 4;
    var mini = localb[i];
    var maxi = localb[i + 3];
    for (var j = 0; j < 3; ++j) {
      var cm = mat[i4 + j];
      var a = cm * maxi;
      var b = cm * mini;
      if (a < b) {
        worldb[j] += a;
        worldb[j + 3] += b;
      } else {
        worldb[j] += b;
        worldb[j + 3] += a;
      }
    }
  }

  return worldb;
}

function getScale2(mesh) {
  var m = mesh._transformData._matrix;
  return m[0] * m[0] + m[4] * m[4] + m[8] * m[8];
}

function getScale(mesh) {
  return Math.sqrt(mesh.getScale2());
}

function getSymmetryOrigin(mesh) {
  var orig = vec3.create();
  var tdata = mesh._transformData;
  var offset = tdata._symmetryOffset * mesh.computeLocalRadius();
  return vec3.scaleAndAdd(orig, tdata._center, tdata._symmetryNormal, offset);
}

export default { updateCenter, updateMatrices, computeLocalRadius, normalizeSize, computeWorldBound, getScale2, getScale, getSymmetryOrigin };
