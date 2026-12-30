import Subdivision from 'mesh/dynamic/Subdivision';
import Decimation from 'mesh/dynamic/Decimation';
import Mesh from 'mesh/Mesh';
import createMeshData from 'mesh/MeshData';
import MeshDynamicInit from 'mesh/dynamic/MeshDynamicInit';
import MeshDynamicTopology from 'mesh/dynamic/MeshDynamicTopology';
import MeshDynamicResize from 'mesh/dynamic/MeshDynamicResize';

// Dynamic topology mesh (triangles only)
// Obviously less performant than the static topology mesh
// It "inherits" Mesh but in practice it almost overrides everything related to topology
//
// The edges are not computed though (kind of bothersome to update...)
//
// The wireframe is directly computed from the triangles (it's as stupid as 1 tri => 3 lines)
// Basically... "quick and dirty" (the edges will be drawn twice)

class MeshDynamic extends Mesh {

  constructor(mesh) {
    super();

    this.setID(mesh.getID());

    this._meshData = createMeshData();
    this.setRenderData(mesh.getRenderData());
    this.setTransformData(mesh.getTransformData());

    this._facesStateFlags = null; // state flags (<= Utils.STATE_FLAG) (Int32Array)
    this._wireframe = null; // Uint32Array

    this.initFromMesh(mesh);

    this.initRender();
    this.isDynamic = true;
  }

  subdivide(iTris, center, radius2, detail2, states) {
    return Subdivision.subdivision(this, iTris, center, radius2, detail2, states, MeshDynamic.LINEAR);
  }

  decimate(iTris, center, radius2, detail2, states) {
    return Decimation.decimation(this, iTris, center, radius2, detail2, states);
  }

  getSubdivisionFactor() {
    return MeshDynamic.SUBDIVISION_FACTOR * 0.01;
  }

  getDecimationFactor() {
    return MeshDynamic.DECIMATION_FACTOR * 0.01;
  }

  getVerticesProxy() {
    return this.getVertices(); // for now no proxy sculpting for dynamic meshes
  }

  addNbVertice(nb) {
    this._meshData._nbVertices += nb;
  }

  getNbTriangles() {
    return this.getNbFaces();
  }

  addNbFace(nb) {
    this._meshData._nbFaces += nb;
  }

  getNbEdges() {
    return this.getNbTriangles() * 3;
  }

  getFacesStateFlags() {
    return this._facesStateFlags;
  }

  allocateArrays() {
    return MeshDynamicInit.allocateArrays(this);
  }

  initFromMesh(mesh) {
    return MeshDynamicInit.initFromMesh(this, mesh);
  }

  setFacesFromMesh(mesh) {
    return MeshDynamicInit.setFacesFromMesh(this, mesh);
  }

  updateTopology(iFaces, iVerts) {
    return MeshDynamicTopology.updateTopology(this, iFaces, iVerts);
  }

  getWireframe() {
    return MeshDynamicTopology.getWireframe(this);
  }

  setShowWireframe(showWireframe) {
    return MeshDynamicTopology.setShowWireframe(this, showWireframe);
  }

  updateWireframe(iFaces) {
    return MeshDynamicTopology.updateWireframe(this, iFaces);
  }

  updateRenderTriangles(iFaces) {
    return MeshDynamicTopology.updateRenderTriangles(this, iFaces);
  }

  updateVerticesOnEdge(iVerts) {
    return MeshDynamicTopology.updateVerticesOnEdge(this, iVerts);
  }

  resizeArray(orig, targetSize) {
    return MeshDynamicResize.resizeArray(this, orig, targetSize);
  }

  reAllocateArrays(nbAddElements) {
    return MeshDynamicResize.reAllocateArrays(this, nbAddElements);
  }

  initTopology() {
    return MeshDynamicInit.initTopology(this);
  }

  /** Compute the vertices around a vertex */
  computeRingVertices(iVert) {
    return MeshDynamicInit.computeRingVertices(this, iVert);
  }
}

MeshDynamic.SUBDIVISION_FACTOR = 75; // subdivision factor
MeshDynamic.DECIMATION_FACTOR = 0; // decimation factor
MeshDynamic.LINEAR = false; // linear subdivision

export default MeshDynamic;
