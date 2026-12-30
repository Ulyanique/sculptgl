// Geometry facade: small computational-geometry helpers under a
// namespace object (callers use Geometry.x(...) everywhere).
// Implementations delegate to three clusters:
//
//   GeometryScreen   mouse normalization, trackball, 2d angles
//   GeometryRayTri   ray casting, point-triangle distance/zones
//   GeometryPlane    plane distance/mirror, line projection
//
// Public API unchanged (Picking, Remesh voxelizer, tools, camera).

import GeometryPlane from 'math3d/GeometryPlane';
import GeometryRayTri from 'math3d/GeometryRayTri';
import GeometryScreen from 'math3d/GeometryScreen';

var Geometry = {};

Geometry.normalizedMouse = function (mouseX, mouseY, width, height) {
  return GeometryScreen.normalizedMouse(mouseX, mouseY, width, height);
};

Geometry.mouseOnUnitSphere = function (mouseXY) {
  return GeometryScreen.mouseOnUnitSphere(mouseXY);
};

Geometry.signedAngle2d = function (v1, v2) {
  return GeometryScreen.signedAngle2d(v1, v2);
};

Geometry.intersectionRayTriangleEdges = function (orig, dir, edge1, edge2, v1, vertInter) {
  return GeometryRayTri.intersectionRayTriangleEdges(orig, dir, edge1, edge2, v1, vertInter);
};

Geometry.intersectionRayTriangle = function (orig, dir, v1, v2, v3, vertInter) {
  return GeometryRayTri.intersectionRayTriangle(orig, dir, v1, v2, v3, vertInter);
};

Geometry.distance2PointTriangleEdges = function (point, edge1, edge2, v1, a00, a01, a11, closest) {
  return GeometryRayTri.distance2PointTriangleEdges(point, edge1, edge2, v1, a00, a01, a11, closest);
};

Geometry.distance2PointTriangle = function (point, v1, v2, v3, closest) {
  return GeometryRayTri.distance2PointTriangle(point, v1, v2, v3, closest);
};

Geometry.pointInsideTriangle = function (point, v1, v2, v3) {
  return GeometryRayTri.pointInsideTriangle(point, v1, v2, v3);
};

Geometry.triangleInsideSphere = function (point, radiusSq, v1, v2, v3) {
  return GeometryRayTri.triangleInsideSphere(point, radiusSq, v1, v2, v3);
};

Geometry.distanceSqToSegment = function (point, v1, v2) {
  return GeometryRayTri.distanceSqToSegment(point, v1, v2);
};

Geometry.pointPlaneDistance = function (v, ptPlane, nPlane) {
  return GeometryPlane.pointPlaneDistance(v, ptPlane, nPlane);
};

Geometry.mirrorPoint = function (v, ptPlane, nPlane) {
  return GeometryPlane.mirrorPoint(v, ptPlane, nPlane);
};

Geometry.vertexOnLine = function (vertex, vNear, vFar) {
  return GeometryPlane.vertexOnLine(vertex, vNear, vFar);
};

Geometry.intersectLinePlane = function (s1, s2, origin, normal, out) {
  return GeometryPlane.intersectLinePlane(s1, s2, origin, normal, out);
};

Geometry.getPerpendicularVector = function (vec) {
  return GeometryPlane.getPerpendicularVector(vec);
};

export default Geometry;
