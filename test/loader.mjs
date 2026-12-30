// Node ESM loader hooks for running the webpack-built sources under
// `node --test` without a bundler.
//
// webpack resolves bare specifiers via resolve.modules = [src, lib,
// node_modules] and inlines .glsl files as strings (raw-loader /
// asset/source). This loader mirrors exactly that behavior, plus forces
// gl-matrix's ESM build (its package main is CJS, which hides the named
// exports the sources import).

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = path.join(root, 'src');
const libRoot = path.join(root, 'lib');
const srcUrl = pathToFileURL(srcRoot).href;
const libUrl = pathToFileURL(libRoot).href;

export async function resolve(specifier, context, next) {
  if (specifier === 'gl-matrix') {
    const esm = path.join(root, 'node_modules/gl-matrix/esm/index.js');
    return { url: pathToFileURL(esm).href, shortCircuit: true };
  }
  if (specifier === 'yagui') {
    // mirror the webpack alias (vendored sources, not the npm prebuild)
    return { url: pathToFileURL(path.join(libRoot, 'yagui/yagui.js')).href, shortCircuit: true };
  }
  const isBare = !specifier.startsWith('.') && !specifier.startsWith('/')
    && !specifier.startsWith('node:') && !specifier.startsWith('file:');
  if (isBare) {
    for (const base of [srcRoot, libRoot, path.join(libRoot, 'yagui')]) {
      for (const candidate of [specifier, `${specifier}.js`, `${specifier}.glsl`]) {
        const file = path.join(base, candidate);
        if (existsSync(file)) {
          return { url: pathToFileURL(file).href, shortCircuit: true };
        }
      }
    }
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.includes('file-saver')) {
    // CJS/UMD package without detectable named ESM export under Node
    // (webpack interop provides it); only used on file-save paths.
    return { format: 'module', source: 'export const saveAs = () => {}; export default { saveAs };', shortCircuit: true };
  }
  if (url.endsWith('/zip.js')) {
    // zip.js is a UMD global script in lib/ (webpack interop provides
    // the named `zip` export); only touched on zip export paths.
    return { format: 'module', source: 'export const zip = { createWriter() {}, createReader() {}, createTextWriter() {}, createReadableWriter() {} };', shortCircuit: true };
  }
  if (url.includes('sketchfab-oauth2')) {
    // UMD vendor script (no ESM default); the app only constructs it
    // on Sketchfab export, which tests never trigger.
    return { format: 'module', source: 'export default class SketchfabOAuth2Stub {}', shortCircuit: true };
  }
  if (url.endsWith('/lib/yagui/yagui.js')) {
    // The real yagui graph touches document.styleSheets at import
    // time; tests never construct the GUI, so a stub GuiMain keeps
    // the module graph loadable under Node.
    return { format: 'module', source: 'class GuiMainStub { constructor() {} } export default { GuiMain: GuiMainStub };', shortCircuit: true };
  }
  const isAppSource = url.startsWith(srcUrl) || url.startsWith(libUrl);
  const isGlMatrixEsm = url.includes('gl-matrix/esm/');
  if (isAppSource || isGlMatrixEsm) {
    const source = await readFile(fileURLToPath(url), 'utf8');
    if (url.endsWith('.glsl')) {
      return {
        format: 'module',
        source: `export default ${JSON.stringify(source)};`,
        shortCircuit: true
      };
    }
    return { format: 'module', source, shortCircuit: true };
  }
  return next(url, context);
}
