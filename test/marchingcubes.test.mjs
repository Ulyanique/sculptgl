// Tests for src/editing/MarchingCubes.js (computeSurface): polygonizing
// a sphere SDF must produce a closed, manifold, sphere-topology mesh.

import './browser-stubs.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import MarchingCubes from '../src/editing/MarchingCubes.js';
import Utils from '../src/misc/Utils.js';

function sphereVoxels(n, center, radius) {
  const count = n * n * n;
  const distanceField = new Float32Array(count);
  const colorField = new Float32Array(count * 3);
  const materialField = new Float32Array(count * 3);
  for (let z = 0; z < n; z += 1) {
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const i = x + y * n + z * n * n;
        const d = Math.hypot(x - center, y - center, z - center);
        distanceField[i] = d - radius;
        colorField[i * 3] = 1;
        colorField[i * 3 + 1] = 0.5;
        colorField[i * 3 + 2] = 0.25;
      }
    }
  }
  return { dims: [n, n, n], distanceField, colorField, materialField };
}

describe('MarchingCubes.computeSurface', () => {
  it('polygonizes a sphere into a closed manifold mesh (Euler = 2)', () => {
    const n = 24;
    const center = (n - 1) / 2;
    const radius = 6;
    const { vertices, faces } = MarchingCubes.computeSurface(sphereVoxels(n, center, radius));

    const nbVerts = vertices.length / 3;
    const nbTris = faces.length / 4;
    assert.ok(nbVerts > 100, `expected a few hundred vertices, got ${nbVerts}`);
    assert.ok(nbTris > 200, `expected a few hundred triangles, got ${nbTris}`);

    // All vertices lie near the sphere; all faces are triangles.
    const edgeCounts = new Map();
    for (let t = 0; t < nbTris; t += 1) {
      const ids = [faces[t * 4], faces[t * 4 + 1], faces[t * 4 + 2]];
      assert.equal(faces[t * 4 + 3], Utils.TRI_INDEX);
      for (let e = 0; e < 3; e += 1) {
        const a = ids[e];
        const b = ids[(e + 1) % 3];
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
      }
    }
    for (let v = 0; v < nbVerts; v += 1) {
      const d = Math.hypot(
        vertices[v * 3] - center,
        vertices[v * 3 + 1] - center,
        vertices[v * 3 + 2] - center
      );
      assert.ok(Math.abs(d - radius) < 1.5, `vertex ${v} at radius ${d}`);
    }

    // Closed manifold: every edge shared by exactly 2 triangles.
    for (const [key, count] of edgeCounts) {
      assert.equal(count, 2, `edge ${key} shared by ${count} triangles`);
    }
    // Euler characteristic of a sphere.
    assert.equal(nbVerts - edgeCounts.size + nbTris, 2);
  });

  it('empty field (all outside) yields no geometry', () => {
    const n = 8;
    const voxels = sphereVoxels(n, 3.5, 1);
    voxels.distanceField.fill(5); // everywhere outside
    const { vertices, faces } = MarchingCubes.computeSurface(voxels);
    assert.equal(vertices.length, 0);
    assert.equal(faces.length, 0);
  });
});
