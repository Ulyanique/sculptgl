// Preparation/finishing stage of Remesh: hole filling and baking
// world transforms into vertex data while computing the union
// bounding box, realigning the remeshed result onto that box, and
// optional tangential smoothing. Extracted from Remesh.js.

import { vec3, mat4 } from 'gl-matrix';
import HoleFilling from 'editing/HoleFilling';
import Enums from 'misc/Enums';
import Smooth from 'editing/tools/Smooth';

function prepareMeshes (meshes) {
  var box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  var tmp = [0.0, 0.0, 0.0];
  for (var i = 0, nbm = meshes.length; i < nbm; ++i) {
    var mesh = meshes[i];
    if (mesh.isUsingTexCoords())
      mesh.setShaderType(Enums.Shader.MATCAP);
    var matrix = mesh.getMatrix();

    mesh = meshes[i] = HoleFilling.createClosedMesh(mesh);
    var vAr = mesh.getVertices();
    for (var j = 0, nbv = mesh.getNbVertices(); j < nbv; ++j) {
      var id = j * 3;
      tmp[0] = vAr[id];
      tmp[1] = vAr[id + 1];
      tmp[2] = vAr[id + 2];
      vec3.transformMat4(tmp, tmp, matrix);
      var x = vAr[id] = tmp[0];
      var y = vAr[id + 1] = tmp[1];
      var z = vAr[id + 2] = tmp[2];
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (z < box[2]) box[2] = z;
      if (x > box[3]) box[3] = x;
      if (y > box[4]) box[4] = y;
      if (z > box[5]) box[5] = z;
    }
  }
  return box;
}

function alignMeshBound (mesh, box) {
  var oldMin = [box[0], box[1], box[2]];
  var oldMax = [box[3], box[4], box[5]];
  var oldRadius = vec3.dist(oldMin, oldMax);
  var oldCenter = vec3.add([], oldMin, oldMax);
  vec3.scale(oldCenter, oldCenter, 0.5);

  var newBox = mesh.getLocalBound();
  var newMin = [newBox[0], newBox[1], newBox[2]];
  var newMax = [newBox[3], newBox[4], newBox[5]];
  var newRadius = vec3.dist(newMin, newMax);
  var newCenter = vec3.add([], newMin, newMax);
  vec3.scale(newCenter, newCenter, 0.5);

  var scale = oldRadius / newRadius;
  var tr = vec3.scale([], oldCenter, 1.0 / scale);
  vec3.sub(tr, tr, newCenter);

  var mat = mesh.getMatrix();
  mat4.identity(mat);
  mat4.scale(mat, mat, [scale, scale, scale]);
  mat4.translate(mat, mat, tr);
}

function tangentialSmoothing (mesh) {
  var nbVertices = mesh.getNbVertices();
  var indices = new Uint32Array(nbVertices);
  for (var i = 0; i < nbVertices; ++i) indices[i] = i;

  var smo = new Smooth();
  smo.setToolMesh(mesh);
  smo.smoothTangent(indices, 1.0);
  mesh.updateGeometry();
  mesh.updateGeometryBuffers();
}


export default { prepareMeshes, alignMeshBound, tangentialSmoothing };
