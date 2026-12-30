// Draw-arrays (non-indexed) texcoord soup expansion for Mesh.
//
// Extracted from MeshDrawArrays.js. Takes the mesh as its first argument.
// NOTE: the fourth-corner UV read uses a *3 stride (pinned quirk).

import Utils from 'misc/Utils';

function updateDrawArraysTexCoord(mesh, iFaces) {
  var nbTriangles = mesh.getNbTriangles();
  var facesToTris = mesh.getFacesToTriangles();

  var full = iFaces === undefined;
  var cdt = mesh._meshData._DAtexCoordsST;
  if (!cdt || cdt.length !== nbTriangles * 6)
    cdt = mesh._meshData._DAtexCoordsST = new Float32Array(nbTriangles * 6);

  var tAr = mesh.getTexCoords();
  var fArUV = mesh.getFacesTexCoord();

  var nbFaces = full ? mesh.getNbFaces() : iFaces.length;
  for (var i = 0; i < nbFaces; ++i) {
    var idFace = full ? i : iFaces[i];
    var ftt = facesToTris[idFace];
    var vIduv = ftt * 6;

    idFace *= 4;
    var id1uv = fArUV[idFace] * 2;
    var id2uv = fArUV[idFace + 1] * 2;
    var id3uv = fArUV[idFace + 2] * 2;

    cdt[vIduv] = tAr[id1uv];
    cdt[vIduv + 1] = tAr[id1uv + 1];
    cdt[vIduv + 2] = tAr[id2uv];
    cdt[vIduv + 3] = tAr[id2uv + 1];
    cdt[vIduv + 4] = tAr[id3uv];
    cdt[vIduv + 5] = tAr[id3uv + 1];

    var id4uv = fArUV[idFace + 3];
    if (id4uv === Utils.TRI_INDEX)
      continue;
    id4uv *= 3;

    vIduv += 6;
    cdt[vIduv] = tAr[id1uv];
    cdt[vIduv + 1] = tAr[id1uv + 1];
    cdt[vIduv + 2] = tAr[id3uv];
    cdt[vIduv + 3] = tAr[id3uv + 1];
    cdt[vIduv + 4] = tAr[id4uv];
    cdt[vIduv + 5] = tAr[id4uv + 1];
  }
}

export default { updateDrawArraysTexCoord };
