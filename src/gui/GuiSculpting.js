// Sculpting panel facade: owns the panel state (selected tool,
// modal brush flags, tool-on-release, invert-sign) and delegates
// the algorithm clusters to dedicated modules, which receive this
// instance explicitly:
//
//   GuiSculptingBuild   menu construction (init)
//   GuiSculptingTool    tool switching, symmetry, invert release
//   GuiSculptingAlpha   alpha texture file import
//   GuiSculptingKeys    modifier overrides + key down/up dispatch
//   GuiSculptingModal   modal brush radius/intensity mouse gestures

import GuiSculptingBuild from 'gui/GuiSculptingBuild';
import GuiSculptingTool from 'gui/GuiSculptingTool';
import GuiSculptingAlpha from 'gui/GuiSculptingAlpha';
import GuiSculptingKeys from 'gui/GuiSculptingKeys';
import GuiSculptingModal from 'gui/GuiSculptingModal';

class GuiSculpting {

  constructor(guiParent, ctrlGui) {
    this._main = ctrlGui._main; // main application
    this._ctrlGui = ctrlGui; // main gui
    this._sculptManager = ctrlGui._main.getSculptManager(); // sculpting management
    this._toolOnRelease = -1; // tool to apply when the mouse or the key is released
    this._invertSign = false; // invert sign of tool (add/sub)

    this._modalBrushRadius = false; // modal brush radius change
    this._modalBrushIntensity = false; // modal brush intensity change

    // modal stuffs (not canvas based, because no 3D picking involved)
    this._lastPageX = 0;
    this._lastPageY = 0;
    // for modal radius
    this._refX = 0;
    this._refY = 0;

    this._menu = null;
    this._ctrlSculpt = null;
    this._ctrlSymmetry = null;
    this._ctrlContinuous = null;
    this._ctrlTitleCommon = null;
    this.init(guiParent);
  }

  init(guiParent) {
    return GuiSculptingBuild.init(this, guiParent);
  }

  onSymmetryChange(value) {
    return GuiSculptingTool.onSymmetryChange(this, value);
  }

  addEvents() {
    return GuiSculptingAlpha.addEvents(this);
  }

  removeEvents() {
    return GuiSculptingAlpha.removeEvents(this);
  }

  getSelectedTool() {
    return GuiSculptingTool.getSelectedTool(this);
  }

  releaseInvertSign() {
    return GuiSculptingTool.releaseInvertSign(this);
  }

  onChangeTool(newValue) {
    return GuiSculptingTool.onChangeTool(this, newValue);
  }

  loadAlpha(event) {
    return GuiSculptingAlpha.loadAlpha(this, event);
  }

  addAlphaOptions(opts) {
    return GuiSculptingTool.addAlphaOptions(this, opts);
  }

  updateMesh() {
    return GuiSculptingTool.updateMesh(this);
  }

  _startModalBrushRadius(x, y) {
    return GuiSculptingModal._startModalBrushRadius(this, x, y);
  }

  _checkModifierKey(event) {
    return GuiSculptingKeys._checkModifierKey(this, event);
  }

  onKeyDown(event) {
    return GuiSculptingKeys.onKeyDown(this, event);
  }

  onKeyUp(event) {
    return GuiSculptingKeys.onKeyUp(this, event);
  }

  onMouseUp(event) {
    return GuiSculptingModal.onMouseUp(this, event);
  }

  onMouseMove(event) {
    return GuiSculptingModal.onMouseMove(this, event);
  }

  onMouseOver(event) {
    return GuiSculptingModal.onMouseOver(this, event);
  }
}

export default GuiSculpting;
