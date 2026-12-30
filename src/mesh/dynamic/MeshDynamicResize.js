function resizeArray(mesh, orig, targetSize) {
    if (!orig) return null;

    // shrink size
    if (orig.length >= targetSize) return orig.subarray(0, targetSize * 2);

    // expand
    var tmp = new orig.constructor(targetSize * 2);
    tmp.set(orig);

    return tmp;
    }

function reAllocateArrays(mesh, nbAddElements) {
    var mdata = mesh._meshData;

    var nbDyna = mesh._facesStateFlags.length;
    var nbTriangles = mesh.getNbTriangles();
    var len = nbTriangles + nbAddElements;
    if (nbDyna < len || nbDyna > len * 4) {
      mesh._facesStateFlags = mesh.resizeArray(mesh._facesStateFlags, len);
      if (mesh.getShowWireframe())
        mesh._wireframe = mesh.resizeArray(mesh._wireframe, len * 6);

      mdata._facesABCD = mesh.resizeArray(mdata._facesABCD, len * 4);
      mdata._trianglesABC = mesh.resizeArray(mdata._trianglesABC, len * 3);
      // mdata._faceEdges = mesh.resizeArray(mdata._faceEdges, len * 4); // TODO used ?
      // mdata._facesToTriangles = mesh.resizeArray(mdata._facesToTriangles, len); // TODO used ?

      mdata._faceBoxes = mesh.resizeArray(mdata._faceBoxes, len * 6);
      mdata._faceNormalsXYZ = mesh.resizeArray(mdata._faceNormalsXYZ, len * 3);
      mdata._faceCentersXYZ = mesh.resizeArray(mdata._faceCentersXYZ, len * 3);

      mdata._facesTagFlags = mesh.resizeArray(mdata._facesTagFlags, len);

      mdata._facePosInLeaf = mesh.resizeArray(mdata._facePosInLeaf, len);
    }

    nbDyna = mdata._verticesXYZ.length / 3;
    var nbVertices = mesh.getNbVertices();
    len = nbVertices + nbAddElements;
    if (nbDyna < len || nbDyna > len * 4) {
      mdata._verticesXYZ = mesh.resizeArray(mdata._verticesXYZ, len * 3);
      mdata._normalsXYZ = mesh.resizeArray(mdata._normalsXYZ, len * 3);
      mdata._colorsRGB = mesh.resizeArray(mdata._colorsRGB, len * 3);
      mdata._materialsPBR = mesh.resizeArray(mdata._materialsPBR, len * 3);

      mdata._vertOnEdge = mesh.resizeArray(mdata._vertOnEdge, len);

      mdata._vertTagFlags = mesh.resizeArray(mdata._vertTagFlags, len);
      mdata._vertSculptFlags = mesh.resizeArray(mdata._vertSculptFlags, len);
      mdata._vertStateFlags = mesh.resizeArray(mdata._vertStateFlags, len);

      // mdata._vertProxy = mesh.resizeArray(mdata._vertProxy, len * 3);
    }

    if (mesh.isUsingDrawArrays()) {
      var nbMagic = 10;
      nbDyna = mdata._verticesXYZ.length / 9;
      len = nbTriangles + nbAddElements * nbMagic;
      if (nbDyna < len || nbDyna > len * 4) {
        mdata._verticesXYZ = mesh.resizeArray(mdata._verticesXYZ, len * 9);
        mdata._normalsXYZ = mesh.resizeArray(mdata._normalsXYZ, len * 9);
        mdata._colorsRGB = mesh.resizeArray(mdata._colorsRGB, len * 9);
        mdata._materialsPBR = mesh.resizeArray(mdata._materialsPBR, len * 9);
      }
    }
    }

export default { resizeArray, reAllocateArrays };
