// Dynamic-topology routing of SculptBase: subdivision/decimation
// fan-out around a stroke (with undo-state pushes and sculpt-flag
// filtering of the resulting vertices) and masked-vertex filters
// over the material/culling channel. Functions take the tool
// instance explicitly. Extracted from SculptBase.js.

import Utils from 'misc/Utils';

function dynamicTopology(tool, picking) {
  var mesh = tool.getMesh();
  var iVerts = picking.getPickedVertices();
  if (!mesh.isDynamic)
    return iVerts;

  var subFactor = mesh.getSubdivisionFactor();
  var decFactor = mesh.getDecimationFactor();
  if (subFactor === 0.0 && decFactor === 0.0)
    return iVerts;

  if (iVerts.length === 0) {
    iVerts = mesh.getVerticesFromFaces([picking.getPickedFace()]);
    // undo-redo
    tool._main.getStateManager().pushVertices(iVerts);
  }

  var iFaces = mesh.getFacesFromVertices(iVerts);
  var radius2 = picking.getLocalRadius2();
  var center = picking.getIntersectionPoint();
  var d2Max = radius2 * (1.1 - subFactor) * 0.2;
  var d2Min = (d2Max / 4.2025) * decFactor;

  // undo-redo
  tool._main.getStateManager().pushFaces(iFaces);

  if (subFactor)
    iFaces = mesh.subdivide(iFaces, center, radius2, d2Max, tool._main.getStateManager());
  if (decFactor)
    iFaces = mesh.decimate(iFaces, center, radius2, d2Min, tool._main.getStateManager());
  iVerts = mesh.getVerticesFromFaces(iFaces);

  var nbVerts = iVerts.length;
  var sculptFlag = Utils.SCULPT_FLAG;
  var vscf = mesh.getVerticesSculptFlags();
  var iVertsInRadius = new Uint32Array(Utils.getMemory(nbVerts * 4), 0, nbVerts);
  var acc = 0;
  for (var i = 0; i < nbVerts; ++i) {
    var iVert = iVerts[i];
    if (vscf[iVert] === sculptFlag)
      iVertsInRadius[acc++] = iVert;
  }

  iVertsInRadius = new Uint32Array(iVertsInRadius.subarray(0, acc));
  mesh.updateTopology(iFaces, iVerts);
  mesh.updateGeometry(iFaces, iVerts);

  return iVertsInRadius;
}

function getUnmaskedVertices(tool) {
  return tool.filterMaskedVertices(0.0, Infinity);
}

function getMaskedVertices(tool) {
  return tool.filterMaskedVertices(-Infinity, 1.0);
}

function filterMaskedVertices(tool, lowerBound = -Infinity, upperBound = Infinity) {
  var mesh = tool.getMesh();
  var mAr = mesh.getMaterials();
  var nbVertices = mesh.getNbVertices();
  var cleaned = new Uint32Array(Utils.getMemory(4 * nbVertices), 0, nbVertices);
  var acc = 0;
  for (var i = 0; i < nbVertices; ++i) {
    var mask = mAr[i * 3 + 2];
    if (mask > lowerBound && mask < upperBound)
      cleaned[acc++] = i;
  }
  return new Uint32Array(cleaned.subarray(0, acc));
}


export default { dynamicTopology, getUnmaskedVertices, getMaskedVertices, filterMaskedVertices };
