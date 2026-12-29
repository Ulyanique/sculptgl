// Adaptive-topology decimation driver (edge collapse near the brush
// on MeshDynamic; see MeshDynamic.decimate).
//
// Decomposition: DecimationData holds the shared DecData singleton,
// DecimationCollapse performs edge collapses/flips and marks
// deletions, DecimationDelete compacts the mesh; this module keeps
// the candidate scan (falloff + shortest-edge + mask threshold) and
// the valid-modified-triangles bookkeeping.

import Utils from 'misc/Utils';
import DecData from 'mesh/dynamic/DecimationData';
import DecimationCollapse from 'mesh/dynamic/DecimationCollapse';
import DecimationDelete from 'mesh/dynamic/DecimationDelete';

/** Return the valid modified triangles (no duplicates) */
function getValidModifiedTriangles (iVerts, iTris) {
  var mesh = DecData._mesh;
  var ftf = mesh.getFacesTagFlags();
  var nbTriangles = mesh.getNbTriangles();

  var newTris = mesh.getFacesFromVertices(iVerts);
  var temp = iTris;
  var nbTris = iTris.length;
  iTris = new Uint32Array(nbTris + newTris.length);
  iTris.set(temp);
  iTris.set(newTris, nbTris);

  var tagFlag = ++Utils.TAG_FLAG;
  nbTris = iTris.length;
  var validTriangles = new Uint32Array(Utils.getMemory(nbTris * 4), 0, nbTris);
  var nbValid = 0;
  for (var i = 0; i < nbTris; ++i) {
    var iTri = iTris[i];
    if (iTri >= nbTriangles)
      continue;
    if (ftf[iTri] === tagFlag)
      continue;
    ftf[iTri] = tagFlag;
    validTriangles[nbValid++] = iTri;
  }
  return new Uint32Array(validTriangles.subarray(0, nbValid));
}

/** Return the valid modified vertices (no duplicates) */
function getValidModifiedVertices () {
  var mesh = DecData._mesh;
  var vtf = mesh.getVerticesTagFlags();
  var nbVertices = mesh.getNbVertices();

  var tagFlag = ++Utils.TAG_FLAG;
  var iVertsDecimated = DecData._iVertsDecimated;
  var nbVertsDecimated = iVertsDecimated.length;
  var validVertices = new Uint32Array(Utils.getMemory(nbVertsDecimated * 4), 0, nbVertsDecimated);
  var nbValid = 0;
  for (var i = 0; i < nbVertsDecimated; ++i) {
    var iVert = iVertsDecimated[i];
    if (iVert >= nbVertices)
      continue;
    if (vtf[iVert] === tagFlag)
      continue;
    vtf[iVert] = tagFlag;
    validVertices[nbValid++] = iVert;
  }
  return new Uint32Array(validVertices.subarray(0, nbValid));
}

var Decimation = {};

/** Decimation */
Decimation.decimation = function (mesh, iTris, center, radius2, detail2, states) {
  DecData._mesh = mesh;
  DecData._states = states;
  DecData._iVertsDecimated.length = 0;
  DecData._iTrisToDelete.length = 0;
  DecData._iVertsToDelete.length = 0;

  var radius = Math.sqrt(radius2);
  var ftf = mesh.getFacesTagFlags();
  var vAr = mesh.getVertices();
  var mAr = mesh.getMaterials();
  var fAr = mesh.getFaces();

  var cenx = center[0];
  var ceny = center[1];
  var cenz = center[2];

  var i = 0;
  var nbInit = iTris.length;
  var dynArr = new Array(nbInit);
  for (i = 0; i < nbInit; ++i)
    dynArr[i] = iTris[i];

  for (i = 0; i < dynArr.length; ++i) {
    var iTri = dynArr[i];
    if (ftf[iTri] < 0)
      continue;

    var id = iTri * 4;
    var iv1 = fAr[id];
    var iv2 = fAr[id + 1];
    var iv3 = fAr[id + 2];

    var ind1 = iv1 * 3;
    var ind2 = iv2 * 3;
    var ind3 = iv3 * 3;

    var v1x = vAr[ind1];
    var v1y = vAr[ind1 + 1];
    var v1z = vAr[ind1 + 2];

    var v2x = vAr[ind2];
    var v2y = vAr[ind2 + 1];
    var v2z = vAr[ind2 + 2];

    var v3x = vAr[ind3];
    var v3y = vAr[ind3 + 1];
    var v3z = vAr[ind3 + 2];

    var dx = (v1x + v2x + v3x) / 3.0 - cenx;
    var dy = (v1y + v2y + v3y) / 3.0 - ceny;
    var dz = (v1z + v2z + v3z) / 3.0 - cenz;
    var fallOff = dx * dx + dy * dy + dz * dz;

    if (fallOff < radius2)
      fallOff = 1.0;
    else if (fallOff < radius2 * 2.0) {
      fallOff = (Math.sqrt(fallOff) - radius) / (radius * Math.SQRT2 - radius);
      var f2 = fallOff * fallOff;
      fallOff = 3.0 * f2 * f2 - 4.0 * f2 * fallOff + 1.0;
    } else
      continue;

    dx = v2x - v1x;
    dy = v2y - v1y;
    dz = v2z - v1z;
    var len1 = dx * dx + dy * dy + dz * dz;

    dx = v2x - v3x;
    dy = v2y - v3y;
    dz = v2z - v3z;
    var len2 = dx * dx + dy * dy + dz * dz;

    dx = v1x - v3x;
    dy = v1y - v3y;
    dz = v1z - v3z;
    var len3 = dx * dx + dy * dy + dz * dz;

    var m1 = mAr[ind1 + 2];
    var m2 = mAr[ind2 + 2];
    var m3 = mAr[ind3 + 2];

    if (len1 < len2 && len1 < len3) {
      if (len1 < detail2 * fallOff * (m1 + m2) * 0.5)
        DecimationCollapse.decimateTriangles(iTri, DecimationCollapse.findOppositeTriangle(iTri, iv1, iv2), dynArr);
    } else if (len2 < len3) {
      if (len2 < detail2 * fallOff * (m2 + m3) * 0.5)
        DecimationCollapse.decimateTriangles(iTri, DecimationCollapse.findOppositeTriangle(iTri, iv2, iv3), dynArr);
    } else {
      if (len3 < detail2 * fallOff * (m1 + m3) * 0.5)
        DecimationCollapse.decimateTriangles(iTri, DecimationCollapse.findOppositeTriangle(iTri, iv1, iv3), dynArr);
    }
  }

  DecimationDelete.applyDeletion();
  iTris = getValidModifiedTriangles(getValidModifiedVertices(), dynArr);
  return iTris;
};


export default Decimation;
