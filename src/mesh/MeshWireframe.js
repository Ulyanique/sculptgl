// Edge topology and wireframe index buffers for Mesh.
//
// Extracted from Mesh.js (which delegates to these functions, keeping the
// public API unchanged). Every function takes the mesh as its first
// argument and accesses mesh state exactly like the original methods did
// with `this` (public getters plus the internal _meshData fields).

import Utils from 'misc/Utils';

function initEdges(mesh) {
    var fAr = mesh.getFaces();
    var feAr = mesh.getFaceEdges();
    var nbEdges = 0;
    var vertEdgeTemp = new Uint32Array(mesh.getNbVertices());
    var vrfStartCount = mesh.getVerticesRingFaceStartCount();
    var vertRingFace = mesh.getVerticesRingFace();
    for (var i = 0, nbVerts = mesh.getNbVertices(); i < nbVerts; ++i) {
      var start = vrfStartCount[i * 2];
      var end = start + vrfStartCount[i * 2 + 1];
      var compTest = nbEdges;
      for (var j = start; j < end; ++j) {
        var id = vertRingFace[j] * 4;
        var iv1 = fAr[id];
        var iv2 = fAr[id + 1];
        var iv3 = fAr[id + 2];
        var iv4 = fAr[id + 3];
        var t = 0;
        var idEdge = 0;
        if (iv4 === Utils.TRI_INDEX) {
          if (i > iv1) {
            t = vertEdgeTemp[iv1];
            idEdge = id + (i === iv2 ? 0 : 2);
            if (t <= compTest) {
              feAr[idEdge] = nbEdges;
              vertEdgeTemp[iv1] = ++nbEdges;
            } else {
              feAr[idEdge] = t - 1;
            }
          }
          if (i > iv2) {
            t = vertEdgeTemp[iv2];
            idEdge = id + (i === iv1 ? 0 : 1);
            if (t <= compTest) {
              feAr[idEdge] = nbEdges;
              vertEdgeTemp[iv2] = ++nbEdges;
            } else {
              feAr[idEdge] = t - 1;
            }
          }
          if (i > iv3) {
            t = vertEdgeTemp[iv3];
            idEdge = id + (i === iv1 ? 2 : 1);
            if (t <= compTest) {
              feAr[idEdge] = nbEdges;
              vertEdgeTemp[iv3] = ++nbEdges;
            } else {
              feAr[idEdge] = t - 1;
            }
          }
          feAr[id + 3] = Utils.TRI_INDEX;
        } else {
          if (i > iv1 && i !== iv3) {
            t = vertEdgeTemp[iv1];
            idEdge = id + (i === iv2 ? 0 : 3);
            if (t <= compTest) {
              feAr[idEdge] = nbEdges;
              vertEdgeTemp[iv1] = ++nbEdges;
            } else {
              feAr[idEdge] = t - 1;
            }
          }
          if (i > iv2 && i !== iv4) {
            t = vertEdgeTemp[iv2];
            idEdge = id + (i === iv1 ? 0 : 1);
            if (t <= compTest) {
              feAr[idEdge] = nbEdges;
              vertEdgeTemp[iv2] = ++nbEdges;
            } else {
              feAr[idEdge] = t - 1;
            }
          }
          if (i > iv3 && i !== iv1) {
            t = vertEdgeTemp[iv3];
            idEdge = id + (i === iv2 ? 1 : 2);
            if (t <= compTest) {
              feAr[idEdge] = nbEdges;
              vertEdgeTemp[iv3] = ++nbEdges;
            } else {
              feAr[idEdge] = t - 1;
            }
          }
          if (i > iv4 && i !== iv2) {
            t = vertEdgeTemp[iv4];
            idEdge = id + (i === iv1 ? 3 : 2);
            if (t <= compTest) {
              feAr[idEdge] = nbEdges;
              vertEdgeTemp[iv4] = ++nbEdges;
            } else {
              feAr[idEdge] = t - 1;
            }
          }
        }
      }
    }
    var eAr = mesh._meshData._edges = new Uint8ClampedArray(nbEdges);
    for (var k = 0, nbFaces = mesh.getNbFaces(); k < nbFaces; ++k) {
      var idf = k * 4;
      eAr[feAr[idf]]++;
      eAr[feAr[idf + 1]]++;
      eAr[feAr[idf + 2]]++;
      var i4 = feAr[idf + 3];
      if (i4 !== Utils.TRI_INDEX)
        eAr[i4]++;
    }
}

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


export default { initEdges, getWireframe };
