// Array merging of Remesh: concatenates arbitrarily many meshes
// into flat vertex/color/material/face/triangle arrays with index
// offsets and baked world matrices, and builds a MeshStatic from
// merged data (shared by mergeMeshes and the remesh driver).
// Extracted from Remesh.js.

import { vec3 } from 'gl-matrix';
import MeshStatic from 'mesh/meshStatic/MeshStatic';
import RemeshPrepare from 'editing/RemeshPrepare';
import Utils from 'misc/Utils';

function createMesh (mesh, faces, vertices, colors, materials) {
  var newMesh = new MeshStatic(mesh.getGL());
  newMesh.setID(mesh.getID());
  newMesh.setFaces(faces);
  newMesh.setVertices(vertices);
  if (colors) newMesh.setColors(colors);
  if (materials) newMesh.setMaterials(materials);
  newMesh.setRenderData(mesh.getRenderData());
  newMesh.init();
  newMesh.initRender();
  return newMesh;
}

function mergeArrays (meshes, arr) {
  var nbVertices = 0;
  var nbFaces = 0;
  var nbQuads = 0;
  var nbTriangles = 0;
  var i, j;

  var nbMeshes = meshes.length;
  var k = 0;
  for (i = 0; i < nbMeshes; ++i) {
    nbVertices += meshes[i].getNbVertices();
    nbFaces += meshes[i].getNbFaces();
    nbQuads += meshes[i].getNbQuads();
    nbTriangles += meshes[i].getNbTriangles();
  }

  arr.nbVertices = nbVertices;
  arr.nbFaces = nbFaces;
  arr.nbQuads = nbQuads;
  arr.nbTriangles = nbTriangles;

  var vAr = arr.vertices = arr.vertices !== undefined ? new Float32Array(nbVertices * 3) : null;
  var cAr = arr.colors = arr.colors !== undefined ? new Float32Array(nbVertices * 3) : null;
  var mAr = arr.materials = arr.materials !== undefined ? new Float32Array(nbVertices * 3) : null;
  var fAr = arr.faces = arr.faces !== undefined ? new Uint32Array(nbFaces * 4) : null;
  var iAr = arr.triangles = arr.triangles !== undefined ? new Uint32Array(nbTriangles * 3) : null;

  var ver = [0.0, 0.0, 0.0];
  var offsetVerts = 0;
  var offsetFaces = 0;
  var offsetTris = 0;
  var offsetIndex = 0;
  for (i = 0; i < nbMeshes; ++i) {
    var mesh = meshes[i];
    var mVerts = mesh.getVertices();
    var mCols = mesh.getColors();
    var mMats = mesh.getMaterials();
    var mFaces = mesh.getFaces();
    var mTris = mesh.getTriangles();

    var mNbVertices = mesh.getNbVertices();
    var mNbFaces = mesh.getNbFaces();
    var mNbTriangles = mesh.getNbTriangles();
    var matrix = mesh.getMatrix();

    for (j = 0; j < mNbVertices; ++j) {
      k = j * 3;
      ver[0] = mVerts[k];
      ver[1] = mVerts[k + 1];
      ver[2] = mVerts[k + 2];
      vec3.transformMat4(ver, ver, matrix);
      vAr[offsetVerts + k] = ver[0];
      vAr[offsetVerts + k + 1] = ver[1];
      vAr[offsetVerts + k + 2] = ver[2];
      if (cAr) {
        cAr[offsetVerts + k] = mCols[k];
        cAr[offsetVerts + k + 1] = mCols[k + 1];
        cAr[offsetVerts + k + 2] = mCols[k + 2];
      }
      if (mAr) {
        mAr[offsetVerts + k] = mMats[k];
        mAr[offsetVerts + k + 1] = mMats[k + 1];
        mAr[offsetVerts + k + 2] = mMats[k + 2];
      }
    }

    offsetVerts += mNbVertices * 3;
    if (fAr) {
      for (j = 0; j < mNbFaces; ++j) {
        k = j * 4;
        fAr[offsetFaces + k] = mFaces[k] + offsetIndex;
        fAr[offsetFaces + k + 1] = mFaces[k + 1] + offsetIndex;
        fAr[offsetFaces + k + 2] = mFaces[k + 2] + offsetIndex;
        fAr[offsetFaces + k + 3] = mFaces[k + 3] === Utils.TRI_INDEX ? Utils.TRI_INDEX : mFaces[k + 3] + offsetIndex;
      }
    }

    if (iAr) {
      for (j = 0; j < mNbTriangles; ++j) {
        k = j * 3;
        iAr[offsetTris + k] = mTris[k] + offsetIndex;
        iAr[offsetTris + k + 1] = mTris[k + 1] + offsetIndex;
        iAr[offsetTris + k + 2] = mTris[k + 2] + offsetIndex;
      }
    }

    offsetIndex += mNbVertices;
    offsetFaces += mNbFaces * 4;
    offsetTris += mNbTriangles * 3;
  }

  return arr;
}

// Final stage of Remesh.remesh (main thread, GL): build the mesh
// from computed surface data, realign it onto the source box and
// optionally apply tangential smoothing (manifold mode only).
function finishMesh (baseMesh, res, box, manifold, smoothing) {
  console.time('5. createMesh');
  var nmesh = createMesh(baseMesh, res.faces, res.vertices, res.colors, res.materials);
  console.timeEnd('5. createMesh');

  RemeshPrepare.alignMeshBound(nmesh, box);

  if (manifold && smoothing) {
    console.time('6. tangential smoothing');
    RemeshPrepare.tangentialSmoothing(nmesh);
    console.timeEnd('6. tangential smoothing');
  }
  return nmesh;
}

function mergeMeshes (meshes, baseMesh) {
  var arr = { vertices: null, colors: null, materials: null, faces: null };
  mergeArrays(meshes, arr);
  return createMesh(baseMesh, arr.faces, arr.vertices, arr.colors, arr.materials);
}


export default { createMesh, finishMesh, mergeArrays, mergeMeshes };
