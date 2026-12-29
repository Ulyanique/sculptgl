// Vertex-cache optimization for Mesh (Tipsy post-transform + pre-transform
// re-indexing; see computeCacheScore's ACMR metric).
//
// Extracted from Mesh.js (which delegates to these functions). Every
// function takes the mesh as its first argument.


import Utils from 'misc/Utils';
function computeCacheScore(mesh) {
    var fAr = mesh.getFaces();
    var nbFaces = mesh.getNbFaces();

    var sizeCache = 32;
    var cache = [];
    cache.length = sizeCache;

    var cacheMiss = 0;
    var k = 0;
    for (var i = 0; i < nbFaces; ++i) {
      var id = i * 3;
      var nbPoly = fAr[id + 3] !== Utils.TRI_INDEX ? 4 : 3;
      // check in cache
      for (var j = 0; j < nbPoly; ++j) {

        var idFace = fAr[id + j];
        // check in cache
        for (k = 0; k < sizeCache; ++k) {
          if (cache[k] === undefined) {
            cache[k] = idFace;
            cacheMiss++;
            break;
          } else if (cache[k] === idFace) {
            break;
          }
        }

        if (k === sizeCache) {
          cacheMiss++;
          cache.shift();
          cache.push(idFace);
        }
      }
    }

    return {
      ACMR: cacheMiss / nbFaces,
      ACTVR: cacheMiss / mesh.getNbVertices()
    };
  }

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


export default { computeCacheScore, optimizePostTransform, optimizePreTransform };
