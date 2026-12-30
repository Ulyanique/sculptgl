// Mutation stage of OctreeCell: incremental face insertion with
// split-AABB descent and loose-AABB growth along the path,
// bottom-up pruning of empty subtrees, and loose-AABB expansion
// up the parent chain (early stop when an ancestor already
// contains the box). Functions take the cell explicitly.
// Extracted from OctreeCell.js.

import OctreeCell from 'math3d/OctreeCell';

/** Add a face in the octree, subdivide the cell if necessary */
function addFace(cell, faceId, bxmin, bymin, bzmin, bxmax, bymax, bzmax, cx, cy, cz) {
  var stack = OctreeCell.STACK;
  stack[0] = cell;
  var curStack = 1;
  while (curStack > 0) {
    var cell = stack[--curStack];
    var split = cell._aabbSplit;
    if (cx <= split[0]) continue;
    if (cy <= split[1]) continue;
    if (cz <= split[2]) continue;
    if (cx > split[3]) continue;
    if (cy > split[4]) continue;
    if (cz > split[5]) continue;

    var loose = cell._aabbLoose;
    // expands cell aabb loose with aabb face
    if (bxmin < loose[0]) loose[0] = bxmin;
    if (bymin < loose[1]) loose[1] = bymin;
    if (bzmin < loose[2]) loose[2] = bzmin;
    if (bxmax > loose[3]) loose[3] = bxmax;
    if (bymax > loose[4]) loose[4] = bymax;
    if (bzmax > loose[5]) loose[5] = bzmax;
    var children = cell._children;

    if (children.length === 8) {
      for (var i = 0; i < 8; ++i)
        stack[curStack + i] = children[i];
      curStack += 8;
    } else {
      cell._iFaces.push(faceId);
      return cell;
    }
  }
}

/** Cut leaves if needed */
function pruneIfPossible(cell) {
  var cell = cell;
  while (cell._parent) {
    var parent = cell._parent;

    var children = parent._children;
    // means that the current cell has already pruned
    if (children.length === 0)
      return;

    // check if we can prune
    for (var i = 0; i < 8; ++i) {
      var child = children[i];
      if (child._iFaces.length > 0 || child._children.length === 8) {
        return;
      }
    }

    children.length = 0;
    cell = parent;
  }
}

/** Expand aabb loose */
function expandsAabbLoose(cell, bxmin, bymin, bzmin, bxmax, bymax, bzmax) {
  var parent = cell;
  while (parent) {
    var pLoose = parent._aabbLoose;
    var proceed = false;
    if (bxmin < pLoose[0]) {
      pLoose[0] = bxmin;
      proceed = true;
    }
    if (bymin < pLoose[1]) {
      pLoose[1] = bymin;
      proceed = true;
    }
    if (bzmin < pLoose[2]) {
      pLoose[2] = bzmin;
      proceed = true;
    }
    if (bxmax > pLoose[3]) {
      pLoose[3] = bxmax;
      proceed = true;
    }
    if (bymax > pLoose[4]) {
      pLoose[4] = bymax;
      proceed = true;
    }
    if (bzmax > pLoose[5]) {
      pLoose[5] = bzmax;
      proceed = true;
    }
    parent = proceed ? parent._parent : null;
  }
}


export default { addFace, pruneIfPossible, expandsAabbLoose };
