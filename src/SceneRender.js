// Render scheduling and multipass draw of Scene: rAF coalescing,
// the CONTOUR / OPAQUE / TRANSPARENT pass sequence, matrix updates
// and depth sorting, and grid initialization. Functions take the
// Scene instance explicitly and dispatch sibling operations
// through the facade. Extracted from Scene.js.

import { mat4 } from 'gl-matrix';
import Enums from 'misc/Enums';
import Mesh from 'mesh/Mesh';
import ShaderLib from 'render/ShaderLib';

function renderSelectOverRtt(scene) {
  if (scene._requestRender())
    scene._drawFullScene = false;
}

function _requestRender(scene) {
  if (scene._preventRender === true)
    return false; // render already requested for the next frame

  window.requestAnimationFrame(scene.applyRender.bind(scene));
  scene._preventRender = true;
  return true;
}

function render(scene) {
  scene._drawFullScene = true;
  scene._requestRender();
}

function applyRender(scene) {
  scene._preventRender = false;
  scene.updateMatricesAndSort();

  var gl = scene._gl;
  if (!gl) return;

  if (scene._drawFullScene) scene._drawScene();

  gl.disable(gl.DEPTH_TEST);

  gl.bindFramebuffer(gl.FRAMEBUFFER, scene._rttMerge.getFramebuffer());
  scene._rttMerge.render(scene); // merge + decode

  // render to screen
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  scene._rttOpaque.render(scene); // fxaa

  gl.enable(gl.DEPTH_TEST);

  scene._sculptManager.postRender(); // draw sculpting gizmo stuffs
}

function _drawScene(scene) {
  var gl = scene._gl;
  var i = 0;
  var meshes = scene._meshes;
  var nbMeshes = meshes.length;

  ///////////////
  // CONTOUR 1/2
  ///////////////
  gl.disable(gl.DEPTH_TEST);
  var showContour = scene._selectMeshes.length > 0 && scene._showContour && ShaderLib[Enums.Shader.CONTOUR].color[3] > 0.0;
  if (showContour) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene._rttContour.getFramebuffer());
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (var s = 0, sel = scene._selectMeshes, nbSel = sel.length; s < nbSel; ++s)
      sel[s].renderFlatColor(scene);
  }
  gl.enable(gl.DEPTH_TEST);

  ///////////////
  // OPAQUE PASS
  ///////////////
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene._rttOpaque.getFramebuffer());
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  // grid
  if (scene._showGrid) scene._grid.render(scene);

  // (post opaque pass)
  for (i = 0; i < nbMeshes; ++i) {
    if (meshes[i].isTransparent()) break;
    meshes[i].render(scene);
  }
  var startTransparent = i;
  if (scene._meshPreview) scene._meshPreview.render(scene);

  // background
  scene._background.render();

  ///////////////
  // TRANSPARENT PASS
  ///////////////
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene._rttTransparent.getFramebuffer());
  gl.clear(gl.COLOR_BUFFER_BIT);

  gl.enable(gl.BLEND);

  // wireframe for dynamic mesh has duplicate edges
  gl.depthFunc(gl.LESS);
  for (i = 0; i < nbMeshes; ++i) {
    if (meshes[i].getShowWireframe())
      meshes[i].renderWireframe(scene);
  }
  gl.depthFunc(gl.LEQUAL);

  gl.depthMask(false);
  gl.enable(gl.CULL_FACE);

  for (i = startTransparent; i < nbMeshes; ++i) {
    gl.cullFace(gl.FRONT); // draw back first
    meshes[i].render(scene);
    gl.cullFace(gl.BACK); // ... and then front
    meshes[i].render(scene);
  }

  gl.disable(gl.CULL_FACE);

  ///////////////
  // CONTOUR 2/2
  ///////////////
  if (showContour) {
    scene._rttContour.render(scene);
  }

  gl.depthMask(true);
  gl.disable(gl.BLEND);
}

/** Pre compute matrices and sort meshes */
function updateMatricesAndSort(scene) {
  var meshes = scene._meshes;
  var cam = scene._camera;
  if (meshes.length > 0) {
    cam.optimizeNearFar(scene.computeBoundingBoxScene());
  }

  for (var i = 0, nb = meshes.length; i < nb; ++i) {
    meshes[i].updateMatrices(cam);
  }

  meshes.sort(Mesh.sortFunction);

  if (scene._meshPreview) scene._meshPreview.updateMatrices(cam);
  if (scene._grid) scene._grid.updateMatrices(cam);
}

function initGrid(scene) {
  var grid = scene._grid;
  grid.normalizeSize();
  var gridm = grid.getMatrix();
  mat4.translate(gridm, gridm, [0.0, -0.45, 0.0]);
  var scale = 2.5;
  mat4.scale(gridm, gridm, [scale, scale, scale]);
  scene._grid.setShaderType(Enums.Shader.FLAT);
  grid.setFlatColor([0.04, 0.04, 0.04]);
}


export default { renderSelectOverRtt, _requestRender, render, applyRender, _drawScene, updateMatricesAndSort, initGrid };
