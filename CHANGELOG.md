# Changelog

All notable changes to SculptGL are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Remeshing now runs asynchronously: the voxel compute stage
  (voxelize → flood-fill → Marching Cubes / Surface Nets) executes in a
  Web Worker over transferred buffers (`src/worker/remeshWorker.js`,
  `src/editing/RemeshCompute.js`, `Remesh.remeshAsync`), keeping the UI
  responsive during remesh. Mesh preparation (hole filling, UV shader
  switch) and final mesh construction stay on the main thread; any
  worker failure silently falls back to the synchronous compute.
  Covered by `test/remeshworker.test.mjs` (bit-identical results vs the
  synchronous path) and a live browser probe (worker chunk loads and
  completes a remesh started from the R-key shortcut).
- Locales now load lazily: English stays bundled as the fallback and
  the other nine languages are separate webpack chunks fetched on
  demand (`GuiTR.loadLanguage`). `Scene.start` waits for the selected
  locale before building the GUI (first paint already localized);
  switching language in the menu loads the chunk before rebuilding.
  A failed chunk load degrades to English UI without errors.
  Covered by `test/guitr.test.mjs` and a browser probe (default load
  fetches no locale chunks; `?language=russian` fetches exactly one
  and renders Russian; blocked chunk → English fallback, no page
  errors).
- Added a render frame profiler (`src/render/FrameProfiler.js`): open
  the app with `?profile` for a HUD chip (cadence fps + per-pass ms for
  matrices/contour/opaque/transparent/contour-composite/merge/FXAA/
  gizmo) and `window.__frameProfiler.snapshot()` for scripts. Passes
  are measured with GPU timer queries when
  `EXT_disjoint_timer_query_webgl2` is available (marked `*` in the
  HUD), falling back to CPU submit times; disabled by default at
  negligible overhead. Baseline findings (SwiftShader software GL,
  800×600): JS submit stays ≤2.3 ms even at 328k triangles (no CPU
  bottleneck to fix); GPU time is dominated by the opaque pass
  (scales with geometry), the contour flat re-render (~half of
  opaque), and constant fullscreen merge/FXAA/contour-composite
  passes. Covered by `test/frameprofiler.test.mjs` and a browser
  probe across mesh sizes with/without the contour pass.
- Keyboard accessibility for the vendored yagui widgets (minimal
  patches in `lib/yagui/`, behavior-preserving for mouse users):
  topbar menus are focusable triggers (`aria-haspopup`/`expanded`,
  Enter/Space toggles, CSS `:focus-within` opens while tabbing
  through items, click-toggle for touch), menu rows are
  `role=menuitem` activated by Enter/Space (Escape blurs), sliders
  gained `role=slider` with arrow/Home/End keys and synced
  `aria-valuenow`, color pads (hue/saturation/alpha) are focusable
  and arrow-operable (the popup now also opens on `:focus-within`
  instead of hover only), container widgets label their controls
  from their names, buttons are `type=button`, and the canvas
  became focusable (`tabindex=0` in all page templates). Widget
  keys stop propagation so global sculpting shortcuts don't fire
  while adjusting a control. Covered by `test/yagui.test.mjs` and
  a browser probe (keyboard-opened topbar menu, Tab into items).

## [1.0.0] - 2026-12-29

### Fixed

- Zip export passed the bare global `onerror` (null in the browser) as the
  zip.js error callback; it now passes a real handler that logs the error
  (`src/gui/GuiFiles.js`, covered by `test/guifiles.test.mjs`).
- Build on Node ≥ 17 (OpenSSL 3): webpack upgraded and switched to
  `xxhash64` hashing (`ERR_OSSL_EVP_UNSUPPORTED` previously broke every build).
- STL importer crashed on files shorter than the 84-byte binary preamble;
  PLY importer crashed on empty/garbage/truncated files. Both now degrade
  to an empty mesh, covered by malformed-input tests.
- Sketchfab OAuth `redirect_uri` in the dev page is now resolved with
  `new URL(...)` instead of string concatenation (broke with query/hash URLs).
- Missing translation keys (`remesh*MC`, `sceneDelete`, …) in 6 locales,
  which silently fell back to English.
- `npm run standalone` crashed immediately (`packager is not a function`):
  @electron/packager v20 exports `{ packager }` instead of a bare function;
  `standalone/buildStandalone.js` updated.

### Changed

- Playwright config accepts `PLAYWRIGHT_CHROMIUM_EXECUTABLE`, so e2e can run
  against a custom/system Chromium (e.g. `@sparticuz/chromium`) where
  `playwright install` cannot download browsers. All 3 e2e specs pass
  locally (headless SwiftShader WebGL2).
- Open Sans (400/600) is now vendored locally (`app/fonts/` +
  `app/css/fonts.css`, from `@fontsource/open-sans`, OFL) instead of
  loading from Google Fonts in all three page templates; the CSP meta
  policies no longer allow `fonts.googleapis.com` / `fonts.gstatic.com`.
  The app now runs fully offline, including under the Electron shell.

### Added

- Keyboard shortcut hints are now shown on the buttons that have them
  (Import Ctrl+O/I, Export OBJ Ctrl+E, Clear scene Ctrl+Alt+N, Voxel
  remesh R — in addition to the existing Undo/Redo Ctrl+Z/Y). The vendored
  yagui `BaseContainer.addButton` learned the optional shortcut argument
  (sidebar panels), mirroring `MenuButton`.
- Full project documentation: `docs/ARCHITECTURE.md` (module map, render and
  sculpting pipelines, decomposition status, test coverage map) and
  `CONTRIBUTING.md` (setup, commands, style/testing rules).
- Unit tests for mesh topology (`test/mesh.test.mjs`: rings, neighborhood
  expansion, normals, cache-optimization invariants, octree collect/update
  invariants) and marching cubes (`test/marchingcubes.test.mjs`: closed
  manifold sphere, Euler = 2). Suite total: 185 tests; the input
  layer (`test/sculptgl.test.mjs`: device action table, wheel burst
  lifecycle, touch pinch/pan/double-tap, camera reset framing) brings
  the total to 212 tests; `Scene` characterization
  (`test/scene.test.mjs`: selection, multipass draw order, loadScene
  dispatch, resize/WebGL wiring) brings it to 251 tests; Remesh
  characterization (`test/remesh.test.mjs`: mergeArrays offsets and
  TRI_INDEX handling, both remesh modes, alignment, smoothing)
  brings it to 266 tests; SculptBase characterization
  (`test/sculptbase.test.mjs`: stroke lifecycle/throttling, picking
  dispatch order, laplacian smoothing rules, dynamic-topology
  routing, mask filters) brings it to 312 tests; extended Geometry
  characterization (Ericson zones, ray-cast epsilon behavior,
  plane/line quirks) brings it to 336 tests; OctreeCell
  characterization (center routing, build invariants, query
  boundary semantics, pruning) brings it to 359 tests; Masking
  characterization (paint falloff quirks, blur/sharpen/clear/invert
  state patterns, extract mirroring/bridges/capacity truncation)
  brings it to 395 tests; ImportPLY characterization (ascii/binary
  divergences, binary-skip offset poisoning, malformed-header
  throws) brings it to 421 tests; Primitives characterization
  (generator counts/sets/faces, cube UV zero-tail, singular-cap
  degeneracies) brings it to 447 tests; Mesh core characterization
  (init pipeline, counts, transform/bounds, render-config rules,
  copy/optimize) brings it to 487 tests; MeshNeighborhood
  characterization (ring orders, expansion order, quad-normal
  formula, array-ring branch) brings it to 505 tests.
  MeshDynamic characterization (quad→triangle conversion, JS-array
  rings, on-edge quirks, wireframe allocation, resize hysteresis)
  brings it to 525 tests.
  VertexCache characterization (Tipsy permutations pinned exactly,
  pre-transform first-use remap, UV lockstep, NaN empty scores)
  brings it to 539 tests.
  MeshResolution characterization (partial-subdivision mapping modes,
  detail-vector analysis/synthesis, lower/higher round-trip drift < 1e-6)
  brings it to 555 tests.
  Gizmo facade characterization (ctor state, mouse dispatch order,
  argument-ignoring quirks in _createCircle/_computeCenterGizmo)
  brings it to 562 tests.
  Multimesh characterization (level stack ops, navigation guards,
  low-render index rules, RENDER_HINT dispatch matrix)
  brings it to 584 tests.
  MeshWireframe characterization (face->edge ids pinned, 255-clamped
  use counts, stale wireframe cache, draw-arrays corner indices)
  brings it to 595 tests.
  MeshDrawArrays characterization (soup expansion values, partial-update
  staleness, texcoord *3-stride NaN quirk) brings it to 604 tests.
  MeshOctree characterization (root AABB margins/thickness, leaf
  loose expansion, balance FLAG, fan leaf accounting) brings it to
  616 tests.
  MeshTexCoords characterization (UV seam duplicate layout, in-place
  integrity repair, length-mismatch early return) brings it to 623 tests.
  MeshDuplicates gap characterization (two-duplicate vertex mirroring,
  full colors-only sync, mixed partial lists) brings it to 628 tests.
  GuiRendering characterization (menu construction, shader handlers with
  the UV warning quirk, per-shader visibility matrix, UV/matcap file
  imports, wireframe key) brings it to 646 tests.
  GuiSculpting characterization (tool switching visibility, Shift/Ctrl/Alt
  modifier overrides with restore-on-release, modal radius/intensity
  gestures, picker/negative/delete keys, alpha import) brings it to
  673 tests.
  GuiTopology characterization (multires level ops + alerts, resolution
  slider enable matrix, static<->dynamic conversion, remesh dispatch
  with stubbed remesher, R-key) brings it to 701 tests.
  Import size limit (256 MiB cap in SculptGLFiles.readFile with localized
  alert, checked before any FileReader read) brings it to 712 tests.
  GuiFiles zip-save fix (bare `onerror` global replaced with a real error
  handler; that file tightened to error-level ESLint) brings it to
  714 tests.
  Accessibility: `prefers-reduced-motion` honored by camera animations
  (instant jump via CameraAnim.delay) and CSS transitions, plus a visible
  `:focus-visible` outline; brings it to 717 tests.
  Keyboard shortcut hints on menu buttons (CTRL+O/I, CTRL+E, CTRL+ALT+N,
  R) incl. a vendored yagui BaseContainer patch; brings it to 721 tests.

### Added

- One-command dev server: `npm run dev` (webpack watch + HTTP server).
- Test suite: unit tests on `node:test` (geometry, utils, OBJ/STL/PLY
  round-trips, gestures, Picking, i18n parity, malformed inputs),
  a build smoke check, and a Playwright e2e spec (requires a one-time
  `npx playwright install chromium`).
- ESLint flat config (strict for new code, warn-only for legacy `src/`).
- `browserslist` target for `@babel/preset-env` (release bundle −18%).
- Startup payload trimmed: builtin matcaps and alpha textures now load
  lazily on first use instead of preloading at boot (only the default
  matcap is fetched at startup). Verified by network capture in headless
  Chromium: startup transfers drop from ~700 KB to ~470 KB (release).
- `tools/gen-envmap.mjs`: zero-dependency Node replacement for the old
  `envmap.exe` (4.5 MB Windows binary, removed from git). Converts a
  Radiance HDR equirect into the octahedral LogLuv atlas PNG + SH
  coefficients the PBR shader consumes; covered by unit tests
  (`test/envmap.test.mjs`).
- This changelog.

### Added

- Content-Security-Policy (`<meta>`) on all pages: `script-src 'self'`,
  `style-src`/`font-src` only Google Fonts, `connect-src` limited to
  Sketchfab/Materialise APIs (plus Google Analytics on the website build).
  The inline boot script moved to `tools/boot.js`; inline event handlers
  and styles removed. Verified in headless Chromium for both dev and
  release builds: zero console errors, rendering/GUI/paint unaffected.

### Changed

- Migrated rendering from WebGL1 to **WebGL2** (GLSL ES 3.00): all shaders
  converted (`attribute`→`in`, `varying`→`in`/`out`, `texture2D`→`texture`,
  explicit `layout(location = 0) out vec4 pc_fragColor;`), derivatives are
  core now, core uint indices / half-float caps synthesized in WebGLCaps,
  float RTT textures use sized internalformats. Verified in headless
  Chromium (SwiftShader): default render is pixel-identical to the WebGL1
  build; PBR/Normal/UV/Matcap materials, env backgrounds, paint stroke and
  wireframe mode all compile and render with no GL warnings.

- `yagui` is now vendored from its npm sources (`lib/yagui/`) instead of
  the prebuilt `build/yagui.js`, whose modules are wrapped in `eval()` —
  blocked by the new CSP. One-line CSP patch in `containers/Topbar.js`
  (property handler instead of an inline `onclick` attribute). The
  `yagui` npm dependency was removed; release bundle shrank 444→430 KiB.
- Dev webpack devtool switched from `eval-cheap-module-source-map` to
  `cheap-module-source-map` (external maps; CSP forbids `eval`).

- `Mesh.js` decomposed (2347 → 1019 lines): neighborhood/ring topology moved
  to `src/mesh/MeshRingsInit.js` et al., vertex-cache optimization to
  `src/mesh/VertexCacheOptimize.js`, octree maintenance to
  `src/mesh/MeshOctree.js`, draw-arrays buffers to
  `src/mesh/MeshDrawArrays.js`, edges/wireframe to
  `src/mesh/MeshWireframe.js`, UV-seam duplicates to
  `src/mesh/MeshDuplicates.js`, UV import to `src/mesh/MeshTexCoords.js`;
  Mesh methods delegate with unchanged signatures.

- `Decimation.js` decomposed (502 → 170-line driver plus
  `DecimationCollapse.js`, `DecimationDelete.js`, `DecimationData.js`
  holding the shared DecData singleton); covered by new
  characterization tests (`test/decimation.test.mjs`).
- Dynamic `Subdivision.js` decomposed (465 → 147-line driver plus
  `SubdivisionSplit.js`, `SubdivisionFill.js`, `SubdivisionData.js`);
  covered by new characterization tests (`test/subdivision.test.mjs`).
- Multiresolution `editing/Subdivision.js` decomposed (588 → 39-line
  driver plus `SubdivisionEven.js`, `SubdivisionOdd.js`,
  `SubdivisionTexCoords.js`); covered by new characterization tests
  (`test/multires.test.mjs`).
- `Picking.js` decomposed (524 → 169-line facade plus `PickingRay.js`,
  `PickingSphere.js`, `PickingAlphaSample.js`, `PickingAlphas.js`);
  picking tests extended to sphere selection, normals, mouse
  intersection and alpha sampling.
- `Gizmo.js` decomposed (775 → facade plus `GizmoData.js`,
  `GizmoBuild.js`, `GizmoFrames.js`, `GizmoEdit.js`); covered by new
  characterization tests (`test/gizmo.test.mjs`) including drag
  sessions for translate/rotate/scale/plane.
- `Camera.js` decomposed (581 → facade plus `CameraMatrices.js`,
  `CameraControl.js`, `CameraAnim.js`, `CameraData.js`); covered by
  new characterization tests (`test/camera.test.mjs`). Extraction
  keeps facade dispatch for every sibling call (including the timer
  delay and `.bind(this)` sites) so instance overrides behave as
  before.
- `Reversion.js` decomposed (580 → 41-line driver plus
  `ReversionTagging.js`, `ReversionTopology.js`, `ReversionData.js`);
  covered by new characterization tests (`test/reversion.test.mjs`).
- `SculptGL.js` decomposed (461 → 253-line facade plus
  `SculptGLDevice.js`, `SculptGLTouch.js`, `SculptGLFiles.js`);
  covered by new characterization tests (`test/sculptgl.test.mjs`).
  The test loader now resolves the full Scene/Gui module graph under
  Node (yagui/sketchfab/zip/file-saver stubs); modules receive the
  app instance explicitly and dispatch back through the facade.
- `OctreeCell.js` decomposed (378 → 107-line facade plus
  `OctreeBuild.js`, `OctreeQuery.js`, `OctreeMutate.js`); covered by
  new characterization tests (`test/octreecell.test.mjs`). The shared
  traversal `STACK` and child construction stay on the facade
  (runtime-only import cycle from the build module).
- `Geometry.js` decomposed (375 → 77-line namespace facade plus
  `GeometryRayTri.js`, `GeometryPlane.js`, `GeometryScreen.js`);
  characterization in `test/geometry.test.mjs` extended with all
  point-triangle distance zones and ray-cast epsilon edges. The
  IIFE scratch vectors are now module-level (same semantics).
- `SculptBase.js` decomposed (445 → 174-line facade class plus
  `SculptBaseFlow.js`, `SculptBaseMath.js`, `SculptBaseDynTopo.js`);
  covered by new characterization tests (`test/sculptbase.test.mjs`).
  All sibling calls dispatch through the tool instance, so subclass
  `stroke()` overrides and `super.*` calls (e.g. Paint) behave as before.
- `Remesh.js` decomposed (481 → 78-line namespace facade/driver plus
  `RemeshVoxels.js`, `RemeshMerge.js`, `RemeshPrepare.js`); covered by
  new characterization tests (`test/remesh.test.mjs`). The mutable
  `Remesh.RESOLUTION/BLOCK/SMOOTHING` statics stay on the facade
  object (GUI-bound); `createVoxelData` now takes resolution explicitly.
- `Scene.js` decomposed (653 → 307-line facade plus
  `SceneMeshes.js`, `SceneRender.js`, `SceneWebGL.js`,
  `SceneBounds.js`); covered by new characterization tests
  (`test/scene.test.mjs`). The last large handwritten file is now
  facade-only; `MarchingCubes.js` remains tables plus a thin driver.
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
