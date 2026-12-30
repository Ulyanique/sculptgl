// Transform gizmo facade: owns the 14 axis editors (arrows,
// planes, rotation tori, scale cubes), the activated-mask state
// and the mouse interaction surface used by the Transform tool,
// delegating the algorithm clusters to dedicated modules, which
// receive this instance explicitly:
//
//   GizmoData       colors, sizes, masks, editor factory
//   GizmoBuild      geometry construction + pickable list
//   GizmoFrames     per-frame placement (center, arcs, sizing) + draw
//   GizmoEdit       edit sessions (drag -> edit matrices)
//   GizmoInteraction scene registration, render dispatch, mouse events
//
// The mask getters below re-export GizmoData constants, so the
// public API (Gizmo.TRANS_XYZ et al.) is unchanged.

import { mat4 } from 'gl-matrix';
import Primitives from 'drawables/Primitives';
import Enums from 'misc/Enums';
import GizmoBuild from 'editing/GizmoBuild';
import GizmoData from 'editing/GizmoData';
import GizmoEdit from 'editing/GizmoEdit';
import GizmoFrames from 'editing/GizmoFrames';
import GizmoInteraction from 'editing/GizmoInteraction';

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

    GizmoBuild.initEditors(this);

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
    return GizmoInteraction.addGizmoToScene(this, scene);
  }

  render() {
    return GizmoInteraction.render(this);
  }

  onMouseOver() {
    return GizmoInteraction.onMouseOver(this);
  }

  onMouseDown() {
    return GizmoInteraction.onMouseDown(this);
  }

  onMouseUp() {
    return GizmoInteraction.onMouseUp(this);
  }

}

export default Gizmo;
