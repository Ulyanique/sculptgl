// Rendering panel construction: builds the yagui menu controls.
//
// Extracted from GuiRendering.js (which delegates to it).
// Takes the GuiRendering instance as its first argument.

import TR from 'gui/GuiTR';
import RenderData from 'mesh/RenderData';
import Shader from 'render/ShaderLib';
import Enums from 'misc/Enums';

var ShaderMERGE = Shader[Enums.Shader.MERGE];
var ShaderPBR = Shader[Enums.Shader.PBR];
var ShaderMatcap = Shader[Enums.Shader.MATCAP];

function init(gui, guiParent) {
    var menu = gui._menu = guiParent.addMenu(TR('renderingTitle'));
    menu.close();

    // shader selection
    var optionsShaders = [];
    optionsShaders[Enums.Shader.MATCAP] = TR('renderingMatcap');
    optionsShaders[Enums.Shader.PBR] = TR('renderingPBR');
    optionsShaders[Enums.Shader.NORMAL] = TR('renderingNormal');
    optionsShaders[Enums.Shader.UV] = TR('renderingUV');
    menu.addTitle(TR('renderingShader'));
    gui._ctrlShaders = menu.addCombobox('', Enums.Shader.MATCAP, gui.onShaderChanged.bind(gui), optionsShaders);

    // flat shading
    gui._ctrlCurvature = menu.addSlider(TR('renderingCurvature'), 20, gui.onCurvatureChanged.bind(gui), 0, 100, 1);

    // filmic tonemapping
    gui._ctrlFilmic = menu.addCheckbox(TR('renderingFilmic'), ShaderMERGE.FILMIC, gui.onFilmic.bind(gui));

    // environments
    var optionEnvs = {};
    for (var i = 0, envs = ShaderPBR.environments, l = envs.length; i < l; ++i)
      optionEnvs[i] = envs[i].name;
    gui._ctrlEnvTitle = menu.addTitle(TR('renderingEnvironment'));
    gui._ctrlEnv = menu.addCombobox('', ShaderPBR.idEnv, gui.onEnvironmentChanged.bind(gui), optionEnvs);

    // matcap texture
    var optionMatcaps = {};
    for (var j = 0, mats = ShaderMatcap.matcaps, k = mats.length; j < k; ++j)
      optionMatcaps[j] = mats[j].name;
    gui._ctrlMatcapTitle = menu.addTitle(TR('renderingMaterial'));
    gui._ctrlMatcap = menu.addCombobox(TR('renderingMatcap'), 0, gui.onMatcapChanged.bind(gui), optionMatcaps);

    // matcap load
    gui._ctrlImportMatcap = menu.addButton(TR('renderingImportMatcap'), gui, 'importMatcap');

    // uv texture
    gui._ctrlUV = menu.addButton(TR('renderingImportUV'), gui, 'importTexture');

    gui._ctrlExposure = menu.addSlider(TR('renderingExposure'), 1, gui.onExposureChanged.bind(gui), 0, 5, 0.001);
    gui.onUpdateCtrlExposure();

    menu.addTitle(TR('renderingExtra'));
    gui._ctrlTransparency = menu.addSlider(TR('renderingTransparency'), 0.0, gui.onTransparencyChanged.bind(gui), 0, 100, 1);

    // flat shading
    gui._ctrlFlatShading = menu.addCheckbox(TR('renderingFlat'), false, gui.onFlatShading.bind(gui));

    // wireframe
    gui._ctrlShowWireframe = menu.addCheckbox(TR('renderingWireframe'), false, gui.onShowWireframe.bind(gui));
    if (RenderData.ONLY_DRAW_ARRAYS)
      gui._ctrlShowWireframe.setVisibility(false);

    gui.addEvents();
    }

export default { init };
