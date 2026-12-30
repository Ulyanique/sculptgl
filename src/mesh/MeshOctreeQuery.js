// Octree ray/sphere face collection for Mesh.
//
// Extracted from MeshOctree.js (which re-exports it as a facade).
// Takes the mesh as its first argument.

import Utils from 'misc/Utils';

function intersectRay(mesh, vNear, eyeDir, collectLeaves) {
  var nbFaces = mesh.getNbFaces();
  var collectFaces = new Uint32Array(Utils.getMemory(nbFaces * 4), 0, nbFaces);
  return mesh._meshData._octree.collectIntersectRay(vNear, eyeDir, collectFaces, collectLeaves ? mesh._meshData._leavesToUpdate : undefined);
  }

function intersectSphere(mesh, vert, radiusSquared, collectLeaves) {
  var nbFaces = mesh.getNbFaces();
  var collectFaces = new Uint32Array(Utils.getMemory(nbFaces * 4), 0, nbFaces);
  return mesh._meshData._octree.collectIntersectSphere(vert, radiusSquared, collectFaces, collectLeaves ? mesh._meshData._leavesToUpdate : undefined);
  }

export default { intersectRay, intersectSphere };
