// Masking extraction: cuts the masked region out of the mesh as a
// new solid — mirrored back layer, bridge walls along the mask
// border, vertices offset along normals by the layer thickness,
// and laplacian smoothing of the fresh border. Each function
// takes the tool explicitly and dispatches back through the
// Masking facade where the original called this.*.

import { vec3, mat3 } from 'gl-matrix';
import Utils from 'misc/Utils';
import MeshStatic from 'mesh/meshStatic/MeshStatic';
import Smooth from 'editing/tools/Smooth';

function remapAndMirrorIndices(tool, fAr, nbFaces, iVerts) {
  var nbVertices = tool.getMesh().getNbVertices();
  var iTag = new Uint32Array(Utils.getMemory(nbVertices * 4), 0, nbVertices);
  var i = 0;
  var j = 0;
  var nbVerts = iVerts.length;
  for (i = 0; i < nbVerts; ++i)
    iTag[iVerts[i]] = i;

  var endFaces = nbFaces * 2;
  for (i = 0; i < endFaces; ++i) {
    j = i * 4;
    var offset = i < nbFaces ? 0 : nbVerts;
    fAr[j] = iTag[fAr[j]] + offset;
    fAr[j + 1] = iTag[fAr[j + 1]] + offset;
    fAr[j + 2] = iTag[fAr[j + 2]] + offset;
    var id4 = fAr[j + 3];
    if (id4 !== Utils.TRI_INDEX) fAr[j + 3] = iTag[id4] + offset;
  }

  var end = fAr.length / 4;
  for (i = endFaces; i < end; ++i) {
    j = i * 4;
    fAr[j] = iTag[fAr[j]];
    fAr[j + 1] = iTag[fAr[j + 1]];
    fAr[j + 2] = iTag[fAr[j + 2]] + nbVerts;
    fAr[j + 3] = iTag[fAr[j + 3]] + nbVerts;
  }
}

function invertFaces(tool, fAr) {
  for (var i = 0, nb = fAr.length / 4; i < nb; ++i) {
    var id = i * 4;
    var temp = fAr[id];
    fAr[id] = fAr[id + 2];
    fAr[id + 2] = temp;
  }
}

function extractFaces(tool, iFaces, iVerts, maskClamp) {
  var mesh = tool.getMesh();
  var fAr = mesh.getFaces();
  var mAr = mesh.getMaterials();
  var eAr = mesh.getVerticesOnEdge();

  var noThick = tool._thickness === 0;

  var nbFaces = iFaces.length;
  var nbNewFaces = new Uint32Array(Utils.getMemory(nbFaces * 4 * 4 * 3), 0, nbFaces * 4 * 3);
  var offsetFLink = noThick ? nbFaces : nbFaces * 2;
  for (var i = 0; i < nbFaces; ++i) {
    var idf = i * 4;
    var idOld = iFaces[i] * 4;
    var iv1 = nbNewFaces[idf] = fAr[idOld];
    var iv2 = nbNewFaces[idf + 1] = fAr[idOld + 1];
    var iv3 = nbNewFaces[idf + 2] = fAr[idOld + 2];
    var iv4 = nbNewFaces[idf + 3] = fAr[idOld + 3];
    if (noThick)
      continue;
    var isQuad = iv4 !== Utils.TRI_INDEX;

    var b1 = mAr[iv1 * 3 + 2] >= maskClamp || eAr[iv1] >= 1;
    var b2 = mAr[iv2 * 3 + 2] >= maskClamp || eAr[iv2] >= 1;
    var b3 = mAr[iv3 * 3 + 2] >= maskClamp || eAr[iv3] >= 1;
    var b4 = isQuad ? mAr[iv4 * 3 + 2] >= maskClamp || eAr[iv4] >= 1 : false;

    // create opposite face (layer), invert clockwise
    // quad =>
    // 1 2    3 2
    // 4 3    4 1
    // tri => 
    // 1 2    3 2
    //  3      1

    idf += nbFaces * 4;
    nbNewFaces[idf] = iv3;
    nbNewFaces[idf + 1] = iv2;
    nbNewFaces[idf + 2] = iv1;
    nbNewFaces[idf + 3] = iv4;

    // create bridges faces
    if (b2) {
      if (b1) {
        idf = 4 * (offsetFLink++);
        nbNewFaces[idf] = nbNewFaces[idf + 3] = iv2;
        nbNewFaces[idf + 1] = nbNewFaces[idf + 2] = iv1;
      }
      if (b3) {
        idf = 4 * (offsetFLink++);
        nbNewFaces[idf] = nbNewFaces[idf + 3] = iv3;
        nbNewFaces[idf + 1] = nbNewFaces[idf + 2] = iv2;
      }
    }
    if (isQuad) {
      if (b4) {
        if (b1) {
          idf = 4 * (offsetFLink++);
          nbNewFaces[idf] = nbNewFaces[idf + 3] = iv1;
          nbNewFaces[idf + 1] = nbNewFaces[idf + 2] = iv4;
        }
        if (b3) {
          idf = 4 * (offsetFLink++);
          nbNewFaces[idf] = nbNewFaces[idf + 3] = iv4;
          nbNewFaces[idf + 1] = nbNewFaces[idf + 2] = iv3;
        }
      }
    } else {
      if (b1 && b3) {
        idf = 4 * (offsetFLink++);
        nbNewFaces[idf] = nbNewFaces[idf + 3] = iv1;
        nbNewFaces[idf + 1] = nbNewFaces[idf + 2] = iv3;
      }
    }
  }

  var fArNew = new Uint32Array(nbNewFaces.subarray(0, offsetFLink * 4));
  tool.remapAndMirrorIndices(fArNew, nbFaces, iVerts);
  if (tool._thickness > 0)
    tool.invertFaces(fArNew);
  return fArNew;
}

function extractVertices(tool, iVerts) {
  var mesh = tool.getMesh();

  var vAr = mesh.getVertices();
  var nAr = mesh.getNormals();
  var mat = mesh.getMatrix();
  var nMat = mat3.normalFromMat4(mat3.create(), mat);
  var nbVerts = iVerts.length;
  var vArNew = new Float32Array(nbVerts * 2 * 3);
  var vTemp = [0.0, 0.0, 0.0];
  var nTemp = [0.0, 0.0, 0.0];
  var vOffset = nbVerts * 3;
  var thick = tool._thickness;
  var eps = 0.01;
  if (thick < 0) eps = -eps;
  for (var i = 0; i < nbVerts; ++i) {
    var idv = i * 3;
    var idvOld = iVerts[i] * 3;
    vTemp[0] = vAr[idvOld];
    vTemp[1] = vAr[idvOld + 1];
    vTemp[2] = vAr[idvOld + 2];
    nTemp[0] = nAr[idvOld];
    nTemp[1] = nAr[idvOld + 1];
    nTemp[2] = nAr[idvOld + 2];
    vec3.transformMat3(nTemp, nTemp, nMat);
    vec3.normalize(nTemp, nTemp);

    vec3.transformMat4(vTemp, vTemp, mat);
    vec3.scaleAndAdd(vTemp, vTemp, nTemp, eps);
    vArNew[idv] = vTemp[0];
    vArNew[idv + 1] = vTemp[1];
    vArNew[idv + 2] = vTemp[2];

    vec3.scaleAndAdd(vTemp, vTemp, nTemp, thick);
    idv += vOffset;
    vArNew[idv] = vTemp[0];
    vArNew[idv + 1] = vTemp[1];
    vArNew[idv + 2] = vTemp[2];
  }
  return vArNew;
}

function smoothBorder(tool, mesh, iFaces) {
  var startBridge = iFaces.length * 2;
  var fBridge = new Uint32Array(mesh.getNbFaces() - startBridge);
  for (var i = 0, nbBridge = fBridge.length; i < nbBridge; ++i)
    fBridge[i] = startBridge + i;
  var vBridge = mesh.expandsVertices(mesh.getVerticesFromFaces(fBridge), 1);
  var smo = new Smooth();
  smo.setToolMesh(mesh);
  smo.smooth(vBridge, 1.0);
  smo.smooth(vBridge, 1.0);
  smo.smooth(vBridge, 1.0);
}

function extract(tool) {
  var mesh = tool.getMesh();
  var maskClamp = 0.5;

  var iVerts = tool.filterMaskedVertices(-Infinity, maskClamp);
  if (iVerts.length === 0)
    return;
  var iFaces = mesh.getFacesFromVertices(iVerts);
  iVerts = mesh.getVerticesFromFaces(iFaces);

  var fArNew = tool.extractFaces(iFaces, iVerts, maskClamp);
  var vArNew = tool.extractVertices(iVerts);

  var newMesh = new MeshStatic(mesh.getGL());
  newMesh.setVertices(vArNew);
  newMesh.setFaces(fArNew);

  // we don't use newMesh.init because we want to smooth
  // the border (we want to avoid an update octree/normal/etc...)
  newMesh.initColorsAndMaterials();
  newMesh.allocateArrays();
  newMesh.initTopology();
  if (tool._thickness !== 0.0)
    tool.smoothBorder(newMesh, iFaces);
  newMesh.updateGeometry();
  newMesh.updateDuplicateColorsAndMaterials();

  newMesh.copyRenderConfig(mesh);
  newMesh.initRender();

  var main = tool._main;
  main.addNewMesh(newMesh);
  main.setMesh(mesh);
}

export default { remapAndMirrorIndices, invertFaces, extractFaces, extractVertices, smoothBorder, extract };
