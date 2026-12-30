# Архитектура SculptGL

Полная карта кодовой базы: модули, потоки данных, рендер- и
скульптинг-пайплайны, статус декомпозиции. Детали аудита и метрик —
в [`IMPROVEMENTS.md`](IMPROVEMENTS.md), дорожная карта — в
[`../ROADMAP.md`](../ROADMAP.md), команды разработчика — в
[`../CONTRIBUTING.md`](../CONTRIBUTING.md).

## Обзор

SculptGL 0.9.0 — браузерный редактор скульптинга: один webpack-бандл
(`app/sculptgl.js`, точка входа `main.js` → `window.SculptGL`),
WebGL2-рендер с RTT-постобработкой, ~25 тыс. строк JS в `src/`
(110+ модулей), GLSL ES 3.00 шейдеры. Стек: webpack 5 + Babel (только
release), gl-matrix, yagui (GUI, вендорнут исходниками в `lib/yagui/`),
zip.js из `lib/` (экспорт архивов, воркеры). Целевые браузеры —
`browserslist: defaults` (везде WebGL2, Safari ≥ 15).

## Загрузка приложения

1. `tools/index.{dev,release,website}.html` → webpack копирует в
   `app/index.html`; `tools/boot.js` копируется рядом. На странице —
   CSP `<meta>` (script-src 'self' и т.д., см. CONTRIBUTING).
2. `boot.js`: конфиг Sketchfab OAuth, запрет контекстного меню,
   опциональный gtag (только website), по `load` — `new SculptGL().start()`.
3. `SculptGL extends Scene`. `Scene.start()`: initWebGL (контекст
   `webgl2`), SculptManager, Background, RTT-таргеты, грид,
   `initLazyTextures()` (регистрация плейсхолдеров альф; изображения
   маткапов/альф/окружений грузятся по требованию), `gui.initGui()`,
   создание начальной сцены (сфера или модель по `?modelurl=`).

## Рендер-пайплайн

Рендер **по требованию**: `Scene.render()` ставит флаг и планирует
кадр (`_requestRender` → rAF), `applyRender()`:

1. `_drawScene()` — фон (Background, RTT/небо) и все видимые меши
   (сортировка back-to-front для прозрачных), контур — в отдельный RTT.
2. `_rttMerge.render()` — слияние слоёв и декодирование (RGBM/logluv).
3. `_rttOpaque.render()` — FXAA поверх на экране.
4. `SculptManager.postRender()` — оверлей gizmo/превью инструментов.

Профилирование: `?profile` в URL включает `src/render/FrameProfiler.js`
(HUD-чип внизу слева: fps-каденция + мс по зонам matrices/contour/
opaque/transparent/contourComposite/merge/fxaa/gizmo/frame; `*`
означает GPU-замер). Проходы меряются `EXT_disjoint_timer_query_webgl2`
с неблокирующим ридбэком на следующем кадре и фолбэком на CPU-сабмит
(`performance.now`) без расширения; в выключенном состоянии оверхед —
несколько вызовов-функций на кадр. Снимок статы: `__frameProfiler.snapshot()`.

Шейдеры (`src/render/shaders/`, 14 шт + GLSL-чанки в `glsl/`) — GLSL ES
3.00: `ShaderBase.processShader()` инжектит `#version 300 es` и
`layout(location = 0) out vec4 pc_fragColor;`, конверсия
attribute/varying/texture2D сделана механически по стадиям.
`src/render/WebGLCaps.js` — возможности WebGL2 (core uint-индексы,
half-float, sized internalformats для float-RTT). Материалы: PBR
(октаэдрический LogLuv-атлас окружения + SH-освещение), Matcap, Normal,
UV; см. `ShaderLib`.

## Модель меша (ядро)

`src/mesh/Mesh.js` — **фасад** (787 строк после декомпозиции):
публичный API меша, делегирующий в данные и подсистемы. Данные лежат
в трёх контейнерах:

- `MeshData.js` — все typed arrays геометрии/топологии (вершины,
  грани ABCD, кольца, рёбра, UV, DrawArrays-развёртка, октаэдр).
- `RenderData.js` — GL-буферы, материал/шейдер-тип, overrides материала.
- `TransformData.js` — матрицы (MV/MVP/N), центр, симметрия.

Наследники: `meshStatic/MeshStatic.js` (обычный меш),
`dynamic/MeshDynamic.js` (фасад; инициализация/кольца — `MeshDynamicInit.js`,
wireframe/синхронизация треугольников — `MeshDynamicTopology.js`,
переаллокация буферов — `MeshDynamicResize.js`; адаптивная
децимация разложена на `Decimation.js` (драйвер) + `DecimationCollapse.js`
(коллапс/флип рёбер) + `DecimationDelete.js` (компакция) +
`DecimationData.js` (синглтон DecData); сабдивизия разложена аналогично:
`Subdivision.js` (драйвер) + `SubdivisionSplit.js` (детект/сплит рёбер) +
`SubdivisionFill.js` (заделка трещин) + `SubdivisionData.js` (синглтон SubData)), `multiresolution/MeshResolution.js` (фасад; перенос между уровнями —
`MeshResolutionTransfer.js`, detail-векторы — `MeshResolutionDetails.js`;
`Multimesh.js` — фасад стопки уровней + `MultimeshStack.js` +
`MultimeshLevels.js` + `MultimeshRender.js`).

Инициализация (`mesh.init()`):

```
initColorsAndMaterials → allocateArrays → initTopology → updateGeometry → updateCenter
initTopology: initFaceRings → optimize → initEdges → initVertexRings → initRenderTriangles
updateGeometry: updateFacesAabbAndNormal → updateVerticesNormal → updateOctree → (GL: дубликаты, DrawArrays)
```

⚠️ `optimize()` **перемешивает индексы вершин и порядок граней**
(vertex-cache optimization) — код, зависящий от «сырых» id из импорта,
должен учитывать ремаппинг (тесты это проверяют позиционно).

### Декомпозиция Mesh (статус)

Выделено в отдельные модули (функции принимают `mesh`, методы Mesh
делегируют; поведение байт-в-байт прежнее, покрыто тестами):

- `src/mesh/MeshRingsInit.js` — кольца граней/вершин и on-edge флаги;
  `src/mesh/MeshNeighborhoodQuery.js` — расширение окрестностей
  (`expandsVertices/Faces`), `getVerticesFromFaces`,
  `getFacesFromVertices` (typed- и array-представления колец);
  `src/mesh/MeshNormals.js` — нормали вершин, AABB/центры граней.
- `src/mesh/VertexCacheOptimize.js` — фасад-реэкспорт трёх модулей:
  `VertexCacheScore.js` (`computeCacheScore`, ACMR/ACTVR),
  `VertexCachePost.js` (Tipsy post-transform перестановка граней),
  `VertexCachePre.js` (pre-transform компакция/ремап вершин).
- `src/mesh/MeshOctree.js` — фасад-реэкспорт: `MeshOctreeBuild.js`
  (построение октаэдра, `computeAabb`), `MeshOctreeUpdate.js`
  (инкрементальное обновление и балансировка листьев),
  `MeshOctreeQuery.js` (сбор граней по лучу/сфере).
- `src/mesh/MeshDrawArrays.js` — фасад (setAlreadyDrawArrays + реэкспорт):
  `MeshDrawArraysUpdate.js` — неиндексированные (soup) позиции/нормали/
  цвета/материалы по треугольникам; `MeshDrawArraysTexCoord.js` — UV-soup.
- `src/mesh/MeshWireframe.js` — фасад-реэкспорт: `MeshEdgesInit.js`
  (`initEdges`: face→edge id и счётчики инцидентности) и
  `MeshWireframeLines.js` (индексные буферы wireframe в обоих режимах —
  indexed и draw-arrays — с кешем по длине).
- `src/mesh/MeshDuplicates.js` — фасад-реэкспорт синхронизации дубликатов
  вершин UV-швов (`MeshDuplicatesGeometry.js`/`MeshDuplicatesColors.js`):
  UV-швов с оригиналами (геометрия целиком или только цвета/материалы).
- `src/mesh/MeshTexCoords.js` — инициализация UV-данных из OBJ-массивов
  (детект дубликатов швов — `MeshTexCoordsDetect.js`):
  дубликаты швов, ремаппинг facesTexCoord, починка битых UV-индексов.
- `src/gui/GuiRendering.js` — фасад панели Rendering (состояние +
  тонкие делегаты): `GuiRenderingBuild.js` — построение меню yagui,
  `GuiRenderingHandlers.js` — обработчики смены шейдера/маткапа/
  окружения/экспозиции/прозрачности, `GuiRenderingFiles.js` — импорт
  UV-текстуры и маткапов, `GuiRenderingSync.js` — синхронизация
  контролов с текущей сеткой и правила видимости по типу шейдера.
- `src/gui/GuiSculpting.js` — фасад панели Sculpting (состояние +
  тонкие делегаты): `GuiSculptingBuild.js` — построение меню,
  `GuiSculptingTool.js` — переключение инструментов/симметрия,
  `GuiSculptingAlpha.js` — импорт альфа-текстур, `GuiSculptingKeys.js` —
  модификаторы Shift/Ctrl/Alt и диспетчер клавиш, `GuiSculptingModal.js` —
  модальные радиус/интенсивность кисти (мышь).
- `src/gui/GuiTopology.js` — фасад панели Topology (класс
  GuiMultiresolution): `GuiTopologyBuild.js` — построение меню,
  `GuiTopologyRemesh.js` — ремеш (воксель/манфолд) и клавиша R,
  `GuiTopologyDynamic.js` — конверсии static<->dynamic,
  `GuiTopologyMultires.js` — операции над уровнями разрешения.
- `src/mesh/MeshInit.js` — init-пайплайн: цвета/материалы по умолчанию,
  аллокация массивов (UV-ветка с расширением до nbTexCoords),
  триангуляция для рендера (`initRenderTriangles`/`facesToTriangles`).
- `src/mesh/MeshTransform.js` — центр/радиус из loose AABB, world bound,
  предвычисление MV/MVP/N/EN/depth, `normalizeSize`, symmetry origin.
- `src/mesh/MeshRender.js` — правила shader-типа (UV-fallback без UV),
  `getCount`/`getRenderNbVertices`, обновление GL-буферов, `release`, рендер.
- `src/mesh/MeshCopy.js` — `copyData`/`copyTransformData`/`copyRenderConfig`
  и optimize-обёртки над VertexCacheOptimize.

Все поименованные кластеры вынесены; `Mesh.js` — преимущественно фасад
(конструктор, статики, plain-аксессоры полей и тонкие делегации);
дальнейшая декомпозиция Mesh даёт убывающую отдачу. Следующие кандидаты —
вне Mesh (см. watchlist). Правило декомпозиции:
**сначала характеристические тесты на публичный API, потом дословный
перенос, делегирующие методы, проверка в браузере.** Грабли переноса:
мигрируют не только `this.`-доступы, но и голый `this` как аргумент
(`octree.build(this)` → `build(mesh)`), а свободные идентификаторы
(`Utils`, `OctreeCell`) получают импорты в новом модуле — иначе
сборка молчит, падают только тесты.

Семантика, которую важно не сломать (зафиксирована тестами):
нормали вершин — **среднее по инцидентным нормалям граней без
перенормировки** (шейдер нормализует в фрагменте); нормали граней —
ненормализованные кросс-произведения (зависит от площади).

## Скульптинг-пайплайн

- Ввод: `SculptGL` (мышь/планшет/Pointer Events) + `TouchGestures`
  (пан/пинч/дабл-тап для касаний). Pointer-события → `SculptManager`
  → активный инструмент (`src/editing/tools/*`, база `SculptBase`).
- Рейкастинг: `Picking` (октаэдр меша, `intersectionRayMesh`), радиус
  кисти через камеру, альфа-текстура (`getAlpha`, ленивая загрузка).
- Деформация в инструментах помечает затрагиваемые вершины/грани →
  `mesh.updateGeometry(iFaces, iVerts)` обновляет только их (нормали,
  AABB, октаэдр, GL-буферы). Симметрия — через `_xSym` в Picking и
  зеркалирование в `SculptBase`.
- Undo/redo: `src/states/StateManager` + снапшоты по аспектам
  (Geometry, ColorAndMaterial, Dynamic, Multiresolution, AddRemove).

## Ремеш и топология

`Remesh.remesh(meshes, baseMesh, manifold)`: вокселизация →
distance/color/material fields → изоповерхность (`MarchingCubes.
computeSurface` или `SurfaceNets`) → `MeshDynamic` (децимация/
сабдивизия `src/mesh/dynamic/`) → обычный меш. GUI использует
`Remesh.remeshAsync`: подготовка мешей (`RemeshPrepare`: hole filling,
бейк матриц, UV-шейдер) — главный поток, тяжёлое воксель-вычисление
(`RemeshCompute`, воркер-безопасно: plain-массивы + адаптер треугольников
из граней) — Web Worker (`src/worker/remeshWorker.js`, webpack-чанк,
буферы передаются трансфером), сборка/align/сглаживание (`RemeshMerge.
finishMesh`) — главный поток. Любой сбой воркера → синхронный фолбэк
на уже подготовленных мешах; `remesh` синхронный сохранён как есть. Подразделение уровней
мультирезов разложено на `src/editing/Subdivision.js` (драйвер 39 строк) +
`SubdivisionEven.js` (CC-сглаживание исходных вершин) + `SubdivisionOdd.js`
(мидпоинты рёбер/центроиды граней) + `SubdivisionTexCoords.js` (UV-пропагация);
динамическая сабдивизия — `src/mesh/dynamic/Subdivision*.js`. Gizmo разложен:
`src/editing/Gizmo.js` (фасад) + `GizmoData.js`/`GizmoBuild.js`/
`GizmoFrames.js`/`GizmoEdit.js`/`GizmoInteraction.js` — оверлей
трансформаций в пост-рендере.

## Файлы: импорт/экспорт

`src/files/`: Import/Export для OBJ, STL (ascii+binary), PLY
(ascii+binary; 418) — фасад 47 + ImportPLYHeader 200 +
ImportPLYVertex 99 + ImportPLYIndex 106; SGL (родной формат сцены);
сервисные экспорты
Sketchfab/Materialise/Sculpteo (XHR + zip.js воркеры из `app/worker/`).
Парсеры устойчивы к битым входам (malformed-тесты): пустой/мусорный
файл даёт пустой меш вместо исключения.

## GUI и локализация

yagui (вендорнут в `lib/yagui/`; вендорные патчи: CSP в Topbar,
shortcut-подсказки в BaseContainer, клавиатурная доступность —
фокусируемые меню/пункты, slider/color-пады со стрелками, aria-label'ы
и `:focus-within`-открытие меню/попапа цвета в `app/css/yagui.css`).
Панели:
`GuiMain`-контейнер собирает GuiFiles/GuiScene/GuiBackground/
GuiCamera/GuiRendering/GuiSculpting(+Tools)/GuiTopology/GuiMesh/
GuiStates/GuiTablet. Локали — `src/gui/tr/*.js` (10 языков): английский бандлится всегда
(фолбэк), остальные грузятся лениво отдельными webpack-чанками
(`GuiTR.loadLanguage`/`ensureSelected`; `TR()` синхронно отдаёт
английский, пока выбранная локаль не загружена). `Scene.start`
ждёт локаль перед `initGui`, смена языка в `GuiConfig` грузит чанк
перед перестройкой GUI. Паритет ключей между локалями форсится
unit-тестом.

## Ресурсы и ленивая загрузка

`app/` частично трекается (CSS, `resources/` — маткапы/альфы/окружения,
`worker/`, `uv.png`) и частично генерируется webpack'ом
(`index.html`, `sculptgl.js`, `boot.js` — gitignored; `clean` запрещён,
иначе сотрёт трекаемые ассеты). Грабли: `src/worker/*.js` и
`app/worker/*.js` — **ручная синхронизация** (копии в git).

Загрузки по требованию: окружение — при первом PBR-рендере, маткап —
при первом рендере с ним, альфа — при первом мазке. На старте нужен
только дефолтный маткап (id 3). Генерация окружений — `tools/gen-envmap.mjs`
(см. `tools/README.md`). Стартовая передача (release) ~470 КБ.

## Карта тестов

`test/*.test.mjs` (node:test, харнесс: `test/register.mjs` — ESM-loader
с алиасами webpack + `.glsl`-строки, `test/browser-stubs.mjs` — минимум
браузерных глобалок):

| Файл | Покрывает |
| --- | --- |
| `geometry.test.mjs` | `math3d/Geometry` (ядро математики) |
| `utils.test.mjs` | `misc/Utils` |
| `files.test.mjs` | OBJ/STL/PLY round-trip + malformed-входы |
| `importply.test.mjs` | PLY ascii/binary дивергенции, skip-отравление, битые шапки |
| `i18n.test.mjs` | паритет ключей локалей + использование `TR()` |
| `gestures.test.mjs` | `misc/TouchGestures` (12 кейсов) |
| `picking.test.mjs` | пикинг: рейкастинг, сферы (plain+topological), нормали, реестр/сэмплинг альф, mouse-интерсекции |
| `gizmo.test.mjs` | гизмо: маски, построение геометрии, матрицы кадра, drag-сессии translate/rotate/scale/plane, рендер-диспетчер |
| `camera.test.mjs` | камера: матрицы, project/unproject round-trip, режимы вращения, пивот, reset views, delay-машинерия на фейк-таймерах |
| `reversion.test.mjs` | обратная сабдивизия: round-trip куба/тетраэдра, even-mapping, UV-даунсэмплинг, гарды |
| `mesh.test.mjs` | кольца/расширения Mesh, нормали, cache-оптимизация, октаэдр, DA-буферы, рёбра/wireframe, дубликаты UV-швов, UV-импорт |
| `marchingcubes.test.mjs` | изоповерхность сферы: замкнутость, Эйлер=2 |
| `decimation.test.mjs` | адаптивная децимация: инварианты коллапса, гарды detail/mask/falloff |
| `subdivision.test.mjs` | динамическая сабдивизия: манифолдность сплитов, линейные мидпоинты, гарды |
| `multires.test.mjs` | мультирезная сабдивизия: CC-веса, счётчики, UV, partial≡full |
| `envmap.test.mjs` | `tools/gen-envmap`: HDR-парсер, LogLuv, SH, атлас |

E2E: `e2e/app.spec.mjs` (Playwright: загрузка, WebGL2, рендер,
Paint, wireframe). Пробелы покрытия: GUI-Виджеты, инструменты
скульптинга (только через e2e/ручную проверку), GL-рендер (e2e).

## Watchlist декомпозиции

Крупнейшие файлы после Mesh: `worker/deflate.js` (вендорный zip,
не трогать), `editing/MarchingCubes.js`
(680, из них ~600 — таблицы).
Decimation (502)
уже разложен: драйвер 170 + Collapse 207 + Delete 151 + Data 18.
Динамическая Subdivision (465) — так же: драйвер 147 + Split 241 +
Fill 108 + Data 21. Мультирезная Subdivision (588) — драйвер 39 +
Even 184 + Odd 232 + TexCoords 167. Picking (524) — фасад 169 +
PickingRay 195 + PickingSphere 122 + PickingAlphas 111 + Gizmo (775) —
фасад 260 + GizmoInteraction 110 + GizmoEdit 297 + GizmoBuild 152 +
GizmoFrames 93 + GizmoData 76.
Camera (581) — фасад 329 + CameraMatrices 145 + CameraControl 140 +
CameraAnim 127 + CameraData 47. Reversion (580) — драйвер 41 +
ReversionTopology 239 + ReversionData 174 + ReversionTagging 171.
SculptGL (461) — фасад 253 + SculptGLDevice 154 + SculptGLTouch 132 +
SculptGLFiles 48 (диспетчеризация через фасад сохранена: модули
принимают инстанс явно и вызывают сиблинги только через него).
OctreeCell (378) — фасад 107 + OctreeBuild 149 + OctreeMutate 105 +
OctreeQuery 99 (общий STACK и child-конструктор — runtime-цикл
через фасад). Geometry (375) — фасад-неймспейс 77 + GeometryRayTri 294 +
GeometryPlane 62 + GeometryScreen 31 (IIFE-scratch стал модульным).
Masking (361) — фасад 106 + MaskingOps 108 + MaskingExtract 225
(paint/blur/sharpen/clear/invert; extract-зеркало/мосты/слои).
Primitives (350) — фасад 83 + PrimitivesBasic 123 + PrimitivesRound 167
(генераторы массивов; фасад — createMesh-сборка и обёртки).
SculptBase (445) — фасад 174 + SculptBaseMath 166 + SculptBaseFlow 136 +
SculptBaseDynTopo 82 (все вызовы, включая полиморфный stroke(),
диспетчеризуются через инстанс инструмента). Remesh (481) —
фасад-драйвер + RemeshVoxels 248 + RemeshCompute (шаги 2–4) +
RemeshMerge 125 + RemeshPrepare 79 + RemeshWorker (async-клиент)
(неймспейс-объект со статиками сохранён: GUI пишет
в RESOLUTION/BLOCK/SMOOTHING напрямую). Scene (653) — фасад 307 +
SceneMeshes 228 + SceneRender 163 +
SceneWebGL 95 + SceneBounds 54.
CameraAnim 127 + CameraData 47 (диспетчеризация через фасад сохранена:
все вызовы, включая delay и bind(this), идут через инстанс).
PickingAlphaSample 74 (статики реестра реэкспортированы фасадом). Приоритет — по риску изменений, а не только размеру.
