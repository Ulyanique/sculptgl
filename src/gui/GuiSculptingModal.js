// Sculpting panel modal brush gestures: radius modal anchoring,
// tool-on-release restore on mouse-up, and mouse-move/over handling
// for the modal radius and intensity adjustments.
//
// Extracted from GuiSculpting.js (which delegates to them).
// Every function takes the GuiSculpting instance as its first argument.

import GuiSculptingTools from 'gui/GuiSculptingTools';

var GuiTools = GuiSculptingTools.tools;

function _startModalBrushRadius(gui, x, y) {
    gui._refX = x;
    gui._refY = y;
    var cur = GuiTools[gui.getSelectedTool()];
    if (cur._ctrlRadius) {
      var rad = cur._ctrlRadius.getValue();
      gui._refX -= rad;
      gui._main.getSculptManager().getSelection().setOffsetX(-rad * gui._main.getPixelRatio());
      gui._main.renderSelectOverRtt();
    }
    }

function onMouseUp(gui, event) {
    if (gui._toolOnRelease !== -1 && !event.ctrlKey && !event.shiftKey) {
      gui.releaseInvertSign();
      gui._ctrlSculpt.setValue(gui._toolOnRelease);
      gui._toolOnRelease = -1;
    }
    }

function onMouseMove(gui, event) {
    var wid = GuiTools[gui.getSelectedTool()];

    if (gui._modalBrushRadius && wid._ctrlRadius) {
      var dx = event.pageX - gui._refX;
      var dy = event.pageY - gui._refY;
      wid._ctrlRadius.setValue(Math.sqrt(dx * dx + dy * dy));
      gui._main.renderSelectOverRtt();
    }

    if (gui._modalBrushIntensity && wid._ctrlIntensity) {
      wid._ctrlIntensity.setValue(wid._ctrlIntensity.getValue() + event.pageX - gui._lastPageX);
    }

    gui._lastPageX = event.pageX;
    gui._lastPageY = event.pageY;
    }

function onMouseOver(gui, event) {
    if (gui._modalBrushRadius)
      gui._startModalBrushRadius(event.pageX, event.pageY);
    }

export default { _startModalBrushRadius, onMouseUp, onMouseMove, onMouseOver };
