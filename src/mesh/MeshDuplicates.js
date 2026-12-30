// UV-seam duplicate vertices for Mesh.
//
// Facade re-exporting the two cluster modules so existing imports
// of MeshDuplicates keep working: MeshDuplicatesGeometry (full
// attribute mirroring) and MeshDuplicatesColors (colors/materials
// only). Duplicated slots live after the unique vertices (built by
// initTexCoordsDataFromOBJData) and must mirror their original
// whenever it is edited while a UV-based shader is active.

import MeshDuplicatesGeometry from 'mesh/MeshDuplicatesGeometry';
import MeshDuplicatesColors from 'mesh/MeshDuplicatesColors';

const { updateDuplicateGeometry } = MeshDuplicatesGeometry;
const { updateDuplicateColorsAndMaterials } = MeshDuplicatesColors;

export default { updateDuplicateGeometry, updateDuplicateColorsAndMaterials };
