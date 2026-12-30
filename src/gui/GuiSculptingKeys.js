// Sculpting panel keyboard handling: modifier-key tool overrides
// (Shift→Smooth, Ctrl→Masking, Alt→invert sign) and the key
// down/up dispatch (tool shortcuts, delete, modal radius/intensity
// start/end, negative, paint picker).
//
// Extracted from GuiSculpting.js (which delegates to them).
// Every function takes the GuiSculpting instance as its first argument.

import Enums from 'misc/Enums';
import Tools from 'editing/tools/Tools';
import getOptionsURL from 'misc/getOptionsURL';
import GuiSculptingTools from 'gui/GuiSculptingTools';

var GuiTools = GuiSculptingTools.tools;

function _checkModifierKey(gui, event) {
    var selectedTool = gui.getSelectedTool();

    if (gui._main._action === Enums.Action.NOTHING) {
      if (event.shiftKey && !event.altKey && !event.ctrlKey) {
        // smoothing on shift key
        if (selectedTool !== Enums.Tools.SMOOTH) {
          gui._toolOnRelease = selectedTool;
          gui._ctrlSculpt.setValue(Enums.Tools.SMOOTH);
        }
      }
      if (event.ctrlKey && !event.shiftKey && !event.altKey) {
        // masking on ctrl key
        if (selectedTool !== Enums.Tools.MASKING) {
          gui._toolOnRelease = selectedTool;
          gui._ctrlSculpt.setValue(Enums.Tools.MASKING);
        }
      }
    }
    if (event.altKey) {
      // invert sign on alt key
      if (gui._invertSign || event.shiftKey) return true;
      gui._invertSign = true;
      var curTool = GuiTools[selectedTool];
      if (curTool.toggleNegative)
        curTool.toggleNegative();
      return true;
    }
    return false;
    }

function onKeyDown(gui, event) {
    if (event.handled === true)
      return;

    var main = gui._main;
    var shk = getOptionsURL.getShortKey(event.which);
    event.stopPropagation();

    if (!main._focusGui || shk === Enums.KeyAction.RADIUS || shk === Enums.KeyAction.INTENSITY)
      event.preventDefault();

    event.handled = true;
    if (gui._checkModifierKey(event))
      return;

    if (main._action !== Enums.Action.NOTHING)
      return;

    if (shk !== undefined && Tools[shk])
      return gui._ctrlSculpt.setValue(shk);

    var cur = GuiTools[gui.getSelectedTool()];

    switch (shk) {
    case Enums.KeyAction.DELETE:
      main.deleteCurrentSelection();
      break;
    case Enums.KeyAction.INTENSITY:
      gui._modalBrushIntensity = main._focusGui = true;
      break;
    case Enums.KeyAction.RADIUS:
      if (!gui._modalBrushRadius) gui._startModalBrushRadius(gui._lastPageX, gui._lastPageY);
      gui._modalBrushRadius = main._focusGui = true;
      break;
    case Enums.KeyAction.NEGATIVE:
      if (cur.toggleNegative) cur.toggleNegative();
      break;
    case Enums.KeyAction.PICKER:
      var ctrlPicker = cur._ctrlPicker;
      if (ctrlPicker && !ctrlPicker.getValue()) ctrlPicker.setValue(true);
      break;
    default:
      event.handled = false;
    }
    }

function onKeyUp(gui, event) {
    var releaseTool = gui._main._action === Enums.Action.NOTHING && gui._toolOnRelease !== -1 && !event.ctrlKey && !event.shiftKey;
    if (!event.altKey || releaseTool)
      gui.releaseInvertSign();

    if (releaseTool) {
      gui._ctrlSculpt.setValue(gui._toolOnRelease);
      gui._toolOnRelease = -1;
    }

    var main = gui._main;
    switch (getOptionsURL.getShortKey(event.which)) {
    case Enums.KeyAction.RADIUS:
      gui._modalBrushRadius = main._focusGui = false;
      var selRadius = gui._main.getSculptManager().getSelection();
      selRadius.setOffsetX(0.0);
      event.pageX = gui._lastPageX;
      event.pageY = gui._lastPageY;
      main.setMousePosition(event);
      main.getPicking().intersectionMouseMeshes();
      main.renderSelectOverRtt();
      break;
    case Enums.KeyAction.PICKER:
      var cur = GuiTools[gui.getSelectedTool()];
      var ctrlPicker = cur._ctrlPicker;
      if (ctrlPicker && ctrlPicker.getValue()) ctrlPicker.setValue(false);
      break;
    case Enums.KeyAction.INTENSITY:
      gui._modalBrushIntensity = main._focusGui = false;
      break;
    }
    }

export default { _checkModifierKey, onKeyDown, onKeyUp };
