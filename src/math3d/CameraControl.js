// Camera control input: drag start/rotate across the three
// camera modes (orbit angles, plane spin, spherical trackball),
// pivot selection, panning, zooming and keyboard translation.
// Functions take the Camera instance explicitly and dispatch
// sibling operations through the facade (CameraAnim for animated
// follow-up moves). Extracted from the Camera module.

import { vec2, vec3, quat } from 'gl-matrix';
import Enums from 'misc/Enums';
import Geometry from 'math3d/Geometry';
import CameraData from 'math3d/CameraData';

var _TMP_VEC2 = [0.0, 0.0];
var _TMP_VEC3 = [0.0, 0.0, 0.0];
var _TMP_QUAT = [0.0, 0.0, 0.0, 1.0];

function start(camera, mouseX, mouseY) {
  camera._lastNormalizedMouseXY = Geometry.normalizedMouse(mouseX, mouseY, camera._width, camera._height);
  if (!camera._usePivot)
    return;
  var main = camera._main;
  var picking = main.getPicking();
  picking.intersectionMouseMeshes(main.getMeshes(), mouseX, mouseY);
  if (picking.getMesh()) {
    vec3.transformMat4(_TMP_VEC3, picking.getIntersectionPoint(), picking.getMesh().getMatrix());
    camera.setPivot(_TMP_VEC3);
  }
}

function setPivot(camera, pivot) {
  vec3.transformQuat(camera._offset, camera._offset, quat.invert(_TMP_QUAT, camera._quatRot));
  vec3.sub(camera._offset, camera._offset, camera._center);

  // set new pivot
  vec3.copy(camera._center, pivot);
  vec3.add(camera._offset, camera._offset, camera._center);
  vec3.transformQuat(camera._offset, camera._offset, camera._quatRot);

  // adjust zoom
  if (camera._projectionType === Enums.Projection.PERSPECTIVE) {
    var oldZoom = camera.getTransZ();
    camera._trans[2] = vec3.dist(camera.computePosition(), camera._center) * camera._fov / 45;
    camera._offset[2] += camera.getTransZ() - oldZoom;
  } else {
    camera._offset[2] = 0.0;
  }
}

/** Compute rotation values (by updating the quaternion) */
function rotate(camera, mouseX, mouseY) {
  var axisRot = _TMP_VEC3;
  var diff = _TMP_VEC2;

  var normalizedMouseXY = Geometry.normalizedMouse(mouseX, mouseY, camera._width, camera._height);
  if (camera._mode === Enums.CameraMode.ORBIT) {
    vec2.sub(diff, normalizedMouseXY, camera._lastNormalizedMouseXY);
    camera.setOrbit(camera._rotX - diff[1] * 2, camera._rotY + diff[0] * 2);

    camera.rotateDelay([-diff[1] * 6, diff[0] * 6], CameraData.DELAY_ROTATE);

  } else if (camera._mode === Enums.CameraMode.PLANE) {
    var length = vec2.dist(camera._lastNormalizedMouseXY, normalizedMouseXY);
    vec2.sub(diff, normalizedMouseXY, camera._lastNormalizedMouseXY);
    vec3.normalize(axisRot, vec3.set(axisRot, -diff[1], diff[0], 0.0));
    quat.mul(camera._quatRot, quat.setAxisAngle(_TMP_QUAT, axisRot, length * 2.0), camera._quatRot);

    camera.rotateDelay([axisRot[0], axisRot[1], axisRot[2], length * 6], CameraData.DELAY_ROTATE);

  } else if (camera._mode === Enums.CameraMode.SPHERICAL) {
    var mouseOnSphereBefore = Geometry.mouseOnUnitSphere(camera._lastNormalizedMouseXY);
    var mouseOnSphereAfter = Geometry.mouseOnUnitSphere(normalizedMouseXY);
    var angle = Math.acos(Math.min(1.0, vec3.dot(mouseOnSphereBefore, mouseOnSphereAfter)));
    vec3.normalize(axisRot, vec3.cross(axisRot, mouseOnSphereBefore, mouseOnSphereAfter));
    quat.mul(camera._quatRot, quat.setAxisAngle(_TMP_QUAT, axisRot, angle * 2.0), camera._quatRot);

    camera.rotateDelay([axisRot[0], axisRot[1], axisRot[2], angle * 6], CameraData.DELAY_ROTATE);
  }

  camera._lastNormalizedMouseXY = normalizedMouseXY;
  camera.updateView();
}

function setOrbit(camera, rx, ry) {
  var radLimit = Math.PI * 0.49;
  camera._rotX = Math.max(Math.min(rx, radLimit), -radLimit);
  camera._rotY = ry;
  var qrt = camera._quatRot;
  quat.identity(qrt);
  quat.rotateX(qrt, qrt, camera._rotX);
  quat.rotateY(qrt, qrt, camera._rotY);
}

function updateTranslation(camera) {
  var trans = camera._trans;
  trans[0] += camera._moveX * camera._speed * trans[2] / 50 / 400.0;
  trans[2] = Math.max(0.00001, trans[2] + camera._moveZ * camera._speed / 400.0);
  if (camera._projectionType === Enums.Projection.ORTHOGRAPHIC)
    camera.updateOrtho();
  camera.updateView();
}

function translate(camera, dx, dy) {
  var factor = camera._speed * camera._trans[2] / 54;
  var delta = [-dx * factor, dy * factor, 0.0];
  camera.setTrans(vec3.add(camera._trans, camera._trans, delta));

  vec3.scale(delta, delta, 5);
  camera.translateDelay(delta, CameraData.DELAY_TRANSLATE);
}

function zoom(camera, df) {
  var delta = [0.0, 0.0, 0.0];
  vec3.sub(delta, camera._offset, camera._trans);
  vec3.scale(delta, delta, df * camera._speed / 54);
  if (df < 0.0)
    delta[0] = delta[1] = 0.0;
  camera.setTrans(vec3.add(camera._trans, camera._trans, delta));

  vec3.scale(delta, delta, 5);
  camera.translateDelay(delta, CameraData.DELAY_TRANSLATE);
}

function setAndFocusOnPivot(camera, pivot, zoom) {
  camera.setPivot(pivot);
  camera.moveToDelay(camera._offset[0], camera._offset[1], camera._offset[2] + zoom);
}

function moveToDelay(camera, x, y, z) {
  var delta = [x, y, z];
  camera.translateDelay(vec3.sub(delta, delta, camera._trans), CameraData.DELAY_MOVE_TO);
}

function setTrans(camera, trans) {
  vec3.copy(camera._trans, trans);
  if (camera._projectionType === Enums.Projection.ORTHOGRAPHIC)
    camera.updateOrtho();
  camera.updateView();
}

export default { start, setPivot, rotate, setOrbit, updateTranslation, translate, zoom, setAndFocusOnPivot, moveToDelay, setTrans };
