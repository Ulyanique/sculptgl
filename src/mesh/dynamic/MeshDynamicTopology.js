import Mesh from 'mesh/Mesh';

function updateTopology(mesh, iFaces, iVerts) {
    mesh.updateRenderTriangles(iFaces);
    mesh.updateVerticesOnEdge(iVerts);
    if (mesh.getShowWireframe()) mesh.updateWireframe(iFaces);
    if (mesh.isUsingDrawArrays()) mesh.updateDrawArrays(iFaces);
    }

function getWireframe(mesh) {
    if (!mesh._wireframe) {
      mesh._wireframe = new Uint32Array(mesh.getTriangles().length * 2);
      mesh.updateWireframe();
    }
    return mesh._wireframe;
    }

function setShowWireframe(mesh, showWireframe) {
    mesh._wireframe = null;
    Mesh.prototype.setShowWireframe.call(mesh, showWireframe);
    }

function updateWireframe(mesh, iFaces) {
    var wire = mesh._wireframe;
    var tris = mesh.getTriangles();
    var full = iFaces === undefined;
    var useDA = mesh.isUsingDrawArrays();
    var nbTriangles = full ? mesh.getNbTriangles() : iFaces.length;
    for (var i = 0; i < nbTriangles; ++i) {
      var ind = full ? i : iFaces[i];
      var idw = ind * 6;
      var idt = ind * 3;
      if (useDA) {
        wire[idw] = wire[idw + 5] = idt;
        wire[idw + 1] = wire[idw + 2] = idt + 2;
        wire[idw + 3] = wire[idw + 4] = idt + 1;
      } else {
        wire[idw] = wire[idw + 5] = tris[idt];
        wire[idw + 1] = wire[idw + 2] = tris[idt + 1];
        wire[idw + 3] = wire[idw + 4] = tris[idt + 2];
      }
    }
    }

function updateRenderTriangles(mesh, iFaces) {
    var tAr = mesh.getTriangles();
    var fAr = mesh.getFaces();
    var full = iFaces === undefined;
    var nbFaces = full ? mesh.getNbFaces() : iFaces.length;
    for (var i = 0; i < nbFaces; ++i) {
      var id = full ? i : iFaces[i];
      var idt = id * 3;
      var idf = id * 4;
      tAr[idt] = fAr[idf];
      tAr[idt + 1] = fAr[idf + 1];
      tAr[idt + 2] = fAr[idf + 2];
    }
    }

function updateVerticesOnEdge(mesh, iVerts) {
    var vOnEdge = mesh.getVerticesOnEdge();
    var vrings = mesh.getVerticesRingVert();
    var frings = mesh.getVerticesRingFace();
    var full = iVerts === undefined;
    var nbVerts = full ? mesh.getNbVertices() : iVerts.length;

    for (var i = 0; i < nbVerts; ++i) {
      var id = full ? i : iVerts[i];
      vOnEdge[id] = vrings[id].length !== frings[id].length ? 1 : 0;
    }
    }

export default { updateTopology, getWireframe, setShowWireframe, updateWireframe, updateRenderTriangles, updateVerticesOnEdge };
