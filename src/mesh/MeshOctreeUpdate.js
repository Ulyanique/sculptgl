// Incremental octree maintenance for Mesh: remove/add moved faces
// and balance (prune/rebuild) dirty leaves.
//
// Extracted from MeshOctree.js (which re-exports it as a facade).
// Takes the mesh as its first argument.

import Utils from 'misc/Utils';
import OctreeCell from 'math3d/OctreeCell';

function updateOctreeRemove(mesh, iFaces) {
  var faceCenters = mesh.getFaceCenters();
  var fboxes = mesh.getFaceBoxes();
  var facePosInLeaf = mesh._meshData._facePosInLeaf;
  var faceLeaf = mesh._meshData._faceLeaf;
  var nbFaces = iFaces.length;
  var acc = 0;
  var facesToMove = new Uint32Array(Utils.getMemory(4 * nbFaces), 0, nbFaces);
  // recompute position inside the octree
  for (var i = 0; i < nbFaces; ++i) {
    var idFace = iFaces[i];
    var idb = idFace * 6;
    var idCen = idFace * 3;
    var leaf = faceLeaf[idFace];
    var ab = leaf._aabbSplit;

    var vx = faceCenters[idCen];
    var vy = faceCenters[idCen + 1];
    var vz = faceCenters[idCen + 2];

    if (vx <= ab[0] || vy <= ab[1] || vz <= ab[2] || vx > ab[3] || vy > ab[4] || vz > ab[5]) {
      // a face center has moved from its cell
      facesToMove[acc++] = iFaces[i];
      var facesInLeaf = leaf._iFaces;
      if (facesInLeaf.length > 0) { // remove faces from octree cell
        var iFaceLast = facesInLeaf[facesInLeaf.length - 1];
        var iPos = facePosInLeaf[idFace];
        facesInLeaf[iPos] = iFaceLast;
        facePosInLeaf[iFaceLast] = iPos;
        facesInLeaf.pop();
      }
    } else { // expands cell aabb loose if necessary
      leaf.expandsAabbLoose(fboxes[idb], fboxes[idb + 1], fboxes[idb + 2], fboxes[idb + 3], fboxes[idb + 4], fboxes[idb + 5]);
    }
  }
  return new Uint32Array(facesToMove.subarray(0, acc));
  }

function updateOctreeAdd(mesh, facesToMove) {
  var fc = mesh.getFaceCenters();
  var fb = mesh.getFaceBoxes();
  var facePosInLeaf = mesh._meshData._facePosInLeaf;
  var faceLeaf = mesh._meshData._faceLeaf;
  var nbFacesToMove = facesToMove.length;

  var root = mesh._meshData._octree;
  var rootSplit = root._aabbSplit;
  var xmin = rootSplit[0];
  var ymin = rootSplit[1];
  var zmin = rootSplit[2];
  var xmax = rootSplit[3];
  var ymax = rootSplit[4];
  var zmax = rootSplit[5];

  for (var i = 0; i < nbFacesToMove; ++i) { // add face to the octree
    var idFace = facesToMove[i];
    var idb = idFace * 6;
    var ibux = fb[idb];
    var ibuy = fb[idb + 1];
    var ibuz = fb[idb + 2];
    var iblx = fb[idb + 3];
    var ibly = fb[idb + 4];
    var iblz = fb[idb + 5];

    if (ibux > xmax || iblx < xmin || ibuy > ymax || ibly < ymin || ibuz > zmax || iblz < zmin) {
      // a face is outside the root node, we reconstruct the whole octree, slow... but rare
      mesh.computeOctree();
      mesh._meshData._leavesToUpdate.length = 0;
      break;
    }

    var idc = idFace * 3;
    var newleaf = root.addFace(idFace, ibux, ibuy, ibuz, iblx, ibly, iblz, fc[idc], fc[idc + 1], fc[idc + 2]);
    if (newleaf) {
      facePosInLeaf[idFace] = newleaf._iFaces.length - 1;
      faceLeaf[idFace] = newleaf;
    } else { // failed to insert face in octree, re-insert it back
      var facesInLeaf = faceLeaf[idFace]._iFaces;
      facePosInLeaf[idFace] = facesInLeaf.length;
      facesInLeaf.push(facesToMove[i]);
    }
  }
  }

function balanceOctree(mesh) {
  ++OctreeCell.FLAG;
  var leavesToUpdate = mesh._meshData._leavesToUpdate;
  var nbLeaves = leavesToUpdate.length;

  for (var i = 0; i < nbLeaves; ++i) {
    var leaf = leavesToUpdate[i];
    if (leaf._flag === OctreeCell.FLAG)
      continue;

    if (leaf._iFaces.length === 0)
      leaf.pruneIfPossible();
    else if (leaf._iFaces.length > OctreeCell.MAX_FACES && leaf._depth < OctreeCell.MAX_DEPTH)
      leaf.build(mesh);

    leaf._flag = OctreeCell.FLAG;
  }

  leavesToUpdate.length = 0;
  }

export default { updateOctreeRemove, updateOctreeAdd, balanceOctree };
