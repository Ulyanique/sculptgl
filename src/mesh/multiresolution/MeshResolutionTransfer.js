import Subdivision from 'editing/Subdivision';

function higherSynthesis(mesh, meshDown) {
    meshDown.computePartialSubdivision(mesh.getVertices(), mesh.getColors(), mesh.getMaterials(), mesh.getNbVertices());
    mesh.applyDetails();
    }

function lowerAnalysis(mesh, meshUp) {
    mesh.copyDataFromHigherRes(meshUp);
    var nbVertices = meshUp.getNbVertices();
    var subdVerts = new Float32Array(nbVertices * 3);
    var subdColors = new Float32Array(nbVertices * 3);
    var subdMaterials = new Float32Array(nbVertices * 3);

    mesh.computePartialSubdivision(subdVerts, subdColors, subdMaterials, nbVertices);
    meshUp.computeDetails(subdVerts, subdColors, subdMaterials, nbVertices);
    }

function copyDataFromHigherRes(mesh, meshUp) {
    var vArDown = mesh.getVertices();
    var cArDown = mesh.getColors();
    var mArDown = mesh.getMaterials();
    var nbVertices = mesh.getNbVertices();
    var vArUp = meshUp.getVertices();
    var cArUp = meshUp.getColors();
    var mArUp = meshUp.getMaterials();

    if (mesh.getEvenMapping() === false) {
      vArDown.set(vArUp.subarray(0, nbVertices * 3));
      cArDown.set(cArUp.subarray(0, nbVertices * 3));
      mArDown.set(mArUp.subarray(0, nbVertices * 3));
    } else {
      var vertMap = mesh.getVerticesMapping();
      for (var i = 0; i < nbVertices; ++i) {
        var id = i * 3;
        var idUp = vertMap[i] * 3;
        vArDown[id] = vArUp[idUp];
        vArDown[id + 1] = vArUp[idUp + 1];
        vArDown[id + 2] = vArUp[idUp + 2];
        cArDown[id] = cArUp[idUp];
        cArDown[id + 1] = cArUp[idUp + 1];
        cArDown[id + 2] = cArUp[idUp + 2];
        mArDown[id] = mArUp[idUp];
        mArDown[id + 1] = mArUp[idUp + 1];
        mArDown[id + 2] = mArUp[idUp + 2];
      }
    }
    }

function computePartialSubdivision(mesh, subdVerts, subdColors, subdMaterials, nbVerticesUp) {
    var vertMap = mesh.getVerticesMapping();
    if (!vertMap) {
      Subdivision.partialSubdivision(mesh, subdVerts, subdColors, subdMaterials);
      return;
    }

    var verts = new Float32Array(nbVerticesUp * 3);
    var colors = new Float32Array(nbVerticesUp * 3);
    var materials = new Float32Array(nbVerticesUp * 3);

    Subdivision.partialSubdivision(mesh, verts, colors, materials);

    var startMapping = mesh.getEvenMapping() === true ? 0 : mesh.getNbVertices();
    if (startMapping > 0) {
      subdVerts.set(verts.subarray(0, startMapping * 3));
      subdColors.set(colors.subarray(0, startMapping * 3));
      subdMaterials.set(materials.subarray(0, startMapping * 3));
    }

    for (var i = startMapping; i < nbVerticesUp; ++i) {
      var id = i * 3;
      var idUp = vertMap[i] * 3;
      subdVerts[idUp] = verts[id];
      subdVerts[idUp + 1] = verts[id + 1];
      subdVerts[idUp + 2] = verts[id + 2];
      subdColors[idUp] = colors[id];
      subdColors[idUp + 1] = colors[id + 1];
      subdColors[idUp + 2] = colors[id + 2];
      subdMaterials[idUp] = materials[id];
      subdMaterials[idUp + 1] = materials[id + 1];
      subdMaterials[idUp + 2] = materials[id + 2];
    }
    }

export default { higherSynthesis, lowerAnalysis, copyDataFromHigherRes, computePartialSubdivision };
