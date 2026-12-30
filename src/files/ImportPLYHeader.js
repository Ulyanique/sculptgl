// PLY header parsing and low-level typed readers: magic/format/
// element/property scanning, per-property octet offsets (binary),
// and the parse/read function factories shared by the vertex and
// index readers. Integer-typed values read with isFloat=true are
// scaled by 1/255; float types ignore the factor.

import Utils from 'misc/Utils';

function typeToOctet(type) {
  switch (type) {
  case 'uchar':
  case 'char':
  case 'int8':
  case 'uint8':
    return 1;
  case 'ushort':
  case 'short':
  case 'int16':
  case 'uint16':
    return 2;
  case 'uint':
  case 'int':
  case 'float':
  case 'int32':
  case 'uint32':
  case 'float32':
    return 4;
  case 'double':
  case 'float64':
    return 8;
  default:
    return 0;
  }
};

function getParseFunc(type, isFloat) {
  var fac = isFloat ? 1.0 / 255.0 : 1;
  switch (type) {
  case 'char':
  case 'uchar':
  case 'short':
  case 'ushort':
  case 'int':
  case 'uint':
  case 'int8':
  case 'uint8':
  case 'int16':
  case 'uint16':
  case 'int32':
  case 'uint32':
    return function (n) {
      return parseInt(n, 10) * fac;
    };
  case 'float':
  case 'double':
  case 'float32':
  case 'float64':
    return parseFloat;
  default:
    return function (n) {
      return n;
    };
  }
};

function getBinaryRead(dview, prop, isFloat) {
  var fac = isFloat ? 1.0 / 255.0 : 1;
  var offset = prop.offsetOctet;
  switch (prop.type) {
  case 'int8':
  case 'char':
    return function (off) {
      return dview.getInt8(off + offset) * fac;
    };
  case 'uint8':
  case 'uchar':
    return function (off) {
      return dview.getUint8(off + offset) * fac;
    };
  case 'int16':
  case 'short':
    return function (off) {
      return dview.getInt16(off + offset, true) * fac;
    };
  case 'uint16':
  case 'ushort':
    return function (off) {
      return dview.getUint16(off + offset, true) * fac;
    };
  case 'int32':
  case 'int':
    return function (off) {
      return dview.getInt32(off + offset, true) * fac;
    };
  case 'uint32':
  case 'uint':
    return function (off) {
      return dview.getUint32(off + offset, true) * fac;
    };
  case 'float32':
  case 'float':
    return function (off) {
      return dview.getFloat32(off + offset, true);
    };
  case 'float64':
  case 'double':
    return function (off) {
      return dview.getFloat64(off + offset, true);
    };
  }
};

function readHeader(buffer) {
  var data = Utils.ab2str(buffer);
  var lines = data.split('\n');

  var infos = {
    isBinary: false,
    start: 0,
    elements: [],
    lines: lines,
    buffer: buffer,
    vertices: null,
    faces: null,
    colors: null,
    offsetLine: 0,
    offsetOctet: 0
  };

  var i = 0;
  var split;

  // Not a PLY file (missing magic): bail out with no elements instead of
  // walking off the end of the line array looking for end_header.
  if (!lines.length || lines[0].trim() !== 'ply') {
    return infos;
  }

  while (true) {
    var line = lines[i++];
    if (line === undefined) break; // truncated header: no end_header
    infos.offsetOctet += line.length + 1;
    infos.offsetLine = i;

    line = line.trim();

    if (line.startsWith('format binary')) {
      infos.isBinary = true;

    } else if (line.startsWith('element')) {

      split = line.split(/\s+/);
      infos.elements.push({
        name: split[1],
        count: parseInt(split[2], 10),
        properties: []
      });

    } else if (line.startsWith('property') && infos.elements.length) {

      split = line.split(/\s+/);
      var isList = split[1] === 'list';
      infos.elements[infos.elements.length - 1].properties.push({
        type: split[isList ? 2 : 1],
        type2: isList ? split[3] : undefined,
        name: split[isList ? 4 : 2]
      });

    } else if (line.startsWith('end_header')) {

      break;
    }
  }

  return infos;
};

///////////////
// READ VERTEX
///////////////
function prepareElements(element, infos) {
  var props = element.properties;
  var objProperties = element.objProperties = {};
  element.offsetOctet = 0;

  for (var i = 0, nbProps = props.length; i < nbProps; ++i) {
    var prop = props[i];
    var objProp = objProperties[prop.name] = {};
    objProp.type = prop.type;
    objProp.type2 = prop.type2;
    if (infos.isBinary) {
      objProp.offsetOctet = element.offsetOctet;
      element.offsetOctet += typeToOctet(prop.type);
    } else {
      objProp.id = i;
    }
  }
};

export default { typeToOctet, getParseFunc, getBinaryRead, readHeader, prepareElements };
