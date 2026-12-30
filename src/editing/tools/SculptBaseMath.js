// Vertex math helpers of SculptBase: front-vertex culling by
// view direction, material-weighted area normal/center, undo
// proxy synchronization, and laplacian smoothing with the edge
// rule. Functions take the tool instance explicitly. Extracted
// from SculptBase.js.

import Utils from 'misc/Utils';

/** Return the vertices that point toward the camera */
function getFrontVertices(tool, iVertsInRadius, eyeDir) {
  var nbVertsSelected = iVertsInRadius.length;
  var iVertsFront = new Uint32Array(Utils.getMemory(4 * nbVertsSelected), 0, nbVertsSelected);
  var acc = 0;
  var nAr = tool.getMesh().getNormals();
  var eyeX = eyeDir[0];
  var eyeY = eyeDir[1];
  var eyeZ = eyeDir[2];
  for (var i = 0; i < nbVertsSelected; ++i) {
    var id = iVertsInRadius[i];
    var j = id * 3;
    if ((nAr[j] * eyeX + nAr[j + 1] * eyeY + nAr[j + 2] * eyeZ) <= 0.0)
      iVertsFront[acc++] = id;
  }
  return new Uint32Array(iVertsFront.subarray(0, acc));
}

/** Compute average normal of a group of vertices with culling */
function areaNormal(tool, iVerts) {
  var mesh = tool.getMesh();
  var nAr = mesh.getNormals();
  var mAr = mesh.getMaterials();
  var anx = 0.0;
  var any = 0.0;
  var anz = 0.0;
  for (var i = 0, l = iVerts.length; i < l; ++i) {
    var ind = iVerts[i] * 3;
    var f = mAr[ind + 2];
    anx += nAr[ind] * f;
    any += nAr[ind + 1] * f;
    anz += nAr[ind + 2] * f;
  }
  var len = Math.sqrt(anx * anx + any * any + anz * anz);
  if (len === 0.0)
    return;
  len = 1.0 / len;
  return [anx * len, any * len, anz * len];
}

/** Compute average center of a group of vertices (with culling) */
function areaCenter(tool, iVerts) {
  var mesh = tool.getMesh();
  var vAr = mesh.getVertices();
  var mAr = mesh.getMaterials();
  var nbVerts = iVerts.length;
  var ax = 0.0;
  var ay = 0.0;
  var az = 0.0;
  var acc = 0;
  for (var i = 0; i < nbVerts; ++i) {
    var ind = iVerts[i] * 3;
    var f = mAr[ind + 2];
    acc += f;
    ax += vAr[ind] * f;
    ay += vAr[ind + 1] * f;
    az += vAr[ind + 2] * f;
  }
  return [ax / acc, ay / acc, az / acc];
}

/** Updates the vertices original coords that are sculpted for the first time in tool stroke */
function updateProxy(tool, iVerts) {
  var mesh = tool.getMesh();
  var vAr = mesh.getVertices();
  var vProxy = mesh.getVerticesProxy();
  if (vAr === vProxy)
    return;
  var vertStateFlags = mesh.getVerticesStateFlags();
  var stateFlag = Utils.STATE_FLAG;
  for (var i = 0, l = iVerts.length; i < l; ++i) {
    var id = iVerts[i];
    if (vertStateFlags[id] !== stateFlag) {
      var ind = id * 3;
      vProxy[ind] = vAr[ind];
      vProxy[ind + 1] = vAr[ind + 1];
      vProxy[ind + 2] = vAr[ind + 2];
    }
  }
}

/** Laplacian smooth. Special rule for vertex on the edge of the mesh. */
function laplacianSmooth(tool, iVerts, smoothVerts, vField) {
  var mesh = tool.getMesh();
  var vrvStartCount = mesh.getVerticesRingVertStartCount();
  var vertRingVert = mesh.getVerticesRingVert();
  var ringVerts = vertRingVert instanceof Array ? vertRingVert : null;
  var vertOnEdge = mesh.getVerticesOnEdge();
  var vAr = vField || mesh.getVertices();
  var nbVerts = iVerts.length;

  for (var i = 0; i < nbVerts; ++i) {
    var i3 = i * 3;
    var id = iVerts[i];

    var start, end;
    if (ringVerts) {
      vertRingVert = ringVerts[id];
      start = 0;
      end = vertRingVert.length;
    } else {
      start = vrvStartCount[id * 2];
      end = start + vrvStartCount[id * 2 + 1];
    }

    var idv = 0;
    var vcount = end - start;
    if (vcount <= 2) {
      idv = id * 3;
      smoothVerts[i3] = vAr[idv];
      smoothVerts[i3 + 1] = vAr[idv + 1];
      smoothVerts[i3 + 2] = vAr[idv + 2];
      continue;
    }

    var avx = 0.0;
    var avy = 0.0;
    var avz = 0.0;
    var j = 0;

    if (vertOnEdge[id] === 1) {
      var nbVertEdge = 0;
      for (j = start; j < end; ++j) {
        idv = vertRingVert[j];
        // we average only with vertices that are also on the edge
        if (vertOnEdge[idv] === 1) {
          idv *= 3;
          avx += vAr[idv];
          avy += vAr[idv + 1];
          avz += vAr[idv + 2];
          ++nbVertEdge;
        }
      }

      if (nbVertEdge >= 2) {
        smoothVerts[i3] = avx / nbVertEdge;
        smoothVerts[i3 + 1] = avy / nbVertEdge;
        smoothVerts[i3 + 2] = avz / nbVertEdge;
        continue;
      }
      avx = avy = avz = 0.0;
    }

    for (j = start; j < end; ++j) {
      idv = vertRingVert[j] * 3;
      avx += vAr[idv];
      avy += vAr[idv + 1];
      avz += vAr[idv + 2];
    }

    smoothVerts[i3] = avx / vcount;
    smoothVerts[i3 + 1] = avy / vcount;
    smoothVerts[i3 + 2] = avz / vcount;
  }
}


export default { getFrontVertices, areaNormal, areaCenter, updateProxy, laplacianSmooth };
