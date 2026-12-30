import Mesh from 'mesh/Mesh';

// Multimesh low-resolution render path: draws a cheaper level
// when the RENDER_HINT allows it, swapping selection and index/
// wireframe buffers around the base-class draw.
//
// Extracted from Multimesh.js (which delegates to these functions).
// Every function takes the multimesh as its first argument.

function _renderLow(multimesh, main) {
    var render = multimesh.getRenderData();
    var tmpSel = multimesh._sel;
    var tmpIndex = multimesh.getIndexBuffer();
    multimesh.setSelection(multimesh.getLowIndexRender());
    render._indexBuffer = multimesh._indexBuffer;

    Mesh.prototype.render.call(multimesh, main);

    render._indexBuffer = tmpIndex;
    multimesh.setSelection(tmpSel);
    }

function _renderWireframeLow(multimesh, main) {
    var render = multimesh.getRenderData();
    var tmpSel = multimesh._sel;
    var tmpWire = multimesh.getWireframeBuffer();
    multimesh.setSelection(multimesh.getLowIndexRender());
    render._wireframeBuffer = multimesh._wireframeBuffer;

    Mesh.prototype.renderWireframe.call(multimesh, main);

    render._wireframeBuffer = tmpWire;
    multimesh.setSelection(tmpSel);
    }

function _canUseLowRender(multimesh, main) {
    if (multimesh.isUsingTexCoords() || multimesh.isUsingDrawArrays()) return false;
    if (multimesh.constructor.RENDER_HINT === multimesh.constructor.PICKING || multimesh.constructor.RENDER_HINT === multimesh.constructor.NONE) return false;
    if (main.getMesh() === multimesh && multimesh.constructor.RENDER_HINT !== multimesh.constructor.CAMERA) return false;
    if (multimesh.getLowIndexRender() === multimesh._sel) return false;
    return true;
    }

function render(multimesh, main) {
    return multimesh._canUseLowRender(main) ? multimesh._renderLow(main) : Mesh.prototype.render.call(multimesh, main);
    }

function renderWireframe(multimesh, main) {
    return multimesh._canUseLowRender(main) ? multimesh._renderWireframeLow(main) : Mesh.prototype.renderWireframe.call(multimesh, main);
    }

export default { _renderLow, _renderWireframeLow, _canUseLowRender, render, renderWireframe };
