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
