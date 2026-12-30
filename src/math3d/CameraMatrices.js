// Camera matrices: view/projection construction, near/far
// optimisation, screen projection (project/unproject), resize
// handling and frustum fit. Functions take the Camera instance
// explicitly and call back into its facade for sibling operations
// (instance-level overrides keep working, as before extraction);
// the _TMP scratch vectors of the matrix loops live here
// (single-threaded, non-reentrant use). Extracted from the
// Camera module.

import { vec3, mat3, mat4 } from 'gl-matrix';
import Enums from 'misc/Enums';

var _TMP_VEC3 = [0.0, 0.0, 0.0];
var _TMP_VEC3_2 = [0.0, 0.0, 0.0];
var _UP = [0.0, 1.0, 0.0];
var _TMP_MAT = mat4.create();

function getConstantScreen(camera) {
  var cwidth = camera._main.getCanvas().clientWidth;
  if (camera._projectionType === Enums.Projection.ORTHOGRAPHIC)
    return cwidth / camera.getOrthoZoom();
  return cwidth * camera._proj[0];
}

function getTransZ(camera) {
  return camera._projectionType === Enums.Projection.PERSPECTIVE ? camera._trans[2] * 45 / camera._fov : 1000.0;
}

function updateView(camera) {
  var center = _TMP_VEC3;

  var view = camera._view;
  var tx = camera._trans[0];
  var ty = camera._trans[1];

  var off = camera._offset;
  vec3.set(_TMP_VEC3_2, tx - off[0], ty - off[1], camera.getTransZ() - off[2]);
  vec3.set(center, tx - off[0], ty - off[1], -off[2]);
  mat4.lookAt(view, _TMP_VEC3_2, center, _UP);

  mat4.mul(view, view, mat4.fromQuat(_TMP_MAT, camera._quatRot));
  mat4.translate(view, view, vec3.negate(_TMP_VEC3, camera._center));
}

function optimizeNearFar(camera, bb) {
  if (!bb) bb = camera._lastBBox;
  if (!bb) return;
  camera._lastBBox = bb;

  var eye = camera.computePosition(_TMP_VEC3_2);
  var boxCenter = vec3.set(_TMP_VEC3, (bb[0] + bb[3]) * 0.5, (bb[1] + bb[4]) * 0.5, (bb[2] + bb[5]) * 0.5);
  var distToBoxCenter = vec3.dist(eye, boxCenter);

  var boxRadius = 0.5 * vec3.dist(bb, vec3.set(_TMP_VEC3, bb[3], bb[4], bb[5]));
  camera._near = Math.max(0.01, distToBoxCenter - boxRadius);
  camera._far = boxRadius + distToBoxCenter;
  camera.updateProjection();
}

function updateProjection(camera) {
  if (camera._projectionType === Enums.Projection.PERSPECTIVE) {
    mat4.perspective(camera._proj, camera._fov * Math.PI / 180.0, camera._width / camera._height, camera._near, camera._far);
    camera._proj[10] = -1.0;
    camera._proj[14] = -2 * camera._near;
  } else {
    camera.updateOrtho();
  }
}

function getOrthoZoom(camera) {
  return Math.abs(camera._trans[2]) * 0.00055;
}

function updateOrtho(camera) {
  var delta = camera.getOrthoZoom();
  var w = camera._width * delta;
  var h = camera._height * delta;
  mat4.ortho(camera._proj, -w, w, -h, h, -camera._near, camera._far);
}

function computePosition(camera, out) {
  out = out || [0, 0, 0];

  var view = camera._view;
  vec3.set(out, -view[12], -view[13], -view[14]);

  mat3.fromMat4(_TMP_MAT, view);
  mat3.transpose(_TMP_MAT, _TMP_MAT);
  return vec3.transformMat3(out, out, _TMP_MAT);
}

function computeWorldToScreenMatrix(camera, mat) {
  mat = mat || mat4.create();
  return mat4.mul(mat, mat4.mul(mat, camera._viewport, camera._proj), camera._view);
}

/** Project the mouse coordinate into the world coordinate at a given z */
function unproject(camera, mouseX, mouseY, z) {
  var out = [0.0, 0.0, 0.0];
  mat4.invert(_TMP_MAT, camera.computeWorldToScreenMatrix(_TMP_MAT));
  return vec3.transformMat4(out, vec3.set(out, mouseX, camera._height - mouseY, z), _TMP_MAT);
}

/** Project a vertex onto the screen */
function project(camera, vector) {
  var out = [0.0, 0.0, 0.0];
  vec3.transformMat4(out, vector, camera.computeWorldToScreenMatrix(_TMP_MAT));
  out[1] = camera._height - out[1];
  return out;
}

function onResize(camera, width, height) {
  camera._width = width;
  camera._height = height;

  var vp = camera._viewport;
  mat4.identity(vp);
  mat4.scale(vp, vp, vec3.set(_TMP_VEC3, 0.5 * width, 0.5 * height, 0.5));
  mat4.translate(vp, vp, vec3.set(_TMP_VEC3, 1.0, 1.0, 1.0));

  camera.updateProjection();
}

function computeFrustumFit(camera) {
  var near = camera._near;
  var x;

  if (camera._projectionType === Enums.Projection.ORTHOGRAPHIC) {
    x = Math.min(camera._width, camera._height) / near * 0.5;
    return Math.sqrt(1.0 + x * x) / x;
  }

  var proj = camera._proj;
  var left = near * (proj[8] - 1.0) / proj[0];
  var right = near * (1.0 + proj[8]) / proj[0];
  var top = near * (1.0 + proj[9]) / proj[5];
  var bottom = near * (proj[9] - 1.0) / proj[5];
  var vertical2 = Math.abs(right - left);
  var horizontal2 = Math.abs(top - bottom);

  x = Math.min(horizontal2, vertical2) / near * 0.5;
  return (camera._fov / 45.0) * Math.sqrt(1.0 + x * x) / x;
}

export default { getConstantScreen, getTransZ, updateView, optimizeNearFar, updateProjection, getOrthoZoom, updateOrtho, computePosition, computeWorldToScreenMatrix, unproject, project, onResize, computeFrustumFit };
