// Multimesh level-stack bookkeeping: selection, push/pop/shift,
// delete lower/higher, mesh lookup.
//
// Extracted from Multimesh.js (which delegates to these functions).
// Every function takes the multimesh as its first argument.

function getCurrentMesh(multimesh) {
    return multimesh._meshes[multimesh._sel];
    }

function setSelection(multimesh, sel) {
    multimesh._sel = sel;
    multimesh.setMeshData(multimesh.getCurrentMesh().getMeshData());
    }

function findIndexFromMesh(multimesh, mesh) {
    var meshes = multimesh._meshes;
    for (var i = 0, l = meshes.length; i < l; ++i) {
      if (mesh === meshes[i])
        return i;
    }
    }

function selectMesh(multimesh, mesh) {
    var val = multimesh.findIndexFromMesh(mesh);
    multimesh.selectResolution(val);
    }

function selectResolution(multimesh, sel) {
    while (multimesh._sel > sel) {
      multimesh.lowerLevel();
    }
    while (multimesh._sel < sel) {
      multimesh.higherLevel();
    }
    }

function pushMesh(multimesh, mesh) {
    multimesh._meshes.push(mesh);
    multimesh.setSelection(multimesh._meshes.length - 1);
    multimesh.updateResolution();
    }

function unshiftMesh(multimesh, mesh) {
    multimesh._meshes.unshift(mesh);
    multimesh.setSelection(1);
    multimesh.lowerLevel();
    }

function popMesh(multimesh) {
    multimesh._meshes.pop();
    multimesh.setSelection(multimesh._meshes.length - 1);
    multimesh.updateResolution();
    }

function shiftMesh(multimesh) {
    multimesh._meshes.shift();
    multimesh.setSelection(0);
    multimesh.updateResolution();
    }

function deleteLower(multimesh) {
    multimesh._meshes.splice(0, multimesh._sel);
    multimesh.setSelection(0);
    }

function deleteHigher(multimesh) {
    multimesh._meshes.splice(multimesh._sel + 1);
    }

export default { getCurrentMesh, setSelection, findIndexFromMesh, selectMesh, selectResolution, pushMesh, unshiftMesh, popMesh, shiftMesh, deleteLower, deleteHigher };
