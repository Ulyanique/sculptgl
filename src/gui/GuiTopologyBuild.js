// Topology panel construction: builds the yagui menu (multires
// resolution slider + dual buttons, voxel/MC remesh sections,
// dynamic topology section).
//
// Extracted from GuiTopology.js (which delegates to it).
// Takes the GuiMultiresolution instance as its first argument.

import TR from 'gui/GuiTR';
import Remesh from 'editing/Remesh';
import MeshDynamic from 'mesh/dynamic/MeshDynamic';

function init(gui, guiParent) {
    var menu = gui._menu = guiParent.addMenu(TR('topologyTitle'));
    menu.close();

    // multires
    menu.addTitle(TR('multiresTitle'));
    gui._ctrlResolution = menu.addSlider(TR('multiresResolution'), 1, gui.onResolutionChanged.bind(gui), 1, 1, 1);
    var dual = menu.addDualButton(TR('multiresReverse'), TR('multiresSubdivide'), gui, gui, 'reverse', 'subdivide');
    gui._ctrlReverse = dual[0];
    gui._ctrlSubdivide = dual[1];
    dual = gui._dualButtonDel = menu.addDualButton(TR('multiresDelLower'), TR('multiresDelHigher'), gui, gui, 'deleteLower', 'deleteHigher');
    gui._ctrlDelLower = dual[0];
    gui._ctrlDelHigher = dual[1];
    gui._ctrlDelLower.domButton.style.background = gui._ctrlDelHigher.domButton.style.background = 'rgba(230,53,59,0.35)';

    var cbResolution = gui.remeshResolution.bind(gui);

    // surface nets remeshing
    menu.addTitle(TR('remeshTitle'));
    gui._ctrlRes1 = menu.addSlider(TR('remeshResolution'), Remesh.RESOLUTION, cbResolution, 8, 400, 1);
    menu.addCheckbox(TR('remeshBlock'), Remesh, 'BLOCK');
    menu.addButton(TR('remeshRemesh'), gui, 'remesh', 'R');

    // marching cube remeshing
    menu.addTitle(TR('remeshTitleMC'));
    gui._ctrlRes2 = menu.addSlider(TR('remeshResolution'), Remesh.RESOLUTION, cbResolution, 8, 400, 1);
    menu.addCheckbox(TR('remeshSmoothingMC'), Remesh, 'SMOOTHING');
    menu.addButton(TR('remeshRemeshMC'), gui, 'remeshMC');

    // dynamic
    menu.addTitle(TR('dynamicTitle'));
    gui._ctrlDynamic = menu.addCheckbox(TR('dynamicActivated'), false, gui.dynamicToggleActivate.bind(gui));
    gui._ctrlDynSubd = menu.addSlider(TR('dynamicSubdivision'), MeshDynamic, 'SUBDIVISION_FACTOR', 0, 100, 1);
    gui._ctrlDynDec = menu.addSlider(TR('dynamicDecimation'), MeshDynamic, 'DECIMATION_FACTOR', 0, 100, 1);
    gui._ctrlDynLin = menu.addCheckbox(TR('dynamicLinear'), MeshDynamic, 'LINEAR');
    gui.updateDynamicVisibility(false);
    }

export default { init };
