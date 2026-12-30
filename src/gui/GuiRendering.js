// Rendering panel facade: owns the panel state and delegates the
// algorithm clusters to dedicated modules, which receive this
// instance explicitly:
//
//   GuiRenderingBuild    menu construction (init)
//   GuiRenderingHandlers shader-state change handlers
//   GuiRenderingFiles    UV texture / matcap file imports
//   GuiRenderingSync     mesh -> control sync, visibility, getters

import GuiRenderingBuild from 'gui/GuiRenderingBuild';
import GuiRenderingHandlers from 'gui/GuiRenderingHandlers';
import GuiRenderingFiles from 'gui/GuiRenderingFiles';
import GuiRenderingSync from 'gui/GuiRenderingSync';

class GuiRendering {

  constructor(guiParent, ctrlGui) {
    this._main = ctrlGui._main; // main application

    // ui rendering
    this._menu = null; // ui menu
    this._ctrlFlatShadizfng = null; // flat shading controller
    this._ctrlShowWireframe = null; // wireframe controller
    this._ctrlShaders = null; // shaders controller
    this._ctrlMatcap = null; // matcap texzfture controller
    this._ctrlUV = null; // upload a texture

    this.init(guiParent);
  }

  init(guiParent) {
    return GuiRenderingBuild.init(this, guiParent);
  }

  onFilmic(val) {
    return GuiRenderingHandlers.onFilmic(this, val);
  }

  onCurvatureChanged(val) {
    return GuiRenderingHandlers.onCurvatureChanged(this, val);
  }

  onEnvironmentChanged(val) {
    return GuiRenderingHandlers.onEnvironmentChanged(this, val);
  }

  onUpdateCtrlExposure() {
    return GuiRenderingHandlers.onUpdateCtrlExposure(this);
  }

  onExposureChanged(val) {
    return GuiRenderingHandlers.onExposureChanged(this, val);
  }

  onTransparencyChanged(val) {
    return GuiRenderingHandlers.onTransparencyChanged(this, val);
  }

  onShaderChanged(val) {
    return GuiRenderingHandlers.onShaderChanged(this, val);
  }

  onMatcapChanged(value) {
    return GuiRenderingHandlers.onMatcapChanged(this, value);
  }

  onFlatShading(bool) {
    return GuiRenderingHandlers.onFlatShading(this, bool);
  }

  onShowWireframe(bool) {
    return GuiRenderingHandlers.onShowWireframe(this, bool);
  }

  addEvents() {
    return GuiRenderingFiles.addEvents(this);
  }

  removeEvents() {
    return GuiRenderingFiles.removeEvents(this);
  }

  updateMesh() {
    return GuiRenderingSync.updateMesh(this);
  }

  updateVisibility() {
    return GuiRenderingSync.updateVisibility(this);
  }

  getFlatShading() {
    return GuiRenderingSync.getFlatShading(this);
  }

  getWireframe() {
    return GuiRenderingSync.getWireframe(this);
  }

  getShaderName() {
    return GuiRenderingSync.getShaderName(this);
  }

  importTexture() {
    return GuiRenderingFiles.importTexture();
  }

  loadTextureUV(event) {
    return GuiRenderingFiles.loadTextureUV(this, event);
  }

  loadMatcap(event) {
    return GuiRenderingFiles.loadMatcap(this, event);
  }

  importMatcap() {
    return GuiRenderingFiles.importMatcap();
  }

  onKeyUp(event) {
    return GuiRenderingSync.onKeyUp(this, event);
  }
}

export default GuiRendering;
