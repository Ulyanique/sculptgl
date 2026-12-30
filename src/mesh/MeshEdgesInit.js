// Edge topology build: face->edge id mapping plus per-edge use counts
//
// Extracted from MeshWireframe.js (which re-exports it as a facade).
// Takes the mesh as its first argument.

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

export default { initEdges };
