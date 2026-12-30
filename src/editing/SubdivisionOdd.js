// Odd (edge-midpoint and face-center) vertex computation for
// multiresolution subdivision.
//
// OddVertexComputer assigns each mesh edge a shared midpoint vertex
// (Catmull-Clark 3/8-1/8 weights for manifold edges, plain midpoints
// for boundary/non-manifold edges or in LINEAR mode) and each quad a
// centroid vertex; applyOddSmooth drives it over all faces and emits
// the subdivided face list. Extracted from editing/Subdivision.js;
// the LINEAR flag arrives as a constructor parameter (set from
// Subdivision.LINEAR by the driver) to avoid a circular import.

import Utils from 'misc/Utils';

class OddVertexComputer {

  constructor(mesh, vArOut, cArOut, mArOut, linear) {
    this._linear = linear;
    this._vArOut = vArOut;
    this._cArOut = cArOut;
    this._mArOut = mArOut;
    this._vAr = mesh.getVertices();
    this._cAr = mesh.getColors();
    this._mAr = mesh.getMaterials();
    this._eAr = mesh.getEdges();
    this._nbVertices = mesh.getNbVertices();
    this._tagEdges = new Int32Array(mesh.getNbEdges());
  }

  computeTriangleEdgeVertex(iv1, iv2, iv3, ide) {
    var vAr = this._vAr;
    var cAr = this._cAr;
    var mAr = this._mAr;
    var eAr = this._eAr;
    var vArOut = this._vArOut;
    var cArOut = this._cArOut;
    var mArOut = this._mArOut;
    var tagEdges = this._tagEdges;
    var id1 = iv1 * 3;
    var id2 = iv2 * 3;
    var idOpp = iv3 * 3;
    var testEdge = tagEdges[ide] - 1;
    var ivMid = testEdge === -1 ? this._nbVertices++ : testEdge;
    var idMid = ivMid * 3;
    var edgeValue = eAr[ide];
    if (edgeValue === 1 || edgeValue >= 3 || this._linear) { // mid edge vertex or non manifold shit
      if (testEdge !== -1) // no need to recompute weird non manifold stuffs
        return ivMid;
      tagEdges[ide] = ivMid + 1;
      vArOut[idMid] = 0.5 * (vAr[id1] + vAr[id2]);
      vArOut[idMid + 1] = 0.5 * (vAr[id1 + 1] + vAr[id2 + 1]);
      vArOut[idMid + 2] = 0.5 * (vAr[id1 + 2] + vAr[id2 + 2]);

      cArOut[idMid] = 0.5 * (cAr[id1] + cAr[id2]);
      cArOut[idMid + 1] = 0.5 * (cAr[id1 + 1] + cAr[id2 + 1]);
      cArOut[idMid + 2] = 0.5 * (cAr[id1 + 2] + cAr[id2 + 2]);

      mArOut[idMid] = 0.5 * (mAr[id1] + mAr[id2]);
      mArOut[idMid + 1] = 0.5 * (mAr[id1 + 1] + mAr[id2 + 1]);
      mArOut[idMid + 2] = 0.5 * (mAr[id1 + 2] + mAr[id2 + 2]);
    } else if (testEdge === -1) { // new mid vertex
      tagEdges[ide] = ivMid + 1;
      vArOut[idMid] = 0.125 * vAr[idOpp] + 0.375 * (vAr[id1] + vAr[id2]);
      vArOut[idMid + 1] = 0.125 * vAr[idOpp + 1] + 0.375 * (vAr[id1 + 1] + vAr[id2 + 1]);
      vArOut[idMid + 2] = 0.125 * vAr[idOpp + 2] + 0.375 * (vAr[id1 + 2] + vAr[id2 + 2]);

      cArOut[idMid] = 0.125 * cAr[idOpp] + 0.375 * (cAr[id1] + cAr[id2]);
      cArOut[idMid + 1] = 0.125 * cAr[idOpp + 1] + 0.375 * (cAr[id1 + 1] + cAr[id2 + 1]);
      cArOut[idMid + 2] = 0.125 * cAr[idOpp + 2] + 0.375 * (cAr[id1 + 2] + cAr[id2 + 2]);

      mArOut[idMid] = 0.125 * mAr[idOpp] + 0.375 * (mAr[id1] + mAr[id2]);
      mArOut[idMid + 1] = 0.125 * mAr[idOpp + 1] + 0.375 * (mAr[id1 + 1] + mAr[id2 + 1]);
      mArOut[idMid + 2] = 0.125 * mAr[idOpp + 2] + 0.375 * (mAr[id1 + 2] + mAr[id2 + 2]);
    } else { // mid vertex already exists
      vArOut[idMid] += 0.125 * vAr[idOpp];
      vArOut[idMid + 1] += 0.125 * vAr[idOpp + 1];
      vArOut[idMid + 2] += 0.125 * vAr[idOpp + 2];

      cArOut[idMid] += 0.125 * cAr[idOpp];
      cArOut[idMid + 1] += 0.125 * cAr[idOpp + 1];
      cArOut[idMid + 2] += 0.125 * cAr[idOpp + 2];

      mArOut[idMid] += 0.125 * mAr[idOpp];
      mArOut[idMid + 1] += 0.125 * mAr[idOpp + 1];
      mArOut[idMid + 2] += 0.125 * mAr[idOpp + 2];
    }
    return ivMid;
  }

  computeQuadEdgeVertex(iv1, iv2, iv3, iv4, ide) {
    var vAr = this._vAr;
    var cAr = this._cAr;
    var mAr = this._mAr;
    var eAr = this._eAr;
    var vArOut = this._vArOut;
    var cArOut = this._cArOut;
    var mArOut = this._mArOut;
    var tagEdges = this._tagEdges;
    var id1 = iv1 * 3;
    var id2 = iv2 * 3;
    var idOpp = iv3 * 3;
    var idOpp2 = iv4 * 3;
    var testEdge = tagEdges[ide] - 1;
    var ivMid = testEdge === -1 ? this._nbVertices++ : testEdge;
    var idMid = ivMid * 3;
    var edgeValue = eAr[ide];
    if (edgeValue === 1 || edgeValue >= 3 || this._linear) { // mid edge vertex or non manifold shit
      if (testEdge !== -1) // no need to recompute weird non manifold stuffs
        return ivMid;
      tagEdges[ide] = ivMid + 1;
      vArOut[idMid] = 0.5 * (vAr[id1] + vAr[id2]);
      vArOut[idMid + 1] = 0.5 * (vAr[id1 + 1] + vAr[id2 + 1]);
      vArOut[idMid + 2] = 0.5 * (vAr[id1 + 2] + vAr[id2 + 2]);

      cArOut[idMid] = 0.5 * (cAr[id1] + cAr[id2]);
      cArOut[idMid + 1] = 0.5 * (cAr[id1 + 1] + cAr[id2 + 1]);
      cArOut[idMid + 2] = 0.5 * (cAr[id1 + 2] + cAr[id2 + 2]);

      mArOut[idMid] = 0.5 * (mAr[id1] + mAr[id2]);
      mArOut[idMid + 1] = 0.5 * (mAr[id1 + 1] + mAr[id2 + 1]);
      mArOut[idMid + 2] = 0.5 * (mAr[id1 + 2] + mAr[id2 + 2]);
    } else if (testEdge === -1) { // new mid vertex
      tagEdges[ide] = ivMid + 1;
      vArOut[idMid] = 0.0625 * (vAr[idOpp] + vAr[idOpp2]) + 0.375 * (vAr[id1] + vAr[id2]);
      vArOut[idMid + 1] = 0.0625 * (vAr[idOpp + 1] + vAr[idOpp2 + 1]) + 0.375 * (vAr[id1 + 1] + vAr[id2 + 1]);
      vArOut[idMid + 2] = 0.0625 * (vAr[idOpp + 2] + vAr[idOpp2 + 2]) + 0.375 * (vAr[id1 + 2] + vAr[id2 + 2]);

      cArOut[idMid] = 0.0625 * (cAr[idOpp] + cAr[idOpp2]) + 0.375 * (cAr[id1] + cAr[id2]);
      cArOut[idMid + 1] = 0.0625 * (cAr[idOpp + 1] + cAr[idOpp2 + 1]) + 0.375 * (cAr[id1 + 1] + cAr[id2 + 1]);
      cArOut[idMid + 2] = 0.0625 * (cAr[idOpp + 2] + cAr[idOpp2 + 2]) + 0.375 * (cAr[id1 + 2] + cAr[id2 + 2]);

      mArOut[idMid] = 0.0625 * (mAr[idOpp] + mAr[idOpp2]) + 0.375 * (mAr[id1] + mAr[id2]);
      mArOut[idMid + 1] = 0.0625 * (mAr[idOpp + 1] + mAr[idOpp2 + 1]) + 0.375 * (mAr[id1 + 1] + mAr[id2 + 1]);
      mArOut[idMid + 2] = 0.0625 * (mAr[idOpp + 2] + mAr[idOpp2 + 2]) + 0.375 * (mAr[id1 + 2] + mAr[id2 + 2]);
    } else { // mid vertex already exists
      vArOut[idMid] += 0.0625 * (vAr[idOpp] + vAr[idOpp2]);
      vArOut[idMid + 1] += 0.0625 * (vAr[idOpp + 1] + vAr[idOpp2 + 1]);
      vArOut[idMid + 2] += 0.0625 * (vAr[idOpp + 2] + vAr[idOpp2 + 2]);

      cArOut[idMid] += 0.0625 * (cAr[idOpp] + cAr[idOpp2]);
      cArOut[idMid + 1] += 0.0625 * (cAr[idOpp + 1] + cAr[idOpp2 + 1]);
      cArOut[idMid + 2] += 0.0625 * (cAr[idOpp + 2] + cAr[idOpp2 + 2]);

      mArOut[idMid] += 0.0625 * (mAr[idOpp] + mAr[idOpp2]);
      mArOut[idMid + 1] += 0.0625 * (mAr[idOpp + 1] + mAr[idOpp2 + 1]);
      mArOut[idMid + 2] += 0.0625 * (mAr[idOpp + 2] + mAr[idOpp2 + 2]);
    }
    return ivMid;
  }

  computeFaceVertex(iv1, iv2, iv3, iv4) {
    var id1 = iv1 * 3;
    var id2 = iv2 * 3;
    var id3 = iv3 * 3;
    var id4 = iv4 * 3;
    var vAr = this._vAr;
    var cAr = this._cAr;
    var mAr = this._mAr;
    var vArOut = this._vArOut;
    var cArOut = this._cArOut;
    var mArOut = this._mArOut;
    var ivCen = this._nbVertices++;
    var idCen = ivCen * 3;
    vArOut[idCen] = 0.25 * (vAr[id1] + vAr[id2] + vAr[id3] + vAr[id4]);
    vArOut[idCen + 1] = 0.25 * (vAr[id1 + 1] + vAr[id2 + 1] + vAr[id3 + 1] + vAr[id4 + 1]);
    vArOut[idCen + 2] = 0.25 * (vAr[id1 + 2] + vAr[id2 + 2] + vAr[id3 + 2] + vAr[id4 + 2]);

    cArOut[idCen] = 0.25 * (cAr[id1] + cAr[id2] + cAr[id3] + cAr[id4]);
    cArOut[idCen + 1] = 0.25 * (cAr[id1 + 1] + cAr[id2 + 1] + cAr[id3 + 1] + cAr[id4 + 1]);
    cArOut[idCen + 2] = 0.25 * (cAr[id1 + 2] + cAr[id2 + 2] + cAr[id3 + 2] + cAr[id4 + 2]);

    mArOut[idCen] = 0.25 * (mAr[id1] + mAr[id2] + mAr[id3] + mAr[id4]);
    mArOut[idCen + 1] = 0.25 * (mAr[id1 + 1] + mAr[id2 + 1] + mAr[id3 + 1] + mAr[id4 + 1]);
    mArOut[idCen + 2] = 0.25 * (mAr[id1 + 2] + mAr[id2 + 2] + mAr[id3 + 2] + mAr[id4 + 2]);
    return ivCen;
  }
}

/** Odd vertices smoothing */
function applyOddSmooth(mesh, odds, colorOut, materialOut, fArOut, linear) {
  var fAr = mesh.getFaces();
  var feAr = mesh.getFaceEdges();
  var oddComputer = new OddVertexComputer(mesh, odds, colorOut, materialOut, linear);
  for (var i = 0, len = mesh.getNbFaces(); i < len; ++i) {
    var id = i * 4;
    var iv1 = fAr[id];
    var iv2 = fAr[id + 1];
    var iv3 = fAr[id + 2];
    var iv4 = fAr[id + 3];
    var isQuad = iv4 !== Utils.TRI_INDEX;
    var ivMid1, ivMid2, ivMid3, ivMid4, ivCen;

    if (isQuad) {
      ivMid1 = oddComputer.computeQuadEdgeVertex(iv1, iv2, iv3, iv4, feAr[id]);
      ivMid2 = oddComputer.computeQuadEdgeVertex(iv2, iv3, iv4, iv1, feAr[id + 1]);
      ivMid3 = oddComputer.computeQuadEdgeVertex(iv3, iv4, iv1, iv2, feAr[id + 2]);
      ivMid4 = oddComputer.computeQuadEdgeVertex(iv4, iv1, iv2, iv3, feAr[id + 3]);
      ivCen = oddComputer.computeFaceVertex(iv1, iv2, iv3, iv4);
    } else {
      ivMid1 = oddComputer.computeTriangleEdgeVertex(iv1, iv2, iv3, feAr[id]);
      ivMid2 = oddComputer.computeTriangleEdgeVertex(iv2, iv3, iv1, feAr[id + 1]);
      ivMid3 = oddComputer.computeTriangleEdgeVertex(iv3, iv1, iv2, feAr[id + 2]);
    }

    if (!fArOut)
      continue;

    id *= 4;
    if (isQuad) {
      fArOut[id + 1] = fArOut[id + 4] = ivMid1;
      fArOut[id + 6] = fArOut[id + 9] = ivMid2;
      fArOut[id + 11] = fArOut[id + 14] = ivMid3;
      fArOut[id + 3] = fArOut[id + 12] = ivMid4;
      fArOut[id + 2] = fArOut[id + 7] = fArOut[id + 8] = fArOut[id + 13] = ivCen;
      fArOut[id] = iv1;
      fArOut[id + 5] = iv2;
      fArOut[id + 10] = iv3;
      fArOut[id + 15] = iv4;
    } else {
      fArOut[id] = fArOut[id + 5] = fArOut[id + 8] = ivMid1;
      fArOut[id + 1] = fArOut[id + 10] = fArOut[id + 12] = ivMid2;
      fArOut[id + 2] = fArOut[id + 6] = fArOut[id + 14] = ivMid3;
      fArOut[id + 3] = fArOut[id + 7] = fArOut[id + 11] = fArOut[id + 15] = Utils.TRI_INDEX;
      fArOut[id + 4] = iv1;
      fArOut[id + 9] = iv2;
      fArOut[id + 13] = iv3;
    }
  }
  return oddComputer._tagEdges;
}


export default { OddVertexComputer, applyOddSmooth };
