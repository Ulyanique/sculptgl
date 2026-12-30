// Pre-transform vertex compaction/remapping (drops unused vertices)
//
// Extracted from VertexCacheOptimize.js (which re-exports it as a facade).
// Takes the mesh as its first argument.

import Utils from 'misc/Utils';

function optimizePreTransform(mesh) {
  // pre transform optimization (not as important as post transform though)
  // it also removes unused vertices

  var vArOld = mesh.getVertices();
  var cArOld = mesh.getColors();
  var mArOld = mesh.getMaterials();
  var nbVertices = mesh.getNbVertices();

  var fAr = mesh.getFaces();
  var fArCount = mesh.getNbFaces() * 4;

  var vArNew = new Float32Array(nbVertices * 3);
  var cArNew = new Float32Array(nbVertices * 3);
  var mArNew = new Float32Array(nbVertices * 3);

  var idvPos = new Uint32Array(nbVertices);
  var acc = 0;
  var i = 0;
  for (i = 0; i < fArCount; ++i) {
    var iv = fAr[i];
    if (iv === Utils.TRI_INDEX) continue;

    var tag = idvPos[iv] - 1;
    if (tag === -1) {
      var idNew = acc * 3;
      var idOld = iv * 3;
      vArNew[idNew] = vArOld[idOld];
      vArNew[idNew + 1] = vArOld[idOld + 1];
      vArNew[idNew + 2] = vArOld[idOld + 2];

      cArNew[idNew] = cArOld[idOld];
      cArNew[idNew + 1] = cArOld[idOld + 1];
      cArNew[idNew + 2] = cArOld[idOld + 2];

      mArNew[idNew] = mArOld[idOld];
      mArNew[idNew + 1] = mArOld[idOld + 1];
      mArNew[idNew + 2] = mArOld[idOld + 2];

      tag = acc++;
      idvPos[iv] = tag + 1;
    }

    fAr[i] = tag;
  }

  var nbUnusedVertex = nbVertices - acc;
  if (nbUnusedVertex > 0)
    mesh.setNbVertices(acc);

  // Only the unique "positoned" vertices are pre transform, because sculptgl 
  // requires the duplicate vertices to be after the uniques positioned vertices
  if (mesh.hasUV()) {
    var fArUV = mesh.getFacesTexCoord();
    // remap unique vertex i
    for (i = 0; i < fArCount; ++i) {
      var iduv = fArUV[i];
      if (iduv < nbVertices) fArUV[i] = idvPos[iduv] - 1;
      else if (iduv !== Utils.TRI_INDEX) fArUV[i] -= nbUnusedVertex;
    }

    var nbUV = mesh.getNbTexCoords();
    var nbUVNew = mesh.getNbTexCoords() - nbUnusedVertex;

    var tAr = mesh.getTexCoords();
    var tArNew = new Float32Array(nbUVNew * 2);
    var dupUVNew = new Uint32Array(acc * 2);
    var dupUV = mesh.getVerticesDuplicateStartCount();

    for (i = 0; i < nbVertices; ++i) {
      var i2 = i * 2;
      var start = dupUV[i2];
      var newiv = (idvPos[i] - 1) * 2;
      if (newiv < 0) continue;

      if (start > 0) {
        dupUVNew[newiv] = start - nbUnusedVertex;
        dupUVNew[newiv + 1] = dupUV[i2 + 1];
      }

      tArNew[newiv] = tAr[i2];
      tArNew[newiv + 1] = tAr[i2 + 1];
    }

    for (i = nbVertices; i < nbUV; ++i) {
      var ivd = i * 2;
      var ivdnew = (i - nbUnusedVertex) * 2;
      tArNew[ivdnew] = tAr[ivd];
      tArNew[ivdnew + 1] = tAr[ivd + 1];
    }

    mesh.setVerticesDuplicateStartCount(dupUVNew);
    mesh.setTexCoords(tArNew);
  }

  vArOld.set(vArNew);
  cArOld.set(cArNew);
  mArOld.set(mArNew);

}

export default { optimizePreTransform };
