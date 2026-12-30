// PLY import facade: parses the header, then dispatches each
// declared element to its reader (vertex / face / skip) and
// assembles the resulting MeshStatic. The readers live in:
//
//   ImportPLYHeader   header scan + typed-read factories
//   ImportPLYVertex   vertex element (positions + colors)
//   ImportPLYIndex    face element + element skipping
//
// Public API unchanged: Import.importPLY(buffer, gl) -> [mesh].

import MeshStatic from 'mesh/meshStatic/MeshStatic';
import ImportPLYHeader from 'files/ImportPLYHeader';
import ImportPLYVertex from 'files/ImportPLYVertex';
import ImportPLYIndex from 'files/ImportPLYIndex';

var Import = {};

Import.importPLY = function (buffer, gl) {

  var infos = ImportPLYHeader.readHeader(buffer);
  var elements = infos.elements;

  for (var i = 0, nbElts = elements.length; i < nbElts; ++i) {

    var element = elements[i];

    if (element.name === 'vertex') {
      ImportPLYVertex.readElementVertex(element, infos);
    } else if (element.name === 'face') {
      ImportPLYIndex.readElementIndex(element, infos);
    } else {
      ImportPLYIndex.skipElement(element, infos);
    }
  }

  var mesh = new MeshStatic(gl);
  // Guards: corrupt/truncated files may legitimately have no vertex or
  // face element parsed; MeshData defaults to empty arrays then.
  if (infos.vertices) mesh.setVertices(infos.vertices);
  else mesh.setVertices(new Float32Array(0));
  if (infos.faces) mesh.setFaces(infos.faces);
  else mesh.setFaces(new Uint32Array(0));
  if (infos.colors) mesh.setColors(infos.colors);
  return [mesh];
};

export default Import;
