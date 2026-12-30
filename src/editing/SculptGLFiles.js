// File loading dispatch of SculptGL: filename -> type mapping,
// drop/change event fan-out, and FileReader plumbing into
// Scene.loadScene. Functions take the SculptGL instance
// explicitly. Extracted from SculptGL.js.

import TR from 'gui/GuiTR';

// Imports larger than this are rejected before reading: parsers
// are robust against garbage input, but a multi-gigabyte file
// would still freeze/OOM the tab while being read into memory.
var MAX_FILE_SIZE = 256 * 1024 * 1024;

////////////////
// LOAD FILES
////////////////
function getFileType(app, name) {
  var lower = name.toLowerCase();
  if (lower.endsWith('.obj')) return 'obj';
  if (lower.endsWith('.sgl')) return 'sgl';
  if (lower.endsWith('.stl')) return 'stl';
  if (lower.endsWith('.ply')) return 'ply';
  return;
}

function loadFiles(app, event) {
  event.stopPropagation();
  event.preventDefault();
  var files = event.dataTransfer ? event.dataTransfer.files : event.target.files;
  for (var i = 0, nb = files.length; i < nb; ++i) {
    var file = files[i];
    var fileType = app.getFileType(file.name);
    app.readFile(file, fileType);
  }
}

function readFile(app, file, ftype) {
  var fileType = ftype || app.getFileType(file.name);
  if (!fileType)
    return;

  if (file.size > MAX_FILE_SIZE) {
    window.alert(TR('fileTooLarge'));
    document.getElementById('fileopen').value = '';
    return;
  }

  var reader = new FileReader();
  var self = app;
  reader.onload = function (evt) {
    self.loadScene(evt.target.result, fileType);
    document.getElementById('fileopen').value = '';
  };

  if (fileType === 'obj')
    reader.readAsText(file);
  else
    reader.readAsArrayBuffer(file);
}


export default { getFileType, loadFiles, readFile, MAX_FILE_SIZE };
