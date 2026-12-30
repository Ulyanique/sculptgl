// PLY face/index element readers (ASCII lists and binary lists)
// plus skipping of unknown elements. Binary skipping relies on
// the face reader with a dummy array — the same code path the
// original used (including its offset quirks).

import Utils from 'misc/Utils';
import ImportPLYHeader from 'files/ImportPLYHeader';

/////////////
// READ INDEX
/////////////
function readAsciiIndex(element, infos, fAr) {

  var count = element.count;
  var lines = infos.lines;
  var props = element.objProperties;
  var offsetLine = infos.offsetLine;

  var propIndex = props.vertex_index || props.vertex_indices;

  var parseCount = ImportPLYHeader.getParseFunc(propIndex.type);
  var parseIndex = ImportPLYHeader.getParseFunc(propIndex.type2);

  var id = propIndex.id;

  var idFace = 0;
  for (var i = 0; i < count; ++i) {
    var split = lines[offsetLine + i].trim().split(/\s+/);
    var nbVert = parseCount(split[0]);
    if (nbVert !== 3 && nbVert !== 4)
      continue;

    fAr[idFace] = parseIndex(split[id + 1]);
    fAr[idFace + 1] = parseIndex(split[id + 2]);
    fAr[idFace + 2] = parseIndex(split[id + 3]);
    fAr[idFace + 3] = nbVert === 4 ? parseIndex(split[id + 4]) : Utils.TRI_INDEX;
    idFace += 4;
  }

  infos.offsetLine += count;
};

function readBinaryIndex(element, infos, fAr, dummy) {
  var count = element.count;
  var props = element.objProperties;
  var pidx = props && (props.vertex_index || props.vertex_indices);
  var propIndex = pidx || element.properties[0];

  var dview = new DataView(infos.buffer, infos.offsetOctet);
  var readCount = ImportPLYHeader.getBinaryRead(dview, propIndex);

  var readIndex = ImportPLYHeader.getBinaryRead(dview, {
    type: propIndex.type2,
    offsetOctet: propIndex.offsetOctet + ImportPLYHeader.typeToOctet(propIndex.type)
  });

  var nbOctetIndex = ImportPLYHeader.typeToOctet(propIndex.type2);
  var offsetOctet = element.offsetOctet;
  var offsetCurrent = 0;

  var idf = 0;
  for (var i = 0; i < count; ++i) {
    var nbVert = readCount(offsetCurrent);

    if (nbVert === 3 || nbVert === 4) {
      fAr[idf++] = readIndex(offsetCurrent);
      fAr[idf++] = readIndex(offsetCurrent + nbOctetIndex);
      fAr[idf++] = readIndex(offsetCurrent + 2 * nbOctetIndex);
      fAr[idf++] = nbVert === 3 ? Utils.TRI_INDEX : readIndex(offsetCurrent + 3 * nbOctetIndex);
    }

    offsetCurrent += nbVert * nbOctetIndex + offsetOctet;
  }

  if (!dummy)
    infos.faces = fAr.subarray(0, idf);
  infos.offsetOctet += offsetCurrent;
};

function readElementIndex(element, infos) {

  ImportPLYHeader.prepareElements(element, infos);

  var fAr = infos.faces = new Uint32Array(element.count * 4);
  if (!infos.isBinary)
    readAsciiIndex(element, infos, fAr);
  else
    readBinaryIndex(element, infos, fAr);
};

function skipElement(element, infos) {

  var count = element.count;

  if (!infos.isBinary) {

    infos.offsetLine += count;

  } else {

    readBinaryIndex(element, infos, [], true);
  }

};

export default { readAsciiIndex, readBinaryIndex, readElementIndex, skipElement };
