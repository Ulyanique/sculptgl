// UV data initialization from OBJ-style arrays for Mesh.
//
// Builds the duplicated-vertex layout for UV seams: first-seen UV per
// vertex stays on the original, further UVs get appended duplicate
// slots (recorded in _duplicateStartCount), facesTexCoord is remapped
// to the slots, and out-of-range UV indices are repaired in-place in
// the caller's array. Duplicate detection lives in
// MeshTexCoordsDetect; this module orchestrates and remaps.

import Utils from 'misc/Utils';
import MeshTexCoordsDetect from 'mesh/MeshTexCoordsDetect';

function initTexCoordsDataFromOBJData(mesh, uvAr, uvfArOrig) {
  var fAr = mesh.getFaces();
  var len = fAr.length;

  if (len != uvfArOrig.length) return;
  var nbUV = uvAr.length / 2;

  // fix integrity (bug with sgl export??)
  for (var i = 0; i < len; ++i) {
    if (uvfArOrig[i] >= nbUV) {
      uvfArOrig[i] = fAr[i];
    }
  }

  var nbVertices = mesh.getNbVertices();
  var detected = MeshTexCoordsDetect.detectDuplicates(mesh, uvAr, uvfArOrig, len);
  var tagV = detected.tagV;
  var dup = detected.dup;
  var nbDuplicates = detected.nbDuplicates;
  var tArTemp = detected.tArTemp;
  var i = 0;
  var j = 0;
  var iv = 0;
  var tag = 0;
  var acc = 0;

  // order the duplicates vertices (and tex coords)
  var tAr = new Float32Array((nbVertices + nbDuplicates) * 2);
  tAr.set(tArTemp);
  var startCount = mesh._meshData._duplicateStartCount = new Uint32Array(nbVertices * 2);
  acc = 0;
  for (i = 0; i < nbVertices; ++i) {
    tag = tagV[i];
    if (tag >= 0)
      continue;

    var dAr = dup[-tag - 1];
    var nbDu = dAr.length;
    var start = nbVertices + acc;
    startCount[i * 2] = start;
    startCount[i * 2 + 1] = nbDu;
    acc += nbDu;
    for (j = 0; j < nbDu; ++j) {
      var idUv = dAr[j] * 2;
      var idUvCoord = (start + j) * 2;
      tAr[idUvCoord] = uvAr[idUv];
      tAr[idUvCoord + 1] = uvAr[idUv + 1];
    }
  }

  // create faces that uses duplicates vertices (with textures coordinates)
  var uvfAr = new Uint32Array(fAr);
  len = fAr.length;
  for (i = 0; i < len; ++i) {
    iv = uvfAr[i];
    if (iv === Utils.TRI_INDEX)
      continue;

    tag = tagV[iv];
    if (tag > 0)
      continue;

    var idtex = uvfArOrig[i];
    var dArray = dup[-tag - 1];
    var nbEl = dArray.length;
    for (j = 0; j < nbEl; ++j) {
      if (idtex === dArray[j]) {
        uvfAr[i] = startCount[iv * 2] + j;
        break;
      }
    }
  }

  mesh.setTexCoords(tAr);
  mesh.setFacesTexCoord(uvfAr);
}

export default { initTexCoordsDataFromOBJData };
