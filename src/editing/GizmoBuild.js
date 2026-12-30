// Gizmo geometry construction: creates the draw/pick Primitives
// for every axis editor (arrows, planes, rotation tori, scale
// cubes) with their base matrices and colors, and maintains the
// pickable list for the activated mask. Functions take the Gizmo
// instance explicitly. Extracted from the Gizmo module; sizes and
// masks come from GizmoData.

import { vec3, mat4 } from 'gl-matrix';
import Primitives from 'drawables/Primitives';
import Enums from 'misc/Enums';
import GizmoData from 'editing/GizmoData';

function setActivatedType(gizmo, type) {
  gizmo._activatedType = type;
  initPickables(gizmo, );
}

function initPickables(gizmo) {
  var pickables = gizmo._pickables;
  pickables.length = 0;
  var type = gizmo._activatedType;

  if (type & GizmoData.TRANS_X) pickables.push(gizmo._transX._pickGeo);
  if (type & GizmoData.TRANS_Y) pickables.push(gizmo._transY._pickGeo);
  if (type & GizmoData.TRANS_Z) pickables.push(gizmo._transZ._pickGeo);

  if (type & GizmoData.PLANE_X) pickables.push(gizmo._planeX._pickGeo);
  if (type & GizmoData.PLANE_Y) pickables.push(gizmo._planeY._pickGeo);
  if (type & GizmoData.PLANE_Z) pickables.push(gizmo._planeZ._pickGeo);

  if (type & GizmoData.ROT_X) pickables.push(gizmo._rotX._pickGeo);
  if (type & GizmoData.ROT_Y) pickables.push(gizmo._rotY._pickGeo);
  if (type & GizmoData.ROT_Z) pickables.push(gizmo._rotZ._pickGeo);

  if (type & GizmoData.SCALE_X) pickables.push(gizmo._scaleX._pickGeo);
  if (type & GizmoData.SCALE_Y) pickables.push(gizmo._scaleY._pickGeo);
  if (type & GizmoData.SCALE_Z) pickables.push(gizmo._scaleZ._pickGeo);
  if (type & GizmoData.SCALE_W) pickables.push(gizmo._scaleW._pickGeo);
}

function createArrow(gizmo, tra, axis, color) {
  var mat = tra._baseMatrix;
  mat4.rotate(mat, mat, Math.PI * 0.5, axis);
  mat4.translate(mat, mat, [0.0, GizmoData.ARROW_LENGTH * 0.5, 0.0]);
  vec3.copy(tra._color, color);

  tra._pickGeo = Primitives.createArrow(
    gizmo._gl,
    GizmoData.THICKNESS_PICK,
    GizmoData.ARROW_LENGTH,
    GizmoData.ARROW_CONE_THICK * 0.4
  );
  tra._pickGeo._gizmo = tra;
  tra._drawGeo = Primitives.createArrow(
    gizmo._gl,
    GizmoData.THICKNESS,
    GizmoData.ARROW_LENGTH,
    GizmoData.ARROW_CONE_THICK,
    GizmoData.ARROW_CONE_LENGTH
  );
  tra._drawGeo.setShaderType(Enums.Shader.FLAT);
}

function createPlane(gizmo, pla, color, wx, wy, wz, hx, hy, hz) {
  vec3.copy(pla._color, color);

  pla._pickGeo = Primitives.createPlane(gizmo._gl, 0.0, 0.0, 0.0, wx, wy, wz, hx, hy, hz);
  pla._pickGeo._gizmo = pla;
  pla._drawGeo = Primitives.createPlane(gizmo._gl, 0.0, 0.0, 0.0, wx, wy, wz, hx, hy, hz);
  pla._drawGeo.setShaderType(Enums.Shader.FLAT);
}

function initTranslate(gizmo) {
  var axis = [0.0, 0.0, 0.0];
  createArrow(gizmo, gizmo._transX, vec3.set(axis, 0.0, 0.0, -1.0), GizmoData.COLOR_X);
  createArrow(gizmo, gizmo._transY, vec3.set(axis, 0.0, 1.0, 0.0), GizmoData.COLOR_Y);
  createArrow(gizmo, gizmo._transZ, vec3.set(axis, 1.0, 0.0, 0.0), GizmoData.COLOR_Z);

  var s = GizmoData.ARROW_LENGTH * 0.2;
  createPlane(gizmo, gizmo._planeX, GizmoData.COLOR_X, 0.0, s, 0.0, 0.0, 0.0, s);
  createPlane(gizmo, gizmo._planeY, GizmoData.COLOR_Y, s, 0.0, 0.0, 0.0, 0.0, s);
  createPlane(gizmo, gizmo._planeZ, GizmoData.COLOR_Z, s, 0.0, 0.0, 0.0, s, 0.0);
}

function createCircle(gizmo, rot, rad, color, radius = GizmoData.ROT_RADIUS, mthick = 1.0) {
  vec3.copy(rot._color, color);
  rot._pickGeo = Primitives.createTorus(
    gizmo._gl,
    radius,
    GizmoData.THICKNESS_PICK * mthick,
    rad,
    6,
    64
  );
  rot._pickGeo._gizmo = rot;
  rot._drawGeo = Primitives.createTorus(gizmo._gl, radius, GizmoData.THICKNESS * mthick, rad, 6, 64);
  rot._drawGeo.setShaderType(Enums.Shader.FLAT);
}

function initRotate(gizmo) {
  createCircle(gizmo, gizmo._rotX, Math.PI, GizmoData.COLOR_X);
  createCircle(gizmo, gizmo._rotY, Math.PI, GizmoData.COLOR_Y);
  createCircle(gizmo, gizmo._rotZ, Math.PI, GizmoData.COLOR_Z);
  createCircle(gizmo, gizmo._rotW, Math.PI * 2, GizmoData.COLOR_GREY);
}

function createCube(gizmo, sca, axis, color) {
  var mat = sca._baseMatrix;
  mat4.rotate(mat, mat, Math.PI * 0.5, axis);
  mat4.translate(mat, mat, [0.0, GizmoData.ROT_RADIUS, 0.0]);
  vec3.copy(sca._color, color);
  sca._pickGeo = Primitives.createCube(gizmo._gl, GizmoData.CUBE_SIDE_PICK);
  sca._pickGeo._gizmo = sca;
  sca._drawGeo = Primitives.createCube(gizmo._gl, GizmoData.CUBE_SIDE);
  sca._drawGeo.setShaderType(Enums.Shader.FLAT);
}

function initScale(gizmo) {
  var axis = [0.0, 0.0, 0.0];
  createCube(gizmo, gizmo._scaleX, vec3.set(axis, 0.0, 0.0, -1.0), GizmoData.COLOR_X);
  createCube(gizmo, gizmo._scaleY, vec3.set(axis, 0.0, 1.0, 0.0), GizmoData.COLOR_Y);
  createCube(gizmo, gizmo._scaleZ, vec3.set(axis, 1.0, 0.0, 0.0), GizmoData.COLOR_Z);
  createCircle(gizmo, gizmo._scaleW, Math.PI * 2, GizmoData.COLOR_SW, GizmoData.SCALE_RADIUS, 2.0);
}

function initEditors(gizmo) {
  // trans arrow 1 dim
  gizmo._transX = GizmoData.createGizmo(GizmoData.TRANS_X, 0);
  gizmo._transY = GizmoData.createGizmo(GizmoData.TRANS_Y, 1);
  gizmo._transZ = GizmoData.createGizmo(GizmoData.TRANS_Z, 2);

  // trans plane 2 dim
  gizmo._planeX = GizmoData.createGizmo(GizmoData.PLANE_X, 0);
  gizmo._planeY = GizmoData.createGizmo(GizmoData.PLANE_Y, 1);
  gizmo._planeZ = GizmoData.createGizmo(GizmoData.PLANE_Z, 2);

  // scale cube 1 dim
  gizmo._scaleX = GizmoData.createGizmo(GizmoData.SCALE_X, 0);
  gizmo._scaleY = GizmoData.createGizmo(GizmoData.SCALE_Y, 1);
  gizmo._scaleZ = GizmoData.createGizmo(GizmoData.SCALE_Z, 2);
  // scale cube 3 dim
  gizmo._scaleW = GizmoData.createGizmo(GizmoData.SCALE_W);

  // rot arc 1 dim
  gizmo._rotX = GizmoData.createGizmo(GizmoData.ROT_X, 0);
  gizmo._rotY = GizmoData.createGizmo(GizmoData.ROT_Y, 1);
  gizmo._rotZ = GizmoData.createGizmo(GizmoData.ROT_Z, 2);
  // full arc display
  gizmo._rotW = GizmoData.createGizmo(GizmoData.ROT_W);
}

export default { setActivatedType, initPickables, createArrow, createPlane, initTranslate, createCircle, initRotate, createCube, initScale, initEditors };
