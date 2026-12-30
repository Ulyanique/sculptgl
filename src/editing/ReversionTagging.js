// Even/odd vertex tagging for reverse subdivision.
//
// A subdivided mesh is bipartite between even vertices (images of
// the coarse vertices) and odd vertices (edge/face points).
// detectExtraordinaryVertices flags valence anomalies, getSeed
// picks a starting vertex, tagVertices flood-fills the bipartite
// colouring from it (rejecting conflicts), and tagEvenVertices
// repeats until every vertex is classified. Extracted from
// editing/Reversion.js.

import Utils from 'misc/Utils';

function detectExtraordinaryVertices (mesh) {
  var nbVertices = mesh.getNbVertices();
  var fAr = mesh.getFaces();
  var onEdge = mesh.getVerticesOnEdge();
  var vrvStartCount = mesh.getVerticesRingVertStartCount();
  var vrf = mesh.getVerticesRingFace();
  var vrfStartCount = mesh.getVerticesRingFaceStartCount();
  var vExtraTags = new Int8Array(nbVertices);
  for (var i = 0; i < nbVertices; ++i) {
    var id = i * 2;
    var len = vrvStartCount[id + 1];
    var startFace = vrfStartCount[id];
    var countFace = vrfStartCount[id + 1];
    var vBorder = onEdge[i];
    var nbQuad = 0;
    for (var j = startFace, endFace = startFace + countFace; j < endFace; ++j) {
      nbQuad += fAr[vrf[j] * 4 + 3] === Utils.TRI_INDEX ? 0 : 1;
    }

    if (nbQuad === 0) {
      // tris
      if ((!vBorder && len !== 6) || (vBorder && len !== 4))
        vExtraTags[i] = 1;
    } else if (nbQuad === countFace) {
      // quads
      if ((!vBorder && len !== 4) || (vBorder && len !== 3))
        vExtraTags[i] = 1;
    } else {
      // quad and tri
      if (vBorder || len !== 5)
        vExtraTags[i] = 1;
    }
  }
  return vExtraTags;
}

/** Return the first extraordinary vertex if it exists... or a random vertex otherwise */
function getSeed (mesh, vEvenTags, vExtraTags) {
  var i = 0;
  var nbVertices = mesh.getNbVertices();
  for (i = 0; i < nbVertices; ++i) {
    if (vEvenTags[i] !== 0)
      continue;
    if (vExtraTags[i] === 1)
      return i;
  }
  // no extraordinary vertices...
  var onEdge = mesh.getVerticesOnEdge();
  for (i = 0; i < nbVertices; ++i) {
    if (vEvenTags[i] !== 0) continue; // skip already processed vertex
    if (onEdge[i] !== 1) break;
  }
  // cancels reversion if there is no edge vertex
  if (i === nbVertices) return -1;
  // find the first non-already processed vertex
  for (i = 0; i < nbVertices; ++i) {
    if (vEvenTags[i] === 0) return i;
  }
  return -1;
}

/** Tag the even vertices */
function tagVertices (mesh, vExtraTags, vEvenTags) {
  var tagFlag = ++Utils.TAG_FLAG;
  var vFlags = mesh.getVerticesTagFlags();
  var vrvSC = mesh.getVerticesRingVertStartCount();
  var vrv = mesh.getVerticesRingVert();
  var onEdge = mesh.getVerticesOnEdge();

  var vSeed = getSeed(mesh, vEvenTags, vExtraTags);
  if (vSeed < 0)
    return false;

  vEvenTags[vSeed] = 1;
  var stack = new Uint32Array(Utils.getMemory(mesh.getNbVertices() * 4), 0, mesh.getNbVertices());
  stack[0] = vSeed;
  var curStack = 1;

  while (curStack > 0) {
    var idVert = stack[--curStack];
    var start = vrvSC[idVert * 2];
    var end = start + vrvSC[idVert * 2 + 1];
    var i = 0;
    var stamp = ++tagFlag;
    // tag the odd vertices
    for (i = start; i < end; ++i) {
      var oddi = vrv[i];
      vFlags[oddi] = stamp;
      // already an even vertex
      if (vEvenTags[oddi] === 1) {
        Utils.TAG_FLAG = tagFlag;
        return false;
      }
      vEvenTags[oddi] = -1; //odd vertex
      vFlags[oddi] = stamp;
    }
    // stamp-1 means odd vertex, while stamp ==> locally already
    // visited candidates opposites even vertex
    stamp = ++tagFlag;
    for (i = start; i < end; ++i) {
      var oddId = vrv[i];
      // extraordinary vertex marked as odd vertex
      if (vExtraTags[oddId] !== 0 && !onEdge[oddId]) {
        Utils.TAG_FLAG = tagFlag;
        return false;
      }
      var oddStart = vrvSC[oddId * 2];
      var oddEnd = oddStart + vrvSC[oddId * 2 + 1];
      // find opposite vertex
      for (var j = oddStart; j < oddEnd; ++j) {
        var evenj = vrv[j];
        if (evenj === idVert)
          continue;
        if (vFlags[evenj] >= (stamp - 1)) // see comments above
          continue;
        vFlags[evenj] = stamp;
        if (vEvenTags[evenj] !== 0) // already processed
          continue;
        var oppStart = vrvSC[evenj * 2];
        var oppEnd = oppStart + vrvSC[evenj * 2 + 1];
        var nbOdd = 0;
        for (var k = oppStart; k < oppEnd; ++k) {
          if (vFlags[vrv[k]] === (stamp - 1))
            nbOdd++;
        }
        if (nbOdd === 2) {
          vEvenTags[evenj] = -1;
        } else {
          vEvenTags[evenj] = 1;
          stack[curStack++] = evenj;
        }
      }
    }
  }
  Utils.TAG_FLAG = tagFlag;
  return true;
}

/** Tag the even vertices */
function tagEvenVertices (mesh, vEvenTags) {
  var nbVertices = mesh.getNbVertices();
  var vExtraTags = detectExtraordinaryVertices(mesh);
  var running = true;
  while (running) {
    if (!tagVertices(mesh, vExtraTags, vEvenTags))
      return false;
    running = false;
    for (var i = 0; i < nbVertices; ++i) {
      if (vEvenTags[i] === 0) {
        running = true;
        break;
      }
    }
  }
  return true;
}


export default { tagEvenVertices };
