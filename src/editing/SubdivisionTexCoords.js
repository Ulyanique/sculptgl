// UV propagation for multiresolution subdivision.
//
// computeTexCoords builds the new mesh's texcoord array (evens keep
// their UVs, odd edge vertices get pairwise UV midpoints, seam
// duplicates are re-based) and computeFaceTexCoords remaps the
// subdivided faces onto it, averaging center-quad UVs. Extracted
// from editing/Subdivision.js.

import Utils from 'misc/Utils';

/** Computes uv faces and uv coordinates for center vertices */
function computeFaceTexCoords(mesh, newMesh, tagEdges) {
  var fArUVOld = mesh.getFacesTexCoord();
  var fAr = newMesh.getFaces();
  var fArUV = new Uint32Array(fAr.length);
  var feAr = mesh.getFaceEdges();

  var nbVertices = mesh.getNbVertices();
  var offset = newMesh.getNbVertices() - nbVertices;

  var startCount = newMesh.getVerticesDuplicateStartCount();
  var uvAr = newMesh.getTexCoords();
  for (var i = 0, len = mesh.getNbFaces(); i < len; ++i) {
    var id = i * 4;
    var iuv1 = fArUVOld[id];
    var iuv2 = fArUVOld[id + 1];
    var iuv3 = fArUVOld[id + 2];
    var iuv4 = fArUVOld[id + 3];
    if (iuv1 >= nbVertices) iuv1 += offset;
    if (iuv2 >= nbVertices) iuv2 += offset;
    if (iuv3 >= nbVertices) iuv3 += offset;
    if (iuv4 !== Utils.TRI_INDEX && iuv4 >= nbVertices) iuv4 += offset;

    var ide = feAr[id];
    var tg1 = tagEdges[ide] - 1;
    if (tg1 < 0)
      tg1 = startCount[(-tg1 - 1) * 2];
    else if (startCount[tg1 * 2] > 0)
      tagEdges[ide] = -tg1;

    ide = feAr[id + 1];
    var tg2 = tagEdges[ide] - 1;
    if (tg2 < 0)
      tg2 = startCount[(-tg2 - 1) * 2];
    else if (startCount[tg2 * 2] > 0)
      tagEdges[ide] = -tg2;

    ide = feAr[id + 2];
    var tg3 = tagEdges[ide] - 1;
    if (tg3 < 0)
      tg3 = startCount[(-tg3 - 1) * 2];
    else if (startCount[tg3 * 2] > 0)
      tagEdges[ide] = -tg3;

    id *= 4;
    if (iuv4 !== Utils.TRI_INDEX) {
      ide = feAr[i * 4 + 3];
      var tg4 = tagEdges[ide] - 1;
      if (tg4 < 0)
        tg4 = startCount[(-tg4 - 1) * 2];
      else if (startCount[tg4 * 2] > 0)
        tagEdges[ide] = -tg4;

      fArUV[id + 1] = fArUV[id + 4] = tg1;
      fArUV[id + 6] = fArUV[id + 9] = tg2;
      fArUV[id + 11] = fArUV[id + 14] = tg3;
      fArUV[id + 3] = fArUV[id + 12] = tg4;
      fArUV[id + 2] = fArUV[id + 7] = fArUV[id + 8] = fArUV[id + 13] = fAr[id + 2];
      fArUV[id] = iuv1;
      fArUV[id + 5] = iuv2;
      fArUV[id + 10] = iuv3;
      fArUV[id + 15] = iuv4;

      // even averaging for center quad
      var im = fAr[id + 2] * 2;
      uvAr[im] = (uvAr[iuv1 * 2] + uvAr[iuv2 * 2] + uvAr[iuv3 * 2] + uvAr[iuv4 * 2]) * 0.25;
      uvAr[im + 1] = (uvAr[iuv1 * 2 + 1] + uvAr[iuv2 * 2 + 1] + uvAr[iuv3 * 2 + 1] + uvAr[iuv4 * 2 + 1]) * 0.25;
    } else {
      fArUV[id] = fArUV[id + 5] = fArUV[id + 8] = tg1;
      fArUV[id + 1] = fArUV[id + 10] = fArUV[id + 12] = tg2;
      fArUV[id + 2] = fArUV[id + 6] = fArUV[id + 14] = tg3;
      fArUV[id + 3] = fArUV[id + 7] = fArUV[id + 11] = fArUV[id + 15] = Utils.TRI_INDEX;
      fArUV[id + 4] = iuv1;
      fArUV[id + 9] = iuv2;
      fArUV[id + 13] = iuv3;
    }
  }

  newMesh.setFacesTexCoord(fArUV);
}

/** Subdivide tex coords mesh */
function computeTexCoords(mesh, newMesh, tagEdges) {
  var newNbVertices = newMesh.getNbVertices();
  var startCount = new Uint32Array(newNbVertices * 2);
  startCount.set(mesh.getVerticesDuplicateStartCount());

  var fArOld = mesh.getFaces();
  var fArUVOld = mesh.getFacesTexCoord();

  var bound = newMesh.getNbFaces() * 3;
  var uvArOld = mesh.getTexCoords();
  var uvAr = new Float32Array(Utils.getMemory(bound * 4 * 2), 0, bound * 2);

  var i = 0;
  var len = mesh.getNbVertices();
  var offset = newNbVertices - len;
  // reorder even duplicates vertex indices
  for (i = 0; i < len; ++i) {
    var start = startCount[i * 2];
    if (start > 0)
      startCount[i * 2] = start + offset;
  }
  uvAr.set(uvArOld);
  uvAr.set(uvArOld.subarray(len * 2), (len + offset) * 2);
  var nbTexCoords = mesh.getNbTexCoords();

  var acc = offset + nbTexCoords;
  var feAr = mesh.getFaceEdges();

  // compute uv for new odd vertices
  var tagUVMin = new Uint32Array(tagEdges.length);
  var tagUVMax = new Uint32Array(tagEdges.length);
  len = fArOld.length;
  for (i = 0; i < len; ++i) {
    var ide = feAr[i];
    if (ide === Utils.TRI_INDEX)
      continue;

    var iNext = (i + 1) % 4 === 0 ? i - 3 : i + 1;
    var iuv1 = fArUVOld[i];
    var iuv2 = fArUVOld[iNext];
    if (iuv2 === Utils.TRI_INDEX)
      iuv2 = fArUVOld[i - 2];
    var tg = tagEdges[ide] - 1;

    // test if we already processed this edge
    var tgMax = tagUVMax[ide];
    var iuvMax = iuv1 > iuv2 ? iuv1 : iuv2;
    var iuvMin = iuv1 < iuv2 ? iuv1 : iuv2;
    if (tgMax !== 0) {
      // test if we already processed this UV edge or if it's a duplicate
      if (tgMax !== iuvMax || tagUVMin[ide] !== iuvMin) {
        uvAr[acc * 2] = (uvArOld[iuv1 * 2] + uvArOld[iuv2 * 2]) * 0.5;
        uvAr[acc * 2 + 1] = (uvArOld[iuv1 * 2 + 1] + uvArOld[iuv2 * 2 + 1]) * 0.5;
        startCount[tg * 2] = acc++;
        startCount[tg * 2 + 1] = 1;
      }
    } else {
      // first time we process this edge
      uvAr[tg * 2] = (uvArOld[iuv1 * 2] + uvArOld[iuv2 * 2]) * 0.5;
      uvAr[tg * 2 + 1] = (uvArOld[iuv1 * 2 + 1] + uvArOld[iuv2 * 2 + 1]) * 0.5;
      tagUVMin[ide] = iuvMin;
      tagUVMax[ide] = iuvMax;
    }
  }
  var texCoords = new Float32Array(acc * 2);
  texCoords.set(uvAr.subarray(0, acc * 2));

  newMesh.setTexCoords(texCoords);
  newMesh.setVerticesDuplicateStartCount(startCount);

  computeFaceTexCoords(mesh, newMesh, tagEdges);
}


export default { computeFaceTexCoords, computeTexCoords };
