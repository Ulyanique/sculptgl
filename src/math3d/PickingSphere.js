// Sphere vertex selection: vertices inside the brush sphere
// around the picked point, either by octree cell candidates
// (pickVerticesInSphere) or by topological flood fill from the
// picked face (pickVerticesInSphereTopological, supports both ring
// topologies). Picks are tagged with SCULPT_FLAG so downstream
// sculpting can find them. Extracted from the Picking module.

import { vec3 } from 'gl-matrix';
import Utils from 'misc/Utils';

/** Find all the vertices inside the sphere */
function pickVerticesInSphere(picking, rLocal2) {
  var mesh = picking._mesh;
  var vAr = mesh.getVertices();
  var vertSculptFlags = mesh.getVerticesSculptFlags();
  var inter = picking.getIntersectionPoint();

  var iFacesInCells = mesh.intersectSphere(inter, rLocal2, true);
  var iVerts = mesh.getVerticesFromFaces(iFacesInCells);
  var nbVerts = iVerts.length;

  var sculptFlag = ++Utils.SCULPT_FLAG;
  var pickedVertices = new Uint32Array(Utils.getMemory(4 * nbVerts), 0, nbVerts);
  var acc = 0;
  var itx = inter[0];
  var ity = inter[1];
  var itz = inter[2];

  for (var i = 0; i < nbVerts; ++i) {
    var ind = iVerts[i];
    var j = ind * 3;
    var dx = itx - vAr[j];
    var dy = ity - vAr[j + 1];
    var dz = itz - vAr[j + 2];
    if ((dx * dx + dy * dy + dz * dz) < rLocal2) {
      vertSculptFlags[ind] = sculptFlag;
      pickedVertices[acc++] = ind;
    }
  }

  picking._pickedVertices = new Uint32Array(pickedVertices.subarray(0, acc));
  return picking._pickedVertices;
}

function _isInsideSphere(picking, id, inter, rLocal2) {
  if (id === Utils.TRI_INDEX) return false;
  var iv = id * 3;
  return vec3.sqrDist(inter, picking._mesh.getVertices().subarray(iv, iv + 3)) <= rLocal2;
}

/** Find all the vertices inside the sphere (with topological check) */
function pickVerticesInSphereTopological(picking, rLocal2) {
  var mesh = picking._mesh;
  var nbVertices = mesh.getNbVertices();
  var vAr = mesh.getVertices();
  var fAr = mesh.getFaces();

  var vrvStartCount = mesh.getVerticesRingVertStartCount();
  var vertRingVert = mesh.getVerticesRingVert();
  var ringVerts = vertRingVert instanceof Array ? vertRingVert : null;

  var vertSculptFlags = mesh.getVerticesSculptFlags();
  var vertTagFlags = mesh.getVerticesTagFlags();

  var sculptFlag = ++Utils.SCULPT_FLAG;
  var tagFlag = ++Utils.TAG_FLAG;

  var inter = picking.getIntersectionPoint();
  var itx = inter[0];
  var ity = inter[1];
  var itz = inter[2];

  var pickedVertices = new Uint32Array(Utils.getMemory(4 * nbVertices), 0, nbVertices);
  var idf = picking.getPickedFace() * 4;
  var acc = 1;

  if (_isInsideSphere(picking, fAr[idf], inter, rLocal2)) pickedVertices[0] = fAr[idf];
  else if (_isInsideSphere(picking, fAr[idf + 1], inter, rLocal2)) pickedVertices[0] = fAr[idf + 1];
  else if (_isInsideSphere(picking, fAr[idf + 2], inter, rLocal2)) pickedVertices[0] = fAr[idf + 2];
  else if (_isInsideSphere(picking, fAr[idf + 3], inter, rLocal2)) pickedVertices[0] = fAr[idf + 3];
  else acc = 0;

  if (acc === 1) {
    vertSculptFlags[pickedVertices[0]] = sculptFlag;
    vertTagFlags[pickedVertices[0]] = tagFlag;
  }

  for (var i = 0; i < acc; ++i) {
    var id = pickedVertices[i];
    var start, end;
    if (ringVerts) {
      vertRingVert = ringVerts[id];
      start = 0;
      end = vertRingVert.length;
    } else {
      start = vrvStartCount[id * 2];
      end = start + vrvStartCount[id * 2 + 1];
    }

    for (var j = start; j < end; ++j) {
      var idv = vertRingVert[j];
      if (vertTagFlags[idv] === tagFlag)
        continue;
      vertTagFlags[idv] = tagFlag;

      var id3 = idv * 3;
      var dx = itx - vAr[id3];
      var dy = ity - vAr[id3 + 1];
      var dz = itz - vAr[id3 + 2];
      if ((dx * dx + dy * dy + dz * dz) > rLocal2)
        continue;

      vertSculptFlags[idv] = sculptFlag;
      pickedVertices[acc++] = idv;
    }
  }

  picking._pickedVertices = new Uint32Array(pickedVertices.subarray(0, acc));
  return picking._pickedVertices;
}

export default { pickVerticesInSphere, _isInsideSphere, pickVerticesInSphereTopological };
