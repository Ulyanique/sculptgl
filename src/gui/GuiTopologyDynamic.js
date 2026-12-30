// Topology panel dynamic conversion: dynamic sub-control
// visibility, static<->dynamic toggle, and dynamic-to-static
// mesh conversion (copies data into a fresh MeshStatic).
//
// Extracted from GuiTopology.js (which delegates to them).
// Every function takes the GuiMultiresolution instance as its first argument.

import Mesh from 'mesh/Mesh';
import MeshStatic from 'mesh/meshStatic/MeshStatic';
import MeshDynamic from 'mesh/dynamic/MeshDynamic';

function updateDynamicVisibility(gui, bool) {
    gui._ctrlDynSubd.setVisibility(bool);
    gui._ctrlDynDec.setVisibility(bool);
    gui._ctrlDynLin.setVisibility(bool);
    }

function dynamicToggleActivate(gui) {
    var main = gui._main;
    var mesh = main.getMesh();
    if (!mesh)
      return;

    var newMesh = !mesh.isDynamic ? new MeshDynamic(mesh) : gui.convertToStaticMesh(mesh);
    gui.updateDynamicVisibility(!mesh.isDynamic);

    main.getStateManager().pushStateAddRemove(newMesh, mesh);
    main.replaceMesh(mesh, newMesh);
    }

function convertToStaticMesh(gui, mesh) {
    if (!mesh.isDynamic) // already static
      return mesh;

    // dynamic to static mesh
    var newMesh = new MeshStatic(mesh.getGL());
    newMesh.setID(mesh.getID());
    newMesh.setTransformData(mesh.getTransformData());
    newMesh.setVertices(mesh.getVertices().subarray(0, mesh.getNbVertices() * 3));
    newMesh.setColors(mesh.getColors().subarray(0, mesh.getNbVertices() * 3));
    newMesh.setMaterials(mesh.getMaterials().subarray(0, mesh.getNbVertices() * 3));
    newMesh.setFaces(mesh.getFaces().subarray(0, mesh.getNbFaces() * 4));

    Mesh.OPTIMIZE = false;
    newMesh.init();
    Mesh.OPTIMIZE = true;

    newMesh.setRenderData(mesh.getRenderData());
    newMesh.initRender();
    return newMesh;
    }

export default { updateDynamicVisibility, dynamicToggleActivate, convertToStaticMesh };
