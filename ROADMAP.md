# Дорожная карта SculptGL

Краткосрочные приоритеты и долгосрочные направления. Детали аудита,
метрик «было/стало» и обоснований — в [`docs/IMPROVEMENTS.md`](docs/IMPROVEMENTS.md);
история изменений — в [`CHANGELOG.md`](CHANGELOG.md). Каждый пункт
обычно оформляется отдельным PR с проверкой сборкой/тестами.

## Сейчас

- **PR #1** (`arena/1b220892-sculptgl` → `master`): модернизация проекта
  (см. «Готово» ниже). После ревью и мержа — первый релизный тег.

## Дальше: приоритеты

### Релизная готовность

- [ ] Включить CI: добавить `.github/workflows/ci.yml` (YAML готов в PR #1;
      нужен `workflows` permission у GitHub-подключения или ручное добавление
      файла) — build×lint×unit×e2e×standalone на матрице Node.
- [x] Первый реальный прогон `test:e2e`: все 3 спека зелёные локально
      (SwiftShader, кастомный Chromium через `PLAYWRIGHT_CHROMIUM_EXECUTABLE`
      из @sparticuz/chromium). В CI прогон — после включения CI.
- [ ] Проверить `npm run standalone` (упаковка Electron x64) на обычной
      машине — в песочнице CDN Electron закрыт. Частично: найден и исправлен
      баг API @electron/packager v20 (`{ packager }` вместо функции);
      buildElectron и старт packager проходят, скачивание дистрибутива
      Electron блокируется сетью песочницы.
- [ ] Теги версий и артефакт сборки из CI (zip `app/`). Подготовлено:
      версия bumpнута до 1.0.0 в PR #1 (package.json + lockfile,
      CHANGELOG заморожен в [1.0.0]); осталось поставить git-тег
      после мерджа и настроить CI-артефакт.

### Производительность

- [x] Ремешинг в Web Worker: `Remesh.remeshAsync` — воксель-вычисление
      (`RemeshCompute`: voxelize → flood-fill → MC/SurfaceNets) в воркере
      по переданным буферам; подготовка (hole filling/UV) и сборка меша
      остаются в главном потоке; при недоступности/ошибке воркера —
      синхронный фолбэк. GUI-диспатч асинхронный (+guard от повторов).
- [x] Ленивая загрузка локалей: английский в главном бандле (фолбэк),
      остальные 9 языков — отдельные webpack-чанки по запросу
      (`GuiTR.loadLanguage`); `Scene.start` ждёт выбранную локаль перед
      построением GUI, смена языка в меню грузит чанк перед перестройкой.
      Сбой загрузки чанка → английский UI без ошибок.
- [x] Профилирование рендера больших мешей и RTT-проходов (контур/FXAA):
      добавлен FrameProfiler (`?profile` — HUD + `window.__frameProfiler`;
      GPU timer queries с фолбэком на CPU). Baseline (SwiftShader, 800×600):
      CPU-сабмит ≤2.3 мс даже на 328k tris (узкого места в JS нет);
      GPU: opaque масштабируется с геометрией, contour ≈ ½ opaque,
      contourComposite/merge/FXAA постоянны (~18/9/16 мс софтварно).

### Поддерживаемость

- [x] Разделение `src/mesh/Mesh.js` завершено: выделены `MeshRingsInit`,
      `MeshNeighborhoodQuery`, `MeshNormals`, `VertexCacheOptimize`
      (Tipsy) и `MeshOctree`
      (октаэдр), `MeshDrawArrays` (DA-буферы), `MeshWireframe`
      (рёбра/wireframe), `MeshDuplicates` (UV-дубликаты) и
      `MeshTexCoords` (UV-импорт), `MeshInit` (init/allocate),
      `MeshTransform` (bounds/матрицы), `MeshRender` (шейдер-правила/буферы)
      и `MeshCopy` (copyData/optimize), 2347→787 строк. Mesh — преимущественно
      фасад; Decimation, Subdivision, Picking и Gizmo уже разложены
      (см. «Готово»).
- [x] TODO-шлейф: `HoleFilling.js`, `StateDynamic.js`, `Remesh.js` —
      почистить или завести issues. Готово: в Remesh.js TODO не было;
      в HoleFilling/StateDynamic TODO-комментарии переписаны в точные
      описания текущего поведения (сами оптимизации — настоящий
      advancing-front и local-update — остаются отдельными задачами).
- [ ] По мере касания файлов ужесточать ESLint в `src/` (сейчас warn-only). Первый файл ужесточён до error-уровня:
      `src/gui/GuiFiles.js` (заодно исправлен баг `onerror` → реальный
      обработчик ошибок zip).

### UX и доступность

- [x] Подсказки горячих клавиш в UI: кнопки с реальными шорткатами теперь
      показывают хинт справа (Ctrl+O/I, Ctrl+E, Ctrl+Alt+N, R — поверх
      существовавших Ctrl+Z/Y). Вендорный `BaseContainer.addButton`
      (сайдбар) научился параметру shortcut по аналогии с MenuButton.
      Dual-кнопки камеры (F/T/L/Space) по-прежнему полагаются на подсказки
      в самих лейблах.
- [x] `prefers-reduced-motion`: анимированные движения камеры мгновенно
      переходят в конечное состояние (`CameraAnim.delay`), CSS-транзишны
      отключены медиа-запросом в `app/css/yagui.css`; там же видимый
      `:focus-visible` контур для клавиатурной навигации.
- [x] Клавиатурная доступность виджетов yagui (вендорные патчи):
      топбар-меню фокусируемы и открываются Enter/Space (`:focus-within`
      + клик-тоггл для тача, aria-expanded/haspopup), пункты меню —
      role=menuitem с Enter/Space/Esc; слайдеры — role=slider со
      стрелками/Home/End и синхронным aria-valuenow; пады цвета
      (hue/saturation/alpha) фокусируемы и управляются стрелками
      (попап цвета открывается по :focus-within); aria-label'ы из
      имён виджетов; canvas получил tabindex=0 во всех шаблонах.
      Клавиши в виджетах не протекают в глобальные шорткаты
      (stopPropagation). Известное ограничение: чекбокс с клавиатуры
      (Space на самом input) меняет checked нативно, но колбэк
      виджета не вызывается — давнее поведение, не чинилось здесь.
- [ ] Проверка жестов на реальном тач-устройстве (Pointer Events recognizer).

### Безопасность и хостинг

- [ ] Заголовки CSP на хостинге в дополнение к meta-политике из приложения.
- [x] Локальные шрифты: Open Sans 400/600 (fontsource, OFL) вендорятся в
      `app/fonts/` + `app/css/fonts.css`; Google Fonts убран из шаблонов
      и CSP — приложение полностью офлайн.
- [x] Лимит размера файлов при импорте: 256 МиБ в `SculptGLFiles.readFile`
      (алерт `fileTooLarge` во всех 10 локалях, проверка до чтения; файлы
      по URL через XHR не ограничены — размер там неизвестен заранее).

## Готово (PR #1)

- [x] Сборка на Node 22 (webpack 5.114, `xxhash64`), одна команда dev-запуска.
- [x] Все зависимости подняты до последних мажоров, `npm audit` — 0 уязвимостей.
- [x] Unit-тесты (`node:test`, 755 тест), ESLint, smoke-check, Playwright-спек.
- [x] i18n: паритеты ключей всех локалей форсятся тестом.
- [x] hammerjs → Pointer Events (`TouchGestures`), полифилы удалены.
- [x] Electron-standalone обновлён до Electron 45 (contextIsolation, упаковщик).
- [x] Рендер перенесён с WebGL1 на **WebGL2** (GLSL ES 3.00), проверено в Chromium.
- [x] CSP на всех страницах; yagui вендорнут исходниками (пребилд использовал `eval()`).
- [x] Ленивая загрузка текстур: маткапы и альфы грузятся по требованию,
      окружения — только при выборе PBR (старт: ~470 КБ вместо ~700 КБ).
- [x] `tools/envmap.exe` заменён кросс-платформенным `tools/gen-envmap.mjs`.
- [x] Устойчивость парсеров OBJ/STL/PLY к битым файлам (тесты на malformed-входы).
- [x] Декомпозиция OctreeCell.js (378 → фасад 107 + OctreeBuild 149 +
      OctreeMutate 105 + OctreeQuery 99) под тестами
      (`test/octreecell.test.mjs`): маршрутизация по центрам граней
      с AABB детей, инварианты build, инклюзивная граница sphere-
      запроса, асимметричные границы addFace, ранний стоп
      expandsAabbLoose.
- [x] Декомпозиция Masking.js (361 → фасад + MaskingOps + MaskingExtract)
      под тестами (`test/masking.test.mjs`): falloff-квирки
      (hardness=1 красит всё, hardness=0 ноль на границе радиуса),
      sharpen-снап ≤0.5 → 0, extract-мостики с обрезкой по
      аллокации 3·nbFaces, слои по нормалям ±eps.
- [x] Декомпозиция ImportPLY.js (418 → фасад 47 + Header 200 + Vertex 99 +
      Index 106) под тестами (`test/importply.test.mjs`): дивергенции
      ascii/binary (нулевой хвост vs truncate граней), /255-скейлинг
      целочисленных типов при нетронутых float, отравление offsetOctet
      в бинарном skip элементов, TypeError/RangeError на битых шапках.
- [x] Декомпозиция Primitives.js (350 → фасад 83 + PrimitivesBasic 123 +
      PrimitivesRound 167) под тестами (`test/primitives.test.mjs`):
      post-init массивы генераторов, нулевой хвост вершин куба после
      UV-расширения, вырождение both-singular цилиндра, partial-torus
      крышки, res2=res1.
- [x] Декомпозиция Geometry.js (375 → фасад 77 + GeometryRayTri 294 +
      GeometryPlane 62 + GeometryScreen 31) под расширенными тестами
      (`test/geometry.test.mjs`): все 7 зон Эриксона, эпсилон-поведение
      ray-cast, edge-only тест сферы, NaN на вырожденном сегменте.
- [x] Декомпозиция SculptBase.js (445 → фасад 174 + SculptBaseMath 166 +
      SculptBaseFlow 136 + SculptBaseDynTopo 82) под тестами
      (`test/sculptbase.test.mjs`, 46 тестов): жизненный цикл штриха
      и троттлинг, порядок диспетча makeStroke (dyn-topo раньше
      симметрии), правила лапласиана на рёбрах, маршрутизация
      динамической топологии, mask-фильтры.
- [x] Декомпозиция Remesh.js (481 → фасад 78 + RemeshVoxels 248 +
      RemeshMerge 125 + RemeshPrepare 79) под тестами
      (`test/remesh.test.mjs`): mergeArrays со смещениями и TRI_INDEX,
      оба режима ремеша, выравнивание на world-bounds, сглаживание,
      побочка UV→MATCAP.
- [x] Декомпозиция Scene.js (653 → фасад 307 + SceneMeshes 228 +
      SceneRender 163 + SceneWebGL 95 + SceneBounds 54) под тестами
      (`test/scene.test.mjs`, 39 тестов): машина выбора, порядок
      multipass-рендера, диспетч loadScene, resize/WebGL-проводка,
      композиция start(). Крупных рукописных файлов не осталось.
- [x] Декомпозиция SculptGL.js (461 → фасад 253 + SculptGLDevice 154 +
      SculptGLTouch 132 + SculptGLFiles 48) под тестами
      (`test/sculptgl.test.mjs`, 28 тестов): таблица действий
      кнопка+модификаторы, жизненный цикл wheel-жеста, touch
      pan/pinch/double-tap, рамка сброса камеры. Тестовый загрузчик
      теперь тянет весь граф Scene/Gui под Node (стабы yagui и др.).
- [x] Декомпозиция Reversion.js (580 → драйвер 41 + Topology 239 +
      Data 174 + Tagging 171) под тестами (`test/reversion.test.mjs`):
      round-trip через настоящий MeshResolution.
- [x] Декомпозиция Camera.js (581 → фасад 329 + CameraMatrices 145 +
      CameraControl 140 + CameraAnim 127 + CameraData 47) под тестами
      (`test/camera.test.mjs`, 23 теста): матрицы, project/unproject,
      три режима вращения, пивот, анимации с захваченными фейк-таймерами.
- [x] Декомпозиция Gizmo.js (775 → фасад 260 + GizmoInteraction 110 +
      GizmoEdit 297 +
      GizmoBuild 126 + GizmoFrames 93 + GizmoData 76) под тестами
      (`test/gizmo.test.mjs`): фейковый GL/камера, identity-проекция
      даёт точные числа drag-сессий.
- [x] Декомпозиция Picking.js (524 → фасад 169 + PickingRay 195 +
      PickingSphere 122 + PickingAlphas 111 + PickingAlphaSample 74)
      под расширенными тестами (`test/picking.test.mjs`); реестр альф
      вынесен в модуль с состоянием, фасад реэкспортирует статики.
- [x] Декомпозиция мультирезной Subdivision.js (588 → драйвер 39 +
      Even 184 + Odd 232 + TexCoords 167) под тестами
      (`test/multires.test.mjs`); флаг LINEAR проброшен параметром
      вместо глобали ради отсутствия циклов.
- [x] Декомпозиция динамической Subdivision.js (465 → драйвер 147 +
      Split 241 + Fill 108 + Data 21) под тестами
      (`test/subdivision.test.mjs`).
- [x] Декомпозиция Decimation.js (502 → драйвер 170 + Collapse 207 +
      Delete 151 + Data 18) под характеризационными тестами
      (`test/decimation.test.mjs`).
- [x] Декомпозиция MeshDuplicates.js (98 → фасад-реэкспорт +
      `MeshDuplicatesGeometry` 57 + `MeshDuplicatesColors` 43) под
      тестами (`test/meshduplicates.test.mjs`, пробелы поверх mesh.test).
- [x] Декомпозиция MeshTexCoords.js (129 → фасад-оркестратор 89 +
      `MeshTexCoordsDetect` 67) под тестами (`test/meshtexcoords.test.mjs`).
- [x] Декомпозиция GuiRendering.js (305 → фасад 124 + `GuiRenderingBuild` 71 +
      `GuiRenderingHandlers` 100 + `GuiRenderingFiles` 95 +
      `GuiRenderingSync` 59) под тестами (`test/guirendering.test.mjs`).
- [x] Декомпозиция GuiSculpting.js (301 → фасад 114 + `GuiSculptingBuild` 38 +
      `GuiSculptingTool` 58 + `GuiSculptingAlpha` 45 + `GuiSculptingKeys` 126 +
      `GuiSculptingModal` 55) под тестами (`test/guisculpting.test.mjs`).
- [x] Декомпозиция GuiTopology.js (298 → фасад 104 + `GuiTopologyBuild` 50 +
      `GuiTopologyRemesh` 60 + `GuiTopologyDynamic` 53 + `GuiTopologyMultires` 152)
      под тестами (`test/guitopology.test.mjs`).
- [x] Декомпозиция MeshOctree.js (208 → фасад-реэкспорт +
      `MeshOctreeBuild` 88 + `MeshOctreeUpdate` 115 + `MeshOctreeQuery` 20)
      под тестами (`test/meshoctree.test.mjs`).
- [x] Декомпозиция MeshDrawArrays.js (201 → фасад 21 +
      `MeshDrawArraysUpdate` 149 + `MeshDrawArraysTexCoord` 53) под
      тестами (`test/meshdrawarrays.test.mjs`).
- [x] Декомпозиция MeshWireframe.js (194 → фасад-реэкспорт +
      `MeshEdgesInit` 115 + `MeshWireframeLines` 84) под тестами
      (`test/meshwireframe.test.mjs`).
- [x] Декомпозиция Multimesh.js (235 → фасад 129 + `MultimeshStack` 71 +
      `MultimeshLevels` 100 + `MultimeshRender` 52) под тестами
      (`test/multimesh.test.mjs`).
- [x] Декомпозиция MeshResolution.js (292 → фасад 67 +
      `MeshResolutionTransfer` + `MeshResolutionDetails`) под тестами
      (`test/meshresolution.test.mjs`).
- [x] Декомпозиция VertexCacheOptimize.js (298 → фасад-реэкспорт +
      `VertexCacheScore` + `VertexCachePost` + `VertexCachePre`) под
      тестами (`test/vertexcache.test.mjs`).
- [x] Декомпозиция MeshDynamic.js (323 → фасад + `MeshDynamicInit` +
      `MeshDynamicTopology` + `MeshDynamicResize`) под тестами
      (`test/meshdynamic.test.mjs`).
- [x] Декомпозиция Mesh.js: `MeshRingsInit`, `MeshNeighborhoodQuery`,
      `MeshNormals`, `VertexCacheOptimize`,
      `MeshOctree`, `MeshDrawArrays`, `MeshWireframe`, `MeshDuplicates`,
      `MeshTexCoords`, `MeshInit`, `MeshTransform`, `MeshRender` и
      `MeshCopy` выделены под характеристическими тестами
      (2347 → 787 строк; фасад — конструктор, статики и акцессоры).
- [x] Полная документация: `docs/ARCHITECTURE.md` + `CONTRIBUTING.md`.
