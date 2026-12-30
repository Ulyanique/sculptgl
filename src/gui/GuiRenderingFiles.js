// Rendering panel file inputs: hidden-input change listeners and
// UV-texture / matcap image loading (FileReader/Image pipelines).
//
// Extracted from GuiRendering.js (which delegates to them).
// Every function takes the GuiRendering instance as its first argument.

import Shader from 'render/ShaderLib';
import Enums from 'misc/Enums';

var ShaderUV = Shader[Enums.Shader.UV];
var ShaderMatcap = Shader[Enums.Shader.MATCAP];

function addEvents(gui) {
    var cbLoadTex = gui.loadTextureUV.bind(gui);
    var cbLoadMatcap = gui.loadMatcap.bind(gui);
    document.getElementById('textureopen').addEventListener('change', cbLoadTex, false);
    document.getElementById('matcapopen').addEventListener('change', cbLoadMatcap, false);

    gui.removeCallback = function () {
      document.getElementById('textureopen').removeEventListener('change', cbLoadTex, false);
      document.getElementById('matcapopen').removeEventListener('change', cbLoadMatcap, false);
    };
    }

function removeEvents(gui) {
    if (gui.removeCallback) gui.removeCallback();
    }

function importTexture() {
    document.getElementById('textureopen').click();
    }

function loadTextureUV(gui, event) {
    if (event.target.files.length === 0)
      return;

    var file = event.target.files[0];
    if (!file.type.match('image.*'))
      return;

    var reader = new FileReader();
    var main = gui._main;
    reader.onload = function (evt) {
      // urk...
      ShaderUV.texture0 = undefined;
      ShaderUV.texPath = evt.target.result;
      main.render();
    };

    document.getElementById('textureopen').value = '';
    reader.readAsDataURL(file);
    }

function loadMatcap(gui, event) {
    if (event.target.files.length === 0)
      return;

    var file = event.target.files[0];
    if (!file.type.match('image.*'))
      return;

    var reader = new FileReader();
    var main = gui._main;
    var ctrl = gui._ctrlMatcap;

    reader.onload = function (evt) {
      var img = new Image();
      img.src = evt.target.result;

      img.onload = function () {
        var idMatcap = ShaderMatcap.matcaps.length;
        ShaderMatcap.matcaps.push({
          name: file.name
        });

        ShaderMatcap.createTexture(main._gl, img, idMatcap);

        var entry = {};
        entry[idMatcap] = file.name;
        ctrl.addOptions(entry);
        ctrl.setValue(idMatcap);

        main.render();
      };
    };

    document.getElementById('matcapopen').value = '';
    reader.readAsDataURL(file);
    }

function importMatcap() {
    document.getElementById('matcapopen').click();
    }

export default { addEvents, removeEvents, importTexture, loadTextureUV, loadMatcap, importMatcap };
