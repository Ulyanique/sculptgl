// Tipsy post-transform face reordering (index-buffer order)
//
// Extracted from VertexCacheOptimize.js (which re-exports it as a facade).
// Takes the mesh as its first argument.

import Utils from 'misc/Utils';

function optimizePostTransform(mesh) {
  // post transform optimization (index buffer re-index), it implements tipsy
  // http://gfx.cs.princeton.edu/pubs/Sander_2007_%3ETR/tipsy.pdf

  var i = 0;
  var cacheSize = 32;
  var hasUV = mesh.hasUV();
  var fAr = mesh.getFaces();
  var fArUV = hasUV ? mesh.getFacesTexCoord() : fAr;

  var nbFaces = mesh.getNbFaces();
  var nbUniqueVertices = mesh.getNbVertices();
  var nbVertices = hasUV ? mesh.getNbTexCoords() : nbUniqueVertices;

  var dupUV = mesh.getVerticesDuplicateStartCount();
  var mapToUnique = new Uint32Array(nbVertices - nbUniqueVertices);
  if (hasUV) {
    for (i = 0; i < nbVertices; ++i) {
      var dupStart = dupUV[i * 2];
      var dupEnd = dupStart + dupUV[i * 2 + 1];
      for (var j = dupStart; j < dupEnd; ++j) {
        mapToUnique[j - nbUniqueVertices] = i;
      }
    }
  }

  var fringsStartCount = mesh.getVerticesRingFaceStartCount();
  var frings = mesh.getVerticesRingFace();

  var livesTriangles = new Int32Array(nbVertices);
  for (i = 0; i < nbUniqueVertices; ++i) {
    livesTriangles[i] = fringsStartCount[i * 2 + 1];
  }

  for (i = nbUniqueVertices; i < nbVertices; ++i) {
    livesTriangles[i] = fringsStartCount[mapToUnique[i - nbUniqueVertices] * 2 + 1];
  }

  var vTimeStamp = new Uint32Array(nbVertices);
  var timeStamp = cacheSize + 1;
  var cursor = 0;

  var deadEndStack = new Uint32Array(Utils.getMemory(4 * nbFaces * 4), 0, nbFaces * 4);
  var deadEndCount = 0;
  var emittedFaces = new Uint8Array(nbFaces);

  var fArUVNew = new Uint32Array(nbFaces * 4);
  var fArNew = hasUV ? new Uint32Array(nbFaces * 4) : fArUVNew;
  var fcount = 0;

  var fanningVertex = 0;
  while (fanningVertex >= 0) {

    var ringCandidates = [];

    var idRing = fanningVertex >= nbUniqueVertices ? mapToUnique[fanningVertex - nbUniqueVertices] : fanningVertex;
    var start = fringsStartCount[idRing * 2];
    var end = start + fringsStartCount[idRing * 2 + 1];

    for (i = start; i < end; ++i) {
      var idFace = frings[i];
      if (emittedFaces[idFace]) continue;
      emittedFaces[idFace] = 1;

      var idf = idFace * 4;

      var idv1 = deadEndStack[deadEndCount++] = fArUVNew[fcount++] = fArUV[idf];
      var idv2 = deadEndStack[deadEndCount++] = fArUVNew[fcount++] = fArUV[idf + 1];
      var idv3 = deadEndStack[deadEndCount++] = fArUVNew[fcount++] = fArUV[idf + 2];
      var idv4 = fArUVNew[fcount++] = fArUV[idf + 3];
      var isQuad = idv4 !== Utils.TRI_INDEX;

      if (hasUV) {
        fArNew[fcount - 4] = fAr[idf];
        fArNew[fcount - 3] = fAr[idf + 1];
        fArNew[fcount - 2] = fAr[idf + 2];
        fArNew[fcount - 1] = fAr[idf + 3];
      }

      ringCandidates.push(idv1, idv2, idv3);

      --livesTriangles[idv1];
      --livesTriangles[idv2];
      --livesTriangles[idv3];

      if (timeStamp - vTimeStamp[idv1] > cacheSize) vTimeStamp[idv1] = timeStamp++;
      if (timeStamp - vTimeStamp[idv2] > cacheSize) vTimeStamp[idv2] = timeStamp++;
      if (timeStamp - vTimeStamp[idv3] > cacheSize) vTimeStamp[idv3] = timeStamp++;

      if (isQuad) {
        deadEndStack[deadEndCount++] = idv4;
        ringCandidates.push(idv4);
        --livesTriangles[idv4];
        if (timeStamp - vTimeStamp[idv4] > cacheSize) vTimeStamp[idv4] = timeStamp++;
      }

    }

    // get emitted next vertex
    fanningVertex = -1;
    var bestPriority = -1;
    var nbCandidates = ringCandidates.length;
    for (i = 0; i < nbCandidates; ++i) {
      var idc = ringCandidates[i];
      var liveCount = livesTriangles[idc];
      if (liveCount <= 0) continue;

      var priority = 0;
      var posCache = timeStamp - vTimeStamp[idc];
      if (posCache + 2 * liveCount <= cacheSize) {
        priority = posCache;
      }

      if (priority > bestPriority) {
        bestPriority = priority;
        fanningVertex = idc;
      }
    }

    if (fanningVertex !== -1) continue;

    while (deadEndCount > 0) {
      var vEnd = deadEndStack[--deadEndCount];
      if (livesTriangles[vEnd] > 0) {
        fanningVertex = vEnd;
        break;
      }
    }

    if (fanningVertex !== -1) continue;

    while (cursor < nbVertices) {
      if (livesTriangles[cursor++] > 0) {
        fanningVertex = cursor - 1;
        break;
      }
    }

  }

  fArUV.set(fArUVNew.subarray(0, nbFaces * 4));
  if (hasUV) fAr.set(fArNew.subarray(0, nbFaces * 4));

}

export default { optimizePostTransform };
