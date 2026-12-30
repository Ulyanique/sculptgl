// Compaction step of decimation: swap-with-last removal of marked
// triangles/vertices, keeping rings, octree leaves and undo state in
// sync. Extracted from Decimation.js; operates on the DecData
// singleton set up by the driver.

import Utils from 'misc/Utils';
import DecData from 'mesh/dynamic/DecimationData';

/** Update last triangle of array and move its position */
function deleteTriangle (iTri) {
  var mesh = DecData._mesh;
  var vrf = mesh.getVerticesRingFace();
  var ftf = mesh.getFacesTagFlags();
  var fAr = mesh.getFaces();
  var pil = mesh.getFacePosInLeaf();
  var fleaf = mesh.getFaceLeaf();
  var fstf = mesh.getFacesStateFlags();

  var oldPos = pil[iTri];
  var iTrisLeaf = fleaf[iTri]._iFaces;
  var lastTri = iTrisLeaf[iTrisLeaf.length - 1];
  if (iTri !== lastTri) {
    iTrisLeaf[oldPos] = lastTri;
    pil[lastTri] = oldPos;
  }
  iTrisLeaf.pop();

  var lastPos = mesh.getNbTriangles() - 1;
  if (lastPos === iTri) {
    mesh.addNbFace(-1);
    return;
  }
  var id = lastPos * 4;
  var iv1 = fAr[id];
  var iv2 = fAr[id + 1];
  var iv3 = fAr[id + 2];

  // undo-redo
  DecData._states.pushVertices([iv1, iv2, iv3]);
  DecData._states.pushFaces([lastPos]);

  Utils.replaceElement(vrf[iv1], lastPos, iTri);
  Utils.replaceElement(vrf[iv2], lastPos, iTri);
  Utils.replaceElement(vrf[iv3], lastPos, iTri);

  var leafLast = fleaf[lastPos];
  var pilLast = pil[lastPos];
  leafLast._iFaces[pilLast] = iTri;
  fleaf[iTri] = leafLast;
  pil[iTri] = pilLast;

  ftf[iTri] = ftf[lastPos];
  fstf[iTri] = fstf[lastPos];
  iTri *= 4;
  fAr[iTri] = iv1;
  fAr[iTri + 1] = iv2;
  fAr[iTri + 2] = iv3;
  fAr[iTri + 3] = Utils.TRI_INDEX;

  DecData._iVertsDecimated.push(iv1, iv2, iv3);

  mesh.addNbFace(-1);
}

/** Update last vertex of array and move its position */
function deleteVertex (iVert) {
  var mesh = DecData._mesh;
  var vrv = mesh.getVerticesRingVert();
  var vrf = mesh.getVerticesRingFace();
  var vAr = mesh.getVertices();
  var nAr = mesh.getNormals();
  var cAr = mesh.getColors();
  var mAr = mesh.getMaterials();
  var fAr = mesh.getFaces();
  var vtf = mesh.getVerticesTagFlags();
  var vstf = mesh.getVerticesStateFlags();
  var vsctf = mesh.getVerticesSculptFlags();

  var lastPos = mesh.getNbVertices() - 1;
  if (iVert === lastPos) {
    mesh.addNbVertice(-1);
    return;
  }
  var id = 0;

  // undo-redo
  var states = DecData._states;
  states.pushVertices([lastPos]);

  var iTris = vrf[lastPos];
  var ring = vrv[lastPos];
  var nbTris = iTris.length;
  var nbRing = ring.length;
  var i = 0;
  for (i = 0; i < nbTris; ++i) {
    id = iTris[i];
    states.pushFaces([id]); // undo-redo

    id *= 4;
    if (fAr[id] === lastPos) fAr[id] = iVert;
    else if (fAr[id + 1] === lastPos) fAr[id + 1] = iVert;
    else fAr[id + 2] = iVert;
  }

  for (i = 0; i < nbRing; ++i) {
    id = ring[i];
    states.pushVertices([id]); // undo-redo
    Utils.replaceElement(vrv[id], lastPos, iVert);
  }

  vrv[iVert] = vrv[lastPos].slice(); // slice ?
  vrf[iVert] = vrf[lastPos].slice(); // slice ?
  vtf[iVert] = vtf[lastPos];
  vstf[iVert] = vstf[lastPos];
  vsctf[iVert] = vsctf[lastPos];
  var idLast = lastPos * 3;
  id = iVert * 3;
  vAr[id] = vAr[idLast];
  vAr[id + 1] = vAr[idLast + 1];
  vAr[id + 2] = vAr[idLast + 2];
  nAr[id] = nAr[idLast];
  nAr[id + 1] = nAr[idLast + 1];
  nAr[id + 2] = nAr[idLast + 2];
  cAr[id] = cAr[idLast];
  cAr[id + 1] = cAr[idLast + 1];
  cAr[id + 2] = cAr[idLast + 2];
  mAr[id] = mAr[idLast];
  mAr[id + 1] = mAr[idLast + 1];
  mAr[id + 2] = mAr[idLast + 2];

  mesh.addNbVertice(-1);
}

/** Apply deletion on vertices and triangles */
function applyDeletion () {
  var iTrisToDelete = DecData._iTrisToDelete;
  Utils.tidy(iTrisToDelete);
  var nbTrisDelete = iTrisToDelete.length;
  var i = 0;
  for (i = nbTrisDelete - 1; i >= 0; --i)
    deleteTriangle(iTrisToDelete[i]);

  var iVertsToDelete = DecData._iVertsToDelete;
  Utils.tidy(iVertsToDelete);
  var nbVertsToDelete = iVertsToDelete.length;
  for (i = nbVertsToDelete - 1; i >= 0; --i)
    deleteVertex(iVertsToDelete[i]);
}


export default { deleteTriangle, deleteVertex, applyDeletion };
