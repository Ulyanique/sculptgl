// PLY vertex element readers (ASCII lines and binary records):
// positions plus optional red/green/blue colors. Dispatches
// through ImportPLYHeader for the typed readers; the x/y/z guard
// for truncated headers lives here.

import ImportPLYHeader from 'files/ImportPLYHeader';

function readAsciiVertex(element, infos, vAr, cAr) {

  var count = element.count;
  var lines = infos.lines;
  var props = element.objProperties;
  var offsetLine = infos.offsetLine;

  var parseX = ImportPLYHeader.getParseFunc(props.x.type, true);
  var parseY = ImportPLYHeader.getParseFunc(props.y.type, true);
  var parseZ = ImportPLYHeader.getParseFunc(props.z.type, true);

  var xID = props.x.id;
  var yID = props.y.id;
  var zID = props.z.id;

  var parseR, parseG, parseB;
  if (props.red) parseR = ImportPLYHeader.getParseFunc(props.red.type, true);
  if (props.green) parseG = ImportPLYHeader.getParseFunc(props.green.type, true);
  if (props.blue) parseB = ImportPLYHeader.getParseFunc(props.blue.type, true);

  var rID, gID, bID;
  if (props.red) rID = props.red.id;
  if (props.green) gID = props.green.id;
  if (props.blue) bID = props.blue.id;

  for (var i = 0; i < count; ++i) {
    var id = i * 3;
    var split = lines[offsetLine + i].trim().split(/\s+/);
    vAr[id] = parseX(split[xID]);
    vAr[id + 1] = parseY(split[yID]);
    vAr[id + 2] = parseZ(split[zID]);
    if (parseR) cAr[id] = parseR(split[rID]);
    if (parseG) cAr[id + 1] = parseG(split[gID]);
    if (parseB) cAr[id + 2] = parseB(split[bID]);
  }

  infos.offsetLine += count;
};

function readBinaryVertex(element, infos, vAr, cAr) {
  var count = element.count;
  var props = element.objProperties;
  var offsetOctet = element.offsetOctet;
  var lenOctet = offsetOctet * count;

  var dview = new DataView(infos.buffer, infos.offsetOctet, lenOctet);
  var readX = ImportPLYHeader.getBinaryRead(dview, props.x, true);
  var readY = ImportPLYHeader.getBinaryRead(dview, props.y, true);
  var readZ = ImportPLYHeader.getBinaryRead(dview, props.z, true);

  var readR, readG, readB;
  if (props.red) readR = ImportPLYHeader.getBinaryRead(dview, props.red, true);
  if (props.green) readG = ImportPLYHeader.getBinaryRead(dview, props.green, true);
  if (props.blue) readB = ImportPLYHeader.getBinaryRead(dview, props.blue, true);

  for (var i = 0; i < count; ++i) {
    var id = i * 3;
    var offset = i * offsetOctet;

    vAr[id] = readX(offset);
    vAr[id + 1] = readY(offset);
    vAr[id + 2] = readZ(offset);
    if (readR) cAr[id] = readR(offset);
    if (readG) cAr[id + 1] = readG(offset);
    if (readB) cAr[id + 2] = readB(offset);
  }

  infos.offsetOctet += lenOctet;
};

function readElementVertex(element, infos) {

  ImportPLYHeader.prepareElements(element, infos);

  // Truncated/corrupt headers may declare a vertex element without the
  // x/y/z properties; there is nothing to read vertices from.
  var propsCheck = element.objProperties;
  if (!propsCheck.x || !propsCheck.y || !propsCheck.z) return;

  var vAr = infos.vertices = new Float32Array(element.count * 3);
  var cAr;
  var props = element.objProperties;
  if (props.red || props.green || props.blue)
    cAr = infos.colors = new Float32Array(element.count * 3);

  if (!infos.isBinary)
    readAsciiVertex(element, infos, vAr, cAr);
  else
    readBinaryVertex(element, infos, vAr, cAr);
};

export default { readAsciiVertex, readBinaryVertex, readElementVertex };
