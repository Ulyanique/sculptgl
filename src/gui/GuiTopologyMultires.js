// Topology panel multiresolution operations: multimesh detection
// and wrapping, subdivide/reverse, delete lower/higher levels,
// resolution-slider enable matrix + sync, and panel update.
//
// Extracted from GuiTopology.js (which delegates to them).
// Every function takes the GuiMultiresolution instance as its first argument.

import TR from 'gui/GuiTR';
import Multimesh from 'mesh/multiresolution/Multimesh';
import StateMultiresolution from 'states/StateMultiresolution';

function isMultimesh(gui, mesh) {
    return !!(mesh && mesh._meshes);
    }

function convertToMultimesh(gui, mesh) {
    if (gui.isMultimesh(mesh))
      return mesh;
    var multimesh = new Multimesh(gui.convertToStaticMesh(mesh));
    return multimesh;
    }

function subdivide(gui) {
    var main = gui._main;
    var mesh = main.getMesh();
    if (!mesh)
      return;

    var mul = gui.convertToMultimesh(mesh);
    if (mul._sel !== mul._meshes.length - 1) {
      window.alert(TR('multiresSelectHighest'));
      return;
    }

    if (mul.getNbTriangles() > 400000) {
      if (!window.confirm(TR('multiresWarnBigMesh', mul.getNbFaces() * 4))) {
        return;
      }
    }

    if (mesh !== mul) {
      main.replaceMesh(mesh, mul);
      main.getStateManager().pushStateAddRemove(mul, mesh, true);
    }

    main.getStateManager().pushState(new StateMultiresolution(main, mul, StateMultiresolution.SUBDIVISION));
    mul.addLevel();
    main.setMesh(mul);
    main.render();
    }

function reverse(gui) {
    var main = gui._main;
    var mesh = main.getMesh();
    if (!mesh)
      return;

    var mul = gui.convertToMultimesh(mesh);
    if (mul._sel !== 0) {
      window.alert(TR('multiresSelectLowest'));
      return;
    }

    var stateRes = new StateMultiresolution(main, mul, StateMultiresolution.REVERSION);
    var newMesh = mul.computeReverse();
    if (!newMesh) {
      window.alert(TR('multiresNotReversible'));
      return;
    }

    if (mesh !== mul) {
      main.replaceMesh(mesh, mul);
      main.getStateManager().pushStateAddRemove(mul, mesh, true);
    }

    main.getStateManager().pushState(stateRes);
    main.setMesh(mul);
    main.render();
    }

function deleteLower(gui) {
    var main = gui._main;
    var mul = main._mesh;
    if (!gui.isMultimesh(mul) || mul._sel === 0) {
      window.alert(TR('multiresNoLower'));
      return;
    }

    main.getStateManager().pushState(new StateMultiresolution(main, mul, StateMultiresolution.DELETE_LOWER));
    mul.deleteLower();
    gui.updateMeshResolution();
    }

function deleteHigher(gui) {
    var main = gui._main;
    var mul = main.getMesh();
    if (!gui.isMultimesh(mul) || mul._sel === mul._meshes.length - 1) {
      window.alert(TR('multiresNoHigher'));
      return;
    }

    main.getStateManager().pushState(new StateMultiresolution(main, mul, StateMultiresolution.DELETE_HIGHER));
    mul.deleteHigher();
    gui.updateMeshResolution();
    }

function onResolutionChanged(gui, value) {
    var uiRes = value - 1;
    var main = gui._main;
    var multimesh = main.getMesh();
    if (!multimesh) return;
    var isMulti = gui.isMultimesh(multimesh);
    var isLast = isMulti && multimesh._meshes.length - 1 === uiRes;

    gui._ctrlReverse.setEnable(!isMulti || uiRes === 0);
    gui._ctrlSubdivide.setEnable(!isMulti || isLast);
    gui._ctrlDelLower.setEnable(isMulti && uiRes !== 0);
    gui._ctrlDelHigher.setEnable(isMulti && !isLast);

    if (!isMulti || multimesh._sel === uiRes)
      return;

    main.getStateManager().pushState(new StateMultiresolution(main, multimesh, StateMultiresolution.SELECTION));
    multimesh.selectResolution(uiRes);
    gui._ctrlGui.updateMeshInfo();
    main.render();
    }

function updateMeshResolution(gui) {
    var multimesh = gui._main.getMesh();
    if (!multimesh || !gui.isMultimesh(multimesh)) {
      gui._ctrlResolution.setMax(1);
      gui._ctrlResolution.setValue(0);
      return;
    }
    gui._ctrlResolution.setMax(multimesh._meshes.length);
    gui._ctrlResolution.setValue(multimesh._sel + 1);
    }

function updateMesh(gui) {
    if (!gui._main.getMesh()) {
      gui._menu.setVisibility(false);
      return;
    }
    gui._menu.setVisibility(true);
    gui.updateMeshResolution();
    var bool = gui._main.getMesh().isDynamic;
    gui.updateDynamicVisibility(bool);
    gui._ctrlDynamic.setValue(bool, true);
    }

export default { isMultimesh, convertToMultimesh, subdivide, reverse, deleteLower, deleteHigher, onResolutionChanged, updateMeshResolution, updateMesh };
