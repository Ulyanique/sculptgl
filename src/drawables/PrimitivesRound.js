// Round primitive array generators: cylinder (optional caps,
// singular apex rings) and torus (full or partial arc with cap
// fans). Arrays only — mesh assembly lives in Primitives.js.

import Utils from 'misc/Utils';

function createCylinderArray(
  radiusTop = 0.5, radiusBottom = 0.5, height = 2.0,
  radSegments = 64, heightSegments = 64, topCap = true, lowCap = true
) {

  var isSingularTop = topCap && radiusTop === 0.0;
  var isSingularBottom = lowCap && radiusBottom === 0.0;
  var heightHalf = height * 0.5;

  var nbVertices = (heightSegments + 1) * radSegments;
  var nbFaces = heightSegments * radSegments;
  if (topCap) {
    nbVertices += 1;
    nbFaces += radSegments;
  }
  if (lowCap) {
    nbVertices += 1;
    nbFaces += radSegments;
  }
  if (isSingularTop || isSingularBottom) {
    nbVertices -= radSegments;
    nbFaces -= radSegments;
  }
  var vAr = new Float32Array(nbVertices * 3);
  var fAr = new Uint32Array(nbFaces * 4);

  var id = 0;
  var k = 0;
  var i = 0;
  var j = 0;
  var startHeight = isSingularTop ? 1 : 0;
  var endHeight = isSingularBottom ? heightSegments - 1 : heightSegments;
  for (i = startHeight; i <= endHeight; i++) {
    var v = i / heightSegments;
    var radius = v * (radiusBottom - radiusTop) + radiusTop;
    for (j = 0; j < radSegments; j++) {
      var u = Math.PI * 2 * j / radSegments;
      k = 3 * id++;
      vAr[k] = radius * Math.sin(u);
      vAr[k + 1] = -v * height + heightHalf;
      vAr[k + 2] = radius * Math.cos(u);
    }
  }

  id = 0;
  for (j = 0; j < radSegments; j++) {
    var off = j === radSegments - 1 ? 0 : j + 1;
    for (i = startHeight; i < endHeight; i++) {
      k = 4 * id++;
      fAr[k] = radSegments * i + j;
      fAr[k + 1] = radSegments * (i + 1) + j;
      fAr[k + 2] = radSegments * (i + 1) + off;
      fAr[k + 3] = radSegments * i + off;
    }
  }

  var last;
  if (topCap) {
    last = (lowCap ? vAr.length - 6 : vAr.length - 3) / 3;
    vAr[last * 3 + 1] = heightHalf;
    for (j = 0; j < radSegments; j++) {
      k = 4 * id++;
      fAr[k] = j;
      fAr[k + 1] = j === radSegments - 1 ? 0 : j + 1;
      fAr[k + 2] = last;
      fAr[k + 3] = Utils.TRI_INDEX;
    }
  }

  if (lowCap) {
    last = (vAr.length - 3) / 3;
    vAr[last * 3 + 1] = -heightHalf;
    if (isSingularTop) --i;
    var end = radSegments * i;
    for (j = 0; j < radSegments; j++) {
      k = 4 * id++;
      fAr[k] = j === radSegments - 1 ? end : end + j + 1;
      fAr[k + 1] = end + j;
      fAr[k + 2] = last;
      fAr[k + 3] = Utils.TRI_INDEX;
    }
  }

  return {
    vertices: vAr,
    faces: fAr
  };
};

function createTorusArray(radiusOut = 0.5, radiusWidth = 0.1, arc = Math.PI * 2, nbRadial = 32, nbTubular = 128) {
  var isFull = Math.PI * 2 - arc < 1e-2;

  var nbVertices = nbRadial * nbTubular;
  var nbFaces = nbVertices;
  if (!isFull) {
    nbVertices += 2;
    nbFaces += nbRadial;
  }
  var endTubular = isFull ? nbTubular : nbTubular - 1;

  var vAr = new Float32Array(nbVertices * 3);
  var fAr = new Uint32Array(nbFaces * 4);
  var id = 0;
  var k = 0;
  var i = 0;
  var j = 0;
  for (i = 0; i < nbTubular; ++i) {
    for (j = 0; j < nbRadial; ++j) {
      var u = i / endTubular * arc;
      var v = j / nbRadial * Math.PI * 2;
      k = 3 * id++;
      vAr[k] = (radiusOut + radiusWidth * Math.cos(v)) * Math.cos(u);
      vAr[k + 1] = radiusWidth * Math.sin(v);
      vAr[k + 2] = (radiusOut + radiusWidth * Math.cos(v)) * Math.sin(u);
    }
  }

  id = 0;
  for (i = 0; i < endTubular; ++i) {
    var offi = i === nbTubular - 1 ? 0 : i + 1;
    for (j = 0; j < nbRadial; ++j) {
      k = 4 * id++;
      fAr[k] = nbRadial * i + j;
      var offj = j === nbRadial - 1 ? 0 : j + 1;
      fAr[k + 1] = nbRadial * i + offj;
      fAr[k + 2] = nbRadial * offi + offj;
      fAr[k + 3] = nbRadial * offi + j;
    }
  }

  if (!isFull) {
    var last = (vAr.length - 6) / 3;
    vAr[last * 3] = radiusOut;
    for (j = 0; j < nbRadial; j++) {
      k = 4 * id++;
      fAr[k] = last;
      fAr[k + 1] = j === nbRadial - 1 ? 0 : j + 1;
      fAr[k + 2] = j;
      fAr[k + 3] = Utils.TRI_INDEX;
    }

    ++last;
    vAr[last * 3] = radiusOut * Math.cos(arc);
    vAr[last * 3 + 2] = radiusOut * Math.sin(arc);
    var end = nbRadial * i;
    for (j = 0; j < nbRadial; j++) {
      k = 4 * id++;
      fAr[k] = last;
      fAr[k + 1] = end + j;
      fAr[k + 2] = j === nbRadial - 1 ? end : end + j + 1;
      fAr[k + 3] = Utils.TRI_INDEX;
    }
  }

  return {
    vertices: vAr,
    faces: fAr
  };
};

export default { createCylinderArray, createTorusArray };
