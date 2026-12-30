import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Geometry from '../src/math3d/Geometry.js';

const closeVec = (actual, expected, eps = 1e-6) => {
  assert.equal(actual.length, expected.length);
  actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < eps, `${v} ≈ ${expected[i]}`));
};

describe('Geometry.normalizedMouse', () => {
  it('maps corners and center to [-1, 1]', () => {
    assert.deepEqual(Geometry.normalizedMouse(0, 0, 100, 200), [-1, 1]);
    assert.deepEqual(Geometry.normalizedMouse(100, 200, 100, 200), [1, -1]);
    assert.deepEqual(Geometry.normalizedMouse(50, 100, 100, 200), [0, 0]);
  });
});

describe('Geometry.mouseOnUnitSphere', () => {
  it('center projects to +Z', () => closeVec(Geometry.mouseOnUnitSphere([0, 0]), [0, 0, 1]));
  it('unit X stays on the sphere', () => closeVec(Geometry.mouseOnUnitSphere([1, 0]), [1, 0, 0]));
  it('outside the disc clamps Z to 0 and normalizes', () =>
    closeVec(Geometry.mouseOnUnitSphere([2, 0]), [1, 0, 0]));
});

describe('Geometry.intersectionRayTriangle', () => {
  const v1 = [0, 0, 0], v2 = [1, 0, 0], v3 = [0, 1, 0];
  it('hits and reports t plus the intersection point', () => {
    const hit = [0, 0, 0];
    const t = Geometry.intersectionRayTriangle([0.25, 0.25, 5], [0, 0, -1], v1, v2, v3, hit);
    assert.equal(t, 5);
    closeVec(hit, [0.25, 0.25, 0]);
  });
  it('misses when the ray points away', () => {
    assert.equal(Geometry.intersectionRayTriangle([0.25, 0.25, 5], [0, 0, 1], v1, v2, v3), -1);
  });
  it('misses when the ray is parallel to the triangle', () => {
    assert.equal(Geometry.intersectionRayTriangle([0.25, 0.25, 5], [1, 0, 0], v1, v2, v3), -1);
  });
});

describe('Geometry.pointInsideTriangle', () => {
  it('centroid is inside, far point is not', () => {
    assert.equal(Geometry.pointInsideTriangle([0.25, 0.25, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0]), true);
    assert.equal(Geometry.pointInsideTriangle([2, 2, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0]), false);
  });
});

describe('Geometry plane helpers', () => {
  it('pointPlaneDistance is signed', () => {
    assert.equal(Geometry.pointPlaneDistance([1, 2, 3], [0, 0, 0], [0, 0, 1]), 3);
    assert.equal(Geometry.pointPlaneDistance([1, 2, -3], [0, 0, 0], [0, 0, 1]), -3);
  });
  it('mirrorPoint reflects across the plane', () => {
    closeVec(Geometry.mirrorPoint([1, 2, 3], [0, 0, 0], [0, 0, 1]), [1, 2, -3]);
  });
  it('distanceSqToSegment clamps to endpoints', () => {
    assert.equal(Geometry.distanceSqToSegment([2, 0, 0], [0, 0, 0], [1, 0, 0]), 1);
    assert.equal(Geometry.distanceSqToSegment([0.5, 1, 0], [0, 0, 0], [1, 0, 0]), 1);
  });
  it('getPerpendicularVector returns a unit vector orthogonal to the input', () => {
    const p = Geometry.getPerpendicularVector([0, 0, 5]);
    const len = Math.hypot(...p);
    assert.ok(Math.abs(len - 1) < 1e-6);
    assert.ok(Math.abs(p[0] * 0 + p[1] * 0 + p[2] * 5) < 1e-6);
  });
});

describe('Geometry.intersectionRayTriangle epsilon behavior', () => {
  const v1 = [0, 0, 0], v2 = [1, 0, 0], v3 = [0, 1, 0];
  it('is two-sided: backface hits report positive t', () => {
    const hit = [0, 0, 0];
    const t = Geometry.intersectionRayTriangle([0.25, 0.25, -5], [0, 0, 1], v1, v2, v3, hit);
    assert.equal(t, 5);
    closeVec(hit, [0.25, 0.25, 0]);
  });
  it('accepts hits exactly on edges (u=0 and u+v=1)', () => {
    assert.equal(Geometry.intersectionRayTriangle([0, 0.25, 5], [0, 0, -1], v1, v2, v3), 5);
    assert.equal(Geometry.intersectionRayTriangle([0.5, 0.5, 5], [0, 0, -1], v1, v2, v3), 5);
  });
  it('favors false positives within 1e-15 barycentric slack, rejects beyond', () => {
    assert.equal(Geometry.intersectionRayTriangle([-1e-16, 0.25, 5], [0, 0, -1], v1, v2, v3), 5);
    assert.equal(Geometry.intersectionRayTriangle([-1e-7, 0.25, 5], [0, 0, -1], v1, v2, v3), -1);
  });
  it('leaves vertInter untouched on miss', () => {
    const hit = [7, 7, 7];
    assert.equal(Geometry.intersectionRayTriangle([2, 2, 5], [0, 0, -1], v1, v2, v3, hit), -1);
    assert.deepEqual(hit, [7, 7, 7]);
  });
  it('Edges variant takes precomputed edges and origin vertex', () => {
    assert.equal(
      Geometry.intersectionRayTriangleEdges([0.25, 0.25, 5], [0, 0, -1], [1, 0, 0], [0, 1, 0], [0, 0, 0]), 5);
    assert.equal(
      Geometry.intersectionRayTriangleEdges([2, 2, 5], [0, 0, -1], [1, 0, 0], [0, 1, 0], [0, 0, 0]), -1);
  });
});

describe('Geometry.distance2PointTriangle Ericson zones', () => {
  const v1 = [0, 0, 0], v2 = [1, 0, 0], v3 = [0, 1, 0];
  const probeZone = (p, a = v1, b = v2, c = v3) => {
    const closest = [0, 0, 0, -1];
    const d2 = Geometry.distance2PointTriangle(p, a, b, c, closest);
    return { d2, closest: closest.slice(0, 3), zone: closest[3] };
  };

  it('zone 0: interior projection', () => {
    const r = probeZone([0.25, 0.25, 2]);
    assert.equal(r.zone, 0);
    assert.equal(r.d2, 4);
    closeVec(r.closest, [0.25, 0.25, 0]);
  });
  it('zone 1: hypotenuse edge', () => {
    const r = probeZone([1, 1, 1]);
    assert.equal(r.zone, 1);
    assert.equal(r.d2, 1.5);
    closeVec(r.closest, [0.5, 0.5, 0]);
  });
  it('zone 5: v1v2 edge side, clamped to v2 at the corner', () => {
    const edge = probeZone([0.5, -1, 0]);
    assert.equal(edge.zone, 5);
    assert.equal(edge.d2, 1);
    closeVec(edge.closest, [0.5, 0, 0]);
    const corner = probeZone([2, -1, 0.5]);
    assert.equal(corner.zone, 5);
    assert.equal(corner.d2, 2.25);
    closeVec(corner.closest, [1, 0, 0]);
  });
  it('zone 3: v1v3 edge side, clamped to v3 at the corner', () => {
    const edge = probeZone([-1, 0.5, 0]);
    assert.equal(edge.zone, 3);
    assert.equal(edge.d2, 1);
    closeVec(edge.closest, [0, 0.5, 0]);
    const corner = probeZone([-1, 2, 0]);
    assert.equal(corner.zone, 3);
    assert.equal(corner.d2, 2);
    closeVec(corner.closest, [0, 1, 0]);
  });
  it('zone 4: v1 vertex region', () => {
    const r = probeZone([-1, -1, 0.5]);
    assert.equal(r.zone, 4);
    assert.equal(r.d2, 2.25);
    closeVec(r.closest, [0, 0, 0]);
  });
  it('zones 2 and 6 on a scalene triangle', () => {
    const a = [0, 0, 0], b = [3, 0, 0], c = [1, 2, 0];
    const z2 = probeZone([-0.5, 4, 0.3], a, b, c);
    assert.equal(z2.zone, 2);
    closeVec(z2.closest, [1, 2, 0]);
    assert.ok(Math.abs(z2.d2 - 6.34) < 1e-9);
    const z6 = probeZone([4, -0.5, 0.3], a, b, c);
    assert.equal(z6.zone, 6);
    closeVec(z6.closest, [3, 0, 0]);
    assert.ok(Math.abs(z6.d2 - 1.34) < 1e-9);
  });
  it('point on vertex and coplanar interior give exactly 0', () => {
    assert.equal(probeZone([0, 0, 0]).d2, 0);
    const r = probeZone([0.25, 0.25, 0]);
    assert.equal(r.d2, 0);
    assert.equal(r.zone, 0);
  });
  it('works without the closest out-param; Edges variant matches', () => {
    assert.equal(Geometry.distance2PointTriangle([0.25, 0.25, 2], v1, v2, v3), 4);
    const closest = [0, 0, 0, -1];
    const d2 = Geometry.distance2PointTriangleEdges([0.25, 0.25, 2], [1, 0, 0], [0, 1, 0], [0, 0, 0], 1, 0, 1, closest);
    assert.equal(d2, 4);
    assert.equal(closest[3], 0);
  });
});

describe('Geometry triangle/sphere and segment quirks', () => {
  const v1 = [0, 0, 0], v2 = [1, 0, 0], v3 = [0, 1, 0];
  it('triangleInsideSphere only tests EDGES, not the face interior', () => {
    // center projects inside the triangle but is 0.25 away from every edge
    assert.equal(Geometry.triangleInsideSphere([0.25, 0.25, 0], 0.01, v1, v2, v3), false);
    assert.equal(Geometry.triangleInsideSphere([0.25, 0.25, 0], 0.07, v1, v2, v3), true);
  });
  it('triangleInsideSphere is strict: distance² == radiusSq does not count', () => {
    // distance² from (0.25,0.25,0) to the v1v2/v1v3 edges is exactly 0.0625
    assert.equal(Geometry.triangleInsideSphere([0.25, 0.25, 0], 0.0625, v1, v2, v3), false);
  });
  it('distanceSqToSegment on a degenerate segment returns NaN', () => {
    assert.ok(Number.isNaN(Geometry.distanceSqToSegment([0, 0, 0], v1, v1)));
    assert.ok(Number.isNaN(Geometry.distanceSqToSegment([3, 4, 0], v1, v1)));
  });
  it('pointInsideTriangle accepts centroid (generic too), edge midpoints and vertices', () => {
    assert.equal(Geometry.pointInsideTriangle([2 / 3, 2 / 3, 0], [0, 0, 0], [2, 0, 0], [0, 2, 0]), true);
    assert.equal(Geometry.pointInsideTriangle([0.5, 0, 0], v1, v2, v3), true);
    assert.equal(Geometry.pointInsideTriangle([0, 0, 0], v1, v2, v3), true);
    assert.equal(Geometry.pointInsideTriangle([0.6, 0.6, 0], v1, v2, v3), false);
  });
});

describe('Geometry 2d/screen helpers', () => {
  it('signedAngle2d sign convention and scale invariance', () => {
    const near = (x, y) => Math.abs(x - y) < 1e-6;
    assert.ok(near(Geometry.signedAngle2d([1, 0], [0, 1]), Math.PI / 2));
    assert.ok(near(Geometry.signedAngle2d([0, 1], [1, 0]), -Math.PI / 2));
    assert.ok(near(Geometry.signedAngle2d([1, 0], [-1, 0]), Math.PI));
    assert.equal(Geometry.signedAngle2d([1, 1], [1, 1]), 0);
    assert.ok(near(Geometry.signedAngle2d([2, 0], [0, 3]), Math.PI / 2));
  });
  it('mouseOnUnitSphere outside the disc normalizes onto the rim', () => {
    closeVec(Geometry.mouseOnUnitSphere([3, 4]), [0.6, 0.8, 0]);
    closeVec(Geometry.mouseOnUnitSphere([0.5, 0]), [0.5, 0, Math.sqrt(0.75)]);
  });
});

describe('Geometry plane/line helpers', () => {
  it('mirrorPoint mutates and returns the same array; assumes unit normal', () => {
    const v = [1, 2, 3];
    const r = Geometry.mirrorPoint(v, [0, 0, 0], [0, 0, 1]);
    assert.equal(r, v);
    assert.deepEqual(v, [1, 2, -3]);
    const v2 = [1, 2, 3];
    Geometry.mirrorPoint(v2, [0, 0, 0], [0, 0, 2]); // scaled normal: overshoots
    assert.deepEqual(v2, [1, 2, -21]);
  });
  it('vertexOnLine projects onto the infinite line (no clamping)', () => {
    closeVec(Geometry.vertexOnLine([0.5, 1, 0], [0, 0, 0], [1, 0, 0]), [0.5, 0, 0]);
    closeVec(Geometry.vertexOnLine([3, 1, 0], [0, 0, 0], [1, 0, 0]), [3, 0, 0]);
    closeVec(Geometry.vertexOnLine([-2, 5, 5], [0, 0, 0], [1, 0, 0]), [-2, 0, 0]);
  });
  it('intersectLinePlane writes into out and returns it on crossing', () => {
    const out = [9, 9, 9];
    const r = Geometry.intersectLinePlane([0, 0, 1], [0, 0, -1], [0, 0, 0], [0, 0, 1], out);
    assert.equal(r, out);
    closeVec(r, [0, 0, 0]);
  });
  it('intersectLinePlane returns s2 itself when the segment is coparallel', () => {
    const s2 = [2, 0, 1];
    const r = Geometry.intersectLinePlane([0, 0, 1], s2, [0, 0, 0], [0, 0, 1], [9, 9, 9]);
    assert.equal(r, s2);
  });
  it('getPerpendicularVector branch order: x-zero wins, zero vector -> [1,0,0]', () => {
    assert.deepEqual(Geometry.getPerpendicularVector([0, 5, 0]), [1, 0, 0]);
    assert.deepEqual(Geometry.getPerpendicularVector([1, 0, 5]), [0, 1, 0]);
    assert.deepEqual(Geometry.getPerpendicularVector([1, 5, 0]), [0, 0, 1]);
    assert.deepEqual(Geometry.getPerpendicularVector([0, 0, 0]), [1, 0, 0]);
    closeVec(Geometry.getPerpendicularVector([1, 2, 3]),
      [0.5773502691896258, 0.5773502691896258, -0.5773502691896258], 1e-6);
  });
});
