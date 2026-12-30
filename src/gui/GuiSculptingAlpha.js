// Sculpting panel alpha-texture import: hidden-input events and
// the FileReader/Image load pipeline.
//
// Extracted from GuiSculpting.js (which delegates to them).
// Every function takes the GuiSculpting instance as its first argument.

import GuiSculptingTools from 'gui/GuiSculptingTools';

var GuiTools = GuiSculptingTools.tools;

function addEvents(gui) {
    var cbLoadAlpha = gui.loadAlpha.bind(gui);
    document.getElementById('alphaopen').addEventListener('change', cbLoadAlpha, false);
    gui.removeCallback = function () {
      document.getElementById('alphaopen').removeEventListener('change', cbLoadAlpha, false);
    };
    }

function removeEvents(gui) {
    if (gui.removeCallback) gui.removeCallback();
    }

function loadAlpha(gui, event) {
    if (event.target.files.length === 0)
      return;

    var file = event.target.files[0];
    if (!file.type.match('image.*'))
      return;

    var reader = new FileReader();
    var main = gui._main;
    var tool = GuiTools[gui._sculptManager.getToolIndex()];

    reader.onload = function (evt) {
      var img = new Image();
      img.src = evt.target.result;
      img.onload = main.onLoadAlphaImage.bind(main, img, file.name || 'new alpha', tool);
    };

    document.getElementById('alphaopen').value = '';
    reader.readAsDataURL(file);
    }

export default { addEvents, removeEvents, loadAlpha };
