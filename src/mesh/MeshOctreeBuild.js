// Octree construction for Mesh: vertex AABB, root-cell bounds
// (loose margins + degenerate-axis thickness), full rebuild, and
// the updateOctree remove/add orchestrator.
//
// Extracted from MeshOctree.js (which re-exports it as a facade).
// Takes the mesh as its first argument.

import OctreeCell from 'math3d/OctreeCell';

function computeAabb(mesh) {
  var nbVertices = mesh.getNbVertices();
  var vAr = mesh.getVertices();
  var xmin = Infinity;
  var ymin = Infinity;
  var zmin = Infinity;
  var xmax = -Infinity;
  var ymax = -Infinity;
  var zmax = -Infinity;
  for (var i = 0; i < nbVertices; ++i) {
    var j = i * 3;
    var vx = vAr[j];
    var vy = vAr[j + 1];
    var vz = vAr[j + 2];
    if (vx < xmin) xmin = vx;
    if (vx > xmax) xmax = vx;
    if (vy < ymin) ymin = vy;
    if (vy > ymax) ymax = vy;
    if (vz < zmin) zmin = vz;
    if (vz > zmax) zmax = vz;
  }
  return [xmin, ymin, zmin, xmax, ymax, zmax];
  }

function computeOctree(mesh) {
  var abRoot = computeAabb(mesh);
  var xmin = abRoot[0];
  var ymin = abRoot[1];
  var zmin = abRoot[2];
  var xmax = abRoot[3];
  var ymax = abRoot[4];
  var zmax = abRoot[5];
  var dx = xmax - xmin;
  var dy = ymax - ymin;
  var dz = zmax - zmin;

  // add minimal thickness
  var offset = Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.2;
  var eps = 1e-16;
  if (xmax - xmin < eps) {
    xmin -= offset;
    xmax += offset;
  }
  if (ymax - ymin < eps) {
    ymin -= offset;
    ymax += offset;
  }
  if (zmax - zmin < eps) {
    zmin -= offset;
    zmax += offset;
  }

  // root octree bigger than minimum aabb... (to avoid too many octree rebuild)
  var dfx = dx * 0.3;
  var dfy = dy * 0.3;
  var dfz = dz * 0.3;
  var xmin2 = xmin - dfx;
  var xmax2 = xmax + dfx;
  var ymin2 = ymin - dfy;
  var ymax2 = ymax + dfy;
  var zmin2 = zmin - dfz;
  var zmax2 = zmax + dfz;

  // octree construction
  var octree = mesh._meshData._octree = new OctreeCell();
  octree.resetNbFaces(mesh.getNbFaces());
  octree.setAabbLoose(xmin, ymin, zmin, xmax, ymax, zmax);
  octree.setAabbSplit(xmin2, ymin2, zmin2, xmax2, ymax2, zmax2);
  octree.build(mesh);
  }

function updateOctree(mesh, iFaces) {
  if (iFaces)
    mesh.updateOctreeAdd(mesh.updateOctreeRemove(iFaces));
  else
    mesh.computeOctree();
  }

export default { computeAabb, computeOctree, updateOctree };
