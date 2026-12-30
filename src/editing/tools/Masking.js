// Masking facade: the mask-painting tool (Ctrl-drag sculpting that
// writes the material mask channel instead of moving vertices).
// Owns the constructor and the SculptBase overrides (Paint stroke
// delegation, no dynamic topology, material-buffer updates),
// delegating the two algorithm clusters to dedicated modules,
// which receive the tool instance explicitly:
//
//   MaskingOps       paint falloff + blur/sharpen/clear/invert
//   MaskingExtract   cut the masked region out as a new solid
//
// Public API unchanged for Tools/GUI (clear/invert/blur/sharpen/
// extract buttons) and SculptBase dispatch.

import SculptBase from 'editing/tools/SculptBase';
import Paint from 'editing/tools/Paint';
import MaskingOps from 'editing/tools/MaskingOps';
import MaskingExtract from 'editing/tools/MaskingExtract';

class Masking extends SculptBase {

  constructor(main) {
    super(main);

    this._radius = 50;
    this._hardness = 0.25;
    this._intensity = 1.0;
    this._negative = true;
    this._culling = false;
    this._idAlpha = 0;
    this._lockPosition = false;

    this._thickness = 1.0;
  }

  pushState() {
    // too lazy to add a pushStateMaterial
    this._main.getStateManager().pushStateColorAndMaterial(this.getMesh());
  }

  updateMeshBuffers() {
    var mesh = this.getMesh();
    if (mesh.isDynamic)
      mesh.updateBuffers();
    else
      mesh.updateMaterialBuffer();
  }

  stroke(picking) {
    Paint.prototype.stroke.call(this, picking);
  }

  dynamicTopology(picking) {
    // no dynamic topo with masking
    return picking.getPickedVertices();
  }

  paint(iVerts, center, radiusSquared, intensity, hardness, picking) {
    return MaskingOps.paint(this, iVerts, center, radiusSquared, intensity, hardness, picking);
  }

  updateAndRenderMask() {
    return MaskingOps.updateAndRenderMask(this);
  }

  blur() {
    return MaskingOps.blur(this);
  }

  sharpen() {
    return MaskingOps.sharpen(this);
  }

  clear() {
    return MaskingOps.clear(this);
  }

  invert(isState, meshState) {
    return MaskingOps.invert(this, isState, meshState);
  }

  remapAndMirrorIndices(fAr, nbFaces, iVerts) {
    return MaskingExtract.remapAndMirrorIndices(this, fAr, nbFaces, iVerts);
  }

  invertFaces(fAr) {
    return MaskingExtract.invertFaces(this, fAr);
  }

  extractFaces(iFaces, iVerts, maskClamp) {
    return MaskingExtract.extractFaces(this, iFaces, iVerts, maskClamp);
  }

  extractVertices(iVerts) {
    return MaskingExtract.extractVertices(this, iVerts);
  }

  smoothBorder(mesh, iFaces) {
    return MaskingExtract.smoothBorder(this, mesh, iFaces);
  }

  extract() {
    return MaskingExtract.extract(this);
  }
}

export default Masking;
