// see osgjs WebGLCaps
var WebGLCaps = {};
WebGLCaps._gl = null;
WebGLCaps._checkRTT = {};
WebGLCaps._webGLExtensions = {};

WebGLCaps.HALF_FLOAT = WebGLCaps.HALF_FLOAT_OES = 0x8D61;

WebGLCaps.checkRTTSupport = function (typeFloat, typeTexture) {
  var gl = WebGLCaps._gl;
  if (gl === undefined)
    return false;

  var key = typeFloat + ',' + typeTexture;
  if (WebGLCaps._checkRTT[key] !== undefined)
    return WebGLCaps._checkRTT[key];

  // from http://codeflow.org/entries/2013/feb/22/how-to-write-portable-webgl/#how-can-i-detect-if-i-can-render-to-floating-point-textures

  // setup the texture
  var texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, WebGLCaps.internalFormatForType(typeFloat), 2, 2, 0, gl.RGBA, typeFloat, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, typeTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, typeTexture);

  // setup the framebuffer
  var framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

  // check the framebuffer
  var status = WebGLCaps._checkRTT[key] = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;

  // cleanup
  gl.deleteTexture(texture);
  gl.deleteFramebuffer(framebuffer);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  return status;
};
WebGLCaps.hasRTTLinearHalfFloat = function () {
  return WebGLCaps._webGLExtensions.OES_texture_half_float_linear && WebGLCaps.checkRTTSupport(WebGLCaps.HALF_FLOAT, WebGLCaps._gl.LINEAR);
};
WebGLCaps.hasRTTLinearFloat = function () {
  return WebGLCaps._webGLExtensions.OES_texture_float_linear && WebGLCaps.checkRTTSupport(WebGLCaps._gl.FLOAT, WebGLCaps._gl.LINEAR);
};
WebGLCaps.hasRTTHalfFloat = function () {
  return WebGLCaps._webGLExtensions.OES_texture_half_float && WebGLCaps.checkRTTSupport(WebGLCaps.HALF_FLOAT, WebGLCaps._gl.NEAREST);
};
WebGLCaps.hasRTTFloat = function () {
  return WebGLCaps._webGLExtensions.OES_texture_float && WebGLCaps.checkRTTSupport(WebGLCaps._gl.FLOAT, WebGLCaps._gl.NEAREST);
};
WebGLCaps.getWebGLExtension = function (str) {
  return WebGLCaps._webGLExtensions[str];
};
WebGLCaps.getWebGLExtensions = function () {
  return WebGLCaps._webGLExtensions;
};
// WebGL2 drivers (ANGLE) reject unsized RGBA internalformat combined
// with float/half-float types; float textures need sized internalformats.
WebGLCaps.internalFormatForType = function (type) {
  var gl = WebGLCaps._gl;
  if (!gl) return 0x1908; // gl.RGBA before init
  if (type === WebGLCaps.HALF_FLOAT && gl.RGBA16F !== undefined) return gl.RGBA16F;
  if (type === gl.FLOAT && gl.RGBA32F !== undefined) return gl.RGBA32F;
  return gl.RGBA;
};

WebGLCaps.isWebGL2 = function (gl) {
  return typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
};

WebGLCaps.initWebGLExtensions = function (gl) {
  WebGLCaps._gl = gl;
  // WebGL1's OES_texture_half_float type enum (0x8D61) is invalid in
  // WebGL2, where the type is plain HALF_FLOAT (0x140B).
  if (gl.HALF_FLOAT !== undefined) WebGLCaps.HALF_FLOAT = WebGLCaps.HALF_FLOAT_OES = gl.HALF_FLOAT;
  var supported = gl.getSupportedExtensions();
  var ext = WebGLCaps._webGLExtensions;
  // we load all the extensions
  for (var i = 0, len = supported.length; i < len; ++i) {
    var sup = supported[i];
    ext[sup] = gl.getExtension(sup);
  }
  // WebGL2 makes several WebGL1 extensions core; synthesize them so the
  // hasRTT* / OES_element_index_uint feature checks keep working
  // (linear filtering of float textures stays extension-gated, as spec'd).
  if (WebGLCaps.isWebGL2(gl)) {
    ext.OES_element_index_uint = ext.OES_element_index_uint || {};
    ext.OES_texture_half_float = ext.OES_texture_half_float || {};
    ext.OES_texture_float = ext.OES_texture_float || {};
    ext.OES_standard_derivatives = ext.OES_standard_derivatives || {};
  }
};

export default WebGLCaps;
