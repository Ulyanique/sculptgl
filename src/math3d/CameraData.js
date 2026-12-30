// Static camera data: the easing curve of animated camera
// moves, the animation delay constants and the 24 snap-target
// quaternions (cube rotations) used by snapClosestRotation.
// Extracted from the Camera module.

import { quat } from 'gl-matrix';

var easeOutQuart = function (r) {
  r = Math.min(1.0, r) - 1.0;
  return -(r * r * r * r - 1.0);
};

var DELAY_SNAP = 200;
var DELAY_ROTATE = -1;
var DELAY_TRANSLATE = -1;
var DELAY_MOVE_TO = 200;

var _sq = Math.SQRT1_2;
var _d = 0.5;
var _QUAT_COMP = [
  quat.fromValues(1, 0, 0, 0),
  quat.fromValues(0, 1, 0, 0),
  quat.fromValues(0, 0, 1, 0),
  quat.fromValues(0, 0, 0, 1),
  quat.fromValues(_sq, _sq, 0, 0),
  quat.fromValues(_sq, -_sq, 0, 0),
  quat.fromValues(_sq, 0, _sq, 0),
  quat.fromValues(_sq, 0, -_sq, 0),
  quat.fromValues(_sq, 0, 0, _sq),
  quat.fromValues(_sq, 0, 0, -_sq),
  quat.fromValues(0, _sq, _sq, 0),
  quat.fromValues(0, _sq, -_sq, 0),
  quat.fromValues(0, _sq, 0, _sq),
  quat.fromValues(0, _sq, 0, -_sq),
  quat.fromValues(0, 0, _sq, _sq),
  quat.fromValues(0, 0, _sq, -_sq),
  quat.fromValues(_d, _d, _d, _d),
  quat.fromValues(_d, _d, _d, -_d),
  quat.fromValues(_d, _d, -_d, _d),
  quat.fromValues(_d, _d, -_d, -_d),
  quat.fromValues(_d, -_d, _d, _d),
  quat.fromValues(_d, -_d, _d, -_d),
  quat.fromValues(_d, -_d, -_d, _d),
  quat.fromValues(-_d, _d, _d, _d),
];

export default { easeOutQuart, DELAY_SNAP, DELAY_ROTATE, DELAY_TRANSLATE, DELAY_MOVE_TO, _QUAT_COMP };
