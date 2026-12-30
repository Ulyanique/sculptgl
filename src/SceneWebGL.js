// WebGL bootstrap and canvas sizing of Scene: context creation
// and default GL state, lazy alpha-texture registration, and the
// resize fan-out to camera/background/RTTs. Functions take the
// Scene instance explicitly and dispatch through the facade.
// Extracted from Scene.js.

import Picking from 'math3d/Picking';
import RenderData from 'mesh/RenderData';
import WebGLCaps from 'render/WebGLCaps';

function initWebGL(scene) {
  var attributes = {
    antialias: false,
    stencil: true
  };

  var canvas = document.getElementById('canvas');
  // WebGL2 only: GLSL ES 3.00 shaders, core uint indices / half-float
  // textures. Every browser in the browserslist `defaults` target
  // (Chrome/Edge/Firefox/Safari >= 15) provides WebGL2.
  var gl = scene._gl = canvas.getContext('webgl2', attributes);
  if (!gl) {
    window.alert('Could not initialise WebGL2. No WebGL2, no SculptGL. Sorry.');
    return;
  }

  WebGLCaps.initWebGLExtensions(gl);
  if (!WebGLCaps.getWebGLExtension('OES_element_index_uint'))
    RenderData.ONLY_DRAW_ARRAYS = true;

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  // Removed in WebGL2 (sRGB is selected via internalformat instead);
  // setting an unknown pname would only raise INVALID_ENUM warnings.
  if (gl.UNPACK_COLORSPACE_CONVERSION_WEBGL !== undefined)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);

  gl.disable(gl.CULL_FACE);
  gl.frontFace(gl.CCW);
  gl.cullFace(gl.BACK);

  gl.disable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  gl.disable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.depthMask(true);

  gl.clearColor(0.0, 0.0, 0.0, 0.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
}

/**
 * Register the builtin textures that are fetched lazily on first use:
 * matcaps load in ShaderMatcap.updateUniforms, alphas load in
 * Picking.setIdAlpha. Nothing is downloaded at startup here.
 */
function initLazyTextures(scene) {
  scene.initAlphaTextures();
}

function initAlphaTextures(scene) {
  var alphas = Picking.INIT_ALPHAS_PATHS;
  var names = Picking.INIT_ALPHAS_NAMES;
  for (var i = 0, nbA = alphas.length; i < nbA; ++i)
    Picking.registerLazyAlpha(names[i], 'resources/alpha/' + alphas[i]);
}

/** Called when the window is resized */
function onCanvasResize(scene) {
  var viewport = scene._viewport;
  var newWidth = viewport.clientWidth * scene._pixelRatio;
  var newHeight = viewport.clientHeight * scene._pixelRatio;

  scene._canvasOffsetLeft = viewport.offsetLeft;
  scene._canvasOffsetTop = viewport.offsetTop;
  scene._canvasWidth = newWidth;
  scene._canvasHeight = newHeight;

  scene._canvas.width = newWidth;
  scene._canvas.height = newHeight;

  scene._gl.viewport(0, 0, newWidth, newHeight);
  scene._camera.onResize(newWidth, newHeight);
  scene._background.onResize(newWidth, newHeight);

  scene._rttContour.onResize(newWidth, newHeight);
  scene._rttMerge.onResize(newWidth, newHeight);
  scene._rttOpaque.onResize(newWidth, newHeight);
  scene._rttTransparent.onResize(newWidth, newHeight);

  scene.render();
}


export default { initWebGL, initLazyTextures, initAlphaTextures, onCanvasResize };
