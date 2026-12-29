// Multiresolution subdivision driver: one Catmull-Clark refinement
// level for MeshResolution stacks (full topology change when a level
// is added, partial positions-only preview otherwise).
//
// Decomposition: SubdivisionEven smooths original vertices,
// SubdivisionOdd creates edge/face vertices and subdivided faces,
// SubdivisionTexCoords propagates UVs; this module allocates the
// output arrays and orchestrates them. Subdivision.LINEAR is read
// here (Scene toggles it) and passed down explicitly.

import SubdivisionEven from 'editing/SubdivisionEven';
import SubdivisionOdd from 'editing/SubdivisionOdd';
import SubdivisionTexCoords from 'editing/SubdivisionTexCoords';

var Subdivision = {};
Subdivision.LINEAR = false;

/** Apply a complete subdivision (by updating the topology) */
Subdivision.fullSubdivision = function (baseMesh, newMesh) {
  var nbVertices = baseMesh.getNbVertices() + baseMesh.getNbEdges() + baseMesh.getNbQuads();
  newMesh.setVertices(new Float32Array(nbVertices * 3));
  newMesh.setColors(new Float32Array(nbVertices * 3));
  newMesh.setMaterials(new Float32Array(nbVertices * 3));
  newMesh.setFaces(new Uint32Array(baseMesh.getNbFaces() * 4 * 4));
  SubdivisionEven.applyEvenSmooth(baseMesh, newMesh.getVertices(), newMesh.getColors(), newMesh.getMaterials(), Subdivision.LINEAR);
  var tags = SubdivisionOdd.applyOddSmooth(baseMesh, newMesh.getVertices(), newMesh.getColors(), newMesh.getMaterials(), newMesh.getFaces(), Subdivision.LINEAR);
  if (baseMesh.hasUV())
    SubdivisionTexCoords.computeTexCoords(baseMesh, newMesh, tags);
  newMesh.allocateArrays();
};

/** Apply subdivision without topology computation */
Subdivision.partialSubdivision = function (baseMesh, vertOut, colorOut, materialOut) {
  SubdivisionEven.applyEvenSmooth(baseMesh, vertOut, colorOut, materialOut, Subdivision.LINEAR);
  SubdivisionOdd.applyOddSmooth(baseMesh, vertOut, colorOut, materialOut, undefined, Subdivision.LINEAR);
};


export default Subdivision;
