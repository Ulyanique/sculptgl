// Shared mutable state for the subdivision modules.
//
// Dynamic subdivision is implemented as free functions around this
// singleton: the driver sets mesh/center/radius/detail and resets the
// edge->midpoint-vertex map, helpers read/write it. Kept in its own
// module so SubdivisionSplit / SubdivisionFill / Subdivision can be
// read (and tested) independently.

var SubData = {
  _mesh: null,
  _linear: false, // linear subdivision
  _verticesMap: new Map(), // to detect new vertices at the middle of edge (for subdivision)
  _states: null, // for undo-redo

  _center: [0.0, 0.0, 0.0], // center point of select sphere
  _radius2: 0.0, // radius squared of select sphere

  _edgeMax2: 0.0 // maximal squared edge length before we subdivide it
};

export default SubData;
