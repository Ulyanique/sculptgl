// Mirror full vertex attributes (position/normal/color/material) into UV-seam duplicate slots
//
// Extracted from MeshDuplicates.js (which re-exports it as a facade).
// Takes the mesh as its first argument; no-ops unless a UV-based
// shader is active on a UV mesh.

function updateDuplicateGeometry(mesh, iVerts) {
  if (!mesh.isUsingTexCoords() || !mesh.hasUV())
    return;

  var vAr = mesh.getVertices();
  var cAr = mesh.getColors();
  var mAr = mesh.getMaterials();
  var nAr = mesh.getNormals();
  var startCount = mesh.getVerticesDuplicateStartCount();

  var full = iVerts === undefined;
  var nbVerts = full ? mesh.getNbVertices() : iVerts.length;
  for (var i = 0; i < nbVerts; ++i) {
    var ind = full ? i : iVerts[i];
    var start = startCount[ind * 2];
    if (start === 0)
      continue;

    var end = start + startCount[ind * 2 + 1];
    var idOrig = ind * 3;
    var vx = vAr[idOrig];
    var vy = vAr[idOrig + 1];
    var vz = vAr[idOrig + 2];
    var nx = nAr[idOrig];
    var ny = nAr[idOrig + 1];
    var nz = nAr[idOrig + 2];
    var cx = cAr[idOrig];
    var cy = cAr[idOrig + 1];
    var cz = cAr[idOrig + 2];
    var mx = mAr[idOrig];
    var my = mAr[idOrig + 1];
    var mz = mAr[idOrig + 2];
    for (var j = start; j < end; ++j) {
      var idDup = j * 3;
      vAr[idDup] = vx;
      vAr[idDup + 1] = vy;
      vAr[idDup + 2] = vz;
      nAr[idDup] = nx;
      nAr[idDup + 1] = ny;
      nAr[idDup + 2] = nz;
      cAr[idDup] = cx;
      cAr[idDup + 1] = cy;
      cAr[idDup + 2] = cz;
      mAr[idDup] = mx;
      mAr[idDup + 1] = my;
      mAr[idDup + 2] = mz;
    }
  }
}

export default { updateDuplicateGeometry };
