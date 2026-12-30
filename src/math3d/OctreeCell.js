// OctreeCell facade: one node of the face octree (loose AABB for
// intersection tests, split AABB for exact center routing).
// Owns the constructor, AABB setters and the shared traversal
// STACK/statics, delegating the three clusters to dedicated
// modules, which receive the cell explicitly and dispatch back
// through the facade (the build stage creates child cells via
// this class at call time):
//
//   OctreeBuild    subdivision, leaf registration, center routing
//   OctreeQuery    ray / sphere face collection
//   OctreeMutate   addFace descent, pruning, loose expansion
//
// Public API unchanged (MeshOctree is the sole consumer).

import OctreeBuild from 'math3d/OctreeBuild';
import OctreeMutate from 'math3d/OctreeMutate';
import OctreeQuery from 'math3d/OctreeQuery';

class OctreeCell {
  constructor(parent) {
    this._parent = parent ? parent : null; // parent
    this._depth = parent ? parent._depth + 1 : 0; // depth of current node
    this._children = []; // children

    // extended boundary for intersect test
    this._aabbLoose = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

    // boundary in order to store exactly the face according to their center
    this._aabbSplit = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    this._iFaces = []; // faces (if cell is a leaf)

    this._flag = 0; // to track deleted cell
  }

  resetNbFaces(nbFaces) {
    var facesAll = this._iFaces;
    facesAll.length = nbFaces;
    for (var i = 0; i < nbFaces; ++i)
      facesAll[i] = i;
  }

  setAabbSplit(xmin, ymin, zmin, xmax, ymax, zmax) {
    var aabb = this._aabbSplit;
    aabb[0] = xmin;
    aabb[1] = ymin;
    aabb[2] = zmin;
    aabb[3] = xmax;
    aabb[4] = ymax;
    aabb[5] = zmax;
  }

  setAabbLoose(xmin, ymin, zmin, xmax, ymax, zmax) {
    var aabb = this._aabbLoose;
    aabb[0] = xmin;
    aabb[1] = ymin;
    aabb[2] = zmin;
    aabb[3] = xmax;
    aabb[4] = ymax;
    aabb[5] = zmax;
  }

  build(mesh) {
    OctreeBuild.build(this, mesh);
  }

  constructLeaf(mesh) {
    OctreeBuild.constructLeaf(this, mesh);
  }

  constructChildren(mesh) {
    OctreeBuild.constructChildren(this, mesh);
  }

  collectIntersectRay(vNear, eyeDir, collectFaces, leavesHit) {
    return OctreeQuery.collectIntersectRay(this, vNear, eyeDir, collectFaces, leavesHit);
  }

  collectIntersectSphere(vert, radiusSquared, collectFaces, leavesHit) {
    return OctreeQuery.collectIntersectSphere(this, vert, radiusSquared, collectFaces, leavesHit);
  }

  addFace(faceId, bxmin, bymin, bzmin, bxmax, bymax, bzmax, cx, cy, cz) {
    return OctreeMutate.addFace(this, faceId, bxmin, bymin, bzmin, bxmax, bymax, bzmax, cx, cy, cz);
  }

  pruneIfPossible() {
    OctreeMutate.pruneIfPossible(this);
  }

  expandsAabbLoose(bxmin, bymin, bzmin, bxmax, bymax, bzmax) {
    OctreeMutate.expandsAabbLoose(this, bxmin, bymin, bzmin, bxmax, bymax, bzmax);
  }

}

OctreeCell.FLAG = 0;

OctreeCell.MAX_DEPTH = 8;
OctreeCell.MAX_FACES = 100; // maximum faces per cell
(function () {
  var nb = 1 + 7 * OctreeCell.MAX_DEPTH;
  var stack = OctreeCell.STACK = new Array(nb);
  for (var i = 0; i < nb; ++i)
    stack[i] = null;
})();

export default OctreeCell;
