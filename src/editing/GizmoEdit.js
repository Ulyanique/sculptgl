// Gizmo edit sessions: saving the mesh edit matrices at drag
// start, projecting the drag onto the active axis/plane/rotation
// tangent in screen space, and writing the resulting edit
// matrices (translate/rotate/scale composed around the gizmo
// center). Functions take the Gizmo instance explicitly.
// Extracted from the Gizmo module.

import { vec2, vec3, mat4 } from 'gl-matrix';

function saveEditMatrices(gizmo) {
  var meshes = gizmo._main.getSelectedMeshes();

  // translation part
  var center = gizmo._computeCenterGizmo();
  mat4.translate(gizmo._editTrans, mat4.identity(gizmo._editTrans), center);
  mat4.invert(gizmo._editTransInv, gizmo._editTrans);

  for (var i = 0; i < meshes.length; ++i) {
    gizmo._editLocal[i] = mat4.create();
    gizmo._editScaleRot[i] = mat4.create();
    gizmo._editLocalInv[i] = mat4.create();
    gizmo._editScaleRotInv[i] = mat4.create();

    // mesh local matrix
    mat4.copy(gizmo._editLocal[i], meshes[i].getMatrix());

    // rotation + scale part
    mat4.copy(gizmo._editScaleRot[i], gizmo._editLocal[i]);
    gizmo._editScaleRot[i][12] = gizmo._editScaleRot[i][13] = gizmo._editScaleRot[i][14] = 0.0;

    // precomputes the invert
    mat4.invert(gizmo._editLocalInv[i], gizmo._editLocal[i]);
    mat4.invert(gizmo._editScaleRotInv[i], gizmo._editScaleRot[i]);
  }
}

function startRotateEdit(gizmo) {
  var main = gizmo._main;
  var camera = main.getCamera();

  // 3d origin (center of gizmo)
  var projCenter = [0.0, 0.0, 0.0];
  gizmo._computeCenterGizmo(projCenter);
  vec3.copy(projCenter, camera.project(projCenter));

  // compute tangent direction and project it on screen
  var dir = gizmo._editLineDirection;
  var sign = gizmo._selected._nbAxis === 0 ? -1.0 : 1.0;
  var lastInter = gizmo._selected._lastInter;
  vec3.set(dir, -sign * lastInter[2], -sign * lastInter[1], sign * lastInter[0]);
  vec3.transformMat4(dir, dir, gizmo._selected._finalMatrix);
  vec3.copy(dir, camera.project(dir));

  vec2.normalize(dir, vec2.sub(dir, dir, projCenter));

  vec2.set(gizmo._editLineOrigin, main._mouseX, main._mouseY);
}

function startTranslateEdit(gizmo) {
  var main = gizmo._main;
  var camera = main.getCamera();

  var origin = gizmo._editLineOrigin;
  var dir = gizmo._editLineDirection;

  // 3d origin (center of gizmo)
  gizmo._computeCenterGizmo(origin);

  // 3d direction
  var nbAxis = gizmo._selected._nbAxis;
  if (nbAxis !== -1)
    // if -1, we don't care about dir vector
    vec3.set(dir, 0.0, 0.0, 0.0)[nbAxis] = 1.0;
  vec3.add(dir, origin, dir);

  // project on screen and get a 2D line
  vec3.copy(origin, camera.project(origin));
  vec3.copy(dir, camera.project(dir));

  vec2.normalize(dir, vec2.sub(dir, dir, origin));

  var offset = gizmo._editOffset;
  offset[0] = main._mouseX - origin[0];
  offset[1] = main._mouseY - origin[1];
}

function startPlaneEdit(gizmo) {
  var main = gizmo._main;
  var camera = main.getCamera();

  var origin = gizmo._editLineOrigin;

  // 3d origin (center of gizmo)
  gizmo._computeCenterGizmo(origin);

  vec3.copy(origin, camera.project(origin));

  var offset = gizmo._editOffset;
  offset[0] = main._mouseX - origin[0];
  offset[1] = main._mouseY - origin[1];
  vec2.set(gizmo._editLineOrigin, main._mouseX, main._mouseY);
}

function startScaleEdit(gizmo) {
  startTranslateEdit(gizmo, );
}

function updateRotateEdit(gizmo) {
  var main = gizmo._main;

  var origin = gizmo._editLineOrigin;
  var dir = gizmo._editLineDirection;

  var vec = [main._mouseX, main._mouseY, 0.0];
  vec2.sub(vec, vec, origin);
  var dist = vec2.dot(vec, dir);

  // helper line
  updateLineHelper(gizmo, 
    origin[0],
    origin[1],
    origin[0] + dir[0] * dist,
    origin[1] + dir[1] * dist
  );

  var angle = (7 * dist) / Math.min(main.getCanvasWidth(), main.getCanvasHeight());
  angle %= Math.PI * 2;
  var nbAxis = gizmo._selected._nbAxis;

  var meshes = gizmo._main.getSelectedMeshes();
  for (var i = 0; i < meshes.length; ++i) {
    var mrot = meshes[i].getEditMatrix();
    mat4.identity(mrot);
    if (nbAxis === 0) mat4.rotateX(mrot, mrot, -angle);
    else if (nbAxis === 1) mat4.rotateY(mrot, mrot, -angle);
    else if (nbAxis === 2) mat4.rotateZ(mrot, mrot, -angle);

    scaleRotateEditMatrix(gizmo, mrot, i);
  }

  main.render();
}

function updateTranslateEdit(gizmo) {
  var main = gizmo._main;
  var camera = main.getCamera();

  var origin = gizmo._editLineOrigin;
  var dir = gizmo._editLineDirection;

  var vec = [main._mouseX, main._mouseY, 0.0];
  vec2.sub(vec, vec, origin);
  vec2.sub(vec, vec, gizmo._editOffset);
  vec2.scaleAndAdd(vec, origin, dir, vec2.dot(vec, dir));

  // helper line
  updateLineHelper(gizmo, origin[0], origin[1], vec[0], vec[1]);

  var near = camera.unproject(vec[0], vec[1], 0.0);
  var far = camera.unproject(vec[0], vec[1], 0.1);

  vec3.transformMat4(near, near, gizmo._editTransInv);
  vec3.transformMat4(far, far, gizmo._editTransInv);

  // intersection line line
  vec3.normalize(vec, vec3.sub(vec, far, near));

  var inter = [0.0, 0.0, 0.0];
  inter[gizmo._selected._nbAxis] = 1.0;

  var a01 = -vec3.dot(vec, inter);
  var b0 = vec3.dot(near, vec);
  var det = Math.abs(1.0 - a01 * a01);

  var b1 = -vec3.dot(near, inter);
  inter[gizmo._selected._nbAxis] = (a01 * b0 - b1) / det;

  updateMatrixTranslate(gizmo, inter);

  main.render();
}

function updatePlaneEdit(gizmo) {
  var main = gizmo._main;
  var camera = main.getCamera();

  var vec = [main._mouseX, main._mouseY, 0.0];
  vec2.sub(vec, vec, gizmo._editOffset);

  // helper line
  updateLineHelper(gizmo, 
    gizmo._editLineOrigin[0],
    gizmo._editLineOrigin[1],
    main._mouseX,
    main._mouseY
  );

  var near = camera.unproject(vec[0], vec[1], 0.0);
  var far = camera.unproject(vec[0], vec[1], 0.1);

  vec3.transformMat4(near, near, gizmo._editTransInv);
  vec3.transformMat4(far, far, gizmo._editTransInv);

  // intersection line plane
  var inter = [0.0, 0.0, 0.0];
  inter[gizmo._selected._nbAxis] = 1.0;

  var dist1 = vec3.dot(near, inter);
  var dist2 = vec3.dot(far, inter);
  // ray copplanar to triangle
  if (dist1 === dist2) return false;

  // intersection between ray and triangle
  var val = -dist1 / (dist2 - dist1);
  inter[0] = near[0] + (far[0] - near[0]) * val;
  inter[1] = near[1] + (far[1] - near[1]) * val;
  inter[2] = near[2] + (far[2] - near[2]) * val;

  updateMatrixTranslate(gizmo, inter);

  main.render();
}

function updateScaleEdit(gizmo) {
  var main = gizmo._main;
  var mesh = main.getMesh();

  var origin = gizmo._editLineOrigin;
  var dir = gizmo._editLineDirection;
  var nbAxis = gizmo._selected._nbAxis;

  var vec = [main._mouseX, main._mouseY, 0.0];
  if (nbAxis !== -1) {
    vec2.sub(vec, vec, origin);
    vec2.scaleAndAdd(vec, origin, dir, vec2.dot(vec, dir));
  }

  // helper line
  updateLineHelper(gizmo, origin[0], origin[1], vec[0], vec[1]);

  var distOffset = vec3.len(gizmo._editOffset);
  var inter = [1.0, 1.0, 1.0];
  var scaleMult = Math.max(-0.99, (vec2.dist(origin, vec) - distOffset) / distOffset);
  if (nbAxis === -1) {
    inter[0] += scaleMult;
    inter[1] += scaleMult;
    inter[2] += scaleMult;
  } else {
    inter[nbAxis] += scaleMult;
  }

  var meshes = gizmo._main.getSelectedMeshes();
  for (var i = 0; i < meshes.length; ++i) {
    var edim = meshes[i].getEditMatrix();
    mat4.identity(edim);
    mat4.scale(edim, edim, inter);

    scaleRotateEditMatrix(gizmo, edim, i);
  }

  main.render();
}

function updateMatrixTranslate(gizmo, inter) {
  var tmp = [0, 0, 0];

  var meshes = gizmo._main.getSelectedMeshes();
  for (var i = 0; i < meshes.length; ++i) {
    vec3.transformMat4(tmp, inter, gizmo._editScaleRotInv[i]);

    var edim = meshes[i].getEditMatrix();
    mat4.identity(edim);
    mat4.translate(edim, edim, tmp);
  }
}

function scaleRotateEditMatrix(gizmo, edit, i) {
  mat4.mul(edit, gizmo._editTrans, edit);
  mat4.mul(edit, edit, gizmo._editTransInv);

  mat4.mul(edit, gizmo._editLocalInv[i], edit);
  mat4.mul(edit, edit, gizmo._editLocal[i]);
}

function updateLineHelper(gizmo, x1, y1, x2, y2) {
  var vAr = gizmo._lineHelper.getVertices();
  var main = gizmo._main;
  var width = main.getCanvasWidth();
  var height = main.getCanvasHeight();
  vAr[0] = (x1 / width) * 2.0 - 1.0;
  vAr[1] = ((height - y1) / height) * 2.0 - 1.0;
  vAr[3] = (x2 / width) * 2.0 - 1.0;
  vAr[4] = ((height - y2) / height) * 2.0 - 1.0;
  gizmo._lineHelper.updateVertexBuffer();
}

export default { saveEditMatrices, startRotateEdit, startTranslateEdit, startPlaneEdit, startScaleEdit, updateRotateEdit, updateTranslateEdit, updatePlaneEdit, updateScaleEdit, updateMatrixTranslate, scaleRotateEditMatrix, updateLineHelper };
