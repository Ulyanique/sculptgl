import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const trDir = path.join(root, 'src/gui/tr');

const locales = {};
for (const file of readdirSync(trDir).filter((f) => f.endsWith('.js'))) {
  const name = file.replace(/\.js$/, '');
  locales[name] = (await import(path.join(trDir, file))).default;
}
const englishKeys = new Set(Object.keys(locales.english));

describe('translation locales', () => {
  it('english defines the reference key set with string/function values', () => {
    assert.ok(englishKeys.size > 100, `only ${englishKeys.size} keys`);
    for (const [key, value] of Object.entries(locales.english)) {
      assert.ok(typeof value === 'string' || typeof value === 'function', `${key}: ${typeof value}`);
    }
  });

  it('every locale defines exactly the english keys (no missing, no stray)', () => {
    // GuiTR falls back to english for missing keys, so gaps degrade
    // silently to English UI text. This test makes gaps visible instead.
    for (const [name, dict] of Object.entries(locales)) {
      if (name === 'english') continue;
      const keys = new Set(Object.keys(dict));
      const missing = [...englishKeys].filter((k) => !keys.has(k));
      const stray = [...keys].filter((k) => !englishKeys.has(k));
      assert.deepEqual(missing, [], `${name} is missing: ${missing.join(', ')}`);
      assert.deepEqual(stray, [], `${name} has unknown keys: ${stray.join(', ')}`);
    }
  });

  it('every TR(key) referenced in src/ exists in english', () => {
    const referenced = new Set();
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.js')) {
          // Strip comments first: dead code still contains TR('...') calls
          // (e.g. the commented-out torus sliders in GuiScene.js).
          const code = readFileSync(full, 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/^\s*\/\/.*$/gm, '');
          for (const m of code.matchAll(/\bTR\(['"]([A-Za-z0-9_]+)['"]/g)) {
            referenced.add(m[1]);
          }
        }
      }
    };
    walk(path.join(root, 'src'));
    assert.ok(referenced.size > 50, `only scanned ${referenced.size} keys`);
    const unknown = [...referenced].filter((k) => !englishKeys.has(k));
    assert.deepEqual(unknown, [], `TR() keys missing from english: ${unknown.join(', ')}`);
  });
});
