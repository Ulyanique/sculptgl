// Edge topology and wireframe index buffers for Mesh.
//
// Facade re-exporting the two cluster modules so existing imports of
// MeshWireframe keep working: MeshEdgesInit (initEdges) and
// MeshWireframeLines (getWireframe).

import MeshEdgesInit from 'mesh/MeshEdgesInit';
import MeshWireframeLines from 'mesh/MeshWireframeLines';

const { initEdges } = MeshEdgesInit;
const { getWireframe } = MeshWireframeLines;

export default { initEdges, getWireframe };
