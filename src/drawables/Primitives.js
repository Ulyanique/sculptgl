// Primitives facade: procedural drawable generators. Owns the
// mesh assembly (createMesh) and the public create* wrappers
// (argument forwarding via slice(arguments, 1)); the raw array
// generators live in dedicated modules:
//
//   PrimitivesBasic   plane / cube / line-grid arrays
//   PrimitivesRound   cylinder / torus arrays
//
// Public API unchanged (Scene grid, Gizmo arrows/planes/torus/
// cubes, SceneMeshes primitives).

import MeshStatic from 'mesh/meshStatic/MeshStatic';
import Remesh from 'editing/Remesh';
import PrimitivesBasic from 'drawables/PrimitivesBasic';
import PrimitivesRound from 'drawables/PrimitivesRound';

var Primitives = {};

var createMesh = function (gl, arr) {
  var mesh = new MeshStatic(gl);
  mesh.setVertices(arr.vertices);
  if (arr.faces) mesh.setFaces(arr.faces);
  if (arr.uv && arr.facesUV) mesh.initTexCoordsDataFromOBJData(arr.uv, arr.facesUV);

  mesh.init();
  if (gl) mesh.initRender();
  return mesh;
};

var slice = Array.prototype.slice;

Primitives.createGrid = function (gl) {
  var mesh = createMesh(gl, PrimitivesBasic.createGridArray.apply(this, slice.call(arguments, 1)));
  if (gl) {
    mesh.setMode(gl.LINES);
    mesh.setUseDrawArrays(true);
    mesh.setAlreadyDrawArrays();
  }
  return mesh;
};

Primitives.createCube = function (gl) {
  return createMesh(gl, PrimitivesBasic.createCubeArray.apply(this, slice.call(arguments, 1)));
};

Primitives.createCylinder = function (gl) {
  return createMesh(gl, PrimitivesRound.createCylinderArray.apply(this, slice.call(arguments, 1)));
};

Primitives.createTorus = function (gl) {
  return createMesh(gl, PrimitivesRound.createTorusArray.apply(this, slice.call(arguments, 1)));
};

Primitives.createPlane = function (gl) {
  return createMesh(gl, PrimitivesBasic.createPlaneArray.apply(this, slice.call(arguments, 1)));
};

Primitives.createArrow = function (gl, thick = 0.5, height = 2.0, rConeT = 5.0, rConeH = 0.2, radSegments = 4, heightSegments = 1) {
  var base = createMesh(null, PrimitivesRound.createCylinderArray(thick, thick, height, radSegments, heightSegments));
  var cone = createMesh(null, PrimitivesRound.createCylinderArray(0.0, thick * rConeT, height * rConeH, radSegments, heightSegments));
  cone.getMatrix()[13] = height * 0.5;

  var arrow = {
    vertices: null,
    faces: null
  };
  Remesh.mergeArrays([base, cone], arrow);
  return createMesh(gl, arrow);
};

Primitives.createLine2D = function (gl, lx = 0.0, ly = 0.0, ux = 0.0, uy = 0.0) {
  var mesh = createMesh(gl, {
    vertices: new Float32Array([lx, ly, 0.0, ux, uy, 0.0])
  });
  if (gl) {
    mesh.setMode(gl.LINES);
    mesh.setUseDrawArrays(true);
    mesh.setAlreadyDrawArrays();
  }
  return mesh;
};

export default Primitives;
