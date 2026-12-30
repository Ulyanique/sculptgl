// Scene facade: application scene graph, lifecycle and rendering
// orchestration. Owns the constructor state, start() boot sequence
// and the field getters, delegating the four algorithm clusters to
// dedicated modules, which receive this instance explicitly and
// dispatch back through the facade:
//
//   SceneRender   rAF scheduling, multipass draw, matrix sort
//   SceneWebGL    context bootstrap, lazy textures, canvas resize
//   SceneBounds   bounding-box union + normalize/center math
//   SceneMeshes   selection, primitives, import, list operations
//
// Public API unchanged (SculptGL subclassing, GUI/tool callers).

import getOptionsURL from 'misc/getOptionsURL';
import SculptManager from 'editing/SculptManager';
import Gui from 'gui/Gui';
import TR from 'gui/GuiTR';
import FrameProfiler from 'render/FrameProfiler';
import Camera from 'math3d/Camera';
import Picking from 'math3d/Picking';
import Background from 'drawables/Background';
import Primitives from 'drawables/Primitives';
import StateManager from 'states/StateManager';
import Rtt from 'drawables/Rtt';
import Enums from 'misc/Enums';
import SceneBounds from 'SceneBounds';
import SceneMeshes from 'SceneMeshes';
import SceneRender from 'SceneRender';
import SceneWebGL from 'SceneWebGL';

class Scene {
  constructor() {
    this._gl = null; // webgl context

    this._cameraSpeed = 0.25;

    // cache canvas stuffs
    this._pixelRatio = 1.0;
    this._viewport = document.getElementById('viewport');
    this._canvas = document.getElementById('canvas');
    this._canvasWidth = 0;
    this._canvasHeight = 0;
    this._canvasOffsetLeft = 0;
    this._canvasOffsetTop = 0;

    // core of the app
    this._stateManager = new StateManager(this); // for undo-redo
    this._sculptManager = null;
    this._camera = new Camera(this);
    this._picking = new Picking(this); // the ray picking
    this._pickingSym = new Picking(this, true); // the symmetrical picking

    // TODO primitive builder
    this._meshPreview = null;
    this._torusLength = 0.5;
    this._torusWidth = 0.1;
    this._torusRadius = Math.PI * 2;
    this._torusRadial = 32;
    this._torusTubular = 128;

    // renderable stuffs
    var opts = getOptionsURL();
    this._showContour = opts.outline;
    this._showGrid = opts.grid;
    this._grid = null;
    this._background = null;
    this._meshes = []; // the meshes
    this._selectMeshes = []; // multi selection
    this._mesh = null; // the selected mesh

    this._rttContour = null; // rtt for contour
    this._rttMerge = null; // rtt decode opaque + merge transparent
    this._rttOpaque = null; // rtt half float
    this._rttTransparent = null; // rtt rgbm

    // ui stuffs
    this._focusGui = false; // if the gui is being focused
    this._gui = new Gui(this);

    this._preventRender = false; // prevent multiple render per frame
    this._drawFullScene = false; // render everything on the rtt
    this._autoMatrix = opts.scalecenter; // scale and center the imported meshes
    this._vertexSRGB = true; // srgb vs linear colorspace for vertex color
  }

  start() {
    this.initWebGL();
    FrameProfiler.enableFromUrl(this._gl);
    if (!this._gl)
      return;

    this._sculptManager = new SculptManager(this);
    this._background = new Background(this._gl, this);

    this._rttContour = new Rtt(this._gl, Enums.Shader.CONTOUR, null);
    this._rttMerge = new Rtt(this._gl, Enums.Shader.MERGE, null);
    this._rttOpaque = new Rtt(this._gl, Enums.Shader.FXAA);
    this._rttTransparent = new Rtt(this._gl, null, this._rttOpaque.getDepth(), true);

    this._grid = Primitives.createGrid(this._gl);
    this.initGrid();

    this.initLazyTextures();
    if (TR.isLoaded(TR.select)) {
      this.initGuiAndScene();
    } else {
      // Selected locale loads lazily (see GuiTR): build the GUI
      // once it arrives so first paint is already localized. On
      // load failure ensureSelected still resolves and TR falls
      // back to english strings.
      var self = this;
      TR.ensureSelected().then(function () { self.initGuiAndScene(); });
    }
  }

  initGuiAndScene() {
    this._gui.initGui();
    this.onCanvasResize();

    var modelURL = getOptionsURL().modelurl;
    if (modelURL) this.addModelURL(modelURL);
    else this.addSphere();
  }

  getBackground() {
    return this._background;
  }

  getViewport() {
    return this._viewport;
  }

  getCanvas() {
    return this._canvas;
  }

  getPixelRatio() {
    return this._pixelRatio;
  }

  getCanvasWidth() {
    return this._canvasWidth;
  }

  getCanvasHeight() {
    return this._canvasHeight;
  }

  getCamera() {
    return this._camera;
  }

  getGui() {
    return this._gui;
  }

  getMeshes() {
    return this._meshes;
  }

  getMesh() {
    return this._mesh;
  }

  getSelectedMeshes() {
    return this._selectMeshes;
  }

  getPicking() {
    return this._picking;
  }

  getPickingSymmetry() {
    return this._pickingSym;
  }

  getSculptManager() {
    return this._sculptManager;
  }

  getStateManager() {
    return this._stateManager;
  }

  setCanvasCursor(style) {
    this._canvas.style.cursor = style;
  }

  renderSelectOverRtt() {
    SceneRender.renderSelectOverRtt(this);
  }

  _requestRender() {
    return SceneRender._requestRender(this);
  }

  render() {
    SceneRender.render(this);
  }

  applyRender() {
    SceneRender.applyRender(this);
  }

  _drawScene() {
    SceneRender._drawScene(this);
  }

  updateMatricesAndSort() {
    SceneRender.updateMatricesAndSort(this);
  }

  initGrid() {
    SceneRender.initGrid(this);
  }

  initWebGL() {
    SceneWebGL.initWebGL(this);
  }

  initLazyTextures() {
    SceneWebGL.initLazyTextures(this);
  }

  initAlphaTextures() {
    SceneWebGL.initAlphaTextures(this);
  }

  onCanvasResize() {
    SceneWebGL.onCanvasResize(this);
  }

  computeRadiusFromBoundingBox(box) {
    return SceneBounds.computeRadiusFromBoundingBox(this, box);
  }

  computeBoundingBoxMeshes(meshes) {
    return SceneBounds.computeBoundingBoxMeshes(this, meshes);
  }

  computeBoundingBoxScene() {
    return SceneBounds.computeBoundingBoxScene(this);
  }

  normalizeAndCenterMeshes(meshes) {
    SceneBounds.normalizeAndCenterMeshes(this, meshes);
  }

  setMesh(mesh) {
    return SceneMeshes.setMesh(this, mesh);
  }

  setOrUnsetMesh(mesh, multiSelect) {
    return SceneMeshes.setOrUnsetMesh(this, mesh, multiSelect);
  }

  addModelURL(url) {
    SceneMeshes.addModelURL(this, url);
  }

  addSphere() {
    return SceneMeshes.addSphere(this);
  }

  addCube() {
    return SceneMeshes.addCube(this);
  }

  addCylinder() {
    return SceneMeshes.addCylinder(this);
  }

  addTorus(preview) {
    SceneMeshes.addTorus(this, preview);
  }

  subdivideClamp(mesh, linear) {
    SceneMeshes.subdivideClamp(this, mesh, linear);
  }

  addNewMesh(mesh) {
    return SceneMeshes.addNewMesh(this, mesh);
  }

  loadScene(fileData, fileType) {
    return SceneMeshes.loadScene(this, fileData, fileType);
  }

  clearScene() {
    SceneMeshes.clearScene(this);
  }

  deleteCurrentSelection() {
    SceneMeshes.deleteCurrentSelection(this);
  }

  removeMeshes(rm) {
    SceneMeshes.removeMeshes(this, rm);
  }

  getIndexMesh(mesh, select) {
    return SceneMeshes.getIndexMesh(this, mesh, select);
  }

  getIndexSelectMesh(mesh) {
    return SceneMeshes.getIndexSelectMesh(this, mesh);
  }

  replaceMesh(mesh, newMesh) {
    SceneMeshes.replaceMesh(this, mesh, newMesh);
  }

  duplicateSelection() {
    SceneMeshes.duplicateSelection(this);
  }

  onLoadAlphaImage(img, name, tool) {
    SceneMeshes.onLoadAlphaImage(this, img, name, tool);
  }

}

export default Scene;
