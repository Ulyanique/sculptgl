// SculptGL facade: the application input layer over Scene.
// Owns the constructor state (mouse tracking, current action,
// touch gestures), DOM event wiring (mouse/pointer/keys/drag-drop)
// and the gui-passthrough mouse handlers, delegating the three
// algorithm clusters to dedicated modules, which receive this
// instance explicitly and dispatch back through the facade:
//
//   SculptGLDevice  button/modifier -> action state machine
//   SculptGLTouch   touch gestures -> synthetic device events
//   SculptGLFiles   file type dispatch + FileReader plumbing
//
// Public API unchanged (Scene subclassing, tool/GUI callers).

import Tablet from 'misc/Tablet';
import TouchGestures from 'misc/TouchGestures';
import Enums from 'misc/Enums';
import Utils from 'misc/Utils';
import Scene from 'Scene';
import SculptGLDevice from 'editing/SculptGLDevice';
import SculptGLFiles from 'editing/SculptGLFiles';
import SculptGLTouch from 'editing/SculptGLTouch';

// Manage events
class SculptGL extends Scene {
  constructor() {
    super();

    // all x and y position are canvas based

    // controllers stuffs
    this._mouseX = 0;
    this._mouseY = 0;
    this._lastMouseX = 0;
    this._lastMouseY = 0;
    this._lastScale = 0;

    // NOTHING, MASK_EDIT, SCULPT_EDIT, CAMERA_ZOOM, CAMERA_ROTATE, CAMERA_PAN, CAMERA_PAN_ZOOM_ALT
    this._action = Enums.Action.NOTHING;
    this._lastNbPointers = 0;
    this._isWheelingIn = false;

    // masking
    this._maskX = 0;
    this._maskY = 0;

    this._eventProxy = {};

    // touch gestures (pan / pinch / double-tap) on Pointer Events;
    // mouse pointers are ignored by the recognizer (own listeners below)
    this._gestures = new TouchGestures(this._canvas, {
      panstart: this.onPanStart.bind(this),
      panmove: this.onPanMove.bind(this),
      panend: this.onPanEnd.bind(this),
      doubletap: this.onDoubleTap.bind(this),
      doubletap2fingers: this.onDoubleTap2Fingers.bind(this),
      pinchstart: this.onPinchStart.bind(this),
      pinch: this.onPinchInOut.bind(this)
    });

    this.addEvents();
  }

  addEvents() {
    var canvas = this._canvas;

    var cbMouseWheel = this.onMouseWheel.bind(this);
    var cbOnPointer = this.onPointer.bind(this);

    // pointer
    canvas.addEventListener('pointerdown', cbOnPointer, false);
    canvas.addEventListener('pointermove', cbOnPointer, false);

    // mouse
    canvas.addEventListener('mousedown', this.onMouseDown.bind(this), false);
    canvas.addEventListener('mouseup', this.onMouseUp.bind(this), false);
    canvas.addEventListener('mouseout', this.onMouseOut.bind(this), false);
    canvas.addEventListener('mouseover', this.onMouseOver.bind(this), false);
    canvas.addEventListener('mousemove', Utils.throttle(this.onMouseMove.bind(this), 16.66), false);
    canvas.addEventListener('mousewheel', cbMouseWheel, false);
    canvas.addEventListener('DOMMouseScroll', cbMouseWheel, false);

    //key
    window.addEventListener('keydown', this.onKeyDown.bind(this), false);
    window.addEventListener('keyup', this.onKeyUp.bind(this), false);

    var cbLoadFiles = this.loadFiles.bind(this);
    var cbStopAndPrevent = this.stopAndPrevent.bind(this);
    // misc
    canvas.addEventListener('webglcontextlost', this.onContextLost.bind(this), false);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored.bind(this), false);
    window.addEventListener('dragenter', cbStopAndPrevent, false);
    window.addEventListener('dragover', cbStopAndPrevent, false);
    window.addEventListener('drop', cbLoadFiles, false);
    document.getElementById('fileopen').addEventListener('change', cbLoadFiles, false);
  }

  onPointer(event) {
    Tablet.pressure = event.pressure;
  }

  stopAndPrevent(event) {
    event.stopPropagation();
    event.preventDefault();
  }

  onContextLost() {
    window.alert('Oops... WebGL context lost.');
  }

  onContextRestored() {
    window.alert('Wow... Context is restored.');
  }

  ////////////////
  // KEY EVENTS
  ////////////////
  onKeyDown(e) {
    this._gui.callFunc('onKeyDown', e);
  }

  onKeyUp(e) {
    this._gui.callFunc('onKeyUp', e);
  }

  setMousePosition(event) {
    SculptGLDevice.setMousePosition(this, event);
  }

  getSpeedFactor() {
    return SculptGLDevice.getSpeedFactor(this);
  }

  onDeviceDown(event) {
    SculptGLDevice.onDeviceDown(this, event);
  }

  onDeviceMove(event) {
    SculptGLDevice.onDeviceMove(this, event);
  }

  onDeviceUp() {
    SculptGLDevice.onDeviceUp(this);
  }

  onDeviceWheel(dir) {
    SculptGLDevice.onDeviceWheel(this, dir);
  }

  _endWheel() {
    SculptGLDevice._endWheel(this);
  }

  onPanStart(e) {
    SculptGLTouch.onPanStart(this, e);
  }

  onPanMove(e) {
    SculptGLTouch.onPanMove(this, e);
  }

  _isIOS() {
    return SculptGLTouch._isIOS(this);
  }

  onPanUpdateNbPointers(nbPointers) {
    SculptGLTouch.onPanUpdateNbPointers(this, nbPointers);
  }

  onPanEnd(e) {
    SculptGLTouch.onPanEnd(this, e);
  }

  onDoubleTap(e) {
    SculptGLTouch.onDoubleTap(this, e);
  }

  onDoubleTap2Fingers() {
    SculptGLTouch.onDoubleTap2Fingers(this);
  }

  onPinchStart(e) {
    SculptGLTouch.onPinchStart(this, e);
  }

  onPinchInOut(e) {
    SculptGLTouch.onPinchInOut(this, e);
  }

  resetCameraMeshes(meshes) {
    SculptGLTouch.resetCameraMeshes(this, meshes);
  }

  getFileType(name) {
    return SculptGLFiles.getFileType(this, name);
  }

  loadFiles(event) {
    SculptGLFiles.loadFiles(this, event);
  }

  readFile(file, ftype) {
    SculptGLFiles.readFile(this, file, ftype);
  }

  ////////////////
  // MOUSE EVENTS
  ////////////////
  onMouseDown(event) {
    event.stopPropagation();
    event.preventDefault();

    this._gui.callFunc('onMouseDown', event);
    this.onDeviceDown(event);
  }

  onMouseMove(event) {
    event.stopPropagation();
    event.preventDefault();

    this._gui.callFunc('onMouseMove', event);
    this.onDeviceMove(event);
  }

  onMouseOver(event) {
    this._focusGui = false;
    this._gui.callFunc('onMouseOver', event);
  }

  onMouseOut(event) {
    this._focusGui = true;
    this._gui.callFunc('onMouseOut', event);
    this.onMouseUp(event);
  }

  onMouseUp(event) {
    event.preventDefault();

    this._gui.callFunc('onMouseUp', event);
    this.onDeviceUp();
  }

  onMouseWheel(event) {
    event.stopPropagation();
    event.preventDefault();

    this._gui.callFunc('onMouseWheel', event);
    var dir = event.wheelDelta === undefined ? -event.detail : event.wheelDelta;
    this.onDeviceWheel(dir > 0 ? 1 : -1);
  }

}

export default SculptGL;
