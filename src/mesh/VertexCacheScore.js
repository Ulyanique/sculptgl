// Vertex-cache miss score (ACMR/ACTVR) for a mesh
//
// Extracted from VertexCacheOptimize.js (which re-exports it as a facade).
// Takes the mesh as its first argument.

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

export default { computeCacheScore };
