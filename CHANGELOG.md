# Changelog

All notable changes to SculptGL are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Fixed

- Build on Node ≥ 17 (OpenSSL 3): webpack upgraded and switched to
  `xxhash64` hashing (`ERR_OSSL_EVP_UNSUPPORTED` previously broke every build).
- STL importer crashed on files shorter than the 84-byte binary preamble;
  PLY importer crashed on empty/garbage/truncated files. Both now degrade
  to an empty mesh, covered by malformed-input tests.
- Sketchfab OAuth `redirect_uri` in the dev page is now resolved with
  `new URL(...)` instead of string concatenation (broke with query/hash URLs).
- Missing translation keys (`remesh*MC`, `sceneDelete`, …) in 6 locales,
  which silently fell back to English.

### Added

- One-command dev server: `npm run dev` (webpack watch + HTTP server).
- Test suite: unit tests on `node:test` (geometry, utils, OBJ/STL/PLY
  round-trips, gestures, Picking, i18n parity, malformed inputs),
  a build smoke check, and a Playwright e2e spec (requires a one-time
  `npx playwright install chromium`).
- ESLint flat config (strict for new code, warn-only for legacy `src/`).
- `browserslist` target for `@babel/preset-env` (release bundle −18%).
- This changelog.

### Changed

- Migrated rendering from WebGL1 to **WebGL2** (GLSL ES 3.00): all shaders
  converted (`attribute`→`in`, `varying`→`in`/`out`, `texture2D`→`texture`,
  explicit `layout(location = 0) out vec4 pc_fragColor;`), derivatives are
  core now, core uint indices / half-float caps synthesized in WebGLCaps,
  float RTT textures use sized internalformats. Verified in headless
  Chromium (SwiftShader): default render is pixel-identical to the WebGL1
  build; PBR/Normal/UV/Matcap materials, env backgrounds, paint stroke and
  wireframe mode all compile and render with no GL warnings.

- Canonical package manager is now npm (`package-lock.json`); the drifted
  yarn/pnpm lockfiles were removed.
- `hammerjs` replaced with a Pointer Events recognizer
  (`src/misc/TouchGestures.js`); requires Safari ≥ 13.
- Electron standalone upgraded from Electron 11 / `electron-packager` to
  Electron 45 / `@electron/packager`, with modernized `main.js`
  (`app.whenReady`, `loadFile`, explicit `webPreferences`); the vendored
  `electron-window-state` copy was replaced by the npm package.
  (`ia32` Windows builds are no longer published by Electron ≥ 44.)
- Ancient-browser polyfills removed (covered by the browserslist target).
- `npm audit`: 37 vulnerabilities → 0.
- Dead `webad` build variant removed; `.jshintrc` removed (ESLint instead).
- Viewport meta tag and canvas `aria-label` added to the HTML templates.
