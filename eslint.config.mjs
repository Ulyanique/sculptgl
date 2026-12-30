// ESLint flat config — incremental adoption.
//
// New code (tools/, test/, root configs) is linted strictly.
// The legacy src/ tree predates this config (var-era code, browser
// globals injected by lib/ script tags): it is checked with warn-level
// rules so `npm run lint` stays green while problems remain visible.
// Tighten src/ rules file-by-file as it is touched; do NOT mass-fix
// warnings in unrelated files.

const readonly = (names) => Object.fromEntries(names.map((n) => [n, 'readonly']));

const browserGlobals = readonly([
  'window', 'document', 'navigator', 'location', 'console', 'alert',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'requestAnimationFrame', 'cancelAnimationFrame',
  'Blob', 'File', 'FileReader', 'Image', 'Map', 'Set', 'Promise', 'Symbol',
  'Uint8Array', 'Uint16Array', 'Uint32Array', 'Int8Array', 'Int16Array',
  'Int32Array', 'Float32Array', 'Float64Array', 'Uint8ClampedArray',
  'ArrayBuffer', 'DataView', 'TextDecoder', 'TextEncoder', 'URL',
  'HTMLCanvasElement', 'WebGLRenderingContext', 'Date', 'Worker', 'performance'
]);

const nodeGlobals = readonly([
  'console', 'process', 'performance', 'setTimeout', 'clearTimeout', 'setInterval',
  'clearInterval', 'Buffer', '__dirname', '__filename', 'require', 'module',
  'exports', 'URL', 'TextEncoder', 'TextDecoder', 'Blob', 'ArrayBuffer',
  'Uint8Array', 'Uint16Array', 'Uint32Array', 'DataView', 'Event',
  'EventTarget', 'window', 'document', 'queueMicrotask', 'setImmediate'
]);

export default [
  {
    ignores: [
      'node_modules/**',
      'app/**', // built output + static assets
      'lib/**', // vendored zip.js / sketchfab oauth client
      'standalone/**' // electron shell, separate legacy toolchain
    ]
  },
  {
    files: ['src/**/*.js', 'main.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: browserGlobals
    },
    rules: {
      'no-undef': 'warn',
      'no-unused-vars': 'warn',
      'no-redeclare': 'warn',
      'no-empty': 'warn',
      eqeqeq: 'warn'
    }
  },
  {
    // Web Worker entry points (zip deflate workers).
    files: ['src/worker/*.js', 'src/worker/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: readonly(['self', 'addEventListener', 'importScripts', 'postMessage'])
    },
    rules: { 'no-undef': 'error', 'no-unused-vars': 'warn', eqeqeq: 'warn' }
  },
  {
    files: ['tools/**/*.mjs', 'test/**/*.mjs', 'e2e/**/*.mjs', 'playwright.config.mjs', 'eslint.config.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: nodeGlobals
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': 'error',
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error'
    }
  },
  {
    // Browser boot script shipped next to index.html (not bundled).
    files: ['tools/boot.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: browserGlobals
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': 'error',
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error'
    }
  },
  {
    // Files tightened individually (zero warnings under the src/ rules):
    // promote them to errors so regressions fail the lint step.
    files: ['src/gui/GuiFiles.js'],
    rules: {
      'no-undef': 'error',
      'no-unused-vars': 'error',
      'no-redeclare': 'error',
      'no-empty': 'error',
      eqeqeq: 'error'
    }
  },
  {
    // webpack.config.js is CommonJS.
    files: ['webpack.config.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: nodeGlobals
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': 'error',
      eqeqeq: 'error'
    }
  }
];
