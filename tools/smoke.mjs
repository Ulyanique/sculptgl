// Zero-dependency smoke check for a built SculptGL app/ directory.
//
// The project ships no unit-test suite, so this verifies the minimum
// contract of a build instead: webpack (via CopyWebpackPlugin) produced
// index.html + sculptgl.js + authSuccess.html, the page wires up the
// canvas and bundle, and the bundle actually contains the app.
// Run `npm run build` (or `npm run release`) first; `npm test` aliases here.

import { statSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'app');

let failures = 0;
const check = (label, ok) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) failures += 1;
};

for (const name of ['index.html', 'sculptgl.js', 'boot.js', 'authSuccess.html']) {
  check(`${name} exists in app/`, existsSync(join(appDir, name)));
}

if (failures === 0) {
  const html = readFileSync(join(appDir, 'index.html'), 'utf8');
  const bundle = readFileSync(join(appDir, 'sculptgl.js'), 'utf8');
  const bundleSize = statSync(join(appDir, 'sculptgl.js')).size;

  check('index.html loads sculptgl.js', html.includes('sculptgl.js'));
  check('index.html loads boot.js', html.includes('boot.js'));
  check('index.html declares a Content-Security-Policy', html.includes('Content-Security-Policy'));
  // Production builds minify the HTML and strip attribute quotes (id=canvas).
  check('index.html provides the #canvas element', /id=["']?canvas["'\s>]/.test(html));
  check('index.html provides the #fileopen input', html.includes('fileopen'));
  check(`sculptgl.js is a real bundle (${bundleSize} bytes > 100 kB)`, bundleSize > 100_000);
  check('sculptgl.js exposes the SculptGL app', bundle.includes('SculptGL'));
}

if (failures > 0) {
  console.error(`\nSmoke check failed (${failures}). Run "npm run build" first, then retry.`);
  process.exit(1);
}
console.log('\nSmoke check passed.');
