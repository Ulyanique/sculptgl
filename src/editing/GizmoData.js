// Static data for the transform gizmo: axis colors, size
// constants, the per-axis editor-object factory (createGizmo) and
// the edit masks (TRANS/ROT/PLANE/SCALE bits + combinations)
// exposed as Gizmo statics by the facade. Extracted from the
// Gizmo module; the factory object literals keep their this-based
// updateMatrix/updateFinalMatrix helpers unchanged.

import { vec3, mat4 } from 'gl-matrix';

// configs colors
var COLOR_X = vec3.fromValues(0.7, 0.2, 0.2);
var COLOR_Y = vec3.fromValues(0.2, 0.7, 0.2);
var COLOR_Z = vec3.fromValues(0.2, 0.2, 0.7);
var COLOR_GREY = vec3.fromValues(0.4, 0.4, 0.4);
var COLOR_SW = vec3.fromValues(0.8, 0.4, 0.2);

// overall scale of the gizmo
var GIZMO_SIZE = 80.0;
// arrow
var ARROW_LENGTH = 2.5;
var ARROW_CONE_THICK = 6.0;
var ARROW_CONE_LENGTH = 0.25;
// thickness of tori and arrows
var THICKNESS = 0.02;
var THICKNESS_PICK = THICKNESS * 5.0;
// radius of tori
var ROT_RADIUS = 1.5;
var SCALE_RADIUS = ROT_RADIUS * 1.3;
// size of cubes
var CUBE_SIDE = 0.35;
var CUBE_SIDE_PICK = CUBE_SIDE * 1.2;

var createGizmo = function (type, nbAxis = -1) {
  return {
    _finalMatrix: mat4.create(),
    _baseMatrix: mat4.create(),
    _color: vec3.create(),
    _colorSelect: vec3.fromValues(1.0, 1.0, 0.0),
    _drawGeo: null,
    _pickGeo: null,
    _isSelected: false,
    _type: type,
    _nbAxis: nbAxis,
    _lastInter: [0.0, 0.0, 0.0],
    updateMatrix() {
      mat4.copy(this._drawGeo.getMatrix(), this._finalMatrix);
      mat4.copy(this._pickGeo.getMatrix(), this._finalMatrix);
    },
    updateFinalMatrix(mat) {
      mat4.mul(this._finalMatrix, mat, this._baseMatrix);
    }
  };
};

// edit masks
var TRANS_X = 1 << 0;
var TRANS_Y = 1 << 1;
var TRANS_Z = 1 << 2;
var ROT_X = 1 << 3;
var ROT_Y = 1 << 4;
var ROT_Z = 1 << 5;
var ROT_W = 1 << 6;
var PLANE_X = 1 << 7;
var PLANE_Y = 1 << 8;
var PLANE_Z = 1 << 9;
var SCALE_X = 1 << 10;
var SCALE_Y = 1 << 11;
var SCALE_Z = 1 << 12;
var SCALE_W = 1 << 13;

var TRANS_XYZ = TRANS_X | TRANS_Y | TRANS_Z;
var ROT_XYZ = ROT_X | ROT_Y | ROT_Z;
var PLANE_XYZ = PLANE_X | PLANE_Y | PLANE_Z;
var SCALE_XYZW = SCALE_X | SCALE_Y | SCALE_Z | SCALE_W;

export default { COLOR_X, COLOR_Y, COLOR_Z, COLOR_GREY, COLOR_SW, GIZMO_SIZE, ARROW_LENGTH, ARROW_CONE_THICK, ARROW_CONE_LENGTH, THICKNESS, THICKNESS_PICK, ROT_RADIUS, SCALE_RADIUS, CUBE_SIDE, CUBE_SIDE_PICK, createGizmo, TRANS_X, TRANS_Y, TRANS_Z, ROT_X, ROT_Y, ROT_Z, ROT_W, PLANE_X, PLANE_Y, PLANE_Z, SCALE_X, SCALE_Y, SCALE_Z, SCALE_W, TRANS_XYZ, ROT_XYZ, PLANE_XYZ, SCALE_XYZW };
