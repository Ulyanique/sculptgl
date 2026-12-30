// Mesh initialization pipeline: default colors/materials,
// per-vertex/per-face array allocation (incl. the UV-branch
// expansion to nbTexCoords), rings/edges/triangles topology
// build, and geometry refresh (normals, octree, duplicates).
// Each function takes the mesh explicitly and dispatches back
// through the Mesh facade for sibling operations.

import Utils from 'misc/Utils';

var DEF_ROUGHNESS = 0.18;
var DEF_METALNESS = 0.08;

function init(mesh) {
  mesh.initColorsAndMaterials();
  mesh.allocateArrays();
  mesh.initTopology();
  mesh.updateGeometry();
  if (mesh._renderData)
    mesh.updateDuplicateColorsAndMaterials();
  mesh.updateCenter();
}

function initTopology(mesh) {
  mesh.initFaceRings();
  mesh.optimize();
  mesh.initEdges();
  mesh.initVertexRings();
  mesh.initRenderTriangles();
}

function updateGeometry(mesh, iFaces, iVerts) {
  mesh.updateFacesAabbAndNormal(iFaces);
  mesh.updateVerticesNormal(iVerts);
  mesh.updateOctree(iFaces);
  if (mesh._renderData) {
    mesh.updateDuplicateGeometry(iVerts);
    mesh.updateDrawArrays(iFaces);
  }
}

function allocateArrays(mesh) {
  var nbVertices = mesh.getNbVertices();

  if (mesh.hasUV()) {
    var nbTexCoords = mesh._meshData._texCoordsST.length / 2;

    var tmp = new Float32Array(nbTexCoords * 3);
    tmp.set(mesh._meshData._verticesXYZ);
    mesh._meshData._verticesXYZ = tmp;

    mesh._meshData._normalsXYZ = new Float32Array(nbTexCoords * 3);

    tmp = new Float32Array(nbTexCoords * 3);
    if (mesh._meshData._colorsRGB) tmp.set(mesh._meshData._colorsRGB);
    mesh._meshData._colorsRGB = tmp;

    tmp = new Float32Array(nbTexCoords * 3);
    if (mesh._meshData._materialsPBR) tmp.set(mesh._meshData._materialsPBR);
    mesh._meshData._materialsPBR = tmp;

  } else {
    mesh._meshData._normalsXYZ = mesh._meshData._normalsXYZ || new Float32Array(nbVertices * 3);
    mesh._meshData._colorsRGB = mesh._meshData._colorsRGB || new Float32Array(nbVertices * 3);
    mesh._meshData._materialsPBR = mesh._meshData._materialsPBR || new Float32Array(nbVertices * 3);
  }

  mesh._meshData._vertOnEdge = new Uint8Array(nbVertices);
  mesh._meshData._vrvStartCount = new Uint32Array(nbVertices * 2);
  mesh._meshData._vrfStartCount = new Uint32Array(nbVertices * 2);
  mesh._meshData._vertTagFlags = new Int32Array(nbVertices);
  mesh._meshData._vertSculptFlags = new Int32Array(nbVertices);
  mesh._meshData._vertStateFlags = new Int32Array(nbVertices);
  mesh._meshData._vertProxy = new Float32Array(nbVertices * 3);

  var nbFaces = mesh.getNbFaces();
  mesh._meshData._faceEdges = new Uint32Array(nbFaces * 4);
  mesh._meshData._facesToTriangles = new Uint32Array(nbFaces);
  mesh._meshData._faceBoxes = new Float32Array(nbFaces * 6);
  mesh._meshData._faceNormalsXYZ = new Float32Array(nbFaces * 3);
  mesh._meshData._faceCentersXYZ = new Float32Array(nbFaces * 3);
  mesh._meshData._facesTagFlags = new Int32Array(nbFaces);

  mesh._meshData._facePosInLeaf = new Uint32Array(nbFaces);
  var faceLeaf = mesh._meshData._faceLeaf;
  faceLeaf.length = nbFaces;
  for (var i = 0; i < nbFaces; ++i)
    faceLeaf[i] = null;
}

function initColorsAndMaterials(mesh) {
  var nbVertices = mesh.getNbVertices();
  var i = 0;
  var len = nbVertices * 3;
  if (!mesh._meshData._colorsRGB || mesh._meshData._colorsRGB.length !== len) {
    var cAr = mesh._meshData._colorsRGB = new Float32Array(len);
    for (i = 0; i < len; ++i)
      cAr[i] = 1.0;
  }
  if (!mesh._meshData._materialsPBR || mesh._meshData._materialsPBR.length !== len) {
    var mAr = mesh._meshData._materialsPBR = new Float32Array(len);
    for (i = 0; i < nbVertices; ++i) {
      var j = i * 3;
      mAr[j] = DEF_ROUGHNESS;
      mAr[j + 1] = DEF_METALNESS;
      mAr[j + 2] = 1.0;
    }
  }
}

function initRenderTriangles(mesh) {
  if (mesh.hasUV())
    mesh._meshData._UVtrianglesABC = mesh.computeTrianglesFromFaces(mesh.getFacesTexCoord());
  mesh._meshData._trianglesABC = mesh.computeTrianglesFromFaces(mesh.getFaces());
}

function computeTrianglesFromFaces(mesh, faces) {
  var nbFaces = mesh.getNbFaces();
  var facesToTris = mesh.getFacesToTriangles();
  var iAr = new Uint32Array(Utils.getMemory(4 * nbFaces * 6), 0, nbFaces * 6);
  var acc = 0;
  for (var i = 0; i < nbFaces; ++i) {
    facesToTris[i] = acc;
    var iFace = i * 4;
    var iv1 = faces[iFace];
    var iv2 = faces[iFace + 1];
    var iv3 = faces[iFace + 2];
    var iv4 = faces[iFace + 3];
    var iTri = acc * 3;
    iAr[iTri] = iv1;
    iAr[iTri + 1] = iv2;
    iAr[iTri + 2] = iv3;
    ++acc;
    if (iv4 !== Utils.TRI_INDEX) {
      iTri = acc * 3;
      iAr[iTri] = iv1;
      iAr[iTri + 1] = iv3;
      iAr[iTri + 2] = iv4;
      ++acc;
    }
  }
  return new Uint32Array(iAr.subarray(0, acc * 3));
}

export default { init, initTopology, updateGeometry, allocateArrays, initColorsAndMaterials, initRenderTriangles, computeTrianglesFromFaces };
