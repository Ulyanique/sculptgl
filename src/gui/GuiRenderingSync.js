// Rendering panel UI sync: push current-mesh state into controls,
// per-shader visibility rules, control-value getters, wireframe key.
//
// Extracted from GuiRendering.js (which delegates to them).
// Every function takes the GuiRendering instance as its first argument.

import getOptionsURL from 'misc/getOptionsURL';
import Enums from 'misc/Enums';

function updateMesh(gui) {
    var mesh = gui._main.getMesh();
    if (!mesh) {
      gui._menu.setVisibility(false);
      return;
    }

    gui._menu.setVisibility(true);
    gui._ctrlShaders.setValue(mesh.getShaderType(), true);
    gui._ctrlFlatShading.setValue(mesh.getFlatShading(), true);
    gui._ctrlShowWireframe.setValue(mesh.getShowWireframe(), true);
    gui._ctrlMatcap.setValue(mesh.getMatcap(), true);
    gui._ctrlTransparency.setValue(100 - 100 * mesh.getOpacity(), true);
    gui._ctrlCurvature.setValue(20 * mesh.getCurvature(), true);
    gui.updateVisibility();
    }

function updateVisibility(gui) {
    var mesh = gui._main.getMesh();
    if (!mesh) return;
    var val = mesh.getShaderType();
    gui._ctrlMatcapTitle.setVisibility(val === Enums.Shader.MATCAP);
    gui._ctrlMatcap.setVisibility(val === Enums.Shader.MATCAP);
    gui._ctrlImportMatcap.setVisibility(val === Enums.Shader.MATCAP);

    gui._ctrlExposure.setVisibility(val === Enums.Shader.PBR);
    gui._ctrlEnvTitle.setVisibility(val === Enums.Shader.PBR);
    gui._ctrlEnv.setVisibility(val === Enums.Shader.PBR);

    gui._ctrlUV.setVisibility(val === Enums.Shader.UV);
    }

function getFlatShading(gui) {
    return gui._ctrlFlatShading.getValue();
    }

function getWireframe(gui) {
    return gui._ctrlShowWireframe.getValue();
    }

function getShaderName(gui) {
    return gui._ctrlShaders.getValue();
    }

function onKeyUp(gui, event) {
    if (getOptionsURL.getShortKey(event.which) === Enums.KeyAction.WIREFRAME && !event.ctrlKey)
      gui._ctrlShowWireframe.setValue(!gui._ctrlShowWireframe.getValue());
    }

export default { updateMesh, updateVisibility, getFlatShading, getWireframe, getShaderName, onKeyUp };
