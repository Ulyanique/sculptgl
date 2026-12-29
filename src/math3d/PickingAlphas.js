// Alpha-texture registry for sculpting brushes.
//
// Owns the ALPHAS / ALPHAS_NAMES dictionaries and the
// INIT_ALPHAS_NAMES / INIT_ALPHAS_PATHS builtin lists (populated at
// load, including the Electron directory scan via readAlphas).
// Entries come in two flavours: fully decoded textures (addAlpha)
// and lazy placeholders whose image is fetched on first selection
// (registerLazyAlpha + decodeAlphaImage). Extracted from
// math3d/Picking module; the load order (INIT lists and readAlphas
// call before the dictionary initialisation) is preserved verbatim.
// The Picking facade re-exports these as statics for compatibility.

import TR from 'gui/GuiTR';

function addAlpha(u8, width, height, name) {
  var newAlpha = {};
  newAlpha._name = name;
  newAlpha._texture = u8;
  newAlpha._ratioX = Math.max(1.0, width / height);
  newAlpha._ratioY = Math.max(1.0, height / width);
  newAlpha._ratioMax = Math.max(newAlpha._ratioX, newAlpha._ratioY);
  newAlpha._width = width;
  newAlpha._height = height;
  var i = 1;
  while (ALPHAS[newAlpha._name])
    newAlpha._name = name + (i++);
  ALPHAS[newAlpha._name] = newAlpha;
  ALPHAS_NAMES[newAlpha._name] = newAlpha._name;
  return newAlpha;
}

// Registers a placeholder for a builtin alpha texture that is only
// fetched from disk when first selected (see setIdAlpha). The entry
// shows up in the GUI combobox (ALPHAS_NAMES) immediately, while
// getAlpha() keeps returning 1.0 until the image has been decoded.
function registerLazyAlpha(name, path) {
  var alpha = {};
  alpha._name = name;
  alpha._path = path;
  alpha._texture = null;
  alpha._loading = false;
  alpha._ratioX = 1.0;
  alpha._ratioY = 1.0;
  alpha._ratioMax = 1.0;
  alpha._width = 0;
  alpha._height = 0;
  var i = 1;
  while (ALPHAS[alpha._name])
    alpha._name = name + (i++);
  ALPHAS[alpha._name] = alpha;
  ALPHAS_NAMES[alpha._name] = alpha._name;
  return alpha;
}

// Browser-only: decode an <img> into a luminance Uint8Array.
// (Scene.onLoadAlphaImage uses this for user-imported alphas.)
function imageToLuminance(img) {
  var can = document.createElement('canvas');
  can.width = img.width;
  can.height = img.height;
  var ctx = can.getContext('2d');
  ctx.drawImage(img, 0, 0);
  var u8rgba = ctx.getImageData(0, 0, img.width, img.height).data;
  var u8lum = u8rgba.subarray(0, u8rgba.length / 4);
  for (var i = 0, j = 0, n = u8lum.length; i < n; ++i, j += 4)
    u8lum[i] = Math.round((u8rgba[j] + u8rgba[j + 1] + u8rgba[j + 2]) / 3);
  return u8lum;
}

// Fills a lazy placeholder with decoded texture data (see setIdAlpha).
function decodeAlphaImage(alpha, img) {
  alpha._texture = imageToLuminance(img);
  alpha._width = img.width;
  alpha._height = img.height;
  alpha._ratioX = Math.max(1.0, img.width / img.height);
  alpha._ratioY = Math.max(1.0, img.height / img.width);
  alpha._ratioMax = Math.max(alpha._ratioX, alpha._ratioY);
}

// TODO update i18n strings in a dynamic way
var INIT_ALPHAS_NAMES = [TR('alphaSquare'), TR('alphaSkin')];
var INIT_ALPHAS_PATHS = ['square.jpg', 'skin.jpg'];

var readAlphas = function () {
  // check nodejs
  if (!window.module || !window.module.exports) return;
  var fs = eval('require')('fs');
  var path = eval('require')('path');

  var directoryPath = path.join(window.__filename, '../resources/alpha');
  fs.readdir(directoryPath, function (err, files) {
    if (err) return;
    for (var i = 0; i < files.length; ++i) {
      var fname = files[i];
      if (fname == 'square.jpg' || fname == 'skin.jpg') continue;
      INIT_ALPHAS_NAMES.push(fname);
      INIT_ALPHAS_PATHS.push(fname);
    }
  });
};

readAlphas();

var none = TR('alphaNone');
var ALPHAS_NAMES = {};
ALPHAS_NAMES[none] = none;

var ALPHAS = {};
ALPHAS[none] = null;

export default { ALPHAS, ALPHAS_NAMES, INIT_ALPHAS_NAMES, INIT_ALPHAS_PATHS, addAlpha, registerLazyAlpha, imageToLuminance, decodeAlphaImage };
