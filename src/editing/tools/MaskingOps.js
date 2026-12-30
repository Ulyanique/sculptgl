// Masking material operations: painting the mask channel with a
// soft falloff brush, and the blur/sharpen/clear/invert operators.
// Each function takes the tool explicitly and dispatches back
// through the Masking facade (getMesh, getMaskedVertices, ...),
// so subclasses overriding those keep working.

function paint(tool, iVerts, center, radiusSquared, intensity, hardness, picking) {
  var mesh = tool.getMesh();
  var vAr = mesh.getVertices();
  var mAr = mesh.getMaterials();
  var radius = Math.sqrt(radiusSquared);
  var cx = center[0];
  var cy = center[1];
  var cz = center[2];
  var softness = 2 * (1 - hardness);
  var maskIntensity = tool._negative ? -intensity : intensity;
  for (var i = 0, l = iVerts.length; i < l; ++i) {
    var ind = iVerts[i] * 3;
    var vx = vAr[ind];
    var vy = vAr[ind + 1];
    var vz = vAr[ind + 2];
    var dx = vx - cx;
    var dy = vy - cy;
    var dz = vz - cz;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz) / radius;
    if (dist > 1) dist = 1.0;

    var fallOff = Math.pow(1.0 - dist, softness);
    fallOff *= maskIntensity * picking.getAlpha(vx, vy, vz);
    mAr[ind + 2] = Math.min(Math.max(mAr[ind + 2] + fallOff, 0.0), 1.0);
  }
}

function updateAndRenderMask(tool) {
  var mesh = tool.getMesh();
  mesh.updateDuplicateColorsAndMaterials();
  mesh.updateDrawArrays();
  tool.updateRender();
}

function blur(tool) {
  var mesh = tool.getMesh();
  var iVerts = tool.getMaskedVertices();
  if (iVerts.length === 0)
    return;
  iVerts = mesh.expandsVertices(iVerts, 1);

  tool.pushState();
  tool._main.getStateManager().pushVertices(iVerts);

  var mAr = mesh.getMaterials();
  var nbVerts = iVerts.length;
  var smoothVerts = new Float32Array(nbVerts * 3);
  tool.laplacianSmooth(iVerts, smoothVerts, mAr);
  for (var i = 0; i < nbVerts; ++i)
    mAr[iVerts[i] * 3 + 2] = smoothVerts[i * 3 + 2];
  tool.updateAndRenderMask();
}

function sharpen(tool) {
  var mesh = tool.getMesh();
  var iVerts = tool.getMaskedVertices();
  if (iVerts.length === 0)
    return;

  tool.pushState();
  tool._main.getStateManager().pushVertices(iVerts);

  var mAr = mesh.getMaterials();
  var nbVerts = iVerts.length;
  for (var i = 0; i < nbVerts; ++i) {
    var idm = iVerts[i] * 3 + 2;
    var val = mAr[idm];
    mAr[idm] = val > 0.5 ? Math.min(val + 0.1, 1.0) : Math.max(val - 1.0, 0.0);
  }
  tool.updateAndRenderMask();
}

function clear(tool) {
  var mesh = tool.getMesh();
  var iVerts = tool.getMaskedVertices();
  if (iVerts.length === 0)
    return;

  tool.pushState();
  tool._main.getStateManager().pushVertices(iVerts);

  var mAr = mesh.getMaterials();
  for (var i = 0, nb = iVerts.length; i < nb; ++i)
    mAr[iVerts[i] * 3 + 2] = 1.0;

  tool.updateAndRenderMask();
}

function invert(tool, isState, meshState) {
  var mesh = meshState;
  if (!mesh) mesh = tool.getMesh();
  if (!isState)
    tool._main.getStateManager().pushStateCustom(tool.invert.bind(tool, true, mesh));

  var mAr = mesh.getMaterials();
  for (var i = 0, nb = mesh.getNbVertices(); i < nb; ++i)
    mAr[i * 3 + 2] = 1.0 - mAr[i * 3 + 2];

  tool.updateAndRenderMask();
}

export default { paint, updateAndRenderMask, blur, sharpen, clear, invert };
