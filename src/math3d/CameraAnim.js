// Animated camera moves: the timer/delay machinery (easeOutQuart
// over 16.6ms ticks, one named timer per channel) and the delta
// appliers that interpolate translation, rotation, quaternion,
// center and offset toward their targets. Functions take the
// Camera instance explicitly and dispatch through the facade
// (delay/timers/view updates), so instance-level overrides keep
// working as before extraction. Extracted from the Camera module.

import { vec3, quat } from 'gl-matrix';
import Enums from 'misc/Enums';
import CameraData from 'math3d/CameraData';

var _TMP_QUAT = [0.0, 0.0, 0.0, 1.0];

function clearTimerN(camera, n) {
  window.clearInterval(camera._timers[n]);
  camera._timers[n] = 0;
}

function delay(camera, cb, duration, name) {
  var nTimer = name || 'default';
  if (camera._timers[nTimer])
    camera.clearTimerN(nTimer);

  // Respect prefers-reduced-motion: animated camera moves jump
  // straight to their end state instead of interpolating.
  if (duration > 0.0 && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    duration = 0.0;

  if (duration === 0.0)
    return cb(1.0);
  else if (duration < 0.0)
    return;

  var lastR = 0;
  var tStart = (new Date()).getTime();
  camera._timers[nTimer] = window.setInterval(function () {
    var r = ((new Date()).getTime() - tStart) / duration;
    r = CameraData.easeOutQuart(r);
    cb(r - lastR, r);
    lastR = r;
    if (r >= 1.0)
      camera.clearTimerN(nTimer);
  }.bind(camera), 16.6);
}

function _translateDelta(camera, delta, dr) {
  var trans = camera._trans;
  vec3.scaleAndAdd(trans, trans, delta, dr);
  camera.setTrans(trans);
  camera._main.render();
}

function translateDelay(camera, delta, duration) {
  var cb = camera._translateDelta.bind(camera, delta);
  camera.delay(cb, duration, 'translate');
}

function _rotDelta(camera, delta, dr) {
  if (camera._mode === Enums.CameraMode.ORBIT) {
    var rx = camera._rotX + delta[0] * dr;
    var ry = camera._rotY + delta[1] * dr;
    camera.setOrbit(rx, ry);
  } else {
    quat.mul(camera._quatRot, quat.setAxisAngle(_TMP_QUAT, delta, delta[3] * dr), camera._quatRot);
  }
  camera.updateView();
  camera._main.render();
}

function rotateDelay(camera, delta, duration) {
  var cb = camera._rotDelta.bind(camera, delta);
  camera.delay(cb, duration, 'rotate');
}

function _quatDelta(camera, qDelta, dr) {
  quat.identity(_TMP_QUAT);
  quat.slerp(_TMP_QUAT, _TMP_QUAT, qDelta, dr);
  var qrt = camera._quatRot;
  quat.mul(camera._quatRot, camera._quatRot, _TMP_QUAT);

  if (camera._mode === Enums.CameraMode.ORBIT) {
    var qx = qrt[0];
    var qy = qrt[1];
    var qz = qrt[2];
    var qw = qrt[3];
    // find back euler values
    camera._rotY = Math.atan2(2 * (qw * qy + qz * qx), 1 - 2 * (qy * qy + qz * qz));
    camera._rotX = Math.atan2(2 * (qw * qx + qy * qz), 1 - 2 * (qz * qz + qx * qx));
  }

  camera.updateView();
  camera._main.render();
}

function quatDelay(camera, target, duration) {
  var qDelta = [0.0, 0.0, 0.0, 0.0];
  quat.conjugate(qDelta, camera._quatRot);
  quat.mul(qDelta, qDelta, target);
  quat.normalize(qDelta, qDelta);

  var cb = camera._quatDelta.bind(camera, qDelta);
  camera.delay(cb, duration, 'quat');
}

function _centerDelta(camera, delta, dr) {
  vec3.scaleAndAdd(camera._center, camera._center, delta, dr);
  camera.updateView();
  camera._main.render();
}

function centerDelay(camera, target, duration) {
  var delta = [0.0, 0.0, 0.0];
  vec3.sub(delta, target, camera._center);
  var cb = camera._centerDelta.bind(camera, delta);
  camera.delay(cb, duration, 'center');
}

function _offsetDelta(camera, delta, dr) {
  vec3.scaleAndAdd(camera._offset, camera._offset, delta, dr);
  camera.updateView();
  camera._main.render();
}

function offsetDelay(camera, target, duration) {
  var delta = [0.0, 0.0, 0.0];
  vec3.sub(delta, target, camera._offset);
  var cb = camera._offsetDelta.bind(camera, delta);
  camera.delay(cb, duration, 'offset');
}

export default { clearTimerN, delay, _translateDelta, translateDelay, _rotDelta, rotateDelay, _quatDelta, quatDelay, _centerDelta, centerDelay, _offsetDelta, offsetDelay };
