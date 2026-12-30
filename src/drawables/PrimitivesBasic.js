// Flat/box primitive array generators: quad plane, UV-mapped
// cube, and the line-grid (drawn with LINES, no faces).

function createPlaneArray(
  lx = -0.5, ly = 0.0, lz = -0.5,
  wx = 1.0, wy = 0.0, wz = 0.0,
  hx = 0.0, hy = 0.0, hz = 1.0
) {

  var faces = new Float32Array(4);
  faces[0] = 0;
  faces[1] = 1;
  faces[2] = 2;
  faces[3] = 3;

  var v = new Float32Array(12);
  v[0] = lx;
  v[1] = ly;
  v[2] = lz;

  v[3] = lx + wx;
  v[4] = ly + wy;
  v[5] = lz + wz;

  v[6] = lx + wx + hx;
  v[7] = ly + wy + hy;
  v[8] = lz + wz + hz;

  v[9] = lx + hx;
  v[10] = ly + hy;
  v[11] = lz + hz;

  return {
    faces: faces,
    vertices: v
  };
};

function createCubeArray(side = 1.0) {
  var v = new Float32Array(24);
  v[1] = v[2] = v[4] = v[6] = v[7] = v[9] = v[10] = v[11] = v[14] = v[18] = v[21] = v[23] = -side * 0.5;
  v[0] = v[3] = v[5] = v[8] = v[12] = v[13] = v[15] = v[16] = v[17] = v[19] = v[20] = v[22] = side * 0.5;

  var uv = new Float32Array(28);
  uv[0] = uv[6] = uv[8] = uv[10] = uv[11] = uv[13] = uv[16] = uv[23] = uv[25] = 0.5;
  uv[1] = uv[3] = 1.0;
  uv[2] = uv[4] = uv[9] = uv[12] = uv[14] = uv[15] = uv[18] = 0.25;
  uv[5] = uv[7] = uv[21] = uv[24] = uv[26] = uv[27] = 0.75;
  uv[17] = uv[19] = uv[20] = uv[22] = 0.0;

  var f = new Uint32Array(24);
  var ft = new Uint32Array(24);
  f[0] = f[8] = f[21] = ft[0] = 0;
  f[1] = f[11] = f[12] = ft[1] = 1;
  f[2] = f[15] = f[16] = ft[2] = ft[15] = ft[16] = 2;
  f[3] = f[19] = f[22] = ft[3] = ft[19] = ft[22] = 3;
  f[4] = f[9] = f[20] = ft[4] = ft[9] = 4;
  f[7] = f[10] = f[13] = ft[5] = ft[18] = ft[23] = 5;
  f[6] = f[14] = f[17] = ft[6] = ft[14] = ft[17] = 6;
  f[5] = f[18] = f[23] = ft[7] = ft[10] = 7;
  ft[8] = 8;
  ft[11] = 9;
  ft[12] = 10;
  ft[13] = 11;
  ft[20] = 12;
  ft[21] = 13;

  return {
    vertices: v,
    uv: uv,
    faces: f,
    facesUV: ft
  };
};

function createGridArray(
  cx = -0.5, cy = 0.0, cz = -0.5,
  wx = 1.0, wy = 0.0, wz = 0.0,
  hx = 0.0, hy = 0.0, hz = 1.0,
  res1 = 20, res2 = res1
) {

  res1 += 2;
  res2 += 2;

  var vAr = new Float32Array((res1 + res2) * 2 * 3);
  var i = 0;
  var j = 0;
  var sx = wx / (res1 - 1);
  var sy = wy / (res1 - 1);
  var sz = wz / (res1 - 1);
  var ux = cx + wx + hx;
  var uy = cy + wy + hy;
  var uz = cz + wz + hz;
  for (i = 0; i < res1; ++i) {
    j = i * 6;
    vAr[j] = cx + sx * i;
    vAr[j + 1] = cy + sy * i;
    vAr[j + 2] = cz + sz * i;
    vAr[j + 3] = ux - sx * (res1 - i - 1);
    vAr[j + 4] = uy - sy * (res1 - i - 1);
    vAr[j + 5] = uz - sz * (res1 - i - 1);
  }

  sx = hx / (res2 - 1);
  sy = hy / (res2 - 1);
  sz = hz / (res2 - 1);
  for (i = 0; i < res2; ++i) {
    j = (res1 + i) * 6;
    vAr[j] = cx + sx * i;
    vAr[j + 1] = cy + sy * i;
    vAr[j + 2] = cz + sz * i;
    vAr[j + 3] = ux - sx * (res2 - i - 1);
    vAr[j + 4] = uy - sy * (res2 - i - 1);
    vAr[j + 5] = uz - sz * (res2 - i - 1);
  }

  return {
    vertices: vAr
  };
};

export default { createPlaneArray, createCubeArray, createGridArray };
