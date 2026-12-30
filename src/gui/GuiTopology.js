// Topology panel facade (class GuiMultiresolution): owns the
// panel state and delegates the algorithm clusters to dedicated
// modules, which receive this instance explicitly:
//
//   GuiTopologyBuild     menu construction (init)
//   GuiTopologyRemesh    R-key remesh, voxel/MC remesh dispatch
//   GuiTopologyDynamic   static<->dynamic conversion + visibility
//   GuiTopologyMultires  subdivide/reverse/delete levels, slider sync

import GuiTopologyBuild from 'gui/GuiTopologyBuild';
import GuiTopologyRemesh from 'gui/GuiTopologyRemesh';
import GuiTopologyDynamic from 'gui/GuiTopologyDynamic';
import GuiTopologyMultires from 'gui/GuiTopologyMultires';

class GuiMultiresolution {

  constructor(guiParent, ctrlGui) {
    this._ctrlGui = ctrlGui;
    this._main = ctrlGui._main; // main application
    this._menu = null; // ui menu
    this._ctrlResolution = null; // multiresolution controller
    this._ctrlDynamic = null; // dynamic topology controller
    this.init(guiParent);
  }

  init(guiParent) {
    return GuiTopologyBuild.init(this, guiParent);
  }

  onKeyUp(event) {
    return GuiTopologyRemesh.onKeyUp(this, event);
  }

  updateDynamicVisibility(bool) {
    return GuiTopologyDynamic.updateDynamicVisibility(this, bool);
  }

  dynamicToggleActivate() {
    return GuiTopologyDynamic.dynamicToggleActivate(this);
  }

  remeshResolution(val) {
    return GuiTopologyRemesh.remeshResolution(this, val);
  }

  remesh(manifold) {
    return GuiTopologyRemesh.remesh(this, manifold);
  }

  remeshMC() {
    return GuiTopologyRemesh.remeshMC(this);
  }

  /** Check if the mesh is a multiresolution one */
  isMultimesh(mesh) {
    return GuiTopologyMultires.isMultimesh(this, mesh);
  }

  convertToStaticMesh(mesh) {
    return GuiTopologyDynamic.convertToStaticMesh(this, mesh);
  }

  /** Convert a mesh into a multiresolution one */
  convertToMultimesh(mesh) {
    return GuiTopologyMultires.convertToMultimesh(this, mesh);
  }

  /** Subdivide the mesh */
  subdivide() {
    return GuiTopologyMultires.subdivide(this);
  }

  /** Inverse subdivision */
  reverse() {
    return GuiTopologyMultires.reverse(this);
  }

  /** Delete the lower meshes */
  deleteLower() {
    return GuiTopologyMultires.deleteLower(this);
  }

  /** Delete the higher meshes */
  deleteHigher() {
    return GuiTopologyMultires.deleteHigher(this);
  }

  /** Change resoltuion */
  onResolutionChanged(value) {
    return GuiTopologyMultires.onResolutionChanged(this, value);
  }

  /** Update the mesh resolution slider */
  updateMeshResolution() {
    return GuiTopologyMultires.updateMeshResolution(this);
  }

  /** Update topology information */
  updateMesh() {
    return GuiTopologyMultires.updateMesh(this);
  }
}

export default GuiMultiresolution;
