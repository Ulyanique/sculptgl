// Mesh render state with logic: shader-type rules (UV
// fallback), draw dispatch, GL buffer refresh, and GPU resource
// release. Plain render-field getters/setters stay in the Mesh
// facade. Each function takes the mesh explicitly and dispatches
// back through the facade (subclass buffer overrides preserved).

import Enums from 'misc/Enums';
import Shader from 'render/ShaderLib';
import RenderData from 'mesh/RenderData';

function getGL(mesh) {
  return mesh._renderData._gl;
}

function getCount(mesh) {
  var gl = mesh.getGL();
  if (mesh.getMode() === gl.TRIANGLES) return mesh.getNbTriangles() * 3;
  if (mesh.getMode() === gl.LINES) return mesh.getNbVertices();
  return 0;
}

function isUsingDrawArrays(mesh) {
  return mesh._renderData._useDrawArrays || RenderData.ONLY_DRAW_ARRAYS;
}

function isUsingTexCoords(mesh) {
  var shaderType = mesh._renderData._shaderType;
  return shaderType === Enums.Shader.UV || shaderType === Enums.Shader.PAINTUV;
}

function isTransparent(mesh) {
  return mesh._renderData._alpha < 0.99;
}

function getShaderType(mesh) {
  return mesh._renderData._shaderType;
}

function setShaderType(mesh, shaderName) {
  var hasUV = mesh.hasUV();
  if (shaderName === Enums.Shader.UV && !hasUV) {
    if (mesh._renderData._shaderType !== Enums.Shader.UV)
      return;
    shaderName = Enums.Shader.MATCAP;
  }

  mesh._renderData._shaderType = shaderName;
  if (hasUV) {
    mesh.updateDuplicateGeometry();
    mesh.updateDrawArrays();
  }
  mesh.updateBuffers();
}

function initRender(mesh) {
  mesh.setShaderType(mesh._renderData._shaderType);
  mesh.setShowWireframe(mesh.getShowWireframe());
}

/////////
// RENDER
/////////
function render(mesh, main) {
  if (!mesh.isVisible()) return;
  Shader[mesh.getShaderType()].getOrCreate(mesh.getGL()).draw(mesh, main);
}

function renderWireframe(mesh, main) {
  if (!mesh.isVisible()) return;
  Shader[Enums.Shader.WIREFRAME].getOrCreate(mesh.getGL()).draw(mesh, main);
}

function renderFlatColor(mesh, main) {
  if (!mesh.isVisible()) return;
  Shader[Enums.Shader.FLAT].getOrCreate(mesh.getGL()).draw(mesh, main);
}

/////////////////
// UPDATE BUFFERS
/////////////////
function getRenderNbVertices(mesh) {
  if (mesh.isUsingDrawArrays()) return mesh.getCount();
  return mesh.isUsingTexCoords() ? mesh.getNbTexCoords() : mesh.getNbVertices();
}

function updateVertexBuffer(mesh) {
  var vertices = mesh.isUsingDrawArrays() ? mesh.getVerticesDrawArrays() : mesh.getVertices();
  mesh.getVertexBuffer().update(vertices, mesh.getRenderNbVertices() * 3);
}

function updateNormalBuffer(mesh) {
  var normals = mesh.isUsingDrawArrays() ? mesh.getNormalsDrawArrays() : mesh.getNormals();
  mesh.getNormalBuffer().update(normals, mesh.getRenderNbVertices() * 3);
}

function updateColorBuffer(mesh) {
  var colors = mesh.isUsingDrawArrays() ? mesh.getColorsDrawArrays() : mesh.getColors();
  mesh.getColorBuffer().update(colors, mesh.getRenderNbVertices() * 3);
}

function updateMaterialBuffer(mesh) {
  var materials = mesh.isUsingDrawArrays() ? mesh.getMaterialsDrawArrays() : mesh.getMaterials();
  mesh.getMaterialBuffer().update(materials, mesh.getRenderNbVertices() * 3);
}

function updateTexCoordBuffer(mesh) {
  if (mesh.isUsingTexCoords()) {
    var texCoords = mesh.isUsingDrawArrays() ? mesh.getTexCoordsDrawArrays() : mesh.getTexCoords();
    mesh.getTexCoordBuffer().update(texCoords, mesh.getRenderNbVertices() * 2);
  }
}

function updateIndexBuffer(mesh) {
  if (!mesh.isUsingDrawArrays()) {
    var triangles = mesh.isUsingTexCoords() ? mesh.getTrianglesTexCoord() : mesh.getTriangles();
    mesh.getIndexBuffer().update(triangles, mesh.getNbTriangles() * 3);
  }
}

function updateWireframeBuffer(mesh) {
  if (mesh.getShowWireframe())
    mesh.getWireframeBuffer().update(mesh.getWireframe(), mesh.getNbEdges() * 2);
}

function updateGeometryBuffers(mesh) {
  mesh.updateVertexBuffer();
  mesh.updateNormalBuffer();
}

function updateBuffers(mesh) {
  mesh.updateGeometryBuffers();
  mesh.updateColorBuffer();
  mesh.updateMaterialBuffer();
  mesh.updateTexCoordBuffer();
  mesh.updateIndexBuffer();
  mesh.updateWireframeBuffer();
}

function release(mesh) {
  if (mesh.getTexture0())
    mesh.getGL().deleteTexture(mesh.getTexture0());
  mesh.getVertexBuffer().release();
  mesh.getNormalBuffer().release();
  mesh.getColorBuffer().release();
  mesh.getMaterialBuffer().release();
  mesh.getIndexBuffer().release();
  mesh.getWireframeBuffer().release();
}

export default { getGL, getCount, isUsingDrawArrays, isUsingTexCoords, isTransparent, getShaderType, setShaderType, initRender, render, renderWireframe, renderFlatColor, getRenderNbVertices, updateVertexBuffer, updateNormalBuffer, updateColorBuffer, updateMaterialBuffer, updateTexCoordBuffer, updateIndexBuffer, updateWireframeBuffer, updateGeometryBuffers, updateBuffers, release };
