// Device action layer of SculptGL: pointer coordinates, the
// button/modifier -> Enums.Action decision table, move dispatch
// (camera rotate/pan/zoom vs sculpt manager), device-up handling
// (mask invert/clear, state cleanup) and the wheel-zoom burst
// lifecycle. Functions take the SculptGL instance explicitly and
// dispatch sibling operations through the facade. Extracted from
// SculptGL.js; MOUSE_* button codes live here.

import Enums from 'misc/Enums';
import Multimesh from 'mesh/multiresolution/Multimesh';

var MOUSE_LEFT = 1;
var MOUSE_MIDDLE = 2;
var MOUSE_RIGHT = 3;

////////////////
// HANDLES EVENTS
////////////////
function onDeviceUp(app) {
  app.setCanvasCursor('default');
  Multimesh.RENDER_HINT = Multimesh.NONE;
  app._sculptManager.end();

  if (app._action === Enums.Action.MASK_EDIT && app._mesh) {

    if (app._lastMouseX === app._maskX && app._lastMouseY === app._maskY)
      app.getSculptManager().getTool(Enums.Tools.MASKING).invert();
    else
      app.getSculptManager().getTool(Enums.Tools.MASKING).clear();

  }

  app._action = Enums.Action.NOTHING;
  app.render();
  app._stateManager.cleanNoop();
}

function onDeviceWheel(app, dir) {
  if (dir > 0.0 && !app._isWheelingIn) {
    app._isWheelingIn = true;
    app._camera.start(app._mouseX, app._mouseY);
  }
  app._camera.zoom(dir * 0.02);
  Multimesh.RENDER_HINT = Multimesh.CAMERA;
  app.render();
  // workaround for "end mouse wheel" event
  if (app._timerEndWheel)
    window.clearTimeout(app._timerEndWheel);
  app._timerEndWheel = window.setTimeout(app._endWheel.bind(app), 300);
}

function _endWheel(app) {
  Multimesh.RENDER_HINT = Multimesh.NONE;
  app._isWheelingIn = false;
  app.render();
}

function setMousePosition(app, event) {
  app._mouseX = app._pixelRatio * (event.pageX - app._canvasOffsetLeft);
  app._mouseY = app._pixelRatio * (event.pageY - app._canvasOffsetTop);
}

function onDeviceDown(app, event) {
  if (app._focusGui)
    return;

  app.setMousePosition(event);

  var mouseX = app._mouseX;
  var mouseY = app._mouseY;
  var button = event.which;

  var canEdit = false;
  if (button === MOUSE_LEFT)
    canEdit = app._sculptManager.start(event.shiftKey);

  if (button === MOUSE_LEFT && canEdit)
    app.setCanvasCursor('none');

  if (button === MOUSE_RIGHT && event.ctrlKey)
    app._action = Enums.Action.CAMERA_ZOOM;
  else if (button === MOUSE_MIDDLE)
    app._action = Enums.Action.CAMERA_PAN;
  else if (!canEdit && event.ctrlKey) {
    app._maskX = mouseX;
    app._maskY = mouseY;
    app._action = Enums.Action.MASK_EDIT;
  } else if ((!canEdit || button === MOUSE_RIGHT) && event.altKey)
    app._action = Enums.Action.CAMERA_PAN_ZOOM_ALT;
  else if (button === MOUSE_RIGHT || (button === MOUSE_LEFT && !canEdit))
    app._action = Enums.Action.CAMERA_ROTATE;
  else
    app._action = Enums.Action.SCULPT_EDIT;

  if (app._action === Enums.Action.CAMERA_ROTATE || app._action === Enums.Action.CAMERA_ZOOM)
    app._camera.start(mouseX, mouseY);

  app._lastMouseX = mouseX;
  app._lastMouseY = mouseY;
}

function getSpeedFactor(app) {
  return app._cameraSpeed / (app._canvasHeight * app.getPixelRatio());
}

function onDeviceMove(app, event) {
  if (app._focusGui)
    return;
  app.setMousePosition(event);

  var mouseX = app._mouseX;
  var mouseY = app._mouseY;
  var action = app._action;
  var speedFactor = app.getSpeedFactor();

  if (action === Enums.Action.CAMERA_ZOOM || (action === Enums.Action.CAMERA_PAN_ZOOM_ALT && !event.altKey)) {

    Multimesh.RENDER_HINT = Multimesh.CAMERA;
    app._camera.zoom((mouseX - app._lastMouseX + mouseY - app._lastMouseY) * speedFactor);
    app.render();

  } else if (action === Enums.Action.CAMERA_PAN_ZOOM_ALT || action === Enums.Action.CAMERA_PAN) {

    Multimesh.RENDER_HINT = Multimesh.CAMERA;
    app._camera.translate((mouseX - app._lastMouseX) * speedFactor, (mouseY - app._lastMouseY) * speedFactor);
    app.render();

  } else if (action === Enums.Action.CAMERA_ROTATE) {

    Multimesh.RENDER_HINT = Multimesh.CAMERA;
    if (!event.shiftKey)
      app._camera.rotate(mouseX, mouseY);
    app.render();

  } else {

    Multimesh.RENDER_HINT = Multimesh.PICKING;
    app._sculptManager.preUpdate();

    if (action === Enums.Action.SCULPT_EDIT) {
      Multimesh.RENDER_HINT = Multimesh.SCULPT;
      app._sculptManager.update(app);
      if (app.getMesh().isDynamic)
        app._gui.updateMeshInfo();
    }
  }

  app._lastMouseX = mouseX;
  app._lastMouseY = mouseY;
  app.renderSelectOverRtt();
}


export default { setMousePosition, getSpeedFactor, onDeviceDown, onDeviceMove, onDeviceUp, onDeviceWheel, _endWheel };
