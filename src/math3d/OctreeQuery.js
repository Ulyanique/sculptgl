// Query stage of OctreeCell: slab-test ray collection and
// closest-point sphere collection over loose AABBs, both
// iterative over the shared traversal STACK and writing into a
// caller-provided Uint32Array buffer. Functions take the cell
// explicitly. Extracted from OctreeCell.js.

import OctreeCell from 'math3d/OctreeCell';

/** Collect faces in cells hit by a ray */
function collectIntersectRay(cell, vNear, eyeDir, collectFaces, leavesHit) {
  var vx = vNear[0];
  var vy = vNear[1];
  var vz = vNear[2];
  var irx = 1.0 / eyeDir[0];
  var iry = 1.0 / eyeDir[1];
  var irz = 1.0 / eyeDir[2];
  var acc = 0;

  var stack = OctreeCell.STACK;
  stack[0] = cell;
  var curStack = 1;
  while (curStack > 0) {
    var cell = stack[--curStack];
    var loose = cell._aabbLoose;
    var t1 = (loose[0] - vx) * irx;
    var t2 = (loose[3] - vx) * irx;
    var t3 = (loose[1] - vy) * iry;
    var t4 = (loose[4] - vy) * iry;
    var t5 = (loose[2] - vz) * irz;
    var t6 = (loose[5] - vz) * irz;
    var tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
    var tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
    if (tmax < 0 || tmin > tmax) // no intersection
      continue;

    var children = cell._children;
    if (children.length === 8) {
      for (var i = 0; i < 8; ++i)
        stack[curStack + i] = children[i];
      curStack += 8;
    } else {
      if (leavesHit) leavesHit.push(cell);
      var iFaces = cell._iFaces;
      collectFaces.set(iFaces, acc);
      acc += iFaces.length;
    }
  }
  return new Uint32Array(collectFaces.subarray(0, acc));
}

/** Collect faces inside a sphere */
function collectIntersectSphere(cell, vert, radiusSquared, collectFaces, leavesHit) {
  var vx = vert[0];
  var vy = vert[1];
  var vz = vert[2];
  var acc = 0;

  var stack = OctreeCell.STACK;
  stack[0] = cell;
  var curStack = 1;
  while (curStack > 0) {
    var cell = stack[--curStack];
    var loose = cell._aabbLoose;
    var dx = 0.0;
    var dy = 0.0;
    var dz = 0.0;

    if (loose[0] > vx) dx = loose[0] - vx;
    else if (loose[3] < vx) dx = loose[3] - vx;
    else dx = 0.0;

    if (loose[1] > vy) dy = loose[1] - vy;
    else if (loose[4] < vy) dy = loose[4] - vy;
    else dy = 0.0;

    if (loose[2] > vz) dz = loose[2] - vz;
    else if (loose[5] < vz) dz = loose[5] - vz;
    else dz = 0.0;

    if ((dx * dx + dy * dy + dz * dz) > radiusSquared) // no intersection
      continue;

    var children = cell._children;
    if (children.length === 8) {
      for (var i = 0; i < 8; ++i)
        stack[curStack + i] = children[i];
      curStack += 8;
    } else {
      if (leavesHit) leavesHit.push(cell);
      var iFaces = cell._iFaces;
      collectFaces.set(iFaces, acc);
      acc += iFaces.length;
    }
  }
  return new Uint32Array(collectFaces.subarray(0, acc));
}


export default { collectIntersectRay, collectIntersectSphere };
