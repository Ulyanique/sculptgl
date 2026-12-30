// Per-frame gizmo placement: arc orientation toward the eye,
// gizmo center over the selected meshes, final matrices
// (screen-constant size) and per-editor drawing. Functions take
// the Gizmo instance explicitly. Extracted from the Gizmo module.

import { vec3, mat4, quat } from 'gl-matrix';
import GizmoData from 'editing/GizmoData';

var _TMP_QUAT = quat.create();

function updateArcRotation(gizmo, eye) {
  // xyz arc
  _TMP_QUAT[0] = eye[2];
  _TMP_QUAT[1] = 0.0;
  _TMP_QUAT[2] = -eye[0];
  _TMP_QUAT[3] = 1.0 + eye[1];
  quat.normalize(_TMP_QUAT, _TMP_QUAT);
  mat4.fromQuat(gizmo._rotW._baseMatrix, _TMP_QUAT);
  mat4.fromQuat(gizmo._scaleW._baseMatrix, _TMP_QUAT);

  // x arc
  quat.rotateZ(_TMP_QUAT, quat.identity(_TMP_QUAT), Math.PI * 0.5);
  quat.rotateY(_TMP_QUAT, _TMP_QUAT, Math.atan2(-eye[1], -eye[2]));
  mat4.fromQuat(gizmo._rotX._baseMatrix, _TMP_QUAT);

  // y arc
  quat.rotateY(_TMP_QUAT, quat.identity(_TMP_QUAT), Math.atan2(-eye[0], -eye[2]));
  mat4.fromQuat(gizmo._rotY._baseMatrix, _TMP_QUAT);

  // z arc
  quat.rotateX(_TMP_QUAT, quat.identity(_TMP_QUAT), Math.PI * 0.5);
  quat.rotateY(_TMP_QUAT, _TMP_QUAT, Math.atan2(-eye[0], eye[1]));
  mat4.fromQuat(gizmo._rotZ._baseMatrix, _TMP_QUAT);
}

function computeCenterGizmo(gizmo, center = [0.0, 0.0, 0.0]) {
  var meshes = gizmo._main.getSelectedMeshes();

  var acc = [0.0, 0.0, 0.0];
  var icenter = [0.0, 0.0, 0.0];
  for (var i = 0; i < meshes.length; ++i) {
    var mesh = meshes[i];
    vec3.transformMat4(icenter, mesh.getCenter(), mesh.getEditMatrix());
    vec3.transformMat4(icenter, icenter, mesh.getMatrix());
    vec3.add(acc, acc, icenter);
  }
  vec3.scale(center, acc, 1.0 / meshes.length);
  return center;
}

function updateMatrices(gizmo) {
  var camera = gizmo._main.getCamera();
  var trMesh = gizmo._computeCenterGizmo();
  var eye = camera.computePosition();

  gizmo._lastDistToEye = gizmo._isEditing ? gizmo._lastDistToEye : vec3.dist(eye, trMesh);
  var scaleFactor = (gizmo._lastDistToEye * GizmoData.GIZMO_SIZE) / camera.getConstantScreen();

  var traScale = mat4.create();
  mat4.translate(traScale, traScale, trMesh);
  mat4.scale(traScale, traScale, [scaleFactor, scaleFactor, scaleFactor]);

  // manage arc stuffs
  updateArcRotation(gizmo, vec3.normalize(eye, vec3.sub(eye, trMesh, eye)));

  gizmo._transX.updateFinalMatrix(traScale);
  gizmo._transY.updateFinalMatrix(traScale);
  gizmo._transZ.updateFinalMatrix(traScale);

  gizmo._planeX.updateFinalMatrix(traScale);
  gizmo._planeY.updateFinalMatrix(traScale);
  gizmo._planeZ.updateFinalMatrix(traScale);

  gizmo._rotX.updateFinalMatrix(traScale);
  gizmo._rotY.updateFinalMatrix(traScale);
  gizmo._rotZ.updateFinalMatrix(traScale);
  gizmo._rotW.updateFinalMatrix(traScale);

  gizmo._scaleX.updateFinalMatrix(traScale);
  gizmo._scaleY.updateFinalMatrix(traScale);
  gizmo._scaleZ.updateFinalMatrix(traScale);
  gizmo._scaleW.updateFinalMatrix(traScale);
}

function drawGizmo(gizmo, elt) {
  elt.updateMatrix();
  var drawGeo = elt._drawGeo;
  drawGeo.setFlatColor(elt._isSelected ? elt._colorSelect : elt._color);
  drawGeo.updateMatrices(gizmo._main.getCamera());
  drawGeo.render(gizmo._main);
}

export default { updateArcRotation, computeCenterGizmo, updateMatrices, drawGizmo };
