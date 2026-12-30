// Gizmo interaction surface: scene registration, per-frame draw
// dispatch, and mouse hover/down/up handling for the Transform tool.
//
// Extracted from Gizmo.js (which delegates to these functions).
// Every function takes the gizmo as its first argument.

import { vec3 } from 'gl-matrix';
import GizmoData from 'editing/GizmoData';

function addGizmoToScene(gizmo, scene) {
    scene.push(gizmo._transX._drawGeo);
    scene.push(gizmo._transY._drawGeo);
    scene.push(gizmo._transZ._drawGeo);

    scene.push(gizmo._planeX._drawGeo);
    scene.push(gizmo._planeY._drawGeo);
    scene.push(gizmo._planeZ._drawGeo);

    scene.push(gizmo._rotX._drawGeo);
    scene.push(gizmo._rotY._drawGeo);
    scene.push(gizmo._rotZ._drawGeo);
    scene.push(gizmo._rotW._drawGeo);

    scene.push(gizmo._scaleX._drawGeo);
    scene.push(gizmo._scaleY._drawGeo);
    scene.push(gizmo._scaleZ._drawGeo);
    scene.push(gizmo._scaleW._drawGeo);

    return scene;
    }

function render(gizmo) {
    gizmo._updateMatrices();

    var type = gizmo._isEditing && gizmo._selected ? gizmo._selected._type : gizmo._activatedType;

    if (type & GizmoData.ROT_W) gizmo._drawGizmo(gizmo._rotW);

    if (type & GizmoData.TRANS_X) gizmo._drawGizmo(gizmo._transX);
    if (type & GizmoData.TRANS_Y) gizmo._drawGizmo(gizmo._transY);
    if (type & GizmoData.TRANS_Z) gizmo._drawGizmo(gizmo._transZ);

    if (type & GizmoData.PLANE_X) gizmo._drawGizmo(gizmo._planeX);
    if (type & GizmoData.PLANE_Y) gizmo._drawGizmo(gizmo._planeY);
    if (type & GizmoData.PLANE_Z) gizmo._drawGizmo(gizmo._planeZ);

    if (type & GizmoData.ROT_X) gizmo._drawGizmo(gizmo._rotX);
    if (type & GizmoData.ROT_Y) gizmo._drawGizmo(gizmo._rotY);
    if (type & GizmoData.ROT_Z) gizmo._drawGizmo(gizmo._rotZ);

    if (type & GizmoData.SCALE_X) gizmo._drawGizmo(gizmo._scaleX);
    if (type & GizmoData.SCALE_Y) gizmo._drawGizmo(gizmo._scaleY);
    if (type & GizmoData.SCALE_Z) gizmo._drawGizmo(gizmo._scaleZ);
    if (type & GizmoData.SCALE_W) gizmo._drawGizmo(gizmo._scaleW);

    if (gizmo._isEditing) gizmo._lineHelper.render(gizmo._main);
    }

function onMouseOver(gizmo) {
    if (gizmo._isEditing) {
      var type = gizmo._selected._type;
      if (type & GizmoData.ROT_XYZ) gizmo._updateRotateEdit();
      else if (type & GizmoData.TRANS_XYZ) gizmo._updateTranslateEdit();
      else if (type & GizmoData.PLANE_XYZ) gizmo._updatePlaneEdit();
      else if (type & GizmoData.SCALE_XYZW) gizmo._updateScaleEdit();

      return true;
    }

    var main = gizmo._main;
    var picking = main.getPicking();
    var mx = main._mouseX;
    var my = main._mouseY;
    var pickables = gizmo._pickables;
    picking.intersectionMouseMeshes(pickables, mx, my);

    if (gizmo._selected) gizmo._selected._isSelected = false;
    var geo = picking.getMesh();
    if (!geo) {
      gizmo._selected = null;
      return false;
    }

    gizmo._selected = geo._gizmo;
    gizmo._selected._isSelected = true;
    vec3.copy(gizmo._selected._lastInter, picking.getIntersectionPoint());
    return true;
    }

function onMouseDown(gizmo) {
    var sel = gizmo._selected;
    if (!sel) return false;

    gizmo._isEditing = true;
    var type = sel._type;
    gizmo._saveEditMatrices();

    if (type & GizmoData.ROT_XYZ) gizmo._startRotateEdit();
    else if (type & GizmoData.TRANS_XYZ) gizmo._startTranslateEdit();
    else if (type & GizmoData.PLANE_XYZ) gizmo._startPlaneEdit();
    else if (type & GizmoData.SCALE_XYZW) gizmo._startScaleEdit();

    return true;
    }

function onMouseUp(gizmo) {
    gizmo._isEditing = false;
    }

export default { addGizmoToScene, render, onMouseOver, onMouseDown, onMouseUp };
