// Mesh copying and cache optimization entry points: deep
// copy (data + transform + render config), and the
// post/pre-transform vertex-cache optimization guarded by
// Mesh.OPTIMIZE. Mesh is imported for call-time static access
// only (runtime cycle through the facade). The instance is
// named `target` because several signatures take the source
// mesh as their `mesh` argument.

import { vec3, mat4 } from 'gl-matrix';
import Mesh from 'mesh/Mesh';
import VertexCacheOptimize from 'mesh/VertexCacheOptimize';

function copyRenderConfig(target, mesh) {
  target.setFlatShading(mesh.getFlatShading());
  target.setShowWireframe(mesh.getShowWireframe());
  target.setShaderType(mesh.getShaderType());
  target.setMatcap(mesh.getMatcap());
  target.setTexture0(mesh.getTexture0());
  target.setCurvature(mesh.getCurvature());
  target.setOpacity(mesh.getOpacity());
}

function copyTransformData(target, mesh) {
  vec3.copy(target.getCenter(), mesh.getCenter());
  mat4.copy(target.getMatrix(), mesh.getMatrix());
  mat4.copy(target.getEditMatrix(), mesh.getEditMatrix());
  vec3.copy(target.getSymmetryNormal(), mesh.getSymmetryNormal());
}

function copyData(target, mesh) {
  target.setVertices(mesh.getVertices().slice());
  target.setFaces(mesh.getFaces().slice());

  target.setColors(mesh.getColors().slice());
  target.setMaterials(mesh.getMaterials().slice());
  if (mesh.hasUV()) {
    target.initTexCoordsDataFromOBJData(mesh.getTexCoords(), mesh.getFacesTexCoord());
  }

  target.init();
  target.initRender();

  target.copyTransformData(mesh);
  target.copyRenderConfig(mesh);
}

function optimize(target) {
  if (target.getNbFaces() === 0 || !Mesh.OPTIMIZE)
    return;

  // lower is better :
  // ACTVR : ~1 is optimal (soup or not)
  // ACMR : ~0.5 optimal ratio, 3 for triangle soup
  // var data = target.computeCacheScore();

  target.optimizePostTransform();
  target.optimizePreTransform();
  target.initFaceRings();

  // console.log('\nbefore ACMR ' + data.ACMR);
  // console.log('before ACTVR ' + data.ACTVR);
  // data = target.computeCacheScore();
  // console.log('after ACMR ' + data.ACMR);
  // console.log('after ACTVR ' + data.ACTVR);
}

function computeCacheScore(target) {
  return VertexCacheOptimize.computeCacheScore(target);
}

function optimizePostTransform(target) {
  return VertexCacheOptimize.optimizePostTransform(target);
}

function optimizePreTransform(target) {
  return VertexCacheOptimize.optimizePreTransform(target);
}

export default { copyRenderConfig, copyTransformData, copyData, optimize, computeCacheScore, optimizePostTransform, optimizePreTransform };
