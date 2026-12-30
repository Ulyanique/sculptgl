// Crack filling for adaptive subdivision.
//
// When a neighbor triangle was split at a shared edge, this module
// stitches the unsplit triangle to the new midpoint vertex (one edge
// at a time, choosing the split that minimizes vertex valence) so the
// mesh stays crack-free. Extracted from Subdivision.js; operates on
// the SubData singleton set up by the driver.

import Utils from 'misc/Utils';
import SubData from 'mesh/dynamic/SubdivisionData';

/** Fill crack on one triangle */
function fillTriangle (iTri, iv1, iv2, iv3, ivMid) {
  var mesh = SubData._mesh;

  var vrv = mesh.getVerticesRingVert();
  var vrf = mesh.getVerticesRingFace();
  var pil = mesh.getFacePosInLeaf();
  var fleaf = mesh.getFaceLeaf();
  var fstf = mesh.getFacesStateFlags();
  var fAr = mesh.getFaces();

  var j = iTri * 4;
  fAr[j] = iv1;
  fAr[j + 1] = ivMid;
  fAr[j + 2] = iv3;
  fAr[j + 3] = Utils.TRI_INDEX;
  var leaf = fleaf[iTri];
  var iTrisLeaf = leaf._iFaces;

  vrv[ivMid].push(iv3);
  vrv[iv3].push(ivMid);

  var iNewTri = mesh.getNbTriangles();
  vrf[ivMid].push(iTri, iNewTri);

  j = iNewTri * 4;
  fAr[j] = ivMid;
  fAr[j + 1] = iv2;
  fAr[j + 2] = iv3;
  fAr[j + 3] = Utils.TRI_INDEX;
  fstf[iNewTri] = Utils.STATE_FLAG;
  fleaf[iNewTri] = leaf;
  pil[iNewTri] = iTrisLeaf.length;

  vrf[iv3].push(iNewTri);
  Utils.replaceElement(vrf[iv2], iTri, iNewTri);

  iTrisLeaf.push(iNewTri);
  mesh.addNbFace(1);
}

/**
 * Fill the triangles. It checks if a newly vertex has been created at the middle
 * of the edge. If several split are needed, it first chooses the split that minimize
 * the valence of the vertex.
 */
function fillTriangles (iTris) {
  var mesh = SubData._mesh;
  var vrv = mesh.getVerticesRingVert();
  var fAr = mesh.getFaces();

  var nbTris = iTris.length;
  var iTrisNext = new Uint32Array(Utils.getMemory(4 * 2 * nbTris), 0, 2 * nbTris);
  var nbNext = 0;
  var vMap = SubData._verticesMap;
  for (var i = 0; i < nbTris; ++i) {
    var iTri = iTris[i];
    var j = iTri * 4;
    var iv1 = fAr[j];
    var iv2 = fAr[j + 1];
    var iv3 = fAr[j + 2];

    var val1 = vMap.get(Math.min(iv1, iv2) + '+' + Math.max(iv1, iv2));
    var val2 = vMap.get(Math.min(iv2, iv3) + '+' + Math.max(iv2, iv3));
    var val3 = vMap.get(Math.min(iv1, iv3) + '+' + Math.max(iv1, iv3));

    var num1 = vrv[iv1].length;
    var num2 = vrv[iv2].length;
    var num3 = vrv[iv3].length;
    var split = 0;
    if (val1) {
      if (val2) {
        if (val3) {
          if (num1 < num2 && num1 < num3) split = 2;
          else if (num2 < num3) split = 3;
          else split = 1;
        } else if (num1 < num3) split = 2;
        else split = 1;
      } else if (val3 && num2 < num3) split = 3;
      else split = 1;
    } else if (val2) {
      if (val3 && num2 < num1) split = 3;
      else split = 2;
    } else if (val3) split = 3;

    if (split === 1) fillTriangle(iTri, iv1, iv2, iv3, val1);
    else if (split === 2) fillTriangle(iTri, iv2, iv3, iv1, val2);
    else if (split === 3) fillTriangle(iTri, iv3, iv1, iv2, val3);
    else continue;
    iTrisNext[nbNext++] = iTri;
    iTrisNext[nbNext++] = mesh.getNbTriangles() - 1;
  }
  return new Uint32Array(iTrisNext.subarray(0, nbNext));
}


export default { fillTriangle, fillTriangles };
