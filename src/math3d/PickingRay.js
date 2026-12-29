// Ray-based picking: mouse/world ray vs mesh intersection
// (nearest face + point), world-radius computation via the camera
// project/unproject round-trip, and interpolated face-field lookup
// (polyLerp) used for normals/colors/materials. Functions take the
// Picking instance explicitly (state holder in the facade module)
// and call back into its facade for cross-cluster operations.
// Extracted from the Picking module; all _TMP scratch vectors for
// the ray loops live here (single-threaded use only).

import { vec3, mat4 } from 'gl-matrix';
import Geometry from 'math3d/Geometry';
import Tablet from 'misc/Tablet';
import Utils from 'misc/Utils';

var _TMP_NEAR = [0.0, 0.0, 0.0];
var _TMP_NEAR_1 = [0.0, 0.0, 0.0];
var _TMP_FAR = [0.0, 0.0, 0.0];
var _TMP_INV = mat4.create();
var _TMP_INTER = [0.0, 0.0, 0.0];
var _TMP_INTER_1 = [0.0, 0.0, 0.0];
var _TMP_V1 = [0.0, 0.0, 0.0];
var _TMP_V2 = [0.0, 0.0, 0.0];
var _TMP_V3 = [0.0, 0.0, 0.0];

/** Intersection between a ray the mouse position for every meshes */
function intersectionMouseMeshes(picking, meshes, mouseX, mouseY) {

  var vNear = picking.unproject(mouseX, mouseY, 0.0);
  var vFar = picking.unproject(mouseX, mouseY, 0.1);
  var nearDistance = Infinity;
  var nearMesh = null;
  var nearFace = -1;

  for (var i = 0, nbMeshes = meshes.length; i < nbMeshes; ++i) {
    var mesh = meshes[i];
    if (!mesh.isVisible())
      continue;

    mat4.invert(_TMP_INV, mesh.getMatrix());
    vec3.transformMat4(_TMP_NEAR_1, vNear, _TMP_INV);
    vec3.transformMat4(_TMP_FAR, vFar, _TMP_INV);
    if (!picking.intersectionRayMesh(mesh, _TMP_NEAR_1, _TMP_FAR))
      continue;

    var interTest = picking.getIntersectionPoint();
    var testDistance = vec3.dist(_TMP_NEAR_1, interTest) * mesh.getScale();
    if (testDistance < nearDistance) {
      nearDistance = testDistance;
      nearMesh = mesh;
      vec3.copy(_TMP_INTER_1, interTest);
      nearFace = picking.getPickedFace();
    }
  }

  picking._mesh = nearMesh;
  vec3.copy(picking._interPoint, _TMP_INTER_1);
  picking._pickedFace = nearFace;
  if (nearFace !== -1)
    picking.updateLocalAndWorldRadius2();
  return !!nearMesh;
}

/** Intersection between a ray the mouse position */
function intersectionMouseMesh(picking, mesh, mouseX, mouseY) {
  var vNear = picking.unproject(mouseX, mouseY, 0.0);
  var vFar = picking.unproject(mouseX, mouseY, 0.1);
  var matInverse = mat4.create();
  mat4.invert(matInverse, mesh.getMatrix());
  vec3.transformMat4(vNear, vNear, matInverse);
  vec3.transformMat4(vFar, vFar, matInverse);
  return picking.intersectionRayMesh(mesh, vNear, vFar);
}

/** Intersection between a ray and a mesh */
function intersectionRayMesh(picking, mesh, vNearOrig, vFarOrig) {
  // resest picking
  picking._mesh = null;
  picking._pickedFace = -1;
  // resest picking
  vec3.copy(_TMP_NEAR, vNearOrig);
  vec3.copy(_TMP_FAR, vFarOrig);
  // apply symmetry
  if (picking._xSym) {
    var ptPlane = mesh.getSymmetryOrigin();
    var nPlane = mesh.getSymmetryNormal();
    Geometry.mirrorPoint(_TMP_NEAR, ptPlane, nPlane);
    Geometry.mirrorPoint(_TMP_FAR, ptPlane, nPlane);
  }
  var vAr = mesh.getVertices();
  var fAr = mesh.getFaces();
  // compute eye direction
  var eyeDir = picking.getEyeDirection();
  vec3.sub(eyeDir, _TMP_FAR, _TMP_NEAR);
  vec3.normalize(eyeDir, eyeDir);
  var iFacesCandidates = mesh.intersectRay(_TMP_NEAR, eyeDir);
  var distance = Infinity;
  var nbFacesCandidates = iFacesCandidates.length;
  for (var i = 0; i < nbFacesCandidates; ++i) {
    var indFace = iFacesCandidates[i] * 4;
    var ind1 = fAr[indFace] * 3;
    var ind2 = fAr[indFace + 1] * 3;
    var ind3 = fAr[indFace + 2] * 3;
    _TMP_V1[0] = vAr[ind1];
    _TMP_V1[1] = vAr[ind1 + 1];
    _TMP_V1[2] = vAr[ind1 + 2];
    _TMP_V2[0] = vAr[ind2];
    _TMP_V2[1] = vAr[ind2 + 1];
    _TMP_V2[2] = vAr[ind2 + 2];
    _TMP_V3[0] = vAr[ind3];
    _TMP_V3[1] = vAr[ind3 + 1];
    _TMP_V3[2] = vAr[ind3 + 2];
    var hitDist = Geometry.intersectionRayTriangle(_TMP_NEAR, eyeDir, _TMP_V1, _TMP_V2, _TMP_V3, _TMP_INTER);
    if (hitDist < 0.0) {
      ind2 = fAr[indFace + 3];
      if (ind2 !== Utils.TRI_INDEX) {
        ind2 *= 3;
        _TMP_V2[0] = vAr[ind2];
        _TMP_V2[1] = vAr[ind2 + 1];
        _TMP_V2[2] = vAr[ind2 + 2];
        hitDist = Geometry.intersectionRayTriangle(_TMP_NEAR, eyeDir, _TMP_V1, _TMP_V3, _TMP_V2, _TMP_INTER);
      }
    }
    if (hitDist >= 0.0 && hitDist < distance) {
      distance = hitDist;
      vec3.copy(picking._interPoint, _TMP_INTER);
      picking._pickedFace = iFacesCandidates[i];
    }
  }
  if (picking._pickedFace !== -1) {
    picking._mesh = mesh;
    picking.updateLocalAndWorldRadius2();
    return true;
  }
  picking._rLocal2 = 0.0;
  return false;
}

function computeWorldRadius2(picking, ignorePressure) {

  vec3.transformMat4(_TMP_INTER, picking.getIntersectionPoint(), picking._mesh.getMatrix());

  var offsetX = picking._main.getSculptManager().getCurrentTool().getScreenRadius();
  if (!ignorePressure) offsetX *= Tablet.getPressureRadius();

  var screenInter = picking.project(_TMP_INTER);
  return vec3.sqrDist(_TMP_INTER, picking.unproject(screenInter[0] + offsetX, screenInter[1], screenInter[2]));
}

function updateLocalAndWorldRadius2(picking) {
  if (!picking._mesh) return;
  picking._rWorld2 = picking.computeWorldRadius2();
  picking._rLocal2 = picking._rWorld2 / picking._mesh.getScale2();
}

function unproject(picking, x, y, z) {
  return picking._main.getCamera().unproject(x, y, z);
}

function project(picking, vec) {
  return picking._main.getCamera().project(vec);
}

function computePickedNormal(picking) {
  if (!picking._mesh || picking._pickedFace < 0) return;
  picking.polyLerp(picking._mesh.getNormals(), picking._pickedNormal);
  return vec3.normalize(picking._pickedNormal, picking._pickedNormal);
}

function polyLerp(picking, vField, out) {
  var vAr = picking._mesh.getVertices();
  var fAr = picking._mesh.getFaces();
  var id = picking._pickedFace * 4;
  var iv1 = fAr[id] * 3;
  var iv2 = fAr[id + 1] * 3;
  var iv3 = fAr[id + 2] * 3;

  var iv4 = fAr[id + 3];
  var isQuad = iv4 !== Utils.TRI_INDEX;
  if (isQuad) iv4 *= 3;

  var len1 = 1.0 / vec3.dist(picking._interPoint, vAr.subarray(iv1, iv1 + 3));
  var len2 = 1.0 / vec3.dist(picking._interPoint, vAr.subarray(iv2, iv2 + 3));
  var len3 = 1.0 / vec3.dist(picking._interPoint, vAr.subarray(iv3, iv3 + 3));
  var len4 = isQuad ? 1.0 / vec3.dist(picking._interPoint, vAr.subarray(iv4, iv4 + 3)) : 0.0;

  var invSum = 1.0 / (len1 + len2 + len3 + len4);
  vec3.set(out, 0.0, 0.0, 0.0);
  vec3.scaleAndAdd(out, out, vField.subarray(iv1, iv1 + 3), len1 * invSum);
  vec3.scaleAndAdd(out, out, vField.subarray(iv2, iv2 + 3), len2 * invSum);
  vec3.scaleAndAdd(out, out, vField.subarray(iv3, iv3 + 3), len3 * invSum);
  if (isQuad) vec3.scaleAndAdd(out, out, vField.subarray(iv4, iv4 + 3), len4 * invSum);
  return out;
}

export default { intersectionMouseMeshes, intersectionMouseMesh, intersectionRayMesh, computeWorldRadius2, updateLocalAndWorldRadius2, unproject, project, computePickedNormal, polyLerp };
