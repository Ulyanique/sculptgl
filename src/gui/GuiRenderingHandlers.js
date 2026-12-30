// Rendering panel shader-state handlers: shader selection (with the
// UV warning), matcap/environment/exposure/transparency/flat/
// wireframe/curvature/filmic changes, fanned out to selected meshes.
//
// Extracted from GuiRendering.js (which delegates to them).
// Every function takes the GuiRendering instance as its first argument.

import Shader from 'render/ShaderLib';
import Enums from 'misc/Enums';

var ShaderMERGE = Shader[Enums.Shader.MERGE];
var ShaderPBR = Shader[Enums.Shader.PBR];

function onFilmic(gui, val) {
    ShaderMERGE.FILMIC = val;
    gui._main.render();
    }

function onCurvatureChanged(gui, val) {
    if (!gui._main.getMesh()) return;
    gui._main.getMesh().setCurvature(val / 20.0);
    gui._main.render();
    }

function onEnvironmentChanged(gui, val) {
    ShaderPBR.idEnv = val;
    gui.onUpdateCtrlExposure();
    gui._main.render();
    }

function onUpdateCtrlExposure(gui) {
    gui._ctrlExposure.setValue(ShaderPBR.environments[ShaderPBR.idEnv].exposure);
    }

function onExposureChanged(gui, val) {
    ShaderPBR.exposure = val;
    gui._main.render();
    }

function onTransparencyChanged(gui, val) {
    var meshes = gui._main.getSelectedMeshes();
    for (var i = 0, nb = meshes.length; i < nb; ++i) {
      meshes[i].setOpacity(1.0 - val / 100.0);
    }
    gui._main.render();
    }

function onShaderChanged(gui, val) {
    var main = gui._main;

    var warning = false;
    var meshes = gui._main.getSelectedMeshes();
    for (var i = 0, nb = meshes.length; i < nb; ++i) {
      var mesh = meshes[i];

      if (mesh) {
        if (val === Enums.Shader.UV && !mesh.hasUV()) {
          if (!warning)
            window.alert('No UV on the mesh.');
          warning = true;
        } else {
          mesh.setShaderType(val);
          main.render();
        }
        if (warning)
          gui.updateMesh();
      }
    }

    gui.updateVisibility();
    }

function onMatcapChanged(gui, value) {
    var meshes = gui._main.getSelectedMeshes();
    for (var i = 0, nb = meshes.length; i < nb; ++i) {
      var mesh = meshes[i];
      if (mesh.getShaderType() !== Enums.Shader.MATCAP)
        mesh.setShaderType(Enums.Shader.MATCAP);
      mesh.setMatcap(value);
    }
    gui._main.render();
    }

function onFlatShading(gui, bool) {
    var meshes = gui._main.getSelectedMeshes();
    for (var i = 0, nb = meshes.length; i < nb; ++i) {
      meshes[i].setFlatShading(bool);
    }
    gui._main.render();
    }

function onShowWireframe(gui, bool) {
    var meshes = gui._main.getSelectedMeshes();
    for (var i = 0, nb = meshes.length; i < nb; ++i) {
      meshes[i].setShowWireframe(bool);
    }
    gui._main.render();
    }

export default { onFilmic, onCurvatureChanged, onEnvironmentChanged, onUpdateCtrlExposure, onExposureChanged, onTransparencyChanged, onShaderChanged, onMatcapChanged, onFlatShading, onShowWireframe };
