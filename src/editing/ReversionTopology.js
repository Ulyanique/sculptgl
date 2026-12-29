// Coarse topology reconstruction for reverse subdivision:
// createFaces derives the coarse face list from the even/odd tags
// (quad centers are gathered through the corner tag edges), and
// createVertices builds the coarse vertex array plus the mapping
// back to fine-mesh vertices. Extracted from editing/Reversion.js.

import Utils from 'misc/Utils';

/** Creates the coarse faces from the tagged vertices */
function createFaces (baseMesh, newMesh, vEvenTags, triFaceOrQuadCenter) {
  var feAr = baseMesh.getFaceEdges();
  var fArUp = baseMesh.getFaces();
  var tagEdges = new Int32Array(baseMesh.getNbEdges());
  var i = 0;
  var nbFaces = baseMesh.getNbFaces();
  var acc = 0;
  var centerQuadUp = new Uint32Array(baseMesh.getNbVertices());

  var fArDown = new Uint32Array(nbFaces);
  for (i = 0; i < nbFaces; ++i)
    fArDown[i] = Utils.TRI_INDEX;

  for (i = 0; i < nbFaces; ++i) {
    var j = i * 4;
    var iv1 = fArUp[j];
    var iv2 = fArUp[j + 1];
    var iv3 = fArUp[j + 2];
    var iv4 = fArUp[j + 3];
    var tag1 = vEvenTags[iv1];
    var tag2 = vEvenTags[iv2];
    var tag3 = vEvenTags[iv3];
    if (iv4 === Utils.TRI_INDEX) {
      // center tri
      if (tag1 + tag2 + tag3 === -3) {
        triFaceOrQuadCenter[acc++] = i;
        continue;
      }
      // tri
      if (tag1 === 1) tagEdges[feAr[j + 1]] = iv1 + 1;
      else if (tag2 === 1) tagEdges[feAr[j + 2]] = iv2 + 1;
      else if (tag3 === 1) tagEdges[feAr[j]] = iv3 + 1;
      continue;
    }
    //quad
    var ivCorner = 0;
    var ivCenter = 0;
    var oppEdge = 0;
    if (tag1 === 1) {
      ivCorner = iv1;
      ivCenter = iv3;
      oppEdge = tagEdges[feAr[j + 1]] - 1;
      tagEdges[feAr[j + 2]] = iv1 + 1;
    } else if (tag2 === 1) {
      ivCorner = iv2;
      ivCenter = iv4;
      oppEdge = tagEdges[feAr[j + 2]] - 1;
      tagEdges[feAr[j + 3]] = iv2 + 1;
    } else if (tag3 === 1) {
      ivCorner = iv3;
      ivCenter = iv1;
      oppEdge = tagEdges[feAr[j + 3]] - 1;
      tagEdges[feAr[j]] = iv3 + 1;
    } else {
      ivCorner = iv4;
      ivCenter = iv2;
      oppEdge = tagEdges[feAr[j]] - 1;
      tagEdges[feAr[j + 1]] = iv4 + 1;
    }

    var quad = centerQuadUp[ivCenter] - 1;
    if (quad < 0) {
      triFaceOrQuadCenter[acc] = -ivCenter - 1;
      fArDown[acc * 4 + 3] = ivCorner;
      centerQuadUp[ivCenter] = ++acc;
      continue;
    }

    var idQuad = quad * 4;
    if (oppEdge < 0) {
      // no opposite edge
      if (fArDown[idQuad + 2] >= (Utils.TRI_INDEX - 1)) {
        fArDown[idQuad + 2] = ivCorner;
        fArDown[idQuad] = Utils.TRI_INDEX - 1;
      } else if (fArDown[idQuad] === Utils.TRI_INDEX) {
        fArDown[idQuad + 1] = ivCorner;
      } else {
        fArDown[idQuad + 1] = fArDown[idQuad + 2];
        fArDown[idQuad + 2] = ivCorner;
      }
    } else {
      // insert after oppEdge
      if (fArDown[idQuad + 1] === oppEdge) {
        fArDown[idQuad] = ivCorner;
      } else {
        fArDown[idQuad] = fArDown[idQuad + 1];
        if (fArDown[idQuad + 2] === oppEdge) {
          fArDown[idQuad + 1] = ivCorner;
        } else {
          fArDown[idQuad + 1] = fArDown[idQuad + 2];
          fArDown[idQuad + 2] = ivCorner;
        }
      }
    }
  }

  nbFaces /= 4;
  for (i = 0; i < nbFaces; ++i) {
    var cen = triFaceOrQuadCenter[i];
    var idFace = i * 4;
    if (cen < 0) { // quad
      // Sometimes... the way we revert quads does not always work
      // because of non-consistency clock wise order between neighbor quads
      var cmp = Utils.TRI_INDEX - 1;
      if (fArDown[idFace] >= cmp || fArDown[idFace + 1] >= Utils.TRI_INDEX || fArDown[idFace + 2] >= Utils.TRI_INDEX)
        return false;
      continue;
    }

    // tri
    var id = cen * 4;
    fArDown[idFace] = tagEdges[feAr[id]] - 1;
    fArDown[idFace + 1] = tagEdges[feAr[id + 1]] - 1;
    fArDown[idFace + 2] = tagEdges[feAr[id + 2]] - 1;
  }

  newMesh.setFaces(fArDown);
  return true;
}

/** Creates the vertices of the mesh */
function createVertices (baseMesh, newMesh, triFaceOrQuadCenter) {
  var acc = 0;
  var vertexMapUp = new Uint32Array(baseMesh.getNbVertices());
  newMesh.setVerticesMapping(vertexMapUp);
  var fArDown = newMesh.getFaces();
  var tagVert = new Int32Array(baseMesh.getNbVertices());
  var i = 0;
  var len = newMesh.getNbFaces() * 4;

  for (i = 0; i < len; ++i) {
    var iv = fArDown[i];
    if (iv === Utils.TRI_INDEX)
      continue;

    var tag = tagVert[iv] - 1;
    if (tag === -1) {
      tag = acc++;
      tagVert[iv] = tag + 1;
      vertexMapUp[tag] = iv;
    }
    fArDown[i] = tag;
  }

  newMesh.setVertices(new Float32Array(acc * 3));
  var fArUp = baseMesh.getFaces();
  var vrf = baseMesh.getVerticesRingFace();
  var vrfStartCount = baseMesh.getVerticesRingFaceStartCount();
  var tagMid = new Uint8Array(baseMesh.getNbVertices());
  len /= 4;
  for (i = 0; i < len; ++i) {
    var iCenter = triFaceOrQuadCenter[i];
    var mid1, mid2, mid3, mid4, mid5;
    var tag1, tag2, tag3, tag4, tag5;
    if (iCenter >= 0) {
      // tri
      var id = iCenter * 4;
      mid1 = fArUp[id + 1];
      mid2 = fArUp[id + 2];
      mid3 = fArUp[id];
      mid4 = Utils.TRI_INDEX;
      mid5 = Utils.TRI_INDEX;
    } else {
      // quad
      mid5 = -iCenter - 1;
      var idQuadDown = i * 4;
      var corner1 = vertexMapUp[fArDown[idQuadDown]];
      var corner2 = vertexMapUp[fArDown[idQuadDown + 1]];
      var corner3 = vertexMapUp[fArDown[idQuadDown + 2]];
      var corner4 = vertexMapUp[fArDown[idQuadDown + 3]];
      var start = vrfStartCount[mid5 * 2];
      var end = start + 4;
      for (var j = start; j < end; ++j) {
        var idQuad = vrf[j] * 4;
        var id1 = fArUp[idQuad];
        var id2 = fArUp[idQuad + 1];
        var id3 = fArUp[idQuad + 2];
        var id4 = fArUp[idQuad + 3];
        if (id1 === corner1) mid1 = id2;
        else if (id2 === corner1) mid1 = id3;
        else if (id3 === corner1) mid1 = id4;
        else if (id4 === corner1) mid1 = id1;

        if (id1 === corner2) mid2 = id2;
        else if (id2 === corner2) mid2 = id3;
        else if (id3 === corner2) mid2 = id4;
        else if (id4 === corner2) mid2 = id1;

        if (id1 === corner3) mid3 = id2;
        else if (id2 === corner3) mid3 = id3;
        else if (id3 === corner3) mid3 = id4;
        else if (id4 === corner3) mid3 = id1;

        if (id1 === corner4) mid4 = id2;
        else if (id2 === corner4) mid4 = id3;
        else if (id3 === corner4) mid4 = id4;
        else if (id4 === corner4) mid4 = id1;
      }
    }

    tag1 = tagMid[mid1];
    tag2 = tagMid[mid2];
    tag3 = tagMid[mid3];
    tag4 = mid4 !== Utils.TRI_INDEX ? tagMid[mid4] : -1;
    tag5 = mid5 !== Utils.TRI_INDEX ? tagMid[mid5] : -1;
    if (tag1 === 0) {
      tagMid[mid1] = 1;
      vertexMapUp[acc++] = mid1;
    }
    if (tag2 === 0) {
      tagMid[mid2] = 1;
      vertexMapUp[acc++] = mid2;
    }
    if (tag3 === 0) {
      tagMid[mid3] = 1;
      vertexMapUp[acc++] = mid3;
    }
    if (tag4 === 0) {
      tagMid[mid4] = 1;
      vertexMapUp[acc++] = mid4;
    }
    if (tag5 === 0) {
      tagMid[mid5] = 1;
      vertexMapUp[acc++] = mid5;
    }
  }
}


export default { createFaces, createVertices };
