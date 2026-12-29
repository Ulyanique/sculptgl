// Neighborhood (ring) topology computation for Mesh.
//
// Extracted from Mesh.js (which delegates to these functions) to keep the
// god-class smaller and this logic independently testable. Every function
// takes the mesh as its first argument and only uses its public
// getters/setters, exactly like the original methods did with `this`.


import Utils from 'misc/Utils';
function initFaceRings(mesh) {
    var fAr = mesh.getFaces();
    var nbVertices = mesh.getNbVertices();
    var nbFaces = mesh.getNbFaces();
    var i = 0;
    var id = 0;
    var countRing = new Uint32Array(nbVertices);
    for (i = 0; i < nbFaces; ++i) {
      id = i * 4;
      countRing[fAr[id]]++;
      countRing[fAr[id + 1]]++;
      countRing[fAr[id + 2]]++;
      var i4 = fAr[id + 3];
      if (i4 !== Utils.TRI_INDEX)
        countRing[i4]++;
    }

    var ringFace = mesh.getVerticesRingFaceStartCount();
    var acc = 0;
    for (i = 0; i < nbVertices; ++i) {
      var count = countRing[i];
      ringFace[i * 2] = acc;
      ringFace[i * 2 + 1] = count;
      acc += count;
    }

    var vrf = new Uint32Array(Utils.getMemory(4 * nbFaces * 6), 0, nbFaces * 6);
    acc = 0;
    for (i = 0; i < nbFaces; ++i) {
      id = i * 4;
      var iv1 = fAr[id];
      var iv2 = fAr[id + 1];
      var iv3 = fAr[id + 2];
      var iv4 = fAr[id + 3];
      vrf[ringFace[iv1 * 2] + (--countRing[iv1])] = i;
      vrf[ringFace[iv2 * 2] + (--countRing[iv2])] = i;
      vrf[ringFace[iv3 * 2] + (--countRing[iv3])] = i;
      if (iv4 !== Utils.TRI_INDEX) {
        vrf[ringFace[iv4 * 2] + (--countRing[iv4])] = i;
        ++acc;
      }
    }

    mesh._meshData._vertRingFace = new Uint32Array(vrf.subarray(0, nbFaces * 3 + acc));
  }

  /** Update a group of vertices' normal */

function updateVerticesNormal(mesh, iVerts) {
    var vrfStartCount = mesh.getVerticesRingFaceStartCount();
    var vertRingFace = mesh.getVerticesRingFace();
    var ringFaces = vertRingFace instanceof Array ? vertRingFace : null;
    var nAr = mesh.getNormals();
    var faceNormals = mesh.getFaceNormals();

    var full = iVerts === undefined;
    var nbVerts = full ? mesh.getNbVertices() : iVerts.length;
    for (var i = 0; i < nbVerts; ++i) {
      var ind = full ? i : iVerts[i];
      var start, end;
      if (ringFaces) {
        vertRingFace = ringFaces[ind];
        start = 0;
        end = vertRingFace.length;
      } else {
        start = vrfStartCount[ind * 2];
        end = start + vrfStartCount[ind * 2 + 1];
      }
      var nx = 0.0;
      var ny = 0.0;
      var nz = 0.0;
      for (var j = start; j < end; ++j) {
        var id = vertRingFace[j] * 3;
        nx += faceNormals[id];
        ny += faceNormals[id + 1];
        nz += faceNormals[id + 2];
      }
      var len = end - start;
      if (len !== 0.0) len = 1.0 / len;
      ind *= 3;
      nAr[ind] = nx * len;
      nAr[ind + 1] = ny * len;
      nAr[ind + 2] = nz * len;
    }
  }

  /** Computes vertex ring around vertices */

function initVertexRings(mesh) {
    var vrvStartCount = mesh.getVerticesRingVertStartCount();
    var vertRingVert = mesh._meshData._vertRingVert = new Uint32Array(mesh.getNbEdges() * 2);
    var vrfStartCount = mesh.getVerticesRingFaceStartCount();
    var vertRingFace = mesh.getVerticesRingFace();
    var vertTagFlags = mesh.getVerticesTagFlags();
    var vertOnEdge = mesh.getVerticesOnEdge();
    var fAr = mesh.getFaces();
    var vrvStart = 0;

    for (var i = 0, l = mesh.getNbVertices(); i < l; ++i) {
      var tagFlag = ++Utils.TAG_FLAG;
      var vrfStart = vrfStartCount[i * 2];
      var vrfEnd = vrfStart + vrfStartCount[i * 2 + 1];
      var vrvCount = 0;

      for (var j = vrfStart; j < vrfEnd; ++j) {
        var ind = vertRingFace[j] * 4;
        var iVer1 = fAr[ind];
        var iVer2 = fAr[ind + 1];
        var iVer3 = fAr[ind + 2];
        var iVer4 = fAr[ind + 3];

        if (iVer1 === i) iVer1 = iVer4 !== Utils.TRI_INDEX ? iVer4 : iVer3;
        else if (iVer2 === i || iVer4 === i) iVer2 = iVer3;
        else if (iVer3 === i && iVer4 !== Utils.TRI_INDEX) iVer1 = iVer4;

        if (vertTagFlags[iVer1] !== tagFlag) {
          vertRingVert[vrvStart + (vrvCount++)] = iVer1;
          vertTagFlags[iVer1] = tagFlag;
        }

        if (vertTagFlags[iVer2] !== tagFlag) {
          vertRingVert[vrvStart + (vrvCount++)] = iVer2;
          vertTagFlags[iVer2] = tagFlag;
        }
      }

      vrvStartCount[i * 2] = vrvStart;
      vrvStartCount[i * 2 + 1] = vrvCount;
      vrvStart += vrvCount;
      if ((vrfEnd - vrfStart) !== vrvCount)
        vertOnEdge[i] = 1;
    }
  }

  /** Get more vertices (n-ring) */

function expandsVertices(mesh, iVerts, nRing) {
    var tagFlag = ++Utils.TAG_FLAG;
    var nbVerts = iVerts.length;
    var vrvStartCount = mesh.getVerticesRingVertStartCount();
    var vertRingVert = mesh.getVerticesRingVert();
    var ringVerts = vertRingVert instanceof Array ? vertRingVert : null;
    var vertTagFlags = mesh.getVerticesTagFlags();
    var acc = nbVerts;
    var nbVertices = mesh.getNbVertices();
    var iVertsExpanded = new Uint32Array(Utils.getMemory(4 * nbVertices), 0, nbVertices);
    iVertsExpanded.set(iVerts);

    var i = 0;
    for (i = 0; i < nbVerts; ++i)
      vertTagFlags[iVertsExpanded[i]] = tagFlag;

    var iBegin = 0;
    while (nRing) {
      --nRing;
      for (i = iBegin; i < nbVerts; ++i) {
        var idVert = iVertsExpanded[i];
        var start, end;
        if (ringVerts) {
          vertRingVert = ringVerts[idVert];
          start = 0;
          end = vertRingVert.length;
        } else {
          start = vrvStartCount[idVert * 2];
          end = start + vrvStartCount[idVert * 2 + 1];
        }

        for (var j = start; j < end; ++j) {
          var id = vertRingVert[j];
          if (vertTagFlags[id] === tagFlag)
            continue;

          vertTagFlags[id] = tagFlag;
          iVertsExpanded[acc++] = id;
        }
      }
      iBegin = nbVerts;
      nbVerts = acc;
    }

    return new Uint32Array(iVertsExpanded.subarray(0, acc));
  }

  /** Return all the vertices linked to a group of faces */

function getVerticesFromFaces(mesh, iFaces) {
    var tagFlag = ++Utils.TAG_FLAG;
    var nbFaces = iFaces.length;
    var vertTagFlags = mesh.getVerticesTagFlags();
    var fAr = mesh.getFaces();
    var acc = 0;
    var verts = new Uint32Array(Utils.getMemory(4 * iFaces.length * 4), 0, iFaces.length * 4);

    for (var i = 0; i < nbFaces; ++i) {
      var ind = iFaces[i] * 4;
      var iVer1 = fAr[ind];
      var iVer2 = fAr[ind + 1];
      var iVer3 = fAr[ind + 2];
      var iVer4 = fAr[ind + 3];
      if (vertTagFlags[iVer1] !== tagFlag) {
        vertTagFlags[iVer1] = tagFlag;
        verts[acc++] = iVer1;
      }
      if (vertTagFlags[iVer2] !== tagFlag) {
        vertTagFlags[iVer2] = tagFlag;
        verts[acc++] = iVer2;
      }
      if (vertTagFlags[iVer3] !== tagFlag) {
        vertTagFlags[iVer3] = tagFlag;
        verts[acc++] = iVer3;
      }

      if (iVer4 !== Utils.TRI_INDEX && vertTagFlags[iVer4] !== tagFlag) {
        vertTagFlags[iVer4] = tagFlag;
        verts[acc++] = iVer4;
      }
    }
    return new Uint32Array(verts.subarray(0, acc));
  }

  /** Update a group of faces normal and aabb */

function updateFacesAabbAndNormal(mesh, iFaces) {
    var faceNormals = mesh.getFaceNormals();
    var faceBoxes = mesh.getFaceBoxes();
    var faceCenters = mesh.getFaceCenters();
    var vAr = mesh.getVertices();
    var fAr = mesh.getFaces();

    var full = iFaces === undefined;
    var nbFaces = full ? mesh.getNbFaces() : iFaces.length;
    for (var i = 0; i < nbFaces; ++i) {
      var ind = full ? i : iFaces[i];
      var idTri = ind * 3;
      var idFace = ind * 4;
      var idBox = ind * 6;
      var ind1 = fAr[idFace] * 3;
      var ind2 = fAr[idFace + 1] * 3;
      var ind3 = fAr[idFace + 2] * 3;
      var ind4 = fAr[idFace + 3];
      var isQuad = ind4 !== Utils.TRI_INDEX;
      if (isQuad) ind4 *= 3;

      var v1x = vAr[ind1];
      var v1y = vAr[ind1 + 1];
      var v1z = vAr[ind1 + 2];
      var v2x = vAr[ind2];
      var v2y = vAr[ind2 + 1];
      var v2z = vAr[ind2 + 2];
      var v3x = vAr[ind3];
      var v3y = vAr[ind3 + 1];
      var v3z = vAr[ind3 + 2];

      // compute normals
      var ax = v2x - v1x;
      var ay = v2y - v1y;
      var az = v2z - v1z;
      var bx = v3x - v1x;
      var by = v3y - v1y;
      var bz = v3z - v1z;
      var crx = ay * bz - az * by;
      var cry = az * bx - ax * bz;
      var crz = ax * by - ay * bx;

      // compute boxes
      // for code readability of course
      var xmin = v1x < v2x ? v1x < v3x ? v1x : v3x : v2x < v3x ? v2x : v3x;
      var xmax = v1x > v2x ? v1x > v3x ? v1x : v3x : v2x > v3x ? v2x : v3x;
      var ymin = v1y < v2y ? v1y < v3y ? v1y : v3y : v2y < v3y ? v2y : v3y;
      var ymax = v1y > v2y ? v1y > v3y ? v1y : v3y : v2y > v3y ? v2y : v3y;
      var zmin = v1z < v2z ? v1z < v3z ? v1z : v3z : v2z < v3z ? v2z : v3z;
      var zmax = v1z > v2z ? v1z > v3z ? v1z : v3z : v2z > v3z ? v2z : v3z;

      if (isQuad) {
        var v4x = vAr[ind4];
        var v4y = vAr[ind4 + 1];
        var v4z = vAr[ind4 + 2];
        if (v4x < xmin) xmin = v4x;
        if (v4x > xmax) xmax = v4x;
        if (v4y < ymin) ymin = v4y;
        if (v4y > ymax) ymax = v4y;
        if (v4z < zmin) zmin = v4z;
        if (v4z > zmax) zmax = v4z;
        ax = v3x - v4x;
        ay = v3y - v4y;
        az = v3z - v4z;
        crx += ay * bz - az * by;
        cry += az * bx - ax * bz;
        crz += ax * by - ay * bx;
      }

      // normals
      faceNormals[idTri] = crx;
      faceNormals[idTri + 1] = cry;
      faceNormals[idTri + 2] = crz;
      // boxes
      faceBoxes[idBox] = xmin;
      faceBoxes[idBox + 1] = ymin;
      faceBoxes[idBox + 2] = zmin;
      faceBoxes[idBox + 3] = xmax;
      faceBoxes[idBox + 4] = ymax;
      faceBoxes[idBox + 5] = zmax;
      // compute centers
      faceCenters[idTri] = (xmin + xmax) * 0.5;
      faceCenters[idTri + 1] = (ymin + ymax) * 0.5;
      faceCenters[idTri + 2] = (zmin + zmax) * 0.5;
    }
  }

  /** Get more faces (n-ring) */

function expandsFaces(mesh, iFaces, nRing) {
    var tagFlag = ++Utils.TAG_FLAG;
    var nbFaces = iFaces.length;
    var vrfStartCount = mesh.getVerticesRingFaceStartCount();
    var vertRingFace = mesh.getVerticesRingFace();
    var ringFaces = vertRingFace instanceof Array ? vertRingFace : null;
    var ftf = mesh.getFacesTagFlags();
    var fAr = mesh.getFaces();
    var acc = nbFaces;
    var iFacesExpanded = new Uint32Array(Utils.getMemory(4 * mesh.getNbFaces()), 0, mesh.getNbFaces());
    iFacesExpanded.set(iFaces);
    var i = 0;
    for (i = 0; i < nbFaces; ++i)
      ftf[iFacesExpanded[i]] = tagFlag;
    var iBegin = 0;
    while (nRing) {
      --nRing;
      for (i = iBegin; i < nbFaces; ++i) {
        var ind = iFacesExpanded[i] * 4;

        for (var j = 0; j < 4; ++j) {
          var idv = fAr[ind + j];
          if (idv === Utils.TRI_INDEX)
            continue;

          var start, end;
          if (ringFaces) {
            vertRingFace = ringFaces[idv];
            start = 0;
            end = vertRingFace.length;
          } else {
            start = vrfStartCount[idv * 2];
            end = start + vrfStartCount[idv * 2 + 1];
          }
          for (var k = start; k < end; ++k) {
            var id = vertRingFace[k];
            if (ftf[id] === tagFlag)
              continue;
            ftf[id] = tagFlag;
            iFacesExpanded[acc++] = id;
          }
        }
      }
      iBegin = nbFaces;
      nbFaces = acc;
    }
    return new Uint32Array(iFacesExpanded.subarray(0, acc));
  }

  /** Return all the faces linked to a group of vertices */

function getFacesFromVertices(mesh, iVerts) {
    var tagFlag = ++Utils.TAG_FLAG;
    var nbVerts = iVerts.length;
    var vrfStartCount = mesh.getVerticesRingFaceStartCount();
    var vertRingFace = mesh.getVerticesRingFace();
    var ringFaces = vertRingFace instanceof Array ? vertRingFace : null;
    var ftf = mesh.getFacesTagFlags();
    var acc = 0;
    var iFaces = new Uint32Array(Utils.getMemory(4 * mesh.getNbFaces()), 0, mesh.getNbFaces());
    for (var i = 0; i < nbVerts; ++i) {
      var idVert = iVerts[i];
      var start, end;
      if (ringFaces) {
        vertRingFace = ringFaces[idVert];
        start = 0;
        end = vertRingFace.length;
      } else {
        start = vrfStartCount[idVert * 2];
        end = start + vrfStartCount[idVert * 2 + 1];
      }
      for (var j = start; j < end; ++j) {
        var iFace = vertRingFace[j];
        if (ftf[iFace] !== tagFlag) {
          ftf[iFace] = tagFlag;
          iFaces[acc++] = iFace;
        }
      }
    }
    return new Uint32Array(iFaces.subarray(0, acc));
  }


export default { initFaceRings, updateVerticesNormal, initVertexRings, expandsVertices, getVerticesFromFaces, updateFacesAabbAndNormal, expandsFaces, getFacesFromVertices };
