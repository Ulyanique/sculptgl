// Characterization tests for src/math3d/OctreeCell.js: construction,
// center-based subdivision routing (including child AABBs), build
// invariants (leaf registration, loose-AABB propagation), ray/sphere
// collection, incremental addFace descent bounds, pruning, and the
// early-stopping loose-AABB expansion.
// Written against the original class before decomposition, so the
// refactor must keep them green.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import OctreeCell from '../src/math3d/OctreeCell.js';

const SENTINEL = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
const faceBox = (c, r) => [c[0] - r, c[1] - r, c[2] - r, c[0] + r, c[1] + r, c[2] + r];

// Fake mesh surface used by build/construct*: boxes + centers per
// face, plus the leaf-registration arrays written by constructLeaf.
function fakeMesh(faces) {
  const nf = faces.length;
  const boxes = new Float32Array(nf * 6);
  const centers = new Float32Array(nf * 3);
  faces.forEach((f, i) => {
    centers.set(f.c, i * 3);
    boxes.set(f.b, i * 6);
  });
  const pos = new Uint32Array(nf);
  const leaf = new Array(nf);
  return {
    getFaceBoxes: () => boxes,
    getFaceCenters: () => centers,
    getFacePosInLeaf: () => pos,
    getFaceLeaf: () => leaf,
    _pos: pos,
    _leaf: leaf
  };
}
const meshOf = (centers, r = 0.5) => fakeMesh(centers.map((c) => ({ c, b: faceBox(c, r) })));

function withMaxFaces(n, fn) {
  const saved = OctreeCell.MAX_FACES;
  OctreeCell.MAX_FACES = n;
  try {
    return fn();
  } finally {
    OctreeCell.MAX_FACES = saved;
  }
}

describe('OctreeCell construction and statics', () => {
  it('pins defaults: sentinel AABBs, depth from parent, empty children/faces', () => {
    const root = new OctreeCell();
    assert.equal(root._parent, null);
    assert.equal(root._depth, 0);
    assert.deepEqual(root._children, []);
    assert.deepEqual(root._iFaces, []);
    assert.deepEqual(root._aabbLoose, SENTINEL);
    assert.deepEqual(root._aabbSplit, SENTINEL);
    assert.equal(root._flag, 0);

    const child = new OctreeCell(root);
    assert.equal(child._parent, root);
    assert.equal(child._depth, 1);
    const grandchild = new OctreeCell(child);
    assert.equal(grandchild._depth, 2);
  });

  it('pins statics: MAX_FACES 100, MAX_DEPTH 8, FLAG 0, STACK sized 1+7*8', () => {
    assert.equal(OctreeCell.MAX_FACES, 100);
    assert.equal(OctreeCell.MAX_DEPTH, 8);
    assert.equal(OctreeCell.FLAG, 0);
    assert.ok(Array.isArray(OctreeCell.STACK));
    assert.equal(OctreeCell.STACK.length, 1 + 7 * OctreeCell.MAX_DEPTH);
  });

  it('resetNbFaces fills [0..n) in the same array, truncating when shrinking', () => {
    const cell = new OctreeCell();
    const arrRef = cell._iFaces;
    cell.resetNbFaces(4);
    assert.equal(cell._iFaces, arrRef);
    assert.deepEqual(cell._iFaces, [0, 1, 2, 3]);
    cell.resetNbFaces(2);
    assert.deepEqual(cell._iFaces, [0, 1]);
  });

  it('setAabbSplit / setAabbLoose write raw values', () => {
    const cell = new OctreeCell();
    cell.setAabbSplit(1, 2, 3, 4, 5, 6);
    assert.deepEqual(cell._aabbSplit, [1, 2, 3, 4, 5, 6]);
    cell.setAabbLoose(-1, -2, -3, 4, 5, 6);
    assert.deepEqual(cell._aabbLoose, [-1, -2, -3, 4, 5, 6]);
  });
});

describe('OctreeCell.constructChildren routing', () => {
  it('routes face centers by octant vs cell center; exact center goes low (child0)', () => {
    const centers = [
      [2, 2, 2], [6, 2, 2], [6, 6, 2], [2, 2, 6], [2, 6, 2], [6, 6, 6], [2, 6, 6], [4, 4, 4], [6, 2, 6]
    ];
    const mesh = meshOf(centers);
    const root = new OctreeCell();
    root.setAabbSplit(0, 0, 0, 8, 8, 8);
    root._iFaces = centers.map((_, i) => i);
    root.constructChildren(mesh);

    assert.deepEqual(root._children.map((ch) => ch._iFaces),
      [[0, 7], [1], [8], [3], [4], [2], [5], [6]]);
    assert.equal(root._iFaces.length, 0);
    assert.equal(root._children.length, 8);
    assert.ok(root._children.every((ch) => ch._parent === root && ch._depth === 1));
  });

  it('assigns each child its octant split AABB', () => {
    const mesh = meshOf([[2, 2, 2]]);
    const root = new OctreeCell();
    root.setAabbSplit(0, 0, 0, 8, 8, 8);
    root._iFaces = [0];
    root.constructChildren(mesh);
    assert.deepEqual(root._children.map((ch) => ch._aabbSplit), [
      [0, 0, 0, 4, 4, 4],
      [4, 0, 0, 8, 4, 4],
      [4, 0, 4, 8, 4, 8],
      [0, 0, 4, 4, 4, 8],
      [0, 4, 0, 4, 8, 4],
      [4, 4, 0, 8, 8, 4],
      [4, 4, 4, 8, 8, 8],
      [0, 4, 4, 4, 8, 8]
    ]);
  });
});

describe('OctreeCell.build', () => {
  it('small input stays a single leaf: registers faces, loose = face-box union', () => {
    const centers = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];
    const mesh = meshOf(centers, 0.25);
    const root = new OctreeCell();
    root.setAabbSplit(-1, -1, -1, 2, 2, 2);
    root.resetNbFaces(3);
    root.build(mesh);
    assert.deepEqual(root._children, []);
    assert.deepEqual(root._aabbLoose, [-0.25, -0.25, -0.25, 1.25, 1.25, 0.25]);
    assert.ok(mesh._leaf.every((l) => l === root));
    assert.deepEqual(Array.from(mesh._pos), [0, 1, 2]);
  });

  it('subdivides past MAX_FACES: every face lands in exactly one leaf', () => {
    withMaxFaces(2, () => {
      const centers = [];
      for (let i = 0; i < 8; i++) centers.push([(i & 1) ? 6 : 2, (i & 2) ? 6 : 2, (i & 4) ? 6 : 2]);
      const mesh = meshOf(centers);
      const root = new OctreeCell();
      root.setAabbSplit(0, 0, 0, 8, 8, 8);
      root.resetNbFaces(8);
      root.build(mesh);

      assert.equal(root._children.length, 8);
      const leaves = root._children;
      assert.ok(leaves.every((l) => l._depth === 1 && l._children.length === 0));
      assert.deepEqual(leaves.map((l) => l._iFaces), [[0], [1], [5], [4], [2], [3], [7], [6]]);
      // registration invariants
      assert.ok(mesh._leaf.every((l, i) => l && l._iFaces[mesh._pos[i]] === i));
      assert.deepEqual(Array.from(mesh._pos), [0, 0, 0, 0, 0, 0, 0, 0]);
      // loose boxes: leaf = its face box; root = union of all face boxes
      assert.deepEqual(leaves[0]._aabbLoose, [1.5, 1.5, 1.5, 2.5, 2.5, 2.5]);
      assert.deepEqual(leaves[6]._aabbLoose, [5.5, 5.5, 5.5, 6.5, 6.5, 6.5]);
      assert.deepEqual(root._aabbLoose, [1.5, 1.5, 1.5, 6.5, 6.5, 6.5]);
    });
  });

  it('identical centers keep descending to MAX_DEPTH (leaves may exceed MAX_FACES)', () => {
    withMaxFaces(1, () => {
      const centers = Array.from({ length: 6 }, () => [6, 6, 6]);
      const mesh = meshOf(centers, 0.1);
      const root = new OctreeCell();
      root.setAabbSplit(0, 0, 0, 8, 8, 8);
      root.resetNbFaces(6);
      root.build(mesh);
      const leaves = [];
      const walk = (cell) => {
        if (cell._children.length === 8) cell._children.forEach(walk);
        else if (cell._iFaces.length > 0) leaves.push(cell);
      };
      walk(root);
      assert.equal(leaves.length, 1);
      assert.equal(leaves[0]._depth, OctreeCell.MAX_DEPTH);
      assert.deepEqual(leaves[0]._iFaces, [0, 1, 2, 3, 4, 5]);
      assert.ok(mesh._leaf.every((l) => l === leaves[0]));
    });
  });
});

describe('OctreeCell collection queries', () => {
  // root loose [0..10]^3 with 8 children; only leaf0 ([0..2]^3, faces
  // [0,1]) and leaf7 ([8..10]^3, face [2]) carry content.
  function handTree() {
    const root = new OctreeCell();
    root.setAabbLoose(0, 0, 0, 10, 10, 10);
    const kids = [];
    for (let i = 0; i < 8; i++) kids.push(new OctreeCell(root));
    root._children = kids;
    kids[0].setAabbLoose(0, 0, 0, 2, 2, 2);
    kids[0]._iFaces = [0, 1];
    kids[7].setAabbLoose(8, 8, 8, 10, 10, 10);
    kids[7]._iFaces = [2];
    for (let i = 1; i < 7; i++) kids[i].setAabbLoose(100, 100, 100, 101, 101, 101);
    return { root, kids };
  }

  it('ray hits only the traversed leaf; faces and leavesHit reported', () => {
    const { root, kids } = handTree();
    const buf = new Uint32Array(16);
    const hits = [];
    const faces = root.collectIntersectRay([1, 1, -5], [0, 0, 1], buf, hits);
    assert.ok(faces instanceof Uint32Array);
    assert.deepEqual(Array.from(faces), [0, 1]);
    assert.deepEqual(hits, [kids[0]]);
  });

  it('ray slab miss and ray pointing away both collect nothing', () => {
    const { root } = handTree();
    const buf = new Uint32Array(16);
    const hits = [];
    assert.deepEqual(Array.from(root.collectIntersectRay([5, 5, -5], [0, 0, 1], buf, hits)), []);
    assert.equal(hits.length, 0);
    assert.deepEqual(Array.from(root.collectIntersectRay([1, 1, 5], [0, 0, 1], buf, null)), []);
  });

  it('ray starting inside a leaf box still collects it', () => {
    const { root } = handTree();
    const buf = new Uint32Array(16);
    const faces = root.collectIntersectRay([1, 1, 1], [0, 0, 1], buf, null);
    assert.deepEqual(Array.from(faces), [0, 1]);
  });

  it('sphere query collects the containing leaf; outside prunes the subtree', () => {
    const { root, kids } = handTree();
    const buf = new Uint32Array(16);
    const hits = [];
    const faces = root.collectIntersectSphere([1, 1, 1], 0, buf, hits);
    assert.deepEqual(Array.from(faces), [0, 1]);
    assert.deepEqual(hits, [kids[0]]);
  });

  it('sphere boundary is inclusive: dist² == radiusSquared still collects', () => {
    const { root } = handTree();
    const buf = new Uint32Array(16);
    // point (5,1,1): squared distance to leaf0 loose box = (5-2)^2 = 9
    assert.deepEqual(Array.from(root.collectIntersectSphere([5, 1, 1], 9, buf, null)), [0, 1]);
    assert.deepEqual(Array.from(root.collectIntersectSphere([5, 1, 1], 8.99, buf, null)), []);
  });

  it('a childless root is itself treated as a leaf', () => {
    const root = new OctreeCell();
    root.setAabbLoose(0, 0, 0, 2, 2, 2);
    root._iFaces = [9, 10];
    const buf = new Uint32Array(8);
    const hits = [];
    const faces = root.collectIntersectSphere([1, 1, 1], 0, buf, hits);
    assert.deepEqual(Array.from(faces), [9, 10]);
    assert.deepEqual(hits, [root]);
  });
});

describe('OctreeCell.addFace', () => {
  it('adds to the root leaf and expands its loose AABB to the face box', () => {
    const root = new OctreeCell();
    root.setAabbSplit(0, 0, 0, 8, 8, 8);
    const leaf = root.addFace(3, 3.5, 3.5, 3.5, 4.5, 4.5, 4.5, 4, 4, 4);
    assert.equal(leaf, root);
    assert.deepEqual(root._iFaces, [3]);
    assert.deepEqual(root._aabbLoose, [3.5, 3.5, 3.5, 4.5, 4.5, 4.5]);
  });

  it('asymmetric bounds: center == split min rejected, == split max accepted', () => {
    const root = new OctreeCell();
    root.setAabbSplit(0, 0, 0, 8, 8, 8);
    assert.equal(root.addFace(4, 0, 0, 0, 1, 1, 1, 0, 4, 4), undefined);
    const leaf = root.addFace(5, 7, 7, 7, 8, 8, 8, 8, 4, 4);
    assert.equal(leaf, root);
    assert.deepEqual(root._iFaces, [5]);
    assert.equal(root.addFace(6, 0, 0, 0, 1, 1, 1, 9, 4, 4), undefined);
    assert.deepEqual(root._iFaces, [5]);
  });

  it('descends into children by split AABB, expanding loose along the path', () => {
    const mesh = meshOf([[2, 2, 2]]);
    const root = new OctreeCell();
    root.setAabbSplit(0, 0, 0, 8, 8, 8);
    root._iFaces = [0];
    root.constructChildren(mesh);
    const target = root._children[6]; // high-high-high octant
    const leaf = root.addFace(9, 5.5, 5.5, 5.5, 6.5, 6.5, 6.5, 6, 6, 6);
    assert.equal(leaf, target);
    assert.deepEqual(target._iFaces, [9]);
    assert.deepEqual(target._aabbLoose, [5.5, 5.5, 5.5, 6.5, 6.5, 6.5]);
    assert.deepEqual(root._aabbLoose, [5.5, 5.5, 5.5, 6.5, 6.5, 6.5]);
  });
});

describe('OctreeCell.pruneIfPossible', () => {
  function twoLevelTree() {
    const root = new OctreeCell();
    const mid = new OctreeCell(root);
    root._children = [mid, ...Array.from({ length: 7 }, () => new OctreeCell(root))];
    mid._children = Array.from({ length: 8 }, () => new OctreeCell(mid));
    return { root, mid };
  }

  it('collapses fully empty subtrees bottom-up', () => {
    const { root, mid } = twoLevelTree();
    mid._children[3].pruneIfPossible();
    assert.equal(mid._children.length, 0);
    assert.equal(root._children.length, 0);
  });

  it('stops at the first non-empty descendant and does not prune above it', () => {
    const { root, mid } = twoLevelTree();
    mid._children[5]._iFaces = [42];
    mid._children[3].pruneIfPossible();
    assert.equal(mid._children.length, 8);
    assert.equal(root._children.length, 8);
  });

  it('root cell (no parent) is a no-op', () => {
    const root = new OctreeCell();
    root._children = Array.from({ length: 8 }, () => new OctreeCell(root));
    root.pruneIfPossible();
    assert.equal(root._children.length, 8);
  });
});

describe('OctreeCell.expandsAabbLoose', () => {
  it('early-stops at the first ancestor already containing the box', () => {
    const root = new OctreeCell();
    root.setAabbLoose(0, 0, 0, 1, 1, 1);
    const mid = new OctreeCell(root);
    mid.setAabbLoose(0, 0, 0, 10, 10, 10);
    const leaf = new OctreeCell(mid);
    leaf.expandsAabbLoose(2, 2, 2, 3, 3, 3);
    assert.deepEqual(leaf._aabbLoose, [2, 2, 2, 3, 3, 3]);
    assert.deepEqual(mid._aabbLoose, [0, 0, 0, 10, 10, 10]);
    // root never visited, even though [2..3] exceeds it
    assert.deepEqual(root._aabbLoose, [0, 0, 0, 1, 1, 1]);
  });

  it('propagates upward while ancestors actually grow', () => {
    const root = new OctreeCell();
    root.setAabbLoose(0, 0, 0, 1, 1, 1);
    const mid = new OctreeCell(root);
    mid.setAabbLoose(0, 0, 0, 10, 10, 10);
    const leaf = new OctreeCell(mid);
    leaf.expandsAabbLoose(-5, 2, 2, 3, 3, 3);
    assert.deepEqual(leaf._aabbLoose, [-5, 2, 2, 3, 3, 3]);
    assert.deepEqual(mid._aabbLoose, [-5, 0, 0, 10, 10, 10]);
    assert.deepEqual(root._aabbLoose, [-5, 0, 0, 3, 3, 3]);
  });
});
