// DrawArrays (non-indexed) attribute buffers for Mesh.
//
// Facade: setAlreadyDrawArrays lives here; the soup expansion
// clusters are re-exported from their modules so existing imports
// of MeshDrawArrays keep working.

import MeshDrawArraysUpdate from 'mesh/MeshDrawArraysUpdate';
import MeshDrawArraysTexCoord from 'mesh/MeshDrawArraysTexCoord';

const { updateDrawArrays } = MeshDrawArraysUpdate;
const { updateDrawArraysTexCoord } = MeshDrawArraysTexCoord;

function setAlreadyDrawArrays(mesh) {
  // kind of a hack, to be used if the main arrays are already draw arrays
  mesh._meshData._DAverticesXYZ = mesh.getVertices();
  mesh._meshData._DAnormalsXYZ = mesh.getNormals();
  mesh._meshData._DAcolorsRGB = mesh.getColors();
  mesh._meshData._DAmaterialsPBR = mesh.getMaterials();
}

export default { setAlreadyDrawArrays, updateDrawArrays, updateDrawArraysTexCoord };
