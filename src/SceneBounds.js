// Bounding-box math of Scene: per-mesh union with visibility
// filtering, the scene box (meshes + grid + sculptmanager extras),
// and normalize-and-center matrix premultiplication. Functions
// take the Scene instance explicitly and dispatch through the
// facade. Extracted from Scene.js.

import { vec3, mat4 } from 'gl-matrix';
import Utils from 'misc/Utils';

function computeRadiusFromBoundingBox(scene, box) {
  var dx = box[3] - box[0];
  var dy = box[4] - box[1];
  var dz = box[5] - box[2];
  return 0.5 * Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function computeBoundingBoxMeshes(scene, meshes) {
  var bound = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (var i = 0, l = meshes.length; i < l; ++i) {
    if (!meshes[i].isVisible()) continue;
    var bi = meshes[i].computeWorldBound();
    if (bi[0] < bound[0]) bound[0] = bi[0];
    if (bi[1] < bound[1]) bound[1] = bi[1];
    if (bi[2] < bound[2]) bound[2] = bi[2];
    if (bi[3] > bound[3]) bound[3] = bi[3];
    if (bi[4] > bound[4]) bound[4] = bi[4];
    if (bi[5] > bound[5]) bound[5] = bi[5];
  }
  return bound;
}

function computeBoundingBoxScene(scene) {
  var list = scene._meshes.slice();
  list.push(scene._grid);
  scene._sculptManager.addSculptToScene(list);
  return scene.computeBoundingBoxMeshes(list);
}

function normalizeAndCenterMeshes(scene, meshes) {
  var box = scene.computeBoundingBoxMeshes(meshes);
  var scale = Utils.SCALE / vec3.dist([box[0], box[1], box[2]], [box[3], box[4], box[5]]);

  var mCen = mat4.create();
  mat4.scale(mCen, mCen, [scale, scale, scale]);
  mat4.translate(mCen, mCen, [-(box[0] + box[3]) * 0.5, -(box[1] + box[4]) * 0.5, -(box[2] + box[5]) * 0.5]);

  for (var i = 0, l = meshes.length; i < l; ++i) {
    var mat = meshes[i].getMatrix();
    mat4.mul(mat, mCen, mat);
  }
}


export default { computeRadiusFromBoundingBox, computeBoundingBoxMeshes, computeBoundingBoxScene, normalizeAndCenterMeshes };
