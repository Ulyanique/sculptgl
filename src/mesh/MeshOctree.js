// Octree maintenance for Mesh: spatial-index build/update and
// ray/sphere face collection.
//
// Facade re-exporting the three cluster modules so existing imports
// of MeshOctree keep working: MeshOctreeQuery (intersectRay/Sphere),
// MeshOctreeBuild (computeAabb/computeOctree/updateOctree),
// MeshOctreeUpdate (remove/add/balance).

import MeshOctreeQuery from 'mesh/MeshOctreeQuery';
import MeshOctreeBuild from 'mesh/MeshOctreeBuild';
import MeshOctreeUpdate from 'mesh/MeshOctreeUpdate';

const { intersectRay, intersectSphere } = MeshOctreeQuery;
const { computeAabb, computeOctree, updateOctree } = MeshOctreeBuild;
const { updateOctreeRemove, updateOctreeAdd, balanceOctree } = MeshOctreeUpdate;

export default { intersectRay, intersectSphere, computeAabb, computeOctree, updateOctree, updateOctreeRemove, updateOctreeAdd, balanceOctree };
