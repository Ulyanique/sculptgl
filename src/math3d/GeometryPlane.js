// Plane/line helpers of Geometry: signed plane distance,
// mirroring (in place, unit-normal assumed), projection onto a
// line, line-plane intersection, and perpendicular vectors.
// Extracted from Geometry.js.

import { vec3 } from 'gl-matrix';

var temp = [0.0, 0.0, 0.0];

/** Distance from a vertex and a plane */
function pointPlaneDistance(v, ptPlane, nPlane) {
  return vec3.dot(vec3.sub(temp, v, ptPlane), nPlane);
}

var tempMirror = [0.0, 0.0, 0.0];

/** Mirror a vertex according to a plane */
function mirrorPoint(v, ptPlane, nPlane) {
  return vec3.sub(v, v, vec3.scale(tempMirror, nPlane, pointPlaneDistance(v, ptPlane, nPlane) * 2.0));
}

var ab = [0.0, 0.0, 0.0];

/** Compute the projection of a vertex on a line */
function vertexOnLine(vertex, vNear, vFar) {
  vec3.sub(ab, vFar, vNear);
  var proj = [0.0, 0.0, 0.0];
  var dot = vec3.dot(ab, vec3.sub(proj, vertex, vNear));
  return vec3.scaleAndAdd(proj, vNear, ab, dot / vec3.sqrLen(ab));
}

/** Return the intersection between a ray and a plane */
function intersectLinePlane(s1, s2, origin, normal, out) {
  var dist1 = vec3.dot(vec3.sub(out, s1, origin), normal);
  var dist2 = vec3.dot(vec3.sub(out, s2, origin), normal);
  // ray copplanar to triangle
  if (dist1 === dist2)
    return s2;
  // intersection between ray and triangle
  var val = -dist1 / (dist2 - dist1);
  return vec3.scaleAndAdd(out, s1, vec3.sub(out, s2, s1), val);
}

/** Return any perpendicular vector to another (normalized) vector */
function getPerpendicularVector(vec) {
  var perp = [0.0, 0.0, 0.0];
  if (vec[0] === 0.0)
    perp[0] = 1.0;
  else if (vec[1] === 0.0)
    perp[1] = 1.0;
  else if (vec[2] === 0.0)
    perp[2] = 1.0;
  else {
    perp[0] = vec[2];
    perp[1] = vec[2];
    perp[2] = -vec[0] - vec[1];
    vec3.normalize(perp, perp);
  }
  return perp;
}

export default { pointPlaneDistance, mirrorPoint, vertexOnLine, intersectLinePlane, getPerpendicularVector };
