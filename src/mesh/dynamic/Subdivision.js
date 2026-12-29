// Adaptive-topology subdivision driver (edge splits where edges
// exceed the detail level near the brush on MeshDynamic; see
// MeshDynamic.subdivide).
//
// Decomposition: SubdivisionData holds the shared SubData singleton,
// SubdivisionSplit detects edges to split and performs the splits,
// SubdivisionFill stitches cracks in unsplit neighbors; this module
// keeps one subdivision pass (expand, split, fill, smooth, tag) and
// the repeat-until-stable driver loop.

import { vec3 } from 'gl-matrix';
import Utils from 'misc/Utils';
import Smooth from 'editing/tools/Smooth';
import SubData from 'mesh/dynamic/SubdivisionData';
import SubdivisionSplit from 'mesh/dynamic/SubdivisionSplit';
import SubdivisionFill from 'mesh/dynamic/SubdivisionFill';

/**
 * Subdivide a set of triangle. Main steps are :
 * 1. Detect the triangles that need to be split, and at which edge the split should occur
 * 2. Subdivide all those triangles (split them in two)
 * 3. Take the 2-ring neighborhood of the triangles that have been split
 * 4. Fill the triangles (just create an edge where it's needed)
 * 5. Smooth newly created vertices (along the plane defined by their own normals)
 * 6. Tag the newly created vertices if they are inside the sculpt brush radius
 */
function subdivide (iTris) {
  var mesh = SubData._mesh;
  var nbVertsInit = mesh.getNbVertices();
  var nbTrisInit = mesh.getNbTriangles();
  SubData._verticesMap = new Map();

  var res = SubdivisionSplit.initSplit(iTris);
  var iTrisSubd = res[0];
  var split = res[1];
  if (iTrisSubd.length > 5) {
    iTrisSubd = mesh.expandsFaces(iTrisSubd, 3);
    split = new Uint8Array(iTrisSubd.length);
    split.set(res[1]);
  }

  // undo-redo
  SubData._states.pushVertices(mesh.getVerticesFromFaces(iTrisSubd));
  SubData._states.pushFaces(iTrisSubd);

  mesh.reAllocateArrays(split.length);
  SubdivisionSplit.subdivideTriangles(iTrisSubd, split);

  var i = 0;
  var nbNewTris = mesh.getNbTriangles() - nbTrisInit;
  var newTriangles = new Uint32Array(nbNewTris);
  for (i = 0; i < nbNewTris; ++i)
    newTriangles[i] = nbTrisInit + i;
  newTriangles = mesh.expandsFaces(newTriangles, 1);

  // undo-redo
  iTrisSubd = newTriangles.subarray(nbNewTris);
  SubData._states.pushVertices(mesh.getVerticesFromFaces(iTrisSubd));
  SubData._states.pushFaces(iTrisSubd);

  var temp = iTris;
  var nbTris = iTris.length;
  iTris = new Uint32Array(nbTris + newTriangles.length);
  iTris.set(temp);
  iTris.set(newTriangles, nbTris);

  var ftf = mesh.getFacesTagFlags();
  var nbTrisMask = iTris.length;
  var iTrisMask = new Uint32Array(Utils.getMemory(nbTrisMask * 4), 0, nbTrisMask);
  var nbTriMask = 0;
  var tagFlag = ++Utils.TAG_FLAG;
  for (i = 0; i < nbTrisMask; ++i) {
    var iTri = iTris[i];
    if (ftf[iTri] === tagFlag)
      continue;
    ftf[iTri] = tagFlag;
    iTrisMask[nbTriMask++] = iTri;
  }
  iTrisMask = new Uint32Array(iTrisMask.subarray(0, nbTriMask));

  var nbTrianglesOld = mesh.getNbTriangles();
  while (newTriangles.length > 0) {
    mesh.reAllocateArrays(newTriangles.length);
    newTriangles = SubdivisionFill.fillTriangles(newTriangles);
  }

  nbNewTris = mesh.getNbTriangles() - nbTrianglesOld;
  temp = iTrisMask;
  iTrisMask = new Uint32Array(nbTriMask + nbNewTris);
  iTrisMask.set(temp);
  for (i = 0; i < nbNewTris; ++i)
    iTrisMask[nbTriMask + i] = nbTrianglesOld + i;

  var nbVNew = mesh.getNbVertices() - nbVertsInit;
  var vNew = new Uint32Array(nbVNew);
  for (i = 0; i < nbVNew; ++i)
    vNew[i] = nbVertsInit + i;

  vNew = mesh.expandsVertices(vNew, 1);
  if (!SubData._linear) {
    var expV = vNew.subarray(nbVNew);
    var smo = new Smooth();
    smo.setToolMesh(mesh);
    smo.smoothTangent(expV, 1.0);
  }

  var vAr = mesh.getVertices();
  var vscf = mesh.getVerticesSculptFlags();
  var centerPoint = SubData._center;
  var xcen = centerPoint[0];
  var ycen = centerPoint[1];
  var zcen = centerPoint[2];

  var vertexSculptMask = Utils.SCULPT_FLAG;
  nbVNew = vNew.length;
  for (i = 0; i < nbVNew; ++i) {
    var ind = vNew[i];
    var j = ind * 3;
    var dx = vAr[j] - xcen;
    var dy = vAr[j + 1] - ycen;
    var dz = vAr[j + 2] - zcen;
    vscf[ind] = (dx * dx + dy * dy + dz * dz) < SubData._radius2 ? vertexSculptMask : vertexSculptMask - 1;
  }
  return iTrisMask;
}

var Subdivision = {};

/** Subdivide until every selected triangles comply with a detail level */
Subdivision.subdivision = function (mesh, iTris, center, radius2, detail2, states, linear) {
  SubData._mesh = mesh;
  SubData._linear = linear;
  vec3.copy(SubData._center, center);
  SubData._radius2 = radius2;
  SubData._edgeMax2 = detail2;
  SubData._states = states;

  var nbTriangles = 0;
  while (nbTriangles !== mesh.getNbTriangles()) {
    nbTriangles = mesh.getNbTriangles();
    iTris = subdivide(iTris);
  }
  return iTris;
};


export default Subdivision;
