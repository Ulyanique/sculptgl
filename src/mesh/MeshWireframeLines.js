// Wireframe line-index buffers (draw-elements / draw-arrays, cached by length)
//
// Extracted from MeshWireframe.js (which re-exports it as a facade).
// Takes the mesh as its first argument.

import Utils from 'misc/Utils';

function getWireframe(mesh) {
  var nbEdges = mesh.getNbEdges();
  var cdw;
  var useDrawArrays = mesh.isUsingDrawArrays();
  if (useDrawArrays) {
    if (mesh._meshData._drawArraysWireframe && mesh._meshData._drawArraysWireframe.length === nbEdges * 2) {
      return mesh._meshData._drawArraysWireframe;
    }
    cdw = mesh._meshData._drawArraysWireframe = new Uint32Array(nbEdges * 2);
  } else {
    if (mesh._meshData._drawElementsWireframe && mesh._meshData._drawElementsWireframe.length === nbEdges * 2) {
      return mesh._meshData._drawElementsWireframe;
    }
    cdw = mesh._meshData._drawElementsWireframe = new Uint32Array(nbEdges * 2);
  }

  var fAr = mesh.getFaces();
  var feAr = mesh.getFaceEdges();
  var nbFaces = mesh.getNbFaces();
  var facesToTris = mesh.getFacesToTriangles();

  var nbLines = 0;
  var tagEdges = new Uint8Array(nbEdges);

  for (var i = 0; i < nbFaces; ++i) {
    var id = i * 4;

    var iv1, iv2, iv3;
    var iv4 = fAr[id + 3];
    var isQuad = iv4 !== Utils.TRI_INDEX;

    if (useDrawArrays) {
      var idTri = facesToTris[i] * 3;
      iv1 = idTri;
      iv2 = idTri + 1;
      iv3 = idTri + 2;
      if (isQuad) iv4 = idTri + 5;
    } else {
      iv1 = fAr[id];
      iv2 = fAr[id + 1];
      iv3 = fAr[id + 2];
    }

    var ide1 = feAr[id];
    var ide2 = feAr[id + 1];
    var ide3 = feAr[id + 2];
    var ide4 = feAr[id + 3];

    if (tagEdges[ide1] === 0) {
      tagEdges[ide1] = 1;
      cdw[nbLines * 2] = iv1;
      cdw[nbLines * 2 + 1] = iv2;
      nbLines++;
    }
    if (tagEdges[ide2] === 0) {
      tagEdges[ide2] = 1;
      cdw[nbLines * 2] = iv2;
      cdw[nbLines * 2 + 1] = iv3;
      nbLines++;
    }
    if (tagEdges[ide3] === 0) {
      tagEdges[ide3] = 1;
      cdw[nbLines * 2] = iv3;
      cdw[nbLines * 2 + 1] = isQuad ? iv4 : iv1;
      nbLines++;
    }
    if (isQuad && tagEdges[ide4] === 0) {
      tagEdges[ide4] = 1;
      cdw[nbLines * 2] = iv4;
      cdw[nbLines * 2 + 1] = iv1;
      nbLines++;
    }
  }
  return useDrawArrays ? mesh._meshData._drawArraysWireframe : mesh._meshData._drawElementsWireframe;
}

export default { getWireframe };
