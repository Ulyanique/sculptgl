// Topology panel remeshing: R-key shortcut, shared remesh
// resolution sync, and the voxel (surface nets) / manifold
// (marching cubes) remesh dispatch over the selected meshes.
//
// Extracted from GuiTopology.js (which delegates to them).
// Every function takes the GuiMultiresolution instance as its first argument.

import Remesh from 'editing/Remesh';
import MeshDynamic from 'mesh/dynamic/MeshDynamic';
import getOptionsURL from 'misc/getOptionsURL';
import Enums from 'misc/Enums';

function onKeyUp(gui, event) {
    if (event.handled === true)
      return;

    var shk = getOptionsURL.getShortKey(event.which);
    event.stopPropagation();

    if (shk === Enums.KeyAction.REMESH) {
      gui.remesh();
    }
    }

function remeshResolution(gui, val) {
    Remesh.RESOLUTION = val;
    gui._ctrlRes1.setValue(val, true);
    gui._ctrlRes2.setValue(val, true);
    }

function remesh(gui, manifold) {
    var main = gui._main;
    var mesh = main.getMesh();
    if (!mesh)
      return;

    // Remeshing is asynchronous now: ignore repeat triggers
    // while a job is in flight (the mesh set changes on resolve).
    if (gui._remeshing)
      return;
    gui._remeshing = true;

    var wasDynamic = mesh.isDynamic;

    var meshes = main.getMeshes();
    var selMeshes = main.getSelectedMeshes().slice();
    for (var i = 0, l = selMeshes.length; i < l; ++i) {
      var sel = selMeshes[i];
      meshes.splice(main.getIndexMesh(sel), 1);
      selMeshes[i] = gui.convertToStaticMesh(sel);
      if (sel === mesh)
        mesh = selMeshes[i];
    }

    // Voxel compute runs in a Web Worker (Remesh.remeshAsync
    // falls back to synchronous compute on any worker failure);
    // scene/state updates stay on the main thread once resolved.
    return Remesh.remeshAsync(selMeshes, mesh, manifold).then(function (newMesh) {
      gui._remeshing = false;
      if (wasDynamic) newMesh = new MeshDynamic(newMesh);
      main.getStateManager().pushStateAddRemove(newMesh, main.getSelectedMeshes().slice());
      main.getMeshes().push(newMesh);
      main.setMesh(newMesh);
    }, function (err) {
      gui._remeshing = false;
      console.error(err);
    });
    }

function remeshMC(gui) {
    gui.remesh(true);
    }

export default { onKeyUp, remeshResolution, remesh, remeshMC };
