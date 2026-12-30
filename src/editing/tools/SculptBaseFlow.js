// Stroke flow of SculptBase: the start/update state machine that
// turns mouse motion into interpolated makeStroke calls, the
// lock-position variant, and makeStroke's picking dispatch
// (including the dynamic-topology early-sculpt ordering and
// symmetry picking). Functions take the tool instance explicitly
// and dispatch back through the facade, so subclass stroke()
// overrides keep working. Extracted from SculptBase.js.

import Enums from 'misc/Enums';

function startSculpt(tool) {
  if (tool._lockPosition === true)
    return;
  tool.sculptStroke();
}

function preUpdate(tool, canBeContinuous) {
  var main = tool._main;
  var picking = main.getPicking();
  var isSculpting = main._action === Enums.Action.SCULPT_EDIT;

  if (isSculpting && !canBeContinuous)
    return;

  if (isSculpting)
    picking.intersectionMouseMesh();
  else
    picking.intersectionMouseMeshes();

  var mesh = picking.getMesh();
  if (mesh && main.getSculptManager().getSymmetry())
    main.getPickingSymmetry().intersectionMouseMesh(mesh);
}

function update(tool, continuous) {
  if (tool._lockPosition === true)
    return tool.updateSculptLock(continuous);
  tool.sculptStroke();
}

/** Update lock position */
function updateSculptLock(tool, continuous) {
  var main = tool._main;
  if (!continuous)
    tool._main.getStateManager().getCurrentState().undo(); // tricky

  var picking = main.getPicking();
  var origRad = tool._radius;
  var pickingSym = main.getSculptManager().getSymmetry() ? main.getPickingSymmetry() : null;

  var dx = main._mouseX - tool._lastMouseX;
  var dy = main._mouseY - tool._lastMouseY;
  tool._radius = Math.sqrt(dx * dx + dy * dy);
  // it's a bit hacky... I just simulate another stroke with a very small offset
  // so that the stroke still has a direction (the mask can be rotated correctly then)
  var offx = dx / tool._radius;
  var offy = dy / tool._radius;
  tool.makeStroke(tool._lastMouseX + offx * 1e-3, tool._lastMouseY + offy * 1e-3, picking, pickingSym);
  tool._radius = origRad;

  tool.updateRender();
  main.setCanvasCursor('default');
}

function sculptStroke(tool) {
  var main = tool._main;
  var picking = main.getPicking();
  var pickingSym = main.getSculptManager().getSymmetry() ? main.getPickingSymmetry() : null;

  var dx = main._mouseX - tool._lastMouseX;
  var dy = main._mouseY - tool._lastMouseY;
  var dist = Math.sqrt(dx * dx + dy * dy);
  var minSpacing = 0.15 * tool._radius * main.getPixelRatio();

  if (dist <= minSpacing)
    return;

  var step = 1.0 / Math.floor(dist / minSpacing);
  dx *= step;
  dy *= step;
  var mouseX = tool._lastMouseX + dx;
  var mouseY = tool._lastMouseY + dy;

  for (var i = step; i <= 1.0; i += step) {
    if (!tool.makeStroke(mouseX, mouseY, picking, pickingSym))
      break;
    mouseX += dx;
    mouseY += dy;
  }

  tool.updateRender();

  tool._lastMouseX = main._mouseX;
  tool._lastMouseY = main._mouseY;
}

function makeStroke(tool, mouseX, mouseY, picking, pickingSym) {
  var mesh = tool.getMesh();
  picking.intersectionMouseMesh(mesh, mouseX, mouseY);
  var pick1 = picking.getMesh();
  if (pick1) {
    picking.pickVerticesInSphere(picking.getLocalRadius2());
    picking.computePickedNormal();
  }
  // if dyn topo, we need to the picking and the sculpting altogether
  var dynTopo = mesh.isDynamic && !tool._lockPosition;
  if (dynTopo && pick1)
    tool.stroke(picking, false);

  var pick2;
  if (pickingSym) {
    pickingSym.intersectionMouseMesh(mesh, mouseX, mouseY);
    pick2 = pickingSym.getMesh();
    if (pick2) {
      pickingSym.setLocalRadius2(picking.getLocalRadius2());
      pickingSym.pickVerticesInSphere(pickingSym.getLocalRadius2());
      pickingSym.computePickedNormal();
    }
  }

  if (!dynTopo && pick1) tool.stroke(picking, false);
  if (pick2) tool.stroke(pickingSym, true);
  return pick1 || pick2;
}

function updateContinuous(tool) {
  if (tool._lockPosition) return tool.update(true);
  var main = tool._main;
  var picking = main.getPicking();
  var pickingSym = main.getSculptManager().getSymmetry() ? main.getPickingSymmetry() : null;
  tool.makeStroke(main._mouseX, main._mouseY, picking, pickingSym);
  tool.updateRender();
}


export default { startSculpt, preUpdate, update, updateSculptLock, sculptStroke, makeStroke, updateContinuous };
