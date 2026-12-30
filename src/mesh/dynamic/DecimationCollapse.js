// Edge-collapse step of decimation: given two triangles sharing an
// edge, either collapse the edge (merging iv2 into iv1, averaging
// attributes, repositioning to the ring centroid projected on the
// averaged normal) or flip it when the link condition would break.
// Markings for the deletion pass go to DecData. Extracted from
// Decimation.js.

import Utils from 'misc/Utils';
import DecData from 'mesh/dynamic/DecimationData';

function sortFunc (a, b) {
  return a - b;
}

/** Decimate 2 triangles (collapse 1 edge) */
function edgeCollapse (iTri1, iTri2, iv1, iv2, ivOpp1, ivOpp2, iTris) {
  var mesh = DecData._mesh;
  var vAr = mesh.getVertices();
  var nAr = mesh.getNormals();
  var cAr = mesh.getColors();
  var mAr = mesh.getMaterials();
  var fAr = mesh.getFaces();

  var vtf = mesh.getVerticesTagFlags();
  var ftf = mesh.getFacesTagFlags();
  var vrv = mesh.getVerticesRingVert();
  var vrf = mesh.getVerticesRingFace();

  var ring1 = vrv[iv1];
  var ring2 = vrv[iv2];
  var tris1 = vrf[iv1];
  var tris2 = vrf[iv2];

  // vertices on the edge... we don't do anything
  if (ring1.length !== tris1.length || ring2.length !== tris2.length)
    return;

  var ringOpp1 = vrv[ivOpp1];
  var ringOpp2 = vrv[ivOpp2];
  var trisOpp1 = vrf[ivOpp1];
  var trisOpp2 = vrf[ivOpp2];
  if (ringOpp1.length !== trisOpp1.length || ringOpp2.length !== trisOpp2.length)
    return;

  DecData._iVertsDecimated.push(iv1, iv2);

  // undo-redo
  DecData._states.pushVertices(ring1);
  DecData._states.pushVertices(ring2);
  DecData._states.pushFaces(tris1);
  DecData._states.pushFaces(tris2);

  ring1.sort(sortFunc);
  ring2.sort(sortFunc);

  var id = 0;
  if (Utils.intersectionArrays(ring1, ring2).length >= 3) { // edge flip
    Utils.removeElement(tris1, iTri2);
    Utils.removeElement(tris2, iTri1);
    trisOpp1.push(iTri2);
    trisOpp2.push(iTri1);

    id = iTri1 * 4;
    if (fAr[id] === iv2) fAr[id] = ivOpp2;
    else if (fAr[id + 1] === iv2) fAr[id + 1] = ivOpp2;
    else fAr[id + 2] = ivOpp2;

    id = iTri2 * 4;
    if (fAr[id] === iv1) fAr[id] = ivOpp1;
    else if (fAr[id + 1] === iv1) fAr[id + 1] = ivOpp1;
    else fAr[id + 2] = ivOpp1;

    mesh.computeRingVertices(iv1);
    mesh.computeRingVertices(iv2);
    mesh.computeRingVertices(ivOpp1);
    mesh.computeRingVertices(ivOpp2);
    // cleanUpSingularVertex(iv1);
    // cleanUpSingularVertex(iv2);
    // cleanUpSingularVertex(ivOpp1);
    // cleanUpSingularVertex(ivOpp2);
    return;
  }

  id = iv1 * 3;
  var id2 = iv2 * 3;
  var nx = nAr[id] + nAr[id2];
  var ny = nAr[id + 1] + nAr[id2 + 1];
  var nz = nAr[id + 2] + nAr[id2 + 2];
  var len = nx * nx + ny * ny + nz * nz;
  if (len === 0) {
    nx = 1.0;
  } else {
    len = 1.0 / Math.sqrt(len);
    nx *= len;
    ny *= len;
    nz *= len;
  }
  nAr[id] = nx;
  nAr[id + 1] = ny;
  nAr[id + 2] = nz;
  cAr[id] = (cAr[id] + cAr[id2]) * 0.5;
  cAr[id + 1] = (cAr[id + 1] + cAr[id2 + 1]) * 0.5;
  cAr[id + 2] = (cAr[id + 2] + cAr[id2 + 2]) * 0.5;
  mAr[id] = (mAr[id] + mAr[id2]) * 0.5;
  mAr[id + 1] = (mAr[id + 1] + mAr[id2 + 1]) * 0.5;
  mAr[id + 2] = (mAr[id + 2] + mAr[id2 + 2]) * 0.5;

  Utils.removeElement(tris1, iTri1);
  Utils.removeElement(tris1, iTri2);
  Utils.removeElement(tris2, iTri1);
  Utils.removeElement(tris2, iTri2);
  Utils.removeElement(trisOpp1, iTri1);
  Utils.removeElement(trisOpp2, iTri2);

  var nb = tris2.length;
  var i = 0;
  for (i = 0; i < nb; ++i) {
    var tri2 = tris2[i];
    tris1.push(tri2);
    var iTri = tri2 * 4;
    if (fAr[iTri] === iv2) fAr[iTri] = iv1;
    else if (fAr[iTri + 1] === iv2) fAr[iTri + 1] = iv1;
    else fAr[iTri + 2] = iv1;
  }
  nb = ring2.length;
  for (i = 0; i < nb; ++i)
    ring1.push(ring2[i]);

  mesh.computeRingVertices(iv1);

  // flat smooth the vertex...
  var meanX = 0.0;
  var meanY = 0.0;
  var meanZ = 0.0;
  var nbRing1 = ring1.length;
  for (i = 0; i < nbRing1; ++i) {
    var ivRing = ring1[i];
    mesh.computeRingVertices(ivRing);
    ivRing *= 3;
    meanX += vAr[ivRing];
    meanY += vAr[ivRing + 1];
    meanZ += vAr[ivRing + 2];
  }
  meanX /= nbRing1;
  meanY /= nbRing1;
  meanZ /= nbRing1;
  var dot = nx * (meanX - vAr[id]) + ny * (meanY - vAr[id + 1]) + nz * (meanZ - vAr[id + 2]);
  vAr[id] = meanX - nx * dot;
  vAr[id + 1] = meanY - ny * dot;
  vAr[id + 2] = meanZ - nz * dot;

  vtf[iv2] = ftf[iTri1] = ftf[iTri2] = -1;
  DecData._iVertsToDelete.push(iv2);
  DecData._iTrisToDelete.push(iTri1, iTri2);

  nb = tris1.length;
  for (i = 0; i < nb; ++i)
    iTris.push(tris1[i]);

  // cleanUpSingularVertex(iv1);
}

/** Decimate triangles (find orientation of the 2 triangles) */
function decimateTriangles (iTri1, iTri2, iTris) {
  if (iTri2 === -1)
    return;
  var fAr = DecData._mesh.getFaces();

  var id = iTri1 * 4;
  var iv11 = fAr[id];
  var iv21 = fAr[id + 1];
  var iv31 = fAr[id + 2];

  id = iTri2 * 4;
  var iv12 = fAr[id];
  var iv22 = fAr[id + 1];
  var iv32 = fAr[id + 2];

  if (iv11 === iv12) {
    if (iv21 === iv32) edgeCollapse(iTri1, iTri2, iv11, iv21, iv31, iv22, iTris);
    else edgeCollapse(iTri1, iTri2, iv11, iv31, iv21, iv32, iTris);
  } else if (iv11 === iv22) {
    if (iv21 === iv12) edgeCollapse(iTri1, iTri2, iv11, iv21, iv31, iv32, iTris);
    else edgeCollapse(iTri1, iTri2, iv11, iv31, iv21, iv12, iTris);
  } else if (iv11 === iv32) {
    if (iv21 === iv22) edgeCollapse(iTri1, iTri2, iv11, iv21, iv31, iv12, iTris);
    else edgeCollapse(iTri1, iTri2, iv11, iv31, iv21, iv22, iTris);
  } else if (iv21 === iv12) edgeCollapse(iTri1, iTri2, iv31, iv21, iv11, iv22, iTris);
  else if (iv21 === iv22) edgeCollapse(iTri1, iTri2, iv31, iv21, iv11, iv32, iTris);
  else edgeCollapse(iTri1, iTri2, iv31, iv21, iv11, iv12, iTris);
}

/** Find opposite triangle */
function findOppositeTriangle (iTri, iv1, iv2) {
  var vrf = DecData._mesh.getVerticesRingFace();
  var iTris1 = vrf[iv1];
  var iTris2 = vrf[iv2];
  iTris1.sort(sortFunc);
  iTris2.sort(sortFunc);
  var res = Utils.intersectionArrays(iTris1, iTris2);
  if (res.length !== 2)
    return -1;
  return res[0] === iTri ? res[1] : res[0];
}


export default { edgeCollapse, decimateTriangles, findOppositeTriangle };
