// Shared mutable state for the decimation modules.
//
// Decimation (adaptive edge collapse on MeshDynamic) is implemented as
// free functions around this singleton: the driver sets _mesh/_states
// and resets the work lists, helpers read/write them. Kept in its own
// module so DecimationDelete / DecimationCollapse / Decimation can be
// read (and tested) independently.

var DecData = {
  _mesh: null,
  _states: null, // for undo-redo

  _iTrisToDelete: [], // triangles to be deleted
  _iVertsToDelete: [], // vertices to be deleted
  _iVertsDecimated: [] // vertices to be updated (mainly for the VBO's, used in decimation and adaptive topo)
};

export default DecData;
