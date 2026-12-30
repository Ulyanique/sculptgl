import Enums from 'misc/Enums';
import Utils from 'misc/Utils';
import Mesh from 'mesh/Mesh';

function allocateArrays(mesh) {
    Mesh.prototype.allocateArrays.call(mesh);
    mesh._meshData._vertRingVert = []; // vertex ring
    mesh._meshData._vertRingFace = []; // face ring
    mesh._facesStateFlags = new Int32Array(mesh.getNbFaces());
    }

function initFromMesh(mesh, srcMesh) {
    var nbVertices = srcMesh.getNbVertices();

    // make sure to strip UVs
    mesh.setVertices(new Float32Array(srcMesh.getVertices().subarray(0, nbVertices * 3)));
    mesh.setColors(new Float32Array(srcMesh.getColors().subarray(0, nbVertices * 3)));
    mesh.setMaterials(new Float32Array(srcMesh.getMaterials().subarray(0, nbVertices * 3)));
    mesh.setNbVertices(nbVertices);

    mesh.setFacesFromMesh(srcMesh);

    mesh.init();

    if (srcMesh.isUsingTexCoords())
      mesh.setShaderType(Enums.Shader.MATCAP);
    }

function setFacesFromMesh(mesh, srcMesh) {
    mesh.setFaces(new Uint32Array(srcMesh.getNbTriangles() * 4));
    mesh.setNbFaces(srcMesh.getNbTriangles());

    var iArMesh = srcMesh.getTriangles();
    var nbTriangles = srcMesh.getNbTriangles();
    var fAr = mesh.getFaces();
    mesh._meshData._trianglesABC = new Uint32Array(iArMesh.subarray(0, nbTriangles * 3));

    for (var i = 0; i < nbTriangles; ++i) {
      var id3 = i * 3;
      var id4 = i * 4;
      fAr[id4] = iArMesh[id3];
      fAr[id4 + 1] = iArMesh[id3 + 1];
      fAr[id4 + 2] = iArMesh[id3 + 2];
      fAr[id4 + 3] = Utils.TRI_INDEX;
    }
    }

function initTopology(mesh) {
    var vrings = mesh.getVerticesRingVert();
    var frings = mesh.getVerticesRingFace();
    var i = 0;
    var nbVertices = mesh.getNbVertices();
    vrings.length = frings.length = nbVertices;
    for (i = 0; i < nbVertices; ++i) {
      vrings[i] = [];
      frings[i] = [];
    }

    var nbTriangles = mesh.getNbTriangles();
    var iAr = mesh.getTriangles();
    for (i = 0; i < nbTriangles; ++i) {
      var j = i * 3;
      frings[iAr[j]].push(i);
      frings[iAr[j + 1]].push(i);
      frings[iAr[j + 2]].push(i);
    }

    var vOnEdge = mesh.getVerticesOnEdge();
    for (i = 0; i < nbVertices; ++i) {
      mesh.computeRingVertices(i);
      vOnEdge[i] = frings[i].length !== vrings[i].length ? 1 : 0;
    }
    }

function computeRingVertices(mesh, iVert) {
    var tagFlag = ++Utils.TAG_FLAG;
    var fAr = mesh.getFaces();
    var vflags = mesh.getVerticesTagFlags();

    var vring = mesh._meshData._vertRingVert[iVert];
    var fring = mesh._meshData._vertRingFace[iVert];
    vring.length = 0;
    var nbTris = fring.length;

    for (var i = 0; i < nbTris; ++i) {
      var ind = fring[i] * 4;
      var iVer1 = fAr[ind];
      var iVer2 = fAr[ind + 1];

      if (iVer1 === iVert) iVer1 = fAr[ind + 2];
      else if (iVer2 === iVert) iVer2 = fAr[ind + 2];

      if (vflags[iVer1] !== tagFlag) {
        vflags[iVer1] = tagFlag;
        vring.push(iVer1);
      }

      if (vflags[iVer2] !== tagFlag) {
        vflags[iVer2] = tagFlag;
        vring.push(iVer2);
      }
    }
    }

export default { allocateArrays, initFromMesh, setFacesFromMesh, initTopology, computeRingVertices };
