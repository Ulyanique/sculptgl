// UV-seam duplicate vertices for Mesh.
//
// Duplicated vertex slots (appended after the unique vertices by
// initTexCoordsDataFromOBJData) must mirror their original vertex's
// attributes whenever the original is edited while a UV-based shader
// is active. Extracted from Mesh.js (which delegates to these
// functions, keeping the public API unchanged); every function takes
// the mesh as its first argument.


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

function updateDuplicateColorsAndMaterials(mesh, iVerts) {
    if (!mesh.isUsingTexCoords() || !mesh.hasUV())
      return;

    var cAr = mesh.getColors();
    var mAr = mesh.getMaterials();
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
      var cx = cAr[idOrig];
      var cy = cAr[idOrig + 1];
      var cz = cAr[idOrig + 2];
      var mx = mAr[idOrig];
      var my = mAr[idOrig + 1];
      var mz = mAr[idOrig + 2];
      for (var j = start; j < end; ++j) {
        var idDup = j * 3;
        cAr[idDup] = cx;
        cAr[idDup + 1] = cy;
        cAr[idDup + 2] = cz;
        mAr[idDup] = mx;
        mAr[idDup + 1] = my;
        mAr[idDup + 2] = mz;
      }
    }
}


export default { updateDuplicateGeometry, updateDuplicateColorsAndMaterials };
