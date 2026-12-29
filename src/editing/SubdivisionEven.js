// Even (original) vertex smoothing for multiresolution subdivision:
// Catmull-Clark weights per vertex valence/topology (quad-dominant,
// tri-only Warren weights, tri-quad mix), boundary vertices smoothed
// along the boundary, colors/materials copied through. In LINEAR
// mode every vertex takes the boundary branch (identity on closed
// meshes). Extracted from editing/Subdivision.js; the LINEAR flag
// arrives as a parameter (see SubdivisionOdd.js).

import Utils from 'misc/Utils';

/** Even vertices smoothing */
function applyEvenSmooth(baseMesh, even, colorOut, materialOut, linear) {
  var nbVerts = baseMesh.getNbVertices();

  colorOut.set(baseMesh.getColors().subarray(0, nbVerts * 3));
  materialOut.set(baseMesh.getMaterials().subarray(0, nbVerts * 3));

  var vArOld = baseMesh.getVertices();
  var fArOld = baseMesh.getFaces();
  var eArOld = baseMesh.getEdges();
  var feArOld = baseMesh.getFaceEdges();
  var vertOnEdgeOld = baseMesh.getVerticesOnEdge();
  var vrvStartCount = baseMesh.getVerticesRingVertStartCount();
  var vertRingVert = baseMesh.getVerticesRingVert();
  var vrfStartCount = baseMesh.getVerticesRingFaceStartCount();
  var vertRingFace = baseMesh.getVerticesRingFace();
  var onlyTri = baseMesh.hasOnlyTriangles();

  for (var i = 0; i < nbVerts; ++i) {
    var j = i * 3;
    var avx = 0.0;
    var avy = 0.0;
    var avz = 0.0;
    var beta = 0.0;
    var alpha = 0.0;
    var k = 0;
    var id = 0;

    // edge vertex
    if (vertOnEdgeOld[i] || linear) {
      var startF = vrfStartCount[i * 2];
      var endF = startF + vrfStartCount[i * 2 + 1];
      for (k = startF; k < endF; ++k) {
        var idFace = vertRingFace[k] * 4;
        var i1 = fArOld[idFace];
        var i2 = fArOld[idFace + 1];
        var i3 = fArOld[idFace + 2];
        var i4 = fArOld[idFace + 3];
        var isTri = i4 === Utils.TRI_INDEX;
        id = Utils.TRI_INDEX;

        if (i1 === i) {
          if (eArOld[feArOld[idFace]] === 1) id = i2;
          else if (eArOld[feArOld[isTri ? idFace + 2 : idFace + 3]] === 1) id = isTri ? i3 : i4;
        } else if (i2 === i) {
          if (eArOld[feArOld[idFace]] === 1) id = i1;
          else if (eArOld[feArOld[idFace + 1]] === 1) id = i3;
        } else if (i3 === i) {
          if (eArOld[feArOld[idFace + 1]] === 1) id = i2;
          else if (eArOld[feArOld[idFace + 2]] === 1) id = isTri ? i1 : i4;
        } else if (i4 === i) {
          if (eArOld[feArOld[idFace + 2]] === 1) id = i3;
          else if (eArOld[feArOld[idFace + 3]] === 1) id = i1;
        }

        if (id === Utils.TRI_INDEX) continue;
        id *= 3;
        avx += vArOld[id];
        avy += vArOld[id + 1];
        avz += vArOld[id + 2];
        beta++;
      }
      if (beta < 2) { // non manifold boring stuffs
        even[j] = vArOld[j];
        even[j + 1] = vArOld[j + 1];
        even[j + 2] = vArOld[j + 2];
      } else {
        beta = 0.25 / beta;
        alpha = 0.75;
        even[j] = vArOld[j] * alpha + avx * beta;
        even[j + 1] = vArOld[j + 1] * alpha + avy * beta;
        even[j + 2] = vArOld[j + 2] * alpha + avz * beta;
      }
      continue;
    }
    var start = vrvStartCount[i * 2];
    var count = vrvStartCount[i * 2 + 1];
    var end = start + count;
    // interior vertex
    for (k = start; k < end; ++k) {
      id = vertRingVert[k] * 3;
      avx += vArOld[id];
      avy += vArOld[id + 1];
      avz += vArOld[id + 2];
    }
    // only vertex tri
    if (onlyTri) {
      if (count === 6) {
        beta = 0.0625;
        alpha = 0.625;
      } else if (count === 3) { // warren weights
        beta = 0.1875;
        alpha = 0.4375;
      } else {
        beta = 0.375 / count;
        alpha = 0.625;
      }
      even[j] = vArOld[j] * alpha + avx * beta;
      even[j + 1] = vArOld[j + 1] * alpha + avy * beta;
      even[j + 2] = vArOld[j + 2] * alpha + avz * beta;
      continue;
    }
    var oppx = 0.0;
    var oppy = 0.0;
    var oppz = 0.0;
    var gamma = 0.0;

    var startFace = vrfStartCount[i * 2];
    var endFace = startFace + vrfStartCount[i * 2 + 1];
    var nbQuad = 0;
    for (k = startFace; k < endFace; ++k) {
      id = vertRingFace[k] * 4;
      var iv4 = fArOld[id + 3];
      if (iv4 === Utils.TRI_INDEX) continue;

      nbQuad++;
      var iv1 = fArOld[id];
      var iv2 = fArOld[id + 1];
      var iv3 = fArOld[id + 2];
      var ivOpp = 0;
      if (iv1 === i) ivOpp = iv3 * 3;
      else if (iv2 === i) ivOpp = iv4 * 3;
      else if (iv3 === i) ivOpp = iv1 * 3;
      else ivOpp = iv2 * 3;
      oppx += vArOld[ivOpp];
      oppy += vArOld[ivOpp + 1];
      oppz += vArOld[ivOpp + 2];
    }

    // interior vertex quad
    if (nbQuad === (endFace - startFace)) {
      if (count === 4) {
        alpha = 0.5625;
        beta = 0.09375;
        gamma = 0.015625;
      } else {
        beta = 1.5 / (count * count);
        gamma = 0.25 / (count * count);
        alpha = 1.0 - (beta + gamma) * count;
      }
      even[j] = vArOld[j] * alpha + avx * beta + oppx * gamma;
      even[j + 1] = vArOld[j + 1] * alpha + avy * beta + oppy * gamma;
      even[j + 2] = vArOld[j + 2] * alpha + avz * beta + oppz * gamma;
      continue;
    }
    // interior vertex tri
    if (nbQuad === 0) {
      if (count === 6) {
        beta = 0.0625;
        alpha = 0.625;
      } else if (count === 3) { // warren weights
        beta = 0.1875;
        alpha = 0.4375;
      } else {
        beta = 0.375 / count;
        alpha = 0.625;
      }
      even[j] = vArOld[j] * alpha + avx * beta;
      even[j + 1] = vArOld[j + 1] * alpha + avy * beta;
      even[j + 2] = vArOld[j + 2] * alpha + avz * beta;
      continue;
    }
    // interior tri-quad
    alpha = 1.0 / (1.0 + count * 0.5 + nbQuad * 0.25);
    beta = alpha * 0.5;
    gamma = alpha * 0.25;
    even[j] = vArOld[j] * alpha + avx * beta + oppx * gamma;
    even[j + 1] = vArOld[j + 1] * alpha + avy * beta + oppy * gamma;
    even[j + 2] = vArOld[j + 2] * alpha + avz * beta + oppz * gamma;
  }
}


export default { applyEvenSmooth };
