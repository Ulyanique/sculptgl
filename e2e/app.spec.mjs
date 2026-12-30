import assert from 'node:assert/strict';
import { expect, test } from '@playwright/test';

// End-to-end smoke test against the built app served over HTTP.
// A blank/failed WebGL page screenshots to a few KB; the real app
// (GUI panels + shaded 3D scene) is well above the threshold below.

test('loads the app and renders a non-blank scene', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto('/');
  await expect(page).toHaveTitle(/SculptGL/);
  await expect(page.locator('#canvas')).toBeVisible();

  const sculptGLType = await page.evaluate(() => typeof window.SculptGL);
  assert.equal(sculptGLType, 'function');

  // The app renders with a WebGL2 context (GLSL ES 3.00 shaders);
  // SwiftShader provides WebGL2 in headless CI.
  const hasWebGL2 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null;
  });
  assert.equal(hasWebGL2, true, 'WebGL2 context unavailable');

  // Let the initial render present, then screenshot the composited page.
  await page.waitForTimeout(1500);
  const shot = await page.screenshot();
  assert.ok(shot.length > 25_000, `screenshot too small (${shot.length} bytes) — scene likely blank`);
  assert.deepEqual(pageErrors, [], `page errors: ${pageErrors.join('; ')}`);
});

test('sculpting with the mouse changes the rendered scene', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#canvas')).toBeVisible();
  await page.waitForTimeout(1500);

  const before = await page.screenshot();
  const box = await page.locator('#canvas').boundingBox();
  assert.ok(box, 'canvas has no layout box');

  // Drag across the center of the canvas with the default brush tool.
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx - 60, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 60, cy, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);

  const after = await page.screenshot();
  assert.ok(after.length > 25_000, `screenshot too small (${after.length} bytes)`);
  assert.equal(before.equals(after), false, 'scene did not change after a sculpting stroke');
});

test('file-open input is present for OBJ/STL/PLY/SGL imports', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#fileopen')).toHaveCount(1);
});
