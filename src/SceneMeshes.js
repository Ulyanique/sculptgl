// Mesh lifecycle of Scene: selection state, primitive creation
// (sphere/cube/cylinder/torus + multires clamp), import dispatch
// (obj/sgl/stl/ply) with optional sRGB conversion and auto-matrix,
// add/remove/replace/duplicate list operations, model URL
// fetching, and alpha image onboarding. Functions take the Scene
// instance explicitly and dispatch sibling operations through the
// facade. Extracted from Scene.js.

import { mat4 } from 'gl-matrix';
import Enums from 'misc/Enums';
import Utils from 'misc/Utils';
import Subdivision from 'editing/Subdivision';
import Import from 'files/Import';
import Multimesh from 'mesh/multiresolution/Multimesh';
import Primitives from 'drawables/Primitives';
import Picking from 'math3d/Picking';
import MeshStatic from 'mesh/meshStatic/MeshStatic';

function setMesh(scene, mesh) {
  return scene.setOrUnsetMesh(mesh);
}

function setOrUnsetMesh(scene, mesh, multiSelect) {
  if (!mesh) {
    scene._selectMeshes.length = 0;
  } else if (!multiSelect) {
    scene._selectMeshes.length = 0;
    scene._selectMeshes.push(mesh);
  } else {
    var id = scene.getIndexSelectMesh(mesh);
    if (id >= 0) {
      if (scene._selectMeshes.length > 1) {
        scene._selectMeshes.splice(id, 1);
        mesh = scene._selectMeshes[0];
      }
    } else {
      scene._selectMeshes.push(mesh);
    }
  }

  scene._mesh = mesh;
  scene.getGui().updateMesh();
  scene.render();
  return mesh;
}

function addModelURL(scene, url) {
  var fileType = scene.getFileType(url);
  if (!fileType)
    return;

  var xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);

  xhr.responseType = fileType === 'obj' ? 'text' : 'arraybuffer';

  xhr.onload = function () {
    if (xhr.status === 200)
      scene.loadScene(xhr.response, fileType);
  }.bind(scene);

  xhr.send(null);
}

function addSphere(scene) {
  // make a cube and subdivide it
  var mesh = new Multimesh(Primitives.createCube(scene._gl));
  mesh.normalizeSize();
  scene.subdivideClamp(mesh);
  return scene.addNewMesh(mesh);
}

function addCube(scene) {
  var mesh = new Multimesh(Primitives.createCube(scene._gl));
  mesh.normalizeSize();
  mat4.scale(mesh.getMatrix(), mesh.getMatrix(), [0.7, 0.7, 0.7]);
  scene.subdivideClamp(mesh, true);
  return scene.addNewMesh(mesh);
}

function addCylinder(scene) {
  var mesh = new Multimesh(Primitives.createCylinder(scene._gl));
  mesh.normalizeSize();
  mat4.scale(mesh.getMatrix(), mesh.getMatrix(), [0.7, 0.7, 0.7]);
  scene.subdivideClamp(mesh);
  return scene.addNewMesh(mesh);
}

function addTorus(scene, preview) {
  var mesh = new Multimesh(Primitives.createTorus(scene._gl, scene._torusLength, scene._torusWidth, scene._torusRadius, scene._torusRadial, scene._torusTubular));
  if (preview) {
    mesh.setShowWireframe(true);
    var scale = 0.3 * Utils.SCALE;
    mat4.scale(mesh.getMatrix(), mesh.getMatrix(), [scale, scale, scale]);
    scene._meshPreview = mesh;
    return;
  }
  mesh.normalizeSize();
  scene.subdivideClamp(mesh);
  scene.addNewMesh(mesh);
}

function subdivideClamp(scene, mesh, linear) {
  Subdivision.LINEAR = !!linear;
  while (mesh.getNbFaces() < 50000)
    mesh.addLevel();
  // keep at max 4 multires
  mesh._meshes.splice(0, Math.min(mesh._meshes.length - 4, 4));
  mesh._sel = mesh._meshes.length - 1;
  Subdivision.LINEAR = false;
}

function addNewMesh(scene, mesh) {
  scene._meshes.push(mesh);
  scene._stateManager.pushStateAdd(mesh);
  scene.setMesh(mesh);
  return mesh;
}

function loadScene(scene, fileData, fileType) {
  var newMeshes;
  if (fileType === 'obj') newMeshes = Import.importOBJ(fileData, scene._gl);
  else if (fileType === 'sgl') newMeshes = Import.importSGL(fileData, scene._gl, scene);
  else if (fileType === 'stl') newMeshes = Import.importSTL(fileData, scene._gl);
  else if (fileType === 'ply') newMeshes = Import.importPLY(fileData, scene._gl);

  var nbNewMeshes = newMeshes.length;
  if (nbNewMeshes === 0) {
    return;
  }

  var meshes = scene._meshes;
  for (var i = 0; i < nbNewMeshes; ++i) {
    var mesh = newMeshes[i] = new Multimesh(newMeshes[i]);

    if (!scene._vertexSRGB && mesh.getColors()) {
      Utils.convertArrayVec3toSRGB(mesh.getColors());
    }

    mesh.init();
    mesh.initRender();
    meshes.push(mesh);
  }

  if (scene._autoMatrix) {
    scene.normalizeAndCenterMeshes(newMeshes);
  }

  scene._stateManager.pushStateAdd(newMeshes);
  scene.setMesh(meshes[meshes.length - 1]);
  scene.resetCameraMeshes(newMeshes);
  return newMeshes;
}

function clearScene(scene) {
  scene.getStateManager().reset();
  scene.getMeshes().length = 0;
  scene.getCamera().resetView();
  scene.setMesh(null);
  scene._action = Enums.Action.NOTHING;
}

function deleteCurrentSelection(scene) {
  if (!scene._mesh)
    return;

  scene.removeMeshes(scene._selectMeshes);
  scene._stateManager.pushStateRemove(scene._selectMeshes.slice());
  scene._selectMeshes.length = 0;
  scene.setMesh(null);
}

function removeMeshes(scene, rm) {
  var meshes = scene._meshes;
  for (var i = 0; i < rm.length; ++i)
    meshes.splice(scene.getIndexMesh(rm[i]), 1);
}

function getIndexMesh(scene, mesh, select) {
  var meshes = select ? scene._selectMeshes : scene._meshes;
  var id = mesh.getID();
  for (var i = 0, nbMeshes = meshes.length; i < nbMeshes; ++i) {
    var testMesh = meshes[i];
    if (testMesh === mesh || testMesh.getID() === id)
      return i;
  }
  return -1;
}

function getIndexSelectMesh(scene, mesh) {
  return scene.getIndexMesh(mesh, true);
}

/** Replace a mesh in the scene */
function replaceMesh(scene, mesh, newMesh) {
  var index = scene.getIndexMesh(mesh);
  if (index >= 0) scene._meshes[index] = newMesh;
  if (scene._mesh === mesh) scene.setMesh(newMesh);
}

function duplicateSelection(scene) {
  var meshes = scene._selectMeshes.slice();
  var mesh = null;
  for (var i = 0; i < meshes.length; ++i) {
    mesh = meshes[i];
    var copy = new MeshStatic(mesh.getGL());
    copy.copyData(mesh);

    scene.addNewMesh(copy);
  }

  scene.setMesh(mesh);
}

function onLoadAlphaImage(scene, img, name, tool) {
  var u8lum = Picking.imageToLuminance(img);

  name = Picking.addAlpha(u8lum, img.width, img.height, name)._name;

  var entry = {};
  entry[name] = name;
  scene.getGui().addAlphaOptions(entry);
  if (tool && tool._ctrlAlpha)
    tool._ctrlAlpha.setValue(name);
}


export default { setMesh, setOrUnsetMesh, addModelURL, addSphere, addCube, addCylinder, addTorus, subdivideClamp, addNewMesh, loadScene, clearScene, deleteCurrentSelection, removeMeshes, getIndexMesh, getIndexSelectMesh, replaceMesh, duplicateSelection, onLoadAlphaImage };
