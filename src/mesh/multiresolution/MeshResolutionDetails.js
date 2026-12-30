import Utils from 'misc/Utils';

function applyDetails(mesh) {
    var vrvStartCountUp = mesh.getVerticesRingVertStartCount();
    var vertRingVertUp = mesh.getVerticesRingVert();
    var vArUp = mesh.getVertices();
    var nArUp = mesh.getNormals();
    var cArUp = mesh.getColors();
    var mArUp = mesh.getMaterials();
    var nbVerticesUp = mesh.getNbVertices();

    var vArTemp = new Float32Array(Utils.getMemory(nbVerticesUp * 3 * 4), 0, nbVerticesUp * 3);
    vArTemp.set(vArUp.subarray(0, nbVerticesUp * 3));

    var dAr = mesh._detailsXYZ;
    var dColorAr = mesh._detailsRGB;
    var dMaterialAr = mesh._detailsPBR;

    var min = Math.min;
    var max = Math.max;
    for (var i = 0; i < nbVerticesUp; ++i) {
      var j = i * 3;

      // color delta vec
      cArUp[j] = min(1.0, max(0.0, cArUp[j] + dColorAr[j]));
      cArUp[j + 1] = min(1.0, max(0.0, cArUp[j + 1] + dColorAr[j + 1]));
      cArUp[j + 2] = min(1.0, max(0.0, cArUp[j + 2] + dColorAr[j + 2]));

      // material delta vec
      mArUp[j] = min(1.0, max(0.0, mArUp[j] + dMaterialAr[j]));
      mArUp[j + 1] = min(1.0, max(0.0, mArUp[j + 1] + dMaterialAr[j + 1]));
      mArUp[j + 2] = min(1.0, max(0.0, mArUp[j + 2] + dMaterialAr[j + 2]));

      // vertex coord
      var vx = vArTemp[j];
      var vy = vArTemp[j + 1];
      var vz = vArTemp[j + 2];

      // normal vec
      var nx = nArUp[j];
      var ny = nArUp[j + 1];
      var nz = nArUp[j + 2];
      // normalize vector
      var len = nx * nx + ny * ny + nz * nz;
      if (len === 0.0)
        continue;

      len = 1.0 / Math.sqrt(len);
      nx *= len;
      ny *= len;
      nz *= len;

      // tangent vec (vertex neighbor - vertex)
      var k = vertRingVertUp[vrvStartCountUp[i * 2]] * 3;
      var tx = vArTemp[k] - vx;
      var ty = vArTemp[k + 1] - vy;
      var tz = vArTemp[k + 2] - vz;
      // distance to normal plane
      len = tx * nx + ty * ny + tz * nz;
      // project on normal plane
      tx -= nx * len;
      ty -= ny * len;
      tz -= nz * len;
      // normalize vector
      len = tx * tx + ty * ty + tz * tz;
      if (len === 0.0)
        continue;

      len = 1.0 / Math.sqrt(len);
      tx *= len;
      ty *= len;
      tz *= len;

      // bi normal/tangent
      var bix = ny * tz - nz * ty;
      var biy = nz * tx - nx * tz;
      var biz = nx * ty - ny * tx;

      // displacement/detail vector (object space)
      var dx = dAr[j];
      var dy = dAr[j + 1];
      var dz = dAr[j + 2];

      // detail vec in the local frame
      vArUp[j] = vx + nx * dx + tx * dy + bix * dz;
      vArUp[j + 1] = vy + ny * dx + ty * dy + biy * dz;
      vArUp[j + 2] = vz + nz * dx + tz * dy + biz * dz;
    }
    }

function computeDetails(mesh, subdVerts, subdColors, subdMaterials, nbVerticesUp) {
    var vrvStartCountUp = mesh.getVerticesRingVertStartCount();
    var vertRingVertUp = mesh.getVerticesRingVert();
    var vArUp = mesh.getVertices();
    var nArUp = mesh.getNormals();
    var cArUp = mesh.getColors();
    var mArUp = mesh.getMaterials();
    var nbVertices = mesh.getNbVertices();

    var dAr = mesh._detailsXYZ = new Float32Array(nbVerticesUp * 3);
    var dColorAr = mesh._detailsRGB = new Float32Array(nbVerticesUp * 3);
    var dMaterialAr = mesh._detailsPBR = new Float32Array(nbVerticesUp * 3);

    for (var i = 0; i < nbVertices; ++i) {
      var j = i * 3;

      // color delta vec
      dColorAr[j] = cArUp[j] - subdColors[j];
      dColorAr[j + 1] = cArUp[j + 1] - subdColors[j + 1];
      dColorAr[j + 2] = cArUp[j + 2] - subdColors[j + 2];

      // material delta vec
      dMaterialAr[j] = mArUp[j] - subdMaterials[j];
      dMaterialAr[j + 1] = mArUp[j + 1] - subdMaterials[j + 1];
      dMaterialAr[j + 2] = mArUp[j + 2] - subdMaterials[j + 2];

      // normal vec
      var nx = nArUp[j];
      var ny = nArUp[j + 1];
      var nz = nArUp[j + 2];
      // normalize vector
      var len = nx * nx + ny * ny + nz * nz;
      if (len === 0.0)
        continue;
      len = 1.0 / Math.sqrt(len);
      nx *= len;
      ny *= len;
      nz *= len;

      // tangent vec (vertex neighbor - vertex)
      var k = vertRingVertUp[vrvStartCountUp[i * 2]] * 3;
      var tx = subdVerts[k] - subdVerts[j];
      var ty = subdVerts[k + 1] - subdVerts[j + 1];
      var tz = subdVerts[k + 2] - subdVerts[j + 2];
      // distance to normal plane
      len = tx * nx + ty * ny + tz * nz;
      // project on normal plane
      tx -= nx * len;
      ty -= ny * len;
      tz -= nz * len;
      // normalize vector
      len = tx * tx + ty * ty + tz * tz;
      if (len === 0.0)
        continue;
      len = 1.0 / Math.sqrt(len);
      tx *= len;
      ty *= len;
      tz *= len;

      // bi normal/tangent
      var bix = ny * tz - nz * ty;
      var biy = nz * tx - nx * tz;
      var biz = nx * ty - ny * tx;

      // displacement/detail vector (object space)
      var dx = vArUp[j] - subdVerts[j];
      var dy = vArUp[j + 1] - subdVerts[j + 1];
      var dz = vArUp[j + 2] - subdVerts[j + 2];

      // order : n/t/bi
      dAr[j] = nx * dx + ny * dy + nz * dz;
      dAr[j + 1] = tx * dx + ty * dy + tz * dz;
      dAr[j + 2] = bix * dx + biy * dy + biz * dz;
    }
    }

export default { applyDetails, computeDetails };
