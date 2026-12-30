import MeshResolution from 'mesh/multiresolution/MeshResolution';
import Subdivision from 'editing/Subdivision';
import Reversion from 'editing/Reversion';

// Multimesh level navigation: add/reverse levels, lower/higher
// analysis-synthesis walks, low-render index selection.
//
// Extracted from Multimesh.js (which delegates to these functions).
// Every function takes the multimesh as its first argument.

function addLevel(multimesh) {
    if ((multimesh._meshes.length - 1) !== multimesh._sel)
      return multimesh.getCurrentMesh();

    var nbFaces = multimesh.getCurrentMesh().getNbFaces();
    var strTimer = 'addLevel : ' + nbFaces + ' -> ' + nbFaces * 4;
    console.time(strTimer);

    var baseMesh = multimesh.getCurrentMesh();
    var newMesh = new MeshResolution(baseMesh);
    baseMesh.setVerticesMapping(undefined);

    Subdivision.fullSubdivision(baseMesh, newMesh);
    newMesh.initTopology();

    multimesh.pushMesh(newMesh);
    multimesh.initRender();

    console.timeEnd(strTimer);

    return newMesh;
    }

function computeReverse(multimesh) {
    if (multimesh._sel !== 0)
      return multimesh.getCurrentMesh();

    var baseMesh = multimesh.getCurrentMesh();
    var newMesh = new MeshResolution(baseMesh);

    var status = Reversion.computeReverse(baseMesh, newMesh);
    if (!status)
      return;

    newMesh.initTopology();

    multimesh.unshiftMesh(newMesh);
    multimesh.initRender();
    return newMesh;
    }

function lowerLevel(multimesh) {
    if (multimesh._sel === 0)
      return multimesh._meshes[0];

    multimesh._meshes[multimesh._sel - 1].lowerAnalysis(multimesh.getCurrentMesh());
    multimesh.setSelection(multimesh._sel - 1);
    multimesh.updateResolution();

    return multimesh.getCurrentMesh();
    }

function higherLevel(multimesh) {
    if (multimesh._sel === multimesh._meshes.length - 1)
      return multimesh.getCurrentMesh();

    multimesh._meshes[multimesh._sel + 1].higherSynthesis(multimesh.getCurrentMesh());
    multimesh.setSelection(multimesh._sel + 1);
    multimesh.updateResolution();

    return multimesh.getCurrentMesh();
    }

function updateResolution(multimesh) {
    multimesh.updateGeometry();
    multimesh.updateDuplicateColorsAndMaterials();
    multimesh.updateBuffers();

    var mesh = multimesh._meshes[multimesh.getLowIndexRender()];
    multimesh._indexBuffer.update(mesh.getTriangles());
    multimesh._wireframeBuffer.update(mesh.getWireframe());
    }

function getLowIndexRender(multimesh) {
    var limit = 500000;
    var sel = multimesh._sel;
    while (sel >= 0) {
      var mesh = multimesh._meshes[sel];
      // we disable low rendering for lower resolution mesh with
      // an index indirection for even vertices
      if (mesh.getEvenMapping() === true)
        return sel === multimesh._sel ? sel : sel + 1;
      if (mesh.getNbTriangles() < limit)
        return sel;
      --sel;
    }
    return 0;
    }

export default { addLevel, computeReverse, lowerLevel, higherLevel, updateResolution, getLowIndexRender };
