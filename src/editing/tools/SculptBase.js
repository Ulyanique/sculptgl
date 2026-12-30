// SculptBase facade: common base of all sculpting tools (Brush,
// Smooth, Masking, ...). Owns the constructor, tool-mesh routing,
// stroke entry (start/end/pushState) and buffer/render plumbing,
// delegating the three algorithm clusters to dedicated modules,
// which receive the tool instance explicitly and dispatch back
// through the facade (subclass stroke() overrides unaffected):
//
//   SculptBaseFlow     stroke state machine + picking dispatch
//   SculptBaseMath     culling, area stats, proxy, laplacian
//   SculptBaseDynTopo  subdivision/decimation routing, mask filters
//
// Public API unchanged for subclasses and SculptManager.

import SculptBaseDynTopo from 'editing/tools/SculptBaseDynTopo';
import SculptBaseFlow from 'editing/tools/SculptBaseFlow';
import SculptBaseMath from 'editing/tools/SculptBaseMath';

// Overview sculpt :
// start (check if we hit the mesh, start state stack) -> startSculpt
// startSculpt (init stuffs specific to the tool) -> sculptStroke

// sculptStroke (handle sculpt stroke by throttling/smoothing stroke) -> makeStroke
// makeStroke (handle symmetry and picking before sculping) -> stroke
// stroke (tool specific, move vertices, etc)

// update -> sculptStroke

class SculptBase {
  constructor(main) {
    this._main = main;
    this._cbContinuous = this.updateContinuous.bind(this); // callback continuous
    this._lastMouseX = 0.0;
    this._lastMouseY = 0.0;
  }

  setToolMesh(mesh) {
    // to be called when we create a new instance of a tool operator
    // that is no part of the main application Sculpt container (e.g smooth)
    this._forceToolMesh = mesh;
  }

  getMesh() {
    return this._forceToolMesh || this._main.getMesh();
  }

  start(ctrl) {
    var main = this._main;
    var picking = main.getPicking();

    if (!picking.intersectionMouseMeshes())
      return false;

    var mesh = main.setOrUnsetMesh(picking.getMesh(), ctrl);
    if (!mesh)
      return false;

    picking.initAlpha();
    var pickingSym = main.getSculptManager().getSymmetry() ? main.getPickingSymmetry() : null;
    if (pickingSym) {
      pickingSym.intersectionMouseMesh(mesh);
      pickingSym.initAlpha();
    }

    this.pushState();
    this._lastMouseX = main._mouseX;
    this._lastMouseY = main._mouseY;
    this.startSculpt();

    return true;
  }

  end() {
    if (this.getMesh())
      this.getMesh().balanceOctree();
  }

  pushState() {
    this._main.getStateManager().pushStateGeometry(this.getMesh());
  }

  startSculpt() {
    SculptBaseFlow.startSculpt(this);
  }

  preUpdate(canBeContinuous) {
    SculptBaseFlow.preUpdate(this, canBeContinuous);
  }

  update(continuous) {
    SculptBaseFlow.update(this, continuous);
  }

  updateSculptLock(continuous) {
    SculptBaseFlow.updateSculptLock(this, continuous);
  }

  sculptStroke() {
    SculptBaseFlow.sculptStroke(this);
  }

  makeStroke(mouseX, mouseY, picking, pickingSym) {
    return SculptBaseFlow.makeStroke(this, mouseX, mouseY, picking, pickingSym);
  }

  updateContinuous() {
    SculptBaseFlow.updateContinuous(this);
  }

  getFrontVertices(iVertsInRadius, eyeDir) {
    return SculptBaseMath.getFrontVertices(this, iVertsInRadius, eyeDir);
  }

  areaNormal(iVerts) {
    return SculptBaseMath.areaNormal(this, iVerts);
  }

  areaCenter(iVerts) {
    return SculptBaseMath.areaCenter(this, iVerts);
  }

  updateProxy(iVerts) {
    SculptBaseMath.updateProxy(this, iVerts);
  }

  laplacianSmooth(iVerts, smoothVerts, vField) {
    SculptBaseMath.laplacianSmooth(this, iVerts, smoothVerts, vField);
  }

  dynamicTopology(picking) {
    return SculptBaseDynTopo.dynamicTopology(this, picking);
  }

  getUnmaskedVertices() {
    return SculptBaseDynTopo.getUnmaskedVertices(this);
  }

  getMaskedVertices() {
    return SculptBaseDynTopo.getMaskedVertices(this);
  }

  filterMaskedVertices(lowerBound = -Infinity, upperBound = Infinity) {
    return SculptBaseDynTopo.filterMaskedVertices(this, lowerBound, upperBound);
  }

  updateRender() {
    this.updateMeshBuffers();
    this._main.render();
  }

  updateMeshBuffers() {
    var mesh = this.getMesh();
    if (mesh.isDynamic)
      mesh.updateBuffers();
    else
      mesh.updateGeometryBuffers();
  }

  postRender(selection) {
    selection.render(this._main);
  }

  addSculptToScene() {}

  getScreenRadius() {
    return (this._radius || 1) * this._main.getPixelRatio();
  }

  getScreenRadius() {
    return (this._radius || 1) * this._main.getPixelRatio();
  }

}

export default SculptBase;
