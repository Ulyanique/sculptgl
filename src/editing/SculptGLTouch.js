// Touch/gesture translation layer of SculptGL: converts
// TouchGestures pan/pinch/double-tap events into synthetic
// device events (pointer-count -> button-code mapping, iOS
// pointer tracking), double-tap pivot focusing, and camera
// reset framing over the scene bounding box. Functions take the
// SculptGL instance explicitly and dispatch through the facade.
// Extracted from SculptGL.js.

import { vec3 } from 'gl-matrix';

////////////////
// MOBILE EVENTS
////////////////
function onPanStart(app, e) {
  if (e.pointerType === 'mouse')
    return;
  app._focusGui = false;
  var evProxy = app._eventProxy;
  evProxy.pageX = e.center.x;
  evProxy.pageY = e.center.y;
  app.onPanUpdateNbPointers(Math.min(3, e.pointers.length));
}

function onPanMove(app, e) {
  if (e.pointerType === 'mouse')
    return;
  var evProxy = app._eventProxy;
  evProxy.pageX = e.center.x;
  evProxy.pageY = e.center.y;

  var nbPointers = Math.min(3, e.pointers.length);
  if (nbPointers !== app._lastNbPointers) {
    app.onDeviceUp();
    app.onPanUpdateNbPointers(nbPointers);
  }
  app.onDeviceMove(evProxy);

  if (app._isIOS()) {
    window.clearTimeout(app._timerResetPointer);
    app._timerResetPointer = window.setTimeout(function () {
      app._lastNbPointers = 0;
    }.bind(app), 60);
  }
}

function _isIOS(app) {
  if (app._isIOS !== undefined) return app._isIOS;
  app._isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  return app._isIOS;
}

function onPanUpdateNbPointers(app, nbPointers) {
  // called on panstart or panmove (not consistent)
  var evProxy = app._eventProxy;
  evProxy.which = nbPointers === 1 && app._lastNbPointers >= 1 ? 3 : nbPointers;
  app._lastNbPointers = nbPointers;
  app.onDeviceDown(evProxy);
}

function onPanEnd(app, e) {
  if (e.pointerType === 'mouse')
    return;
  app.onDeviceUp();
  // we need to detect when all fingers are released
  window.setTimeout(function () {
    if (!e.pointers.length) app._lastNbPointers = 0;
  }.bind(app), 60);
}

function onDoubleTap(app, e) {
  if (app._focusGui) {
    return;
  }

  var evProxy = app._eventProxy;
  evProxy.pageX = e.center.x;
  evProxy.pageY = e.center.y;
  app.setMousePosition(evProxy);

  var picking = app._picking;
  var res = picking.intersectionMouseMeshes();
  var cam = app._camera;
  var pivot = [0.0, 0.0, 0.0];
  if (!res) {
    return app.resetCameraMeshes();
  }

  vec3.transformMat4(pivot, picking.getIntersectionPoint(), picking.getMesh().getMatrix());
  var zoom = cam._trans[2];
  if (!cam.isOrthographic()) {
    zoom = Math.min(zoom, vec3.dist(pivot, cam.computePosition()));
  }

  cam.setAndFocusOnPivot(pivot, zoom);
  app.render();
}

function onDoubleTap2Fingers(app) {
  if (app._focusGui) return;
  app.resetCameraMeshes();
}

function onPinchStart(app, e) {
  app._focusGui = false;
  app._lastScale = e.scale;
}

function onPinchInOut(app, e) {
  var dir = (e.scale - app._lastScale) * 25;
  app._lastScale = e.scale;
  app.onDeviceWheel(dir);
}

function resetCameraMeshes(app, meshes) {
  if (!meshes) meshes = app._meshes;

  if (meshes.length > 0) {
    var pivot = [0.0, 0.0, 0.0];
    var box = app.computeBoundingBoxMeshes(meshes);
    var zoom = 0.8 * app.computeRadiusFromBoundingBox(box);
    zoom *= app._camera.computeFrustumFit();
    vec3.set(pivot, (box[0] + box[3]) * 0.5, (box[1] + box[4]) * 0.5, (box[2] + box[5]) * 0.5);
    app._camera.setAndFocusOnPivot(pivot, zoom);
  } else {
    app._camera.resetView();
  }

  app.render();
}


export default { onPanStart, onPanMove, _isIOS, onPanUpdateNbPointers, onPanEnd, onDoubleTap, onDoubleTap2Fingers, onPinchStart, onPinchInOut, resetCameraMeshes };
