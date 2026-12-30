// Sculpting panel tool state: tool switching (widget show/hide,
// continuous/symmetry visibility), symmetry toggle, invert-sign
// release, alpha option fan-out, menu visibility sync.
//
// Extracted from GuiSculpting.js (which delegates to them).
// Every function takes the GuiSculpting instance as its first argument.

import Enums from 'misc/Enums';
import GuiSculptingTools from 'gui/GuiSculptingTools';

var GuiTools = GuiSculptingTools.tools;

function onSymmetryChange(gui, value) {
    gui._sculptManager._symmetry = value;
    gui._main.render();
    }

function getSelectedTool(gui) {
    return gui._ctrlSculpt.getValue();
    }

function releaseInvertSign(gui) {
    if (!gui._invertSign)
      return;
    gui._invertSign = false;
    var tool = GuiTools[gui.getSelectedTool()];
    if (tool.toggleNegative)
      tool.toggleNegative();
    }

function onChangeTool(gui, newValue) {
    GuiSculptingTools.hide(gui._sculptManager.getToolIndex());
    gui._sculptManager.setToolIndex(newValue);
    GuiSculptingTools.show(newValue);

    var showContinuous = gui._sculptManager.canBeContinuous() === true;
    gui._ctrlContinuous.setVisibility(showContinuous);

    var showSym = newValue !== Enums.Tools.TRANSFORM;
    gui._ctrlSymmetry.setVisibility(showSym);

    gui._ctrlTitleCommon.setVisibility(showContinuous || showSym);

    gui._main.getPicking().updateLocalAndWorldRadius2();
    }

function addAlphaOptions(gui, opts) {
    for (var i = 0, nbTools = GuiTools.length; i < nbTools; ++i) {
      var gTool = GuiTools[i];
      if (gTool && gTool._ctrlAlpha) gTool._ctrlAlpha.addOptions(opts);
    }
    }

function updateMesh(gui) {
    gui._menu.setVisibility(!!gui._main.getMesh());
    }

export default { onSymmetryChange, getSelectedTool, releaseInvertSign, onChangeTool, addAlphaOptions, updateMesh };
