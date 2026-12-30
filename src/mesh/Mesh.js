import RenderData from 'mesh/RenderData';
import MeshRingsInit from 'mesh/MeshRingsInit';
import MeshNeighborhoodQuery from 'mesh/MeshNeighborhoodQuery';
import MeshNormals from 'mesh/MeshNormals';
import MeshOctree from 'mesh/MeshOctree';
import MeshDrawArrays from 'mesh/MeshDrawArrays';
import MeshWireframe from 'mesh/MeshWireframe';
import MeshDuplicates from 'mesh/MeshDuplicates';
import MeshTexCoords from 'mesh/MeshTexCoords';
import MeshInit from 'mesh/MeshInit';
import MeshTransform from 'mesh/MeshTransform';
import MeshRender from 'mesh/MeshRender';
import MeshCopy from 'mesh/MeshCopy';

/*
Basic usage:
var mesh = new MeshStatic(gl); // provide gl only if we need to render the mesh
mesh.setVertices(vertices); // vec3 xyz
mesh.setFaces(faces); // ivec4 abcd (d=Utils.TRI_INDEX if tri)

// these are optional
mesh.setColors(colors); // vec3 rgb
mesh.setMaterials(materials); // vec3 roughness/metalness/masking
mesh.initTexCoordsDataFromOBJData(UV, facesUV); // vec2, ivec4

mesh.init(); // compute octree/topo/UV, etc...
mesh.initRender(); // only if gl has been provided
*/


// Decomposition: algorithm clusters live in dedicated modules
// (MeshInit, MeshTransform, MeshRender, MeshCopy, plus the
// earlier Neighborhood/Octree/DrawArrays/Wireframe/Duplicates/
// TexCoords slices); this facade owns the constructor, statics,
// plain field accessors, and delegations that dispatch through
// the instance so subclass overrides keep working.

class Mesh {

  constructor() {
    this._id = Mesh.ID++; // useful id to retrieve a mesh (dynamic mesh, multires mesh, voxel mesh)
    this._meshData = null;
    this._transformData = null;
    this._renderData = null;
    this._isVisible = true;
  }

  static sortFunction(meshA, meshB) {
    // render transparent (back to front) after opaque (front to back) ones
    var aTr = meshA.isTransparent();
    var bTr = meshB.isTransparent();
    if (aTr && !bTr) return 1;
    if (!aTr && bTr) return -1;
    return (meshB.getDepth() - meshA.getDepth()) * (aTr && bTr ? 1.0 : -1.0);
  }

  setID(id) {
    this._id = id;
  }

  isVisible() {
    return this._isVisible;
  }

  setVisible(bool) {
    this._isVisible = bool;
  }

  setVertices(vAr) {
    this._meshData._verticesXYZ = vAr;
    this._meshData._nbVertices = vAr.length / 3;
  }

  setFaces(fAr) {
    this._meshData._facesABCD = fAr;
    this._meshData._nbFaces = fAr.length / 4;
  }

  setTexCoords(tAr) {
    this._meshData._texCoordsST = tAr;
    this._meshData._nbTexCoords = tAr.length / 2;
  }

  setColors(cAr) {
    this._meshData._colorsRGB = cAr;
  }

  setMaterials(mAr) {
    this._meshData._materialsPBR = mAr;
  }

  setVerticesDuplicateStartCount(startCount) {
    this._meshData._duplicateStartCount = startCount;
  }

  setFacesTexCoord(fuAr) {
    this._meshData._UVfacesABCD = fuAr;
  }

  setMeshData(mdata) {
    this._meshData = mdata;
  }

  setRenderData(rdata) {
    this._renderData = rdata;
  }

  setTransformData(tdata) {
    this._transformData = tdata;
  }

  setNbVertices(nbVertices) {
    this._meshData._nbVertices = nbVertices;
  }

  setNbFaces(nbFaces) {
    this._meshData._nbFaces = nbFaces;
  }

  getID() {
    return this._id;
  }

  getRenderData() {
    return this._renderData;
  }

  getMeshData() {
    return this._meshData;
  }

  getTransformData() {
    return this._transformData;
  }

  getNbVertices() {
    return this._meshData._nbVertices;
  }

  getNbFaces() {
    return this._meshData._nbFaces;
  }

  getNbQuads() {
    return this.getNbTriangles() - this.getNbFaces();
  }

  getNbTriangles() {
    return this._meshData._trianglesABC.length / 3;
  }

  getNbTexCoords() {
    return this._meshData._nbTexCoords;
  }

  hasUV() {
    return this._meshData._texCoordsST !== null;
  }

  getVertices() {
    return this._meshData._verticesXYZ;
  }

  getColors() {
    return this._meshData._colorsRGB;
  }

  getNormals() {
    return this._meshData._normalsXYZ;
  }

  getMaterials() {
    return this._meshData._materialsPBR;
  }

  getVerticesTagFlags() {
    return this._meshData._vertTagFlags;
  }

  getVerticesSculptFlags() {
    return this._meshData._vertSculptFlags;
  }

  getVerticesStateFlags() {
    return this._meshData._vertStateFlags;
  }

  getVerticesRingVertStartCount() {
    return this._meshData._vrvStartCount;
  }

  getVerticesRingVert() {
    return this._meshData._vertRingVert;
  }

  getVerticesRingFaceStartCount() {
    return this._meshData._vrfStartCount;
  }

  getVerticesRingFace() {
    return this._meshData._vertRingFace;
  }

  getVerticesOnEdge() {
    return this._meshData._vertOnEdge;
  }

  getVerticesProxy() {
    return this._meshData._vertProxy;
  }

  getFaces() {
    return this._meshData._facesABCD;
  }

  hasOnlyTriangles() {
    return this.getNbTriangles() === this.getNbFaces();
  }

  hasOnlyQuads() {
    return this.getNbTriangles() === this.getNbFaces() * 2;
  }

  getFaceNormals() {
    return this._meshData._faceNormalsXYZ;
  }

  getFaceBoxes() {
    return this._meshData._faceBoxes;
  }

  getFaceCenters() {
    return this._meshData._faceCentersXYZ;
  }

  getFacesTagFlags() {
    return this._meshData._facesTagFlags;
  }

  getFaceEdges() {
    return this._meshData._faceEdges;
  }

  getFacesToTriangles() {
    return this._meshData._facesToTriangles;
  }

  getTrianglesTexCoord() {
    return this._meshData._UVtrianglesABC;
  }

  getTriangles() {
    return this._meshData._trianglesABC;
  }

  getEdges() {
    return this._meshData._edges;
  }

  getNbEdges() {
    return this._meshData._edges.length;
  }

  getTexCoords() {
    return this._meshData._texCoordsST;
  }

  getVerticesDuplicateStartCount() {
    return this._meshData._duplicateStartCount;
  }

  getFacesTexCoord() {
    return this._meshData._UVfacesABCD;
  }

  getVerticesDrawArrays() {
    if (!this._meshData._DAverticesXYZ) this.updateDrawArrays();
    return this._meshData._DAverticesXYZ;
  }

  getNormalsDrawArrays() {
    return this._meshData._DAnormalsXYZ;
  }

  getColorsDrawArrays() {
    return this._meshData._DAcolorsRGB;
  }

  getMaterialsDrawArrays() {
    return this._meshData._DAmaterialsPBR;
  }

  getTexCoordsDrawArrays() {
    return this._meshData._DAtexCoordsST;
  }

  getOctree() {
    return this._meshData._octree;
  }

  getCenter() {
    return this._transformData._center;
  }

  getMV() {
    return this._transformData._lastComputedMV;
  }

  getMVP() {
    return this._transformData._lastComputedMVP;
  }

  getN() {
    return this._transformData._lastComputedN;
  }

  getEN() {
    return this._transformData._lastComputedEN;
  }

  getDepth() {
    return this._transformData._lastComputedDepth;
  }

  getMatrix() {
    return this._transformData._matrix;
  }

  getEditMatrix() {
    return this._transformData._editMatrix;
  }

  getScale2() {
    return MeshTransform.getScale2(this);
  }

  getScale() {
    return MeshTransform.getScale(this);
  }

  getSymmetryOrigin() {
    return MeshTransform.getSymmetryOrigin(this);
  }

  getSymmetryOffset() {
    return this._transformData._symmetryOffset;
  }

  setSymmetryOffset(offset) {
    this._transformData._symmetryOffset = offset;
  }

  getSymmetryNormal() {
    return this._transformData._symmetryNormal;
  }

  getFacePosInLeaf() {
    return this._meshData._facePosInLeaf;
  }

  getFaceLeaf() {
    return this._meshData._faceLeaf;
  }

  getLeavesToUpdate() {
    return this._meshData._leavesToUpdate;
  }

  getLocalBound() {
    return this._meshData._octree._aabbLoose;
  }

  getRenderNbEdges() {
    return this.getNbEdges();
  }

  init() {
    return MeshInit.init(this);
  }

  initTopology() {
    return MeshInit.initTopology(this);
  }

  updateGeometry(iFaces, iVerts) {
    return MeshInit.updateGeometry(this, iFaces, iVerts);
  }

  allocateArrays() {
    return MeshInit.allocateArrays(this);
  }

  /** Init color and material array */
  initColorsAndMaterials() {
    return MeshInit.initColorsAndMaterials(this);
  }

  /** Computes faces ring around vertices */
  initFaceRings() {
    return MeshRingsInit.initFaceRings(this);
  }

  updateVerticesNormal(iVerts) {
    return MeshNormals.updateVerticesNormal(this, iVerts);
  }

  initVertexRings() {
    return MeshRingsInit.initVertexRings(this);
  }

  expandsVertices(iVerts, nRing) {
    return MeshNeighborhoodQuery.expandsVertices(this, iVerts, nRing);
  }

  getVerticesFromFaces(iFaces) {
    return MeshNeighborhoodQuery.getVerticesFromFaces(this, iFaces);
  }

  updateFacesAabbAndNormal(iFaces) {
    return MeshNormals.updateFacesAabbAndNormal(this, iFaces);
  }

  expandsFaces(iFaces, nRing) {
    return MeshNeighborhoodQuery.expandsFaces(this, iFaces, nRing);
  }

  getFacesFromVertices(iVerts) {
    return MeshNeighborhoodQuery.getFacesFromVertices(this, iVerts);
  }

  initRenderTriangles() {
    return MeshInit.initRenderTriangles(this);
  }

  /** Computes triangles from faces */
  computeTrianglesFromFaces(faces) {
    return MeshInit.computeTrianglesFromFaces(this, faces);
  }

  initEdges() {
    MeshWireframe.initEdges(this);
  }

  /** Return wireframe array (or compute it if not up to date) */
  getWireframe() {
    return MeshWireframe.getWireframe(this);
  }

  updateDuplicateGeometry(iVerts) {
    MeshDuplicates.updateDuplicateGeometry(this, iVerts);
  }

  updateDuplicateColorsAndMaterials(iVerts) {
    MeshDuplicates.updateDuplicateColorsAndMaterials(this, iVerts);
  }

  initTexCoordsDataFromOBJData(uvAr, uvfArOrig) {
    MeshTexCoords.initTexCoordsDataFromOBJData(this, uvAr, uvfArOrig);
  }

  setAlreadyDrawArrays() {
    MeshDrawArrays.setAlreadyDrawArrays(this);
  }

  /** Updates the arrays that are going to be used by webgl */
  updateDrawArrays(iFaces) {
    MeshDrawArrays.updateDrawArrays(this, iFaces);
  }

  /** Updates the UV array data for drawArrays */
  updateDrawArraysTexCoord(iFaces) {
    MeshDrawArrays.updateDrawArraysTexCoord(this, iFaces);
  }

  updateCenter() {
    return MeshTransform.updateCenter(this);
  }

  /** Pre compute mv and mvp matrices as well as the depth center */
  updateMatrices(camera) {
    return MeshTransform.updateMatrices(this, camera);
  }

  computeLocalRadius() {
    return MeshTransform.computeLocalRadius(this);
  }

  normalizeSize() {
    return MeshTransform.normalizeSize(this);
  }

  computeWorldBound() {
    return MeshTransform.computeWorldBound(this);
  }

  /////////
  // OCTREE
  /////////

  /** Return faces intersected by a ray */
  intersectRay(vNear, eyeDir, collectLeaves) {
    return MeshOctree.intersectRay(this, vNear, eyeDir, collectLeaves);
  }

  /** Return faces inside a sphere */
  intersectSphere(vert, radiusSquared, collectLeaves) {
    return MeshOctree.intersectSphere(this, vert, radiusSquared, collectLeaves);
  }

  /**
   * Update Octree
   * For each faces we check if its position inside the octree has changed
   * if so... we mark this face and we remove it from its former cells
   * We push back the marked faces into the octree
   */
  updateOctree(iFaces) {
    MeshOctree.updateOctree(this, iFaces);
  }

  computeAabb() {
    return MeshOctree.computeAabb(this);
  }

  /** Compute the octree */
  computeOctree() {
    MeshOctree.computeOctree(this);
  }

  updateOctreeRemove(iFaces) {
    return MeshOctree.updateOctreeRemove(this, iFaces);
  }

  updateOctreeAdd(facesToMove) {
    MeshOctree.updateOctreeAdd(this, facesToMove);
  }

  /** balance octree (cut empty leaves or go deeper if needed) */
  balanceOctree() {
    MeshOctree.balanceOctree(this);
  }

  //////////////
  // RENDER DATA
  //////////////
  setFlatColor(val) {
    this.getFlatColor().set(val);
  }

  setAlbedo(val) {
    this.getAlbedo().set(val);
  }

  setMode(mode) {
    this._renderData._mode = mode;
  }

  setRoughness(val) {
    this._renderData._roughness = val;
  }

  setMetallic(val) {
    this._renderData._metallic = val;
  }

  setOpacity(alpha) {
    this._renderData._alpha = alpha;
  }

  setTexture0(tex) {
    this._renderData._texture0 = tex;
  }

  setMatcap(idMat) {
    this._renderData._matcap = idMat;
  }

  setCurvature(cur) {
    this._renderData._curvature = cur;
  }

  setFlatShading(flatShading) {
    this._renderData._flatShading = flatShading;
  }

  setShowWireframe(showWireframe) {
    this._renderData._showWireframe = RenderData.ONLY_DRAW_ARRAYS ? false : showWireframe;
    this.updateWireframeBuffer();
  }

  setUseDrawArrays(bool) {
    this._renderData._useDrawArrays = bool;
  }

  getGL() {
    return MeshRender.getGL(this);
  }

  getCount() {
    return MeshRender.getCount(this);
  }

  getVertexBuffer() {
    return this._renderData._vertexBuffer;
  }

  getNormalBuffer() {
    return this._renderData._normalBuffer;
  }

  getColorBuffer() {
    return this._renderData._colorBuffer;
  }

  getMaterialBuffer() {
    return this._renderData._materialBuffer;
  }

  getTexCoordBuffer() {
    return this._renderData._texCoordBuffer;
  }

  getIndexBuffer() {
    return this._renderData._indexBuffer;
  }

  getWireframeBuffer() {
    return this._renderData._wireframeBuffer;
  }

  getRoughness() {
    return this._renderData._roughness;
  }

  getMetallic() {
    return this._renderData._metallic;
  }

  getOpacity() {
    return this._renderData._alpha;
  }

  getFlatColor() {
    return this._renderData._flatColor;
  }

  getMode() {
    return this._renderData._mode;
  }

  getAlbedo() {
    return this._renderData._albedo;
  }

  getTexture0() {
    return this._renderData._texture0;
  }

  getMatcap() {
    return this._renderData._matcap;
  }

  getCurvature() {
    return this._renderData._curvature;
  }

  getFlatShading() {
    return this._renderData._flatShading;
  }

  getShowWireframe() {
    return this._renderData._showWireframe;
  }

  isUsingDrawArrays() {
    return MeshRender.isUsingDrawArrays(this);
  }

  isUsingTexCoords() {
    return MeshRender.isUsingTexCoords(this);
  }

  isTransparent() {
    return MeshRender.isTransparent(this);
  }

  getShaderType() {
    return MeshRender.getShaderType(this);
  }

  setShaderType(shaderName) {
    return MeshRender.setShaderType(this, shaderName);
  }

  initRender() {
    return MeshRender.initRender(this);
  }

  render(main) {
    return MeshRender.render(this, main);
  }

  renderWireframe(main) {
    return MeshRender.renderWireframe(this, main);
  }

  renderFlatColor(main) {
    return MeshRender.renderFlatColor(this, main);
  }

  getRenderNbVertices() {
    return MeshRender.getRenderNbVertices(this);
  }

  updateVertexBuffer() {
    return MeshRender.updateVertexBuffer(this);
  }

  updateNormalBuffer() {
    return MeshRender.updateNormalBuffer(this);
  }

  updateColorBuffer() {
    return MeshRender.updateColorBuffer(this);
  }

  updateMaterialBuffer() {
    return MeshRender.updateMaterialBuffer(this);
  }

  updateTexCoordBuffer() {
    return MeshRender.updateTexCoordBuffer(this);
  }

  updateIndexBuffer() {
    return MeshRender.updateIndexBuffer(this);
  }

  updateWireframeBuffer() {
    return MeshRender.updateWireframeBuffer(this);
  }

  updateGeometryBuffers() {
    return MeshRender.updateGeometryBuffers(this);
  }

  updateBuffers() {
    return MeshRender.updateBuffers(this);
  }

  release() {
    return MeshRender.release(this);
  }

  copyRenderConfig(mesh) {
    return MeshCopy.copyRenderConfig(this, mesh);
  }

  copyTransformData(mesh) {
    return MeshCopy.copyTransformData(this, mesh);
  }

  copyData(mesh) {
    return MeshCopy.copyData(this, mesh);
  }

  optimize() {
    return MeshCopy.optimize(this);
  }

  computeCacheScore() {
    return MeshCopy.computeCacheScore(this);
  }


  optimizePostTransform() {
    return MeshCopy.optimizePostTransform(this);
  }


  optimizePreTransform() {
    return MeshCopy.optimizePreTransform(this);
  }
}

Mesh.OPTIMIZE = true;
Mesh.ID = 0;

export default Mesh;

