// Mouse picking facade: holds the pick state (mesh, face, point,
// radii, alpha frame) and delegates the three algorithm clusters
// to dedicated modules, which receive this instance explicitly:
//
//   PickingRay          ray/mouse intersection, world radius,
//                       polyLerp field interpolation
//   PickingSphere       vertex-in-sphere selection (plain and
//                       topological flood fill)
//   PickingAlphaSample  brush alpha frame + sampling
//   PickingAlphas       alpha registry (re-exported below as
//                       statics, public API unchanged)

import { mat4 } from 'gl-matrix';
import PickingAlphaSample from 'math3d/PickingAlphaSample';
import PickingAlphas from 'math3d/PickingAlphas';
import PickingRay from 'math3d/PickingRay';
import PickingSphere from 'math3d/PickingSphere';

class Picking {
  constructor(main, xSym) {
    this._mesh = null; // mesh
    this._main = main; // the camera
    this._pickedFace = -1; // face picked
    this._pickedVertices = []; // vertices selected
    this._interPoint = [0.0, 0.0, 0.0]; // intersection point (mesh local space)
    this._rLocal2 = 0.0; // radius of the selection area (local/object space)
    this._rWorld2 = 0.0; // radius of the selection area (world space)
    this._eyeDir = [0.0, 0.0, 0.0]; // eye direction

    this._xSym = !!xSym;

    this._pickedNormal = [0.0, 0.0, 0.0];
    // alpha stuffs
    this._alphaOrigin = [0.0, 0.0, 0.0];
    this._alphaSide = 0.0;
    this._alphaLookAt = mat4.create();
    this._alpha = null;
  }

  setIdAlpha(id) {
    PickingAlphaSample.setIdAlpha(this, id);
  }

  getAlpha(x, y, z) {
    return PickingAlphaSample.getAlpha(this, x, y, z);
  }

  updateAlpha(keepOrigin) {
    PickingAlphaSample.updateAlpha(this, keepOrigin);
  }

  initAlpha() {
    PickingAlphaSample.initAlpha(this);
  }

  getMesh() {
    return this._mesh;
  }

  setLocalRadius2(radius) {
    this._rLocal2 = radius;
  }

  getLocalRadius2() {
    return this._rLocal2;
  }

  getLocalRadius() {
    return Math.sqrt(this._rLocal2);
  }

  getWorldRadius2() {
    return this._rWorld2;
  }

  getWorldRadius() {
    return Math.sqrt(this._rWorld2);
  }

  setIntersectionPoint(inter) {
    this._interPoint = inter;
  }

  getEyeDirection() {
    return this._eyeDir;
  }

  getIntersectionPoint() {
    return this._interPoint;
  }

  getPickedVertices() {
    return this._pickedVertices;
  }

  getPickedFace() {
    return this._pickedFace;
  }

  getPickedNormal() {
    return this._pickedNormal;
  }


  /** Intersection between a ray the mouse position for every meshes */
  intersectionMouseMeshes(meshes = this._main.getMeshes(), mouseX = this._main._mouseX, mouseY = this._main._mouseY) {
    return PickingRay.intersectionMouseMeshes(this, meshes, mouseX, mouseY);
  }

  /** Intersection between a ray the mouse position */
  intersectionMouseMesh(mesh = this._main.getMesh(), mouseX = this._main._mouseX, mouseY = this._main._mouseY) {
    return PickingRay.intersectionMouseMesh(this, mesh, mouseX, mouseY);
  }

  /** Intersection between a ray and a mesh */
  intersectionRayMesh(mesh, vNearOrig, vFarOrig) {
    return PickingRay.intersectionRayMesh(this, mesh, vNearOrig, vFarOrig);
  }

  /** Find all the vertices inside the sphere */
  pickVerticesInSphere(rLocal2) {
    return PickingSphere.pickVerticesInSphere(this, rLocal2);
  }

  _isInsideSphere(id, inter, rLocal2) {
    return PickingSphere._isInsideSphere(this, id, inter, rLocal2);
  }

  /** Find all the vertices inside the sphere (with topological check) */
  pickVerticesInSphereTopological(rLocal2) {
    return PickingSphere.pickVerticesInSphereTopological(this, rLocal2);
  }

  computeWorldRadius2(ignorePressure) {
    return PickingRay.computeWorldRadius2(this, ignorePressure);
  }

  updateLocalAndWorldRadius2() {
    PickingRay.updateLocalAndWorldRadius2(this);
  }

  unproject(x, y, z) {
    return PickingRay.unproject(this, x, y, z);
  }

  project(vec) {
    return PickingRay.project(this, vec);
  }

  computePickedNormal() {
    return PickingRay.computePickedNormal(this);
  }

  polyLerp(vField, out) {
    return PickingRay.polyLerp(this, vField, out);
  }
}

// Alpha registry statics (state owned by PickingAlphas).
Picking.ALPHAS = PickingAlphas.ALPHAS;
Picking.ALPHAS_NAMES = PickingAlphas.ALPHAS_NAMES;
Picking.INIT_ALPHAS_NAMES = PickingAlphas.INIT_ALPHAS_NAMES;
Picking.INIT_ALPHAS_PATHS = PickingAlphas.INIT_ALPHAS_PATHS;
Picking.addAlpha = PickingAlphas.addAlpha;
Picking.registerLazyAlpha = PickingAlphas.registerLazyAlpha;
Picking.imageToLuminance = PickingAlphas.imageToLuminance;
Picking.decodeAlphaImage = PickingAlphas.decodeAlphaImage;

export default Picking;
