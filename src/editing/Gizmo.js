// Transform gizmo facade: owns the 14 axis editors (arrows,
// planes, rotation tori, scale cubes), the activated-mask state
// and the mouse interaction surface used by the Transform tool,
// delegating the algorithm clusters to dedicated modules, which
// receive this instance explicitly:
//
//   GizmoData    colors, sizes, masks, editor factory
//   GizmoBuild   geometry construction + pickable list
//   GizmoFrames  per-frame placement (center, arcs, sizing) + draw
//   GizmoEdit    edit sessions (drag -> edit matrices)
//
// The mask getters below re-export GizmoData constants, so the
// public API (Gizmo.TRANS_XYZ et al.) is unchanged.

import { vec3, mat4 } from 'gl-matrix';
import Primitives from 'drawables/Primitives';
import Enums from 'misc/Enums';
import GizmoBuild from 'editing/GizmoBuild';
import GizmoData from 'editing/GizmoData';
import GizmoEdit from 'editing/GizmoEdit';
import GizmoFrames from 'editing/GizmoFrames';

class Gizmo {
  static get TRANS_X() {
    return GizmoData.TRANS_X;
  }

  static get TRANS_Y() {
    return GizmoData.TRANS_Y;
  }

  static get TRANS_Z() {
    return GizmoData.TRANS_Z;
  }

  static get ROT_X() {
    return GizmoData.ROT_X;
  }

  static get ROT_Y() {
    return GizmoData.ROT_Y;
  }

  static get ROT_Z() {
    return GizmoData.ROT_Z;
  }

  static get ROT_W() {
    return GizmoData.ROT_W;
  }

  static get PLANE_X() {
    return GizmoData.PLANE_X;
  }

  static get PLANE_Y() {
    return GizmoData.PLANE_Y;
  }

  static get PLANE_Z() {
    return GizmoData.PLANE_Z;
  }

  static get SCALE_X() {
    return GizmoData.SCALE_X;
  }

  static get SCALE_Y() {
    return GizmoData.SCALE_Y;
  }

  static get SCALE_Z() {
    return GizmoData.SCALE_Z;
  }

  static get SCALE_W() {
    return GizmoData.SCALE_W;
  }

  static get TRANS_XYZ() {
    return GizmoData.TRANS_XYZ;
  }

  static get ROT_XYZ() {
    return GizmoData.ROT_XYZ;
  }

  static get PLANE_XYZ() {
    return GizmoData.PLANE_XYZ;
  }

  static get SCALE_XYZW() {
    return GizmoData.SCALE_XYZW;
  }

  constructor(main) {
    this._main = main;
    this._gl = main._gl;

    // activated gizmos
    this._activatedType =
      Gizmo.TRANS_XYZ | Gizmo.ROT_XYZ | Gizmo.PLANE_XYZ | Gizmo.SCALE_XYZW | Gizmo.ROT_W;

    // trans arrow 1 dim
    this._transX = GizmoData.createGizmo(Gizmo.TRANS_X, 0);
    this._transY = GizmoData.createGizmo(Gizmo.TRANS_Y, 1);
    this._transZ = GizmoData.createGizmo(Gizmo.TRANS_Z, 2);

    // trans plane 2 dim
    this._planeX = GizmoData.createGizmo(Gizmo.PLANE_X, 0);
    this._planeY = GizmoData.createGizmo(Gizmo.PLANE_Y, 1);
    this._planeZ = GizmoData.createGizmo(Gizmo.PLANE_Z, 2);

    // scale cube 1 dim
    this._scaleX = GizmoData.createGizmo(Gizmo.SCALE_X, 0);
    this._scaleY = GizmoData.createGizmo(Gizmo.SCALE_Y, 1);
    this._scaleZ = GizmoData.createGizmo(Gizmo.SCALE_Z, 2);
    // scale cube 3 dim
    this._scaleW = GizmoData.createGizmo(Gizmo.SCALE_W);

    // rot arc 1 dim
    this._rotX = GizmoData.createGizmo(Gizmo.ROT_X, 0);
    this._rotY = GizmoData.createGizmo(Gizmo.ROT_Y, 1);
    this._rotZ = GizmoData.createGizmo(Gizmo.ROT_Z, 2);
    // full arc display
    this._rotW = GizmoData.createGizmo(Gizmo.ROT_W);

    // line helper
    this._lineHelper = Primitives.createLine2D(this._gl);
    this._lineHelper.setShaderType(Enums.Shader.FLAT);

    this._lastDistToEye = 0.0;
    this._isEditing = false;

    this._selected = null;
    this._pickables = [];

    // editing lines stuffs
    this._editLineOrigin = [0.0, 0.0, 0.0];
    this._editLineDirection = [0.0, 0.0, 0.0];
    this._editOffset = [0.0, 0.0, 0.0];

    // cached matrices when starting the editing operations
    this._editLocal = [];
    this._editTrans = mat4.create();
    this._editScaleRot = [];
    // same for inv
    this._editLocalInv = [];
    this._editTransInv = mat4.create();
    this._editScaleRotInv = [];

    GizmoBuild.initTranslate(this);
    GizmoBuild.initRotate(this);
    GizmoBuild.initScale(this);
    GizmoBuild.initPickables(this);
  }

  setActivatedType(type) {
    GizmoBuild.setActivatedType(this, type);
  }

  _initPickables() {
    GizmoBuild.initPickables(this);
  }

  _createArrow(tra, axis, color) {
    GizmoBuild.createArrow(this, tra, axis, color);
  }

  _createPlane(pla, color, wx, wy, wz, hx, hy, hz) {
    GizmoBuild.createPlane(this, pla, color, wx, wy, wz, hx, hy, hz);
  }

  _initTranslate() {
    GizmoBuild.initTranslate(this);
  }

  _createCircle(rot, rad, color, radius = GizmoData.ROT_RADIUS, mthick = 1.0) {
    GizmoBuild.createCircle(this, rot, rad, color, radius = GizmoData.ROT_RADIUS, mthick = 1.0);
  }

  _initRotate() {
    GizmoBuild.initRotate(this);
  }

  _createCube(sca, axis, color) {
    GizmoBuild.createCube(this, sca, axis, color);
  }

  _initScale() {
    GizmoBuild.initScale(this);
  }

  _updateArcRotation(eye) {
    GizmoFrames.updateArcRotation(this, eye);
  }

  _computeCenterGizmo(center = [0.0, 0.0, 0.0]) {
    return GizmoFrames.computeCenterGizmo(this, center = [0.0, 0.0, 0.0]);
  }

  _updateMatrices() {
    GizmoFrames.updateMatrices(this);
  }

  _drawGizmo(elt) {
    GizmoFrames.drawGizmo(this, elt);
  }

  _saveEditMatrices() {
    GizmoEdit.saveEditMatrices(this);
  }

  _startRotateEdit() {
    GizmoEdit.startRotateEdit(this);
  }

  _startTranslateEdit() {
    GizmoEdit.startTranslateEdit(this);
  }

  _startPlaneEdit() {
    GizmoEdit.startPlaneEdit(this);
  }

  _startScaleEdit() {
    GizmoEdit.startScaleEdit(this);
  }

  _updateRotateEdit() {
    GizmoEdit.updateRotateEdit(this);
  }

  _updateTranslateEdit() {
    GizmoEdit.updateTranslateEdit(this);
  }

  _updatePlaneEdit() {
    GizmoEdit.updatePlaneEdit(this);
  }

  _updateScaleEdit() {
    GizmoEdit.updateScaleEdit(this);
  }

  _updateMatrixTranslate(inter) {
    GizmoEdit.updateMatrixTranslate(this, inter);
  }

  _scaleRotateEditMatrix(edit, i) {
    GizmoEdit.scaleRotateEditMatrix(this, edit, i);
  }

  _updateLineHelper(x1, y1, x2, y2) {
    GizmoEdit.updateLineHelper(this, x1, y1, x2, y2);
  }

  addGizmoToScene(scene) {
    scene.push(this._transX._drawGeo);
    scene.push(this._transY._drawGeo);
    scene.push(this._transZ._drawGeo);

    scene.push(this._planeX._drawGeo);
    scene.push(this._planeY._drawGeo);
    scene.push(this._planeZ._drawGeo);

    scene.push(this._rotX._drawGeo);
    scene.push(this._rotY._drawGeo);
    scene.push(this._rotZ._drawGeo);
    scene.push(this._rotW._drawGeo);

    scene.push(this._scaleX._drawGeo);
    scene.push(this._scaleY._drawGeo);
    scene.push(this._scaleZ._drawGeo);
    scene.push(this._scaleW._drawGeo);

    return scene;
  }

  render() {
    this._updateMatrices();

    var type = this._isEditing && this._selected ? this._selected._type : this._activatedType;

    if (type & GizmoData.ROT_W) this._drawGizmo(this._rotW);

    if (type & GizmoData.TRANS_X) this._drawGizmo(this._transX);
    if (type & GizmoData.TRANS_Y) this._drawGizmo(this._transY);
    if (type & GizmoData.TRANS_Z) this._drawGizmo(this._transZ);

    if (type & GizmoData.PLANE_X) this._drawGizmo(this._planeX);
    if (type & GizmoData.PLANE_Y) this._drawGizmo(this._planeY);
    if (type & GizmoData.PLANE_Z) this._drawGizmo(this._planeZ);

    if (type & GizmoData.ROT_X) this._drawGizmo(this._rotX);
    if (type & GizmoData.ROT_Y) this._drawGizmo(this._rotY);
    if (type & GizmoData.ROT_Z) this._drawGizmo(this._rotZ);

    if (type & GizmoData.SCALE_X) this._drawGizmo(this._scaleX);
    if (type & GizmoData.SCALE_Y) this._drawGizmo(this._scaleY);
    if (type & GizmoData.SCALE_Z) this._drawGizmo(this._scaleZ);
    if (type & GizmoData.SCALE_W) this._drawGizmo(this._scaleW);

    if (this._isEditing) this._lineHelper.render(this._main);
  }

  onMouseOver() {
    if (this._isEditing) {
      var type = this._selected._type;
      if (type & GizmoData.ROT_XYZ) this._updateRotateEdit();
      else if (type & GizmoData.TRANS_XYZ) this._updateTranslateEdit();
      else if (type & GizmoData.PLANE_XYZ) this._updatePlaneEdit();
      else if (type & GizmoData.SCALE_XYZW) this._updateScaleEdit();

      return true;
    }

    var main = this._main;
    var picking = main.getPicking();
    var mx = main._mouseX;
    var my = main._mouseY;
    var pickables = this._pickables;
    picking.intersectionMouseMeshes(pickables, mx, my);

    if (this._selected) this._selected._isSelected = false;
    var geo = picking.getMesh();
    if (!geo) {
      this._selected = null;
      return false;
    }

    this._selected = geo._gizmo;
    this._selected._isSelected = true;
    vec3.copy(this._selected._lastInter, picking.getIntersectionPoint());
    return true;
  }

  onMouseDown() {
    var sel = this._selected;
    if (!sel) return false;

    this._isEditing = true;
    var type = sel._type;
    this._saveEditMatrices();

    if (type & GizmoData.ROT_XYZ) this._startRotateEdit();
    else if (type & GizmoData.TRANS_XYZ) this._startTranslateEdit();
    else if (type & GizmoData.PLANE_XYZ) this._startPlaneEdit();
    else if (type & GizmoData.SCALE_XYZW) this._startScaleEdit();

    return true;
  }

  onMouseUp() {
    this._isEditing = false;
  }

}

export default Gizmo;
