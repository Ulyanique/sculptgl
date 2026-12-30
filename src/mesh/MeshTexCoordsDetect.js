// UV-seam duplicate detection for MeshTexCoords: scans face corners
// and records, per vertex, the first-seen UV (kept on the original
// slot) plus any further distinct UVs as duplicates.
//
// Extracted from MeshTexCoords.js. Takes the mesh as its first
// argument; `len` is the faces/uvfArOrig common length already
// validated (and integrity-fixed) by the caller.

import Utils from 'misc/Utils';

function detectDuplicates(mesh, uvAr, uvfArOrig, len) {
  var fAr = mesh.getFaces();
  var nbVertices = mesh.getNbVertices();
  var i = 0;
  var j = 0;
  var iv = 0;
  var tag = 0;

  // detect duplicates vertices because of tex coords
  var tagV = new Int32Array(nbVertices);
  // vertex without uv might receive random values...
  var tArTemp = new Float32Array(Utils.getMemory(nbVertices * 4 * 2), 0, nbVertices * 2);
  var dup = [];
  var acc = 0;
  var nbDuplicates = 0;
  for (i = 0; i < len; ++i) {
    iv = fAr[i];
    if (iv === Utils.TRI_INDEX)
      continue;

    var uv = uvfArOrig[i];
    tag = tagV[iv];
    if (tag === (uv + 1))
      continue;

    if (tag === 0) {
      tagV[iv] = uv + 1;
      tArTemp[iv * 2] = uvAr[uv * 2];
      tArTemp[iv * 2 + 1] = uvAr[uv * 2 + 1];
      continue;
    }

    // first duplicate
    if (tag > 0) {
      tagV[iv] = --acc;
      dup.push([uv]);
      ++nbDuplicates;
      continue;
    }
    // check if we need to insert a new duplicate
    var dupArray = dup[-tag - 1];
    var nbDup = dupArray.length;
    for (j = 0; j < nbDup; ++j) {
      if (dupArray[j] === uv)
        break;
    }
    // insert new duplicate
    if (j === nbDup) {
      ++nbDuplicates;
      dupArray.push(uv);
    }
  }

  return { tagV, dup, nbDuplicates, tArTemp };
}

export default { detectDuplicates };
