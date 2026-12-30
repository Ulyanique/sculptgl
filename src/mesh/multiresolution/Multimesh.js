import MeshResolution from 'mesh/multiresolution/MeshResolution';
import Mesh from 'mesh/Mesh';
import Buffer from 'render/Buffer';
import MultimeshStack from 'mesh/multiresolution/MultimeshStack';
import MultimeshLevels from 'mesh/multiresolution/MultimeshLevels';
import MultimeshRender from 'mesh/multiresolution/MultimeshRender';

class Multimesh extends Mesh {

  static get NONE() {
    return 0;
  }
  static get SCULPT() {
    return 1;
  }
  static get CAMERA() {
    return 2;
  }
  static get PICKING() {
    return 3;
  }

  constructor(mesh) {
    super();

    this.setID(mesh.getID());
    this.setRenderData(mesh.getRenderData());
    this.setTransformData(mesh.getTransformData());

    this._meshes = [new MeshResolution(mesh, true)];
    this.setSelection(0);

    var gl = mesh.getGL();
    this._indexBuffer = new Buffer(gl, gl.ELEMENT_ARRAY_BUFFER, gl.STATIC_DRAW);
    this._wireframeBuffer = new Buffer(gl, gl.ELEMENT_ARRAY_BUFFER, gl.STATIC_DRAW);
  }

  getCurrentMesh() {
    return MultimeshStack.getCurrentMesh(this);
  }

  setSelection(sel) {
    return MultimeshStack.setSelection(this, sel);
  }

  addLevel() {
    return MultimeshLevels.addLevel(this);
  }

  computeReverse() {
    return MultimeshLevels.computeReverse(this);
  }

  lowerLevel() {
    return MultimeshLevels.lowerLevel(this);
  }

  higherLevel() {
    return MultimeshLevels.higherLevel(this);
  }

  updateResolution() {
    return MultimeshLevels.updateResolution(this);
  }

  selectResolution(sel) {
    return MultimeshStack.selectResolution(this, sel);
  }

  findIndexFromMesh(mesh) {
    return MultimeshStack.findIndexFromMesh(this, mesh);
  }

  selectMesh(mesh) {
    return MultimeshStack.selectMesh(this, mesh);
  }

  pushMesh(mesh) {
    return MultimeshStack.pushMesh(this, mesh);
  }

  unshiftMesh(mesh) {
    return MultimeshStack.unshiftMesh(this, mesh);
  }

  popMesh() {
    return MultimeshStack.popMesh(this);
  }

  shiftMesh() {
    return MultimeshStack.shiftMesh(this);
  }

  deleteLower() {
    return MultimeshStack.deleteLower(this);
  }

  deleteHigher() {
    return MultimeshStack.deleteHigher(this);
  }

  getLowIndexRender() {
    return MultimeshLevels.getLowIndexRender(this);
  }

  _renderLow(main) {
    return MultimeshRender._renderLow(this, main);
  }

  _renderWireframeLow(main) {
    return MultimeshRender._renderWireframeLow(this, main);
  }

  _canUseLowRender(main) {
    return MultimeshRender._canUseLowRender(this, main);
  }

  render(main) {
    return MultimeshRender.render(this, main);
  }

  renderWireframe(main) {
    return MultimeshRender.renderWireframe(this, main);
  }
}

Multimesh.RENDER_HINT = 0;

export default Multimesh;
