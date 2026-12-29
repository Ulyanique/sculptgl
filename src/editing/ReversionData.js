// Coarse data downsampling for reverse subdivision: vertex data
// (positions/colors/materials) copied from the fine mesh's even
// vertices through the vertex mapping, and UV propagation
// (texcoord array rebuild plus per-face UV remapping across seam
// duplicates). Extracted from editing/Reversion.js.

import Utils from 'misc/Utils';

/** Copy the vertices data from up to low */
function copyVerticesData (baseMesh, newMesh) {
  var vArUp = baseMesh.getVertices();
  var cArUp = baseMesh.getColors();
  var mArUp = baseMesh.getMaterials();
  var vArDown = newMesh.getVertices();
  var cArDown = new Float32Array(vArDown.length);
  var mArDown = new Float32Array(vArDown.length);
  newMesh.setColors(cArDown);
  newMesh.setMaterials(mArDown);
  var vertexMapUp = newMesh.getVerticesMapping();
  var i = 0;
  var nbVertices = newMesh.getNbVertices();
  for (i = 0; i < nbVertices; ++i) {
    if (vertexMapUp[i] >= nbVertices)
      break;
  }

  if (i === nbVertices) {
    // we don't have to keep the vertex mapping
    var fArDown = newMesh.getFaces();
    var nb = fArDown.length;
    for (i = 0; i < nb; ++i) {
      var idv = fArDown[i];
      if (idv !== Utils.TRI_INDEX)
        fArDown[i] = vertexMapUp[idv];
    }

    // direct mapping for even vertices
    for (i = 0; i < nbVertices; ++i)
      vertexMapUp[i] = i;
    vArDown.set(vArUp.subarray(0, nbVertices * 3));
    cArDown.set(cArUp.subarray(0, nbVertices * 3));
    mArDown.set(mArUp.subarray(0, nbVertices * 3));
  } else {
    // we keep the vertex mapping
    newMesh.setEvenMapping(true);
    for (i = 0; i < nbVertices; ++i) {
      var id = i * 3;
      var idUp = vertexMapUp[i] * 3;
      vArDown[id] = vArUp[idUp];
      vArDown[id + 1] = vArUp[idUp + 1];
      vArDown[id + 2] = vArUp[idUp + 2];
      cArDown[id] = cArUp[idUp];
      cArDown[id + 1] = cArUp[idUp + 1];
      cArDown[id + 2] = cArUp[idUp + 2];
      mArDown[id] = mArUp[idUp];
      mArDown[id + 1] = mArUp[idUp + 1];
      mArDown[id + 2] = mArUp[idUp + 2];
    }
  }
}

/** Computes uv faces and uv coordinates for center vertices */
function computeFaceTexCoords (baseMesh, newMesh, triFaceOrQuadCenter, uvMap) {
  var fArUp = baseMesh.getFaces();
  var fArUVUp = baseMesh.getFacesTexCoord();
  var vrfSC = baseMesh.getVerticesRingFaceStartCount();
  var vrf = baseMesh.getVerticesRingFace();
  var dupUp = baseMesh.getVerticesDuplicateStartCount();

  var fAr = newMesh.getFaces();
  var fArUV = new Uint32Array(fAr);
  var vertexMapUp = newMesh.getVerticesMapping();

  for (var i = 0, len = fAr.length; i < len; ++i) {
    var iv = fAr[i];
    if (iv === Utils.TRI_INDEX)
      continue;

    var ivUp = vertexMapUp[iv];
    if (dupUp[ivUp * 2] === 0)
      continue;

    // vertex with duplicates
    var index = i % 4;
    var iCen = triFaceOrQuadCenter[(i - index) / 4];
    var vertUV = Utils.TRI_INDEX;
    if (iCen >= 0) {
      // tri
      var idCen = iCen * 4;
      var mid1, mid2;
      if (index === 0) {
        mid1 = fArUp[idCen + 1];
        mid2 = fArUp[idCen];
      } else if (index === 1) {
        mid1 = fArUp[idCen + 2];
        mid2 = fArUp[idCen + 1];
      } else {
        mid1 = fArUp[idCen];
        mid2 = fArUp[idCen + 2];
      }
      var startTri = vrfSC[ivUp * 2];
      var endTri = startTri + vrfSC[ivUp * 2 + 1];
      for (var idt = startTri; idt < endTri; ++idt) {
        var idTri = vrf[idt] * 4;
        var idMid1 = fArUp[idTri];
        var idMid2 = fArUp[idTri + 1];
        var idMid3 = fArUp[idTri + 2];
        if (idMid1 === mid1) {
          if (idMid2 === mid2) vertUV = fArUVUp[idTri + 2];
        } else if (idMid2 === mid1) {
          if (idMid3 === mid2) vertUV = fArUVUp[idTri];
        } else if (idMid3 === mid1) {
          if (idMid1 === mid2) vertUV = fArUVUp[idTri + 1];
        }
        if (vertUV !== Utils.TRI_INDEX) break;
      }
    } else {
      // quad
      iCen = -iCen - 1;
      var startQuad = vrfSC[iCen * 2];
      var endQuad = startQuad + 4;
      for (var idq = startQuad; idq < endQuad; ++idq) {
        var idQuad = vrf[idq] * 4;
        if (fArUp[idQuad] === ivUp) vertUV = fArUVUp[idQuad];
        else if (fArUp[idQuad + 1] === ivUp) vertUV = fArUVUp[idQuad + 1];
        else if (fArUp[idQuad + 2] === ivUp) vertUV = fArUVUp[idQuad + 2];
        else if (fArUp[idQuad + 3] === ivUp) vertUV = fArUVUp[idQuad + 3];
        if (vertUV !== Utils.TRI_INDEX) break;
      }
    }
    fArUV[i] = vertUV === ivUp ? vertUV : vertUV - uvMap[iv];
  }

  newMesh.setFacesTexCoord(fArUV);
}

/** Apply the reverse of a subdivision for the texCoord mesh */
function computeTexCoords (baseMesh, newMesh, triFaceOrQuadCenter) {
  var dupUp = baseMesh.getVerticesDuplicateStartCount();

  var nbVertices = newMesh.getNbVertices();
  var dup = new Uint32Array(nbVertices * 2);
  var vertexMapUp = newMesh.getVerticesMapping();

  var uvArUp = baseMesh.getTexCoords();
  var uvAr = new Float32Array(Utils.getMemory(baseMesh.getNbTexCoords() * 4 * 2), 0, baseMesh.getNbTexCoords() * 2);
  var uvMap = new Uint32Array(nbVertices);
  var nbTexCoords = nbVertices;
  for (var i = 0; i < nbVertices; ++i) {
    var ivUp = vertexMapUp[i];
    var start = dupUp[ivUp * 2];
    uvAr[i * 2] = uvArUp[ivUp * 2];
    uvAr[i * 2 + 1] = uvArUp[ivUp * 2 + 1];
    if (start === 0)
      continue;
    // vertex with duplicates
    var startOld = uvMap[i] = start - nbTexCoords;
    var nbDupl = dupUp[ivUp * 2 + 1];
    for (var j = nbTexCoords, end = nbTexCoords + nbDupl; j < end; ++j) {
      uvAr[j * 2] = uvArUp[(startOld + j) * 2];
      uvAr[j * 2 + 1] = uvArUp[(startOld + j) * 2 + 1];
    }
    dup[i * 2] = nbTexCoords;
    dup[i * 2 + 1] = nbDupl;
    nbTexCoords += nbDupl;
  }
  newMesh.setTexCoords(new Float32Array(uvAr.subarray(0, nbTexCoords * 2)));
  newMesh.setVerticesDuplicateStartCount(dup);

  computeFaceTexCoords(baseMesh, newMesh, triFaceOrQuadCenter, uvMap);
}


export default { copyVerticesData, computeTexCoords };
