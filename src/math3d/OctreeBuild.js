// Tree construction stage of OctreeCell: iterative subdivision
// (shared traversal STACK), leaf registration of faces into
// faceLeaf/facePosInLeaf with loose-AABB expansion, and center
// based routing into the 8 children. Functions take the cell
// explicitly and dispatch back through the facade. The facade
// import is used only at call time (cycle is runtime-only).
// Extracted from OctreeCell.js.

import OctreeCell from 'math3d/OctreeCell';

/** Subdivide octree, aabbSplit must be already set, and aabbLoose will be expanded if it's a leaf  */
function build(cell, mesh) {
  var i = 0;

  var stack = OctreeCell.STACK;
  stack[0] = cell;
  var curStack = 1;
  var leaves = [];
  while (curStack > 0) {
    var cell = stack[--curStack];
    var nbFaces = cell._iFaces.length;
    if (nbFaces > OctreeCell.MAX_FACES && cell._depth < OctreeCell.MAX_DEPTH) {
      cell.constructChildren(mesh);
      var children = cell._children;
      for (i = 0; i < 8; ++i)
        stack[curStack + i] = children[i];
      curStack += 8;
    } else if (nbFaces > 0) {
      leaves.push(cell);
    }
  }

  var nbLeaves = leaves.length;
  for (i = 0; i < nbLeaves; ++i)
    leaves[i].constructLeaf(mesh);
}

/** Construct the leaf  */
function constructLeaf(cell, mesh) {
  var iFaces = cell._iFaces;
  var nbFaces = iFaces.length;
  var bxmin = Infinity;
  var bymin = Infinity;
  var bzmin = Infinity;
  var bxmax = -Infinity;
  var bymax = -Infinity;
  var bzmax = -Infinity;
  var faceBoxes = mesh.getFaceBoxes();
  var facePosInLeaf = mesh.getFacePosInLeaf();
  var faceLeaf = mesh.getFaceLeaf();
  for (var i = 0; i < nbFaces; ++i) {
    var id = iFaces[i];
    faceLeaf[id] = cell;
    facePosInLeaf[id] = i;
    id *= 6;
    var xmin = faceBoxes[id];
    var ymin = faceBoxes[id + 1];
    var zmin = faceBoxes[id + 2];
    var xmax = faceBoxes[id + 3];
    var ymax = faceBoxes[id + 4];
    var zmax = faceBoxes[id + 5];
    if (xmin < bxmin) bxmin = xmin;
    if (xmax > bxmax) bxmax = xmax;
    if (ymin < bymin) bymin = ymin;
    if (ymax > bymax) bymax = ymax;
    if (zmin < bzmin) bzmin = zmin;
    if (zmax > bzmax) bzmax = zmax;
  }
  cell.expandsAabbLoose(bxmin, bymin, bzmin, bxmax, bymax, bzmax);
}

/** Construct sub cells of the octree */
function constructChildren(cell, mesh) {
  var split = cell._aabbSplit;
  var xmin = split[0];
  var ymin = split[1];
  var zmin = split[2];
  var xmax = split[3];
  var ymax = split[4];
  var zmax = split[5];
  var dX = (xmax - xmin) * 0.5;
  var dY = (ymax - ymin) * 0.5;
  var dZ = (zmax - zmin) * 0.5;
  var xcen = (xmax + xmin) * 0.5;
  var ycen = (ymax + ymin) * 0.5;
  var zcen = (zmax + zmin) * 0.5;

  var child0 = new OctreeCell(cell);
  var child1 = new OctreeCell(cell);
  var child2 = new OctreeCell(cell);
  var child3 = new OctreeCell(cell);
  var child4 = new OctreeCell(cell);
  var child5 = new OctreeCell(cell);
  var child6 = new OctreeCell(cell);
  var child7 = new OctreeCell(cell);

  var iFaces0 = child0._iFaces;
  var iFaces1 = child1._iFaces;
  var iFaces2 = child2._iFaces;
  var iFaces3 = child3._iFaces;
  var iFaces4 = child4._iFaces;
  var iFaces5 = child5._iFaces;
  var iFaces6 = child6._iFaces;
  var iFaces7 = child7._iFaces;
  var faceCenters = mesh.getFaceCenters();
  var iFaces = cell._iFaces;
  var nbFaces = iFaces.length;
  for (var i = 0; i < nbFaces; ++i) {
    var iFace = iFaces[i];
    var id = iFace * 3;
    var cx = faceCenters[id];
    var cy = faceCenters[id + 1];
    var cz = faceCenters[id + 2];

    if (cx > xcen) {
      if (cy > ycen) {
        if (cz > zcen) iFaces6.push(iFace);
        else iFaces5.push(iFace);
      } else {
        if (cz > zcen) iFaces2.push(iFace);
        else iFaces1.push(iFace);
      }
    } else {
      if (cy > ycen) {
        if (cz > zcen) iFaces7.push(iFace);
        else iFaces4.push(iFace);
      } else {
        if (cz > zcen) iFaces3.push(iFace);
        else iFaces0.push(iFace);
      }
    }
  }

  child0.setAabbSplit(xmin, ymin, zmin, xcen, ycen, zcen);
  child1.setAabbSplit(xmin + dX, ymin, zmin, xcen + dX, ycen, zcen);
  child2.setAabbSplit(xcen, ycen - dY, zcen, xmax, ymax - dY, zmax);
  child3.setAabbSplit(xmin, ymin, zmin + dZ, xcen, ycen, zcen + dZ);
  child4.setAabbSplit(xmin, ymin + dY, zmin, xcen, ycen + dY, zcen);
  child5.setAabbSplit(xcen, ycen, zcen - dZ, xmax, ymax, zmax - dZ);
  child6.setAabbSplit(xcen, ycen, zcen, xmax, ymax, zmax);
  child7.setAabbSplit(xcen - dX, ycen, zcen, xmax - dX, ymax, zmax);

  cell._children.length = 0;
  cell._children.push(child0, child1, child2, child3, child4, child5, child6, child7);
  iFaces.length = 0;
}


export default { build, constructLeaf, constructChildren };
