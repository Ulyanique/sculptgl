import Mesh from 'mesh/Mesh';
import createMeshData from 'mesh/MeshData';
import MeshResolutionTransfer from 'mesh/multiresolution/MeshResolutionTransfer';
import MeshResolutionDetails from 'mesh/multiresolution/MeshResolutionDetails';

class MeshResolution extends Mesh {

  constructor(mesh, keepMesh) {
    super();

    this.setID(mesh.getID());
    this.setMeshData(keepMesh ? mesh.getMeshData() : createMeshData());
    this.setRenderData(mesh.getRenderData());
    this.setTransformData(mesh.getTransformData());

    this._detailsXYZ = null; // details vectors (Float32Array)
    this._detailsRGB = null; // details vectors (Float32Array)
    this._detailsPBR = null; // details vectors (Float32Array)
    this._vertMapping = null; // vertex mapping to higher res (Uint32Array)
    this._evenMapping = false; // if the even vertices are not aligned with higher res
  }

  optimize() {}

  getEvenMapping() {
    return this._evenMapping;
  }

  getVerticesMapping() {
    return this._vertMapping;
  }

  setVerticesMapping(vmAr) {
    this._vertMapping = vmAr;
  }

  setEvenMapping(bool) {
    this._evenMapping = bool;
  }

  /** Go to one level above (down to up) */
  higherSynthesis(meshDown) {
    return MeshResolutionTransfer.higherSynthesis(this, meshDown);
  }

  /** Go to one level below (up to down) */
  lowerAnalysis(meshUp) {
    return MeshResolutionTransfer.lowerAnalysis(this, meshUp);
  }

  copyDataFromHigherRes(meshUp) {
    return MeshResolutionTransfer.copyDataFromHigherRes(this, meshUp);
  }

  computePartialSubdivision(subdVerts, subdColors, subdMaterials, nbVerticesUp) {
    return MeshResolutionTransfer.computePartialSubdivision(this, subdVerts, subdColors, subdMaterials, nbVerticesUp);
  }

  /** Apply back the detail vectors */
  applyDetails() {
    return MeshResolutionDetails.applyDetails(this);
  }

  /** Compute the detail vectors */
  computeDetails(subdVerts, subdColors, subdMaterials, nbVerticesUp) {
    return MeshResolutionDetails.computeDetails(this, subdVerts, subdColors, subdMaterials, nbVerticesUp);
  }
}

export default MeshResolution;
