// Reverse subdivision driver: reconstructs the mesh one
// Catmull-Clark level below a subdivided mesh (used by
// Multimesh.computeReverse when stepping down from the finest
// level). Decomposition: ReversionTagging classifies fine vertices
// as even/odd, ReversionTopology rebuilds the coarse faces and
// vertices, ReversionData copies positions/colors/materials and
// UVs down; this module orchestrates the pipeline and its guards.

import ReversionData from 'editing/ReversionData';
import ReversionTagging from 'editing/ReversionTagging';
import ReversionTopology from 'editing/ReversionTopology';

var Reversion = {};

/** Apply the reverse of a subdivision */
Reversion.computeReverse = function (baseMesh, newMesh) {
  var nbFaces = baseMesh.getNbFaces();
  if (nbFaces % 4 !== 0)
    return false;

  // 0 not processed, -1 odd vertex, 1 even vertex
  var vEvenTags = new Int8Array(baseMesh.getNbVertices());
  if (!ReversionTagging.tagEvenVertices(baseMesh, vEvenTags))
    return false;

  var triFaceOrQuadCenter = new Int32Array(nbFaces / 4);
  if (!ReversionTopology.createFaces(baseMesh, newMesh, vEvenTags, triFaceOrQuadCenter))
    return false;

  ReversionTopology.createVertices(baseMesh, newMesh, triFaceOrQuadCenter);
  ReversionData.copyVerticesData(baseMesh, newMesh);

  if (baseMesh.hasUV())
    ReversionData.computeTexCoords(baseMesh, newMesh, triFaceOrQuadCenter);

  newMesh.allocateArrays();
  return true;
};


export default Reversion;
