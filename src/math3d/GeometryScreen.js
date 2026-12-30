// Screen-space helpers of Geometry: mouse normalization to
// [-1, 1], trackball projection onto the unit sphere, and signed
// 2d angles. Extracted from Geometry.js.

import { vec3 } from 'gl-matrix';

/** Normalize coordinate mouse between -1 and 1 */
function normalizedMouse(mouseX, mouseY, width, height) {
  return [(2.0 * mouseX / width) - 1.0, 1.0 - (2.0 * mouseY / height)];
}

/** Projection of mouse coordinate on sphere unit */
function mouseOnUnitSphere(mouseXY) {
  var mouseX = mouseXY[0];
  var mouseY = mouseXY[1];
  var tempZ = 1.0 - mouseX * mouseX - mouseY * mouseY;
  var mouseZ = tempZ > 0.0 ? Math.sqrt(tempZ) : 0.0;
  var sourisSphere = [mouseX, mouseY, mouseZ];
  return vec3.normalize(sourisSphere, sourisSphere);
}

/** Sign angle between two 2d vectors in radians */
function signedAngle2d(v1, v2) {
  var v1x = v1[0],
    v1y = v1[1],
    v2x = v2[0],
    v2y = v2[1];
  return Math.atan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y);
}

export default { normalizedMouse, mouseOnUnitSphere, signedAngle2d };
