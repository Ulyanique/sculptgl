// Sculpting panel construction: builds the yagui menu (tool
// combobox, per-tool controls via GuiSculptingTools, common
// symmetry/continuous checkboxes) and applies the initial tool.
//
// Extracted from GuiSculpting.js (which delegates to it).
// Takes the GuiSculpting instance as its first argument.

import TR from 'gui/GuiTR';
import Tools from 'editing/tools/Tools';
import GuiSculptingTools from 'gui/GuiSculptingTools';

function init(gui, guiParent) {
    var menu = gui._menu = guiParent.addMenu(TR('sculptTitle'));
    menu.open();

    menu.addTitle(TR('sculptTool'));

    // sculpt tool
    var optTools = [];
    for (var i = 0, nbTools = Tools.length; i < nbTools; ++i) {
      if (Tools[i]) optTools[i] = TR(Tools[i].uiName);
    }
    gui._ctrlSculpt = menu.addCombobox(TR('sculptTool'), gui._sculptManager.getToolIndex(), gui.onChangeTool.bind(gui), optTools);

    GuiSculptingTools.initGuiTools(gui._sculptManager, gui._menu, gui._main);

    gui._ctrlTitleCommon = menu.addTitle(TR('sculptCommon'));
    // symmetry
    gui._ctrlSymmetry = menu.addCheckbox(TR('sculptSymmetry'), gui._sculptManager._symmetry, gui.onSymmetryChange.bind(gui));
    // continuous
    gui._ctrlContinuous = menu.addCheckbox(TR('sculptContinuous'), gui._sculptManager, '_continuous');

    GuiSculptingTools.show(gui._sculptManager.getToolIndex());
    gui.addEvents();
    gui.onChangeTool(gui._sculptManager.getToolIndex());
    }

export default { init };
