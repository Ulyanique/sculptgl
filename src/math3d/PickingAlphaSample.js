// Brush alpha sampling: selects the active alpha texture
// (kicking off lazy loads), builds the tangent-space look-at
// frame at the picked point (updateAlpha), and evaluates the
// alpha value at a mesh-local point (getAlpha, 1.0 = no alpha
// effect). Extracted from the Picking module; the registry lives
// in PickingAlphas. Scratch vectors are local to this module (the
// ray loops keep their own in PickingRay; the two never nest).

import { vec3, mat4 } from 'gl-matrix';
import PickingAlphas from 'math3d/PickingAlphas';

var _TMP_V1 = [0.0, 0.0, 0.0];
var _TMP_V2 = [0.0, 0.0, 0.0];

function setIdAlpha(picking, id) {
  picking._alpha = PickingAlphas.ALPHAS[id];
  var alpha = picking._alpha;
  if (alpha && alpha._path && !alpha._texture && !alpha._loading
      && typeof Image !== 'undefined') {
    alpha._loading = true;
    var img = new Image();
    img.src = alpha._path;
    img.onload = function () { PickingAlphas.decodeAlphaImage(alpha, img); };
    img.onerror = function () { alpha._loading = false; };
  }
}

function getAlpha(picking, x, y, z) {
  var alpha = picking._alpha;
  if (!alpha || !alpha._texture) return 1.0;

  var m = picking._alphaLookAt;
  var rs = picking._alphaSide;

  var xn = alpha._ratioY * (m[0] * x + m[4] * y + m[8] * z + m[12]) / (picking._xSym ? -rs : rs);
  if (Math.abs(xn) > 1.0) return 0.0;

  var yn = alpha._ratioX * (m[1] * x + m[5] * y + m[9] * z + m[13]) / rs;
  if (Math.abs(yn) > 1.0) return 0.0;

  var aw = alpha._width;
  xn = (0.5 - xn * 0.5) * aw;
  yn = (0.5 - yn * 0.5) * alpha._height;
  return alpha._texture[(xn | 0) + aw * (yn | 0)] / 255.0;
}

function updateAlpha(picking, keepOrigin) {
  var dir = _TMP_V1;
  var nor = _TMP_V2;

  var radius = Math.sqrt(picking._rLocal2);
  picking._alphaSide = radius * Math.SQRT1_2;

  vec3.sub(dir, picking._interPoint, picking._alphaOrigin);
  if (vec3.len(dir) === 0) return;
  vec3.normalize(dir, dir);

  var normal = picking._pickedNormal;
  vec3.scaleAndAdd(dir, dir, normal, -vec3.dot(dir, normal));
  vec3.normalize(dir, dir);

  if (!keepOrigin)
    vec3.copy(picking._alphaOrigin, picking._interPoint);

  vec3.scaleAndAdd(nor, picking._alphaOrigin, normal, radius);
  mat4.lookAt(picking._alphaLookAt, picking._alphaOrigin, nor, dir);
}

function initAlpha(picking) {
  picking.computePickedNormal();
  picking.updateAlpha();
}

export default { setIdAlpha, getAlpha, updateAlpha, initAlpha };
