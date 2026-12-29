// Camera facade: owns the camera state (quaternion rotation,
// translation, pivot/offset, orbit angles, fov, near/far, timers)
// and the reset/snap view commands, delegating the algorithm
// clusters to dedicated modules, which receive this instance
// explicitly:
//
//   CameraData      easing, delay constants, snap quaternions
//   CameraMatrices  view/projection matrices, project/unproject
//   CameraControl   drag rotate/pivot/pan/zoom input handling
//   CameraAnim      animated moves (timers + delta appliers)
//
// Public API unchanged (see Scene/Gizmo/Picking callers).

import { vec3, mat4, quat } from 'gl-matrix';
import getOptionsURL from 'misc/getOptionsURL';
import Enums from 'misc/Enums';
import Utils from 'misc/Utils';
import CameraAnim from 'math3d/CameraAnim';
import CameraControl from 'math3d/CameraControl';
import CameraData from 'math3d/CameraData';
import CameraMatrices from 'math3d/CameraMatrices';

class Camera {
  constructor(main) {
    this._main = main;

    var opts = getOptionsURL();
    this._mode = opts.cameramode || Enums.CameraMode.ORBIT; // SPHERICAL / PLANE
    this._projectionType = opts.projection || Enums.Projection.PERSPECTIVE; // ORTHOGRAPHIC

    this._quatRot = [0.0, 0.0, 0.0, 1.0]; // quaternion rotation
    this._view = mat4.create(); // view matrix
    this._proj = mat4.create(); // projection matrix
    this._viewport = mat4.create(); // viewport matrix

    this._lastNormalizedMouseXY = [0.0, 0.0]; // last mouse position ( 0..1 )
    this._width = 0.0; // viewport width
    this._height = 0.0; // viewport height

    this._speed = 0.0; // solve scale issue
    this._fov = Math.min(opts.fov, 150); // vertical field of view

    // translation stuffs
    this._trans = [0.0, 0.0, 30.0];
    this._moveX = 0; // free look (strafe), possible values : -1, 0, 1
    this._moveZ = 0; // free look (strafe), possible values : -1, 0, 1

    // pivot stuffs
    this._usePivot = opts.pivot; // if rotation is centered around the picked point
    this._center = [0.0, 0.0, 0.0]; // center of rotation
    this._offset = [0.0, 0.0, 0.0];

    // orbit camera
    this._rotX = 0.0; // x rot for orbit camera
    this._rotY = 0.0; // y rot for orbit camera

    // near far
    this._near = 0.05;
    this._far = 5000.0;

    this._timers = {}; // animation timers

    this.resetView();
  }

  setProjectionType(type) {
    this._projectionType = type;
    this.updateProjection();
    this.updateView();
  }

  setMode(mode) {
    this._mode = mode;
    if (mode === Enums.CameraMode.ORBIT)
      this.resetViewFront();
  }

  setFov(fov) {
    this._fov = fov;
    this.updateView();
    this.optimizeNearFar();
  }

  setUsePivot(bool) {
    this._usePivot = bool;
  }

  toggleUsePivot() {
    this._usePivot = !this._usePivot;
  }

  getView() {
    return this._view;
  }

  getProjection() {
    return this._proj;
  }

  getProjectionType() {
    return this._projectionType;
  }

  isOrthographic() {
    return this._projectionType === Enums.Projection.ORTHOGRAPHIC;
  }

  getMode() {
    return this._mode;
  }

  getFov() {
    return this._fov;
  }

  getUsePivot() {
    return this._usePivot;
  }

  getConstantScreen() {
    return CameraMatrices.getConstantScreen(this);
  }

  start(mouseX, mouseY) {
    CameraControl.start(this, mouseX, mouseY);
  }

  setPivot(pivot) {
    CameraControl.setPivot(this, pivot);
  }

  rotate(mouseX, mouseY) {
    CameraControl.rotate(this, mouseX, mouseY);
  }

  setOrbit(rx, ry) {
    CameraControl.setOrbit(this, rx, ry);
  }

  getTransZ() {
    return CameraMatrices.getTransZ(this);
  }

  updateView() {
    CameraMatrices.updateView(this);
  }

  optimizeNearFar(bb) {
    CameraMatrices.optimizeNearFar(this, bb);
  }

  updateProjection() {
    CameraMatrices.updateProjection(this);
  }

  updateTranslation() {
    CameraControl.updateTranslation(this);
  }

  translate(dx, dy) {
    CameraControl.translate(this, dx, dy);
  }

  zoom(df) {
    CameraControl.zoom(this, df);
  }

  setAndFocusOnPivot(pivot, zoom) {
    CameraControl.setAndFocusOnPivot(this, pivot, zoom);
  }

  moveToDelay(x, y, z) {
    CameraControl.moveToDelay(this, x, y, z);
  }

  setTrans(trans) {
    CameraControl.setTrans(this, trans);
  }

  getOrthoZoom() {
    return CameraMatrices.getOrthoZoom(this);
  }

  updateOrtho() {
    CameraMatrices.updateOrtho(this);
  }

  computePosition(out) {
    return CameraMatrices.computePosition(this, out);
  }

  computeWorldToScreenMatrix(mat) {
    return CameraMatrices.computeWorldToScreenMatrix(this, mat);
  }

  unproject(mouseX, mouseY, z) {
    return CameraMatrices.unproject(this, mouseX, mouseY, z);
  }

  project(vector) {
    return CameraMatrices.project(this, vector);
  }

  onResize(width, height) {
    CameraMatrices.onResize(this, width, height);
  }

  computeFrustumFit() {
    return CameraMatrices.computeFrustumFit(this);
  }

  clearTimerN(n) {
    CameraAnim.clearTimerN(this, n);
  }

  delay(cb, duration, name) {
    return CameraAnim.delay(this, cb, duration, name);
  }

  _translateDelta(delta, dr) {
    CameraAnim._translateDelta(this, delta, dr);
  }

  translateDelay(delta, duration) {
    CameraAnim.translateDelay(this, delta, duration);
  }

  _rotDelta(delta, dr) {
    CameraAnim._rotDelta(this, delta, dr);
  }

  rotateDelay(delta, duration) {
    CameraAnim.rotateDelay(this, delta, duration);
  }

  _quatDelta(qDelta, dr) {
    CameraAnim._quatDelta(this, qDelta, dr);
  }

  quatDelay(target, duration) {
    CameraAnim.quatDelay(this, target, duration);
  }

  _centerDelta(delta, dr) {
    CameraAnim._centerDelta(this, delta, dr);
  }

  centerDelay(target, duration) {
    CameraAnim.centerDelay(this, target, duration);
  }

  _offsetDelta(delta, dr) {
    CameraAnim._offsetDelta(this, delta, dr);
  }

  offsetDelay(target, duration) {
    CameraAnim.offsetDelay(this, target, duration);
  }

  resetView() {
    this._speed = Utils.SCALE * 1.5;
    this.centerDelay([0.0, 0.0, 0.0], CameraData.DELAY_MOVE_TO);
    this.offsetDelay([0.0, 0.0, 0.0], CameraData.DELAY_MOVE_TO);
    var delta = [0.0, 0.0, 30.0 + this._speed / 3.0];
    vec3.sub(delta, delta, this._trans);
    this.translateDelay(delta, CameraData.DELAY_MOVE_TO);
    this.quatDelay([0.0, 0.0, 0.0, 1.0], CameraData.DELAY_MOVE_TO);
  }

  resetViewFront() {
    this.quatDelay([0.0, 0.0, 0.0, 1.0], CameraData.DELAY_SNAP);
  }

  resetViewBack() {
    this.quatDelay([0.0, 1.0, 0.0, 0.0], CameraData.DELAY_SNAP);
  }

  resetViewTop() {
    this.quatDelay([Math.SQRT1_2, 0.0, 0.0, Math.SQRT1_2], CameraData.DELAY_SNAP);
  }

  resetViewBottom() {
    this.quatDelay([-Math.SQRT1_2, 0.0, 0.0, Math.SQRT1_2], CameraData.DELAY_SNAP);
  }

  resetViewLeft() {
    this.quatDelay([0.0, -Math.SQRT1_2, 0.0, Math.SQRT1_2], CameraData.DELAY_SNAP);
  }

  resetViewRight() {
    this.quatDelay([0.0, Math.SQRT1_2, 0.0, Math.SQRT1_2], CameraData.DELAY_SNAP);
  }

  toggleViewFront() {
    if (Math.abs(this._quatRot[3]) > 0.99) this.resetViewBack();
    else this.resetViewFront();
  }

  toggleViewTop() {
    var dot = this._quatRot[0] * Math.SQRT1_2 + this._quatRot[3] * Math.SQRT1_2;
    if (dot * dot > 0.99) this.resetViewBottom();
    else this.resetViewTop();
  }

  toggleViewLeft() {
    var dot = -this._quatRot[1] * Math.SQRT1_2 + this._quatRot[3] * Math.SQRT1_2;
    if (dot * dot > 0.99) this.resetViewRight();
    else this.resetViewLeft();
  }

  snapClosestRotation() {
    var qrot = this._quatRot;
    var min = Infinity;
    var id = 0;
    var nbQComp = CameraData._QUAT_COMP.length;
    for (var i = 0; i < nbQComp; ++i) {
      var dot = quat.dot(qrot, CameraData._QUAT_COMP[i]);
      dot = 1 - dot * dot;
      if (min < dot)
        continue;
      min = dot;
      id = i;
    }
    this.quatDelay(CameraData._QUAT_COMP[id], CameraData.DELAY_SNAP);
  }

}

export default Camera;
