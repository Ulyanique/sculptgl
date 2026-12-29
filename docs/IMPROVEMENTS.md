# SculptGL: анализ проекта и предлагаемые улучшения

Документ — результат аудита репозитория (декабрь 2026). Пункты из раздела
«Что сделано в этом PR» уже реализованы; остальное — роадмап по приоритетам,
каждый следующий шаг оформляется отдельным PR.
Краткая приоритизированная версия — в [`ROADMAP.md`](../ROADMAP.md).

## Что это

SculptGL 0.9.0 — браузерный WebGL-редактор скульптинга: ~25 тыс. строк JS
в `src/` (110 webpack-модулей), GLSL-шейдеры, импорт/экспорт OBJ/STL/PLY/SGL,
undo/redo, 10 локалей GUI, legacy-сборка Electron-standalone.

Структура:

| Часть | Роль |
| --- | --- |
| `src/SculptGL.js` | ввод: мышь/тач/планшет, тач-жесты на Pointer Events, загрузка файлов |
| `src/Scene.js` | сцена, WebGL-контекст, главный цикл рендера |
| `src/mesh/` | меш-данные, dynamic/multiresolution, subdivision/decimation |
| `src/editing/` | 13 sculpt-инструментов, ремешинг (marching cubes/surface nets), гизмо |
| `src/files/` | парсеры/экспортёры OBJ, STL, PLY, SGL + загрузки в Sketchfab/Sculpteo |
| `src/render/` | шейдеры (WebGL1), GLSL подключается как строки |
| `src/gui/` | панели на yagui, переводы `tr/` |
| `src/states/` | стек undo/redo |

## Что было сломано до этого PR (воспроизведено)

- **Сборка не работала на Node ≥ 17**: webpack 5.21 использовал md4-хеш,
  OpenSSL 3 его запрещает → `ERR_OSSL_EVP_UNSUPPORTED` на любой `webpack`.
- **Dev требовал два терминала** (`webpack -w` + отдельный `http-server`),
  а README буквально предлагал «visit app/index.html».
- **Три lockfile сразу** (yarn/npm/pnpm) — расходились по версиям, ставить
  проект было недетерминированно.
- **Нет тестов и нет CI** — регрессию сборки/парсинга ловить было нечем.
- `npm audit`: **37 уязвимостей** (6 critical), в т.ч. в самом webpack.
- `raw-loader` в *runtime*-зависимостях, хотя это чистый build-инструмент.

## Что сделано в этом PR

| Изменение | Зачем |
| --- | --- |
| webpack 5.21 → 5.114, webpack-cli 4 → 5, copy-webpack-plugin 7 → 12, babel-loader 8 → 9, @babel/* 7.8 → 7.29 | сборка на Node 22 без `--openssl-legacy-provider`; аудит 37 → 18 |
| `output.hashFunction: 'xxhash64'` в webpack.config | страховка от md4/OpenSSL 3 на старых lockfile |
| `raw-loader` → webpack5 `type: 'asset/source'` для `.glsl` | нативная фича webpack 5, минус одна зависимость |
| `npm run dev` одной командой (concurrently: watch + сервер на `0.0.0.0:8080`) | раньше — два терминала и ручной поиск порта |
| `http-server` переехал из `dependencies` в `devDependencies` | он нужен только для разработки |
| Один canonical lockfile (`package-lock.json`), yarn/pnpm lock удалены и внесены в `.gitignore` | воспроизводимые установки |
| `engines.node >= 18`, `.nvmrc` (22), `"private": true` | явные требования к среде |
| `tools/smoke.mjs` + `npm test` | zero-dep проверка контракта сборки: `index.html`, бандл > 100 kB, `#canvas`, `authSuccess.html` (обе сборки — dev и release — проходят) |
| CI-workflow (Node 20+22: `npm ci` → dev build → smoke → release build → smoke) | Готов, приложен к PR; в ветку не попал — GitHub App токен не имеет `workflows` permission, файл нужно добавить вручную как `.github/workflows/ci.yml` |
| `redirect_uri` в dev-шаблоне через `new URL(...)` | `location.href + 'authSuccess.html'` ломался при query/hash в URL |
| Убран отладочный `console.log('hit')` в цикле ремешинга | спам в консоль на каждый воксель поля дистанций |
| Сгенерированные `app/authSuccess.html` и `app/sculptgl.js.LICENSE.txt` выведены из git (в `.gitignore`) | release-сборка больше не пачкает рабочее дерево |
| README переписан | одна команда запуска, таблица скриптов, карта проекта |

Следом в той же ветке (P1-срез, второй коммит):

| Изменение | Зачем |
| --- | --- |
| Юнит-тесты на `node:test` (`test/*.test.mjs`, 35 тестов (+12 на жесты следом, итого 47)) + ESM-loader `test/loader.mjs`, повторяющий webpack-резолв (алиасы `src/`, GLSL как строки, ESM-сборка gl-matrix) | геометрия, утилиты, OBJ/STL roundtrip (ascii+binary), всё без WebGL и без новых рантайм-зависимостей |
| Заполнены пропущенные ключи переводов (remeshMC ×6 локалей, `sceneDelete`, `sceneResetConfirm` в ja) | раньше GUI молча падал в английский фолбэк |
| Тест паритета i18n: равенство набора ключей всех локалей + все `TR('…')` из кода есть в английском | пропуски переводов больше не появляются молча |
| ESLint 10 (flat config `eslint.config.mjs`), `.jshintrc` удалён | новый код — строго; легаси `src/` — warn-only: сейчас 0 errors / 92 warnings (75 — `eqeqeq` в воркере `deflate.js`) |
| `browserslist: ["defaults"]` в package.json (preset-env подхватывает сам) | release-бандл 563 → 461 KiB (−18%) |
| Удалён мёртвый скрипт `webad` и `tools/index.webad.html` | webpack его никогда не обрабатывал: падал в dev-индекс |
| hammerjs → `src/misc/TouchGestures.js` (Pointer Events) + 12 тестов жестов | убрана неподдерживаемая зависимость; release −16 KiB |
| Все dev-зависимости на мажорные последние (Babel 8, webpack-cli 8, copy-webpack-plugin 14, concurrently 10, gl-matrix 3.4.4, file-saver 2.0.5) + `npm audit fix` | аудит **0 уязвимостей** (было 37); сборки зелёные |
| Electron 11 → 45, `electron-packager` → `@electron/packager` 20, вендорный window-state → npm 5.0.3 | standalone на современных API; ia32 выброшен (≥44 не публикуется) |
| Picking- и PLY-тесты; total 57 | закрыты хвосты P1.1 |
| Полифиллы удалены | browserslist `defaults` покрывает всё нативно |
| Malformed-input тесты + гарды в ImportSTL/ImportPLY | битые файлы больше не роняют импорт (были реальные краши) |
| Playwright e2e-спека + конфиг (`e2e/`, `playwright.config.mjs`) | запуск — в CI: браузер в песочнице не качается (CDN вне allowlist) |
| viewport-meta + aria-label в HTML-шаблонах; CHANGELOG.md | мобильный тач и a11y-база |

Остаточные аудит-предупреждения (18) сидят почти все в дереве
`electron`/`electron-packager` (11.x) — см. P1 ниже. CI ставит зависимости
с `--ignore-scripts`, потому что бинарь Electron не нужен веб-сборке.

## Предлагаемые улучшения (роадмап)

### P1 — тесты и качество (следующий PR)

1. ~~**Юнит-тесты без WebGL**~~ ✅ сделано полностью: `node:test` — 57 тестов (геометрия, утилиты, OBJ/STL/PLY roundtrip, Picking, жесты, i18n, malformed inputs).
2. **Headless e2e**: спека ✅ написана (`e2e/app.spec.mjs` + `playwright.config.mjs`:
   webServer поднимает билд, SwiftShader; проверяет непустой рендер по размеру
   скриншота и что мазок кистью меняет картинку; `--list` валиден, eslint чист).
   Запуск в песочнице невозможен — браузер Playwright не качается с CDN вне
   allowlist сети. Прогон — в CI после добавления workflow (см. PR).
3. ~~**ESLint (flat config)**~~ ✅ сделано (`eslint.config.mjs`, `.jshintrc` удалён; `.jsbeautifyrc` оставлен — это форматирование редактора, не линт). Дальше: постепенно поднимать строгость для `src/` и `var` → `const/let` в меняемых файлах.
4. ~~**Проверка паритета переводов**~~ ✅ сделано тестом; пропущенные ключи заполнены. Отдельно: японская локаль на ~116 ключей — `null`-заглушки (фолбэк на английский), переводить — отдельная задача.

### P1 — зависимости с риском

5. ~~**hammerjs не обновлялся годами**~~ ✅ заменён на `src/misc/TouchGestures.js`
   (Pointer Events, тот же контракт событий pan/pinch/doubletap, что ждали
   хендлеры в `SculptGL.js`; мышь игнорируется — у неё свои слушатели).
   Покрыт 12 тестами на синтетических pointer-последовательностях (тесты
   поймали два бага в детекте тапов по ходу разработки). hammerjs удалён
   из зависимостей. Требуется Safari ≥ 13 (Pointer Events) — ок для
   browserslist `defaults`. Ручная проверка на реальном тач-устройстве всё
   равно рекомендуется.
6. ~~**Electron 11 (2020)**~~ ✅ апгрейд сделан: Electron 45 + `@electron/packager` 20,
   `standalone/main.js` на современных API (`app.whenReady`, `loadFile`, явные
   `webPreferences`), вендорная копия `electron-window-state` заменена npm-пакетом
   5.0.3, `ia32` выброшен (Electron ≥44 их не публикует). Оговорка: саму упаковку
   в песочнице проверить не удалось — бинарь Electron качается с CDN вне allowlist;
   `npm run standalone` нужно прогнать на обычной машине/CI. Аудит всех депов: **0**.
7. **yagui** — собственная GUI-библиотека автора; зафиксирована `^2.0.2`,
   ок, но при апгрейде следить за API.

### P2 — платформа и производительность

8. ~~**Переход на WebGL2**~~ ✅ сделано: контекст `webgl2`, все шейдеры в GLSL ES 3.00
   (in/out, texture, явный fragment output), derivatives — core, caps
   синтезируют core-расширения WebGL1, float-RTT на sized internalformat.
   Проверка — настоящий headless Chromium (SwiftShader, бинарь из npm-пакета
   `@sparticuz/chromium`, локально, не в зависимостях): дефолтный рендер
   побайтно совпал со снимком WebGL1, материалы PBR/Normal/UV/Matcap,
   окружения, Paint и Wireframe компилируются без предупреждений.
   Не прогнаны через UI только Contour/Selection шейдеры (конверсия
   механическая, та же схема). WebGL1 в песочнице больше не поддерживается —
   нужен WebGL2 (покрыт browserslist `defaults`, Safari ≥15).
9. ~~**`browserslist` + цели для `@babel/preset-env`**~~ ✅ сделано:
   `browserslist: ["defaults"]` (запрос `supports es-module` не завёлся —
   в дереве babel-loader лежит старый browserslist без feature-запросов).
10. **Бандл 444 KiB (release)**: webpack всё ещё ворнит. Кандидаты на lazy-load
    (`import()`): экспортёры/импортёры, переводы (71 KiB), загрузки в
    Sketchfab/Sculpteo. Оценка эффекта — smoke-скриптом по размеру.
11. **Ремешинг в Web Worker**: `Remesh`/`MarchingCubes` — тяжёлый синхронный
    CPU-код в главном потоке; воркер-инфраструктура уже есть (`app/worker/`,
    zip.js с воркерами) — вынести туда расчёт поля дистанций.
12. **Ресурсы**: `app/resources/` — 4.7 MB. ~~грузятся все сразу при старте?~~
    ✅ проверено по сети в Chromium и починено: окружения и раньше грузились
    по требованию (только выбранное), а вот все 9 маткапов (232 КБ) и обе
    альфы preload'ились на старте — теперь матчапы грузятся при первом
    использовании материала (дефолтный — сразу), альфы — при первом мазке
    с выбранной альфой. WebP для маткапов даст ещё ~100 КБ, необязательно. ~~`tools/envmap.exe` в git~~ ✅ заменён
    кросс-платформенным `tools/gen-envmap.mjs` (HDR → октаэдрический
    LogLuv-атлас + SH, с тестами), бинарь удалён из репозитория.

### P2 — поддерживаемость кода

13. **`src/mesh/Mesh.js` — декомпозиция начата** (2347 → 1019 строк):
    выделены `MeshNeighborhood.js` (кольца/нормали/расширения) и
    `VertexCacheOptimize.js` (Tipsy) и `MeshOctree.js` (октаэдр) и `MeshDrawArrays.js` (DA-буферы) и `MeshWireframe.js` (рёбра) и `MeshDuplicates.js` (дубликаты) и `MeshTexCoords.js` (UV-импорт) под
    характеристическими тестами
    (`test/mesh.test.mjs`); методы Mesh делегируют, API не изменился.
    Mesh.js — преимущественно фасад; дальше Gizmo и динамическая Subdivision.
    Данные уже разделены на `MeshData`/`RenderData`/`TransformData`.
14. ~~**`src/misc/Polyfill.js`**~~ ✅ удалён вместе с импортом в `SculptGL.js`:
    шам-`Map`, `typed array slice`, `endsWith` и вендорный rAF не нужны
    браузерам из browserslist `defaults`.
15. **TODO-шлейф**: `HoleFilling.js` («stupid naive hole filling»),
    `StateDynamic.js` (полный апдейт топологии вместо локального),
    `Remesh.js` — почистить или завести issues.
16. ~~**Мёртвый вариант `webad`**~~ ✅ удалён (скрипт + `tools/index.webad.html`).

### P3 — UX, доступность, безопасность

17. A11y: `aria-label` на canvas, видимый фокус, подсказка горячих клавиш
    (сейчас шорткаты видны только в тултипах GUI), поддержка `prefers-reduced-motion` для turntable.
18. ~~CSP~~ ✅ `<meta>`-политика на всех страницах (`script-src 'self'`,
    шрифты — только Google Fonts, connect — только Sketchfab/Materialise API
    (+ Google Analytics на website-сборке)). Boot-скрипт вынесен в
    `tools/boot.js`, инлайн-обработчики/стили убраны, `yagui` вендорнут
    из исходников (пребилд использовал `eval()` — CSP его блокировал).
    Проверено в headless Chromium: dev и release без ошибок консоли.
    Осталось опционально: заголовки CSP на хостинге в дополнение к meta
    и локальная копия Google Fonts (SRI для локального бандла не нужен).
19. ~~Парсеры импортов едят недоверенные файлы~~ ✅ malformed-тесты добавлены —
    и нашли реальные краши: STL падал на буферах <84 байт, PLY — на пустых/
    мусоре/без end_header/без xyz; все починены гардами. Лимиты размеров
    файлов при загрузке — открытым пунктом не критично (парсеры теперь не падают).
20. Релизный процесс: `CHANGELOG.md` ✅ заведён. Осталось: теги версий и
    артефакт сборки из CI (zip `app/`).

## Метрики «было/стало»

| Метрика | До | После PR |
| --- | --- | --- |
| `npm run build`/`release` на Node 22 | ❌ `ERR_OSSL_EVP_UNSUPPORTED` | ✅ оба за ~1–8 с |
| Команд для dev-запуска | 2 терминала | 1 (`npm run dev`) |
| Lockfile в репо | 3 (yarn+npm+pnpm) | 1 (`package-lock.json`) |
| `npm audit` | 37 (6 critical) | 18 (2 critical, дерево electron) |
| Runtime-зависимости | 6 (вкл. raw-loader, http-server) | 3 (hammerjs заменён на Pointer Events) |
| `npm audit` (повторно) | 37 (6 critical) | **0** после апгрейда всех депов (Babel 8, Electron 45…) |
| CI / тесты | нет | smoke + 57 юнит-тестов в репо; e2e-спека Playwright (запуск — в CI); GH Actions workflow приложен к PR |
| Lint | нет (легаси `.jshintrc`) | ESLint 10: 0 errors / 92 warnings |
| Release-бандл | не собирался на совр. Node | 444 KiB (было 563 KiB; browserslist −18%, hammerjs, полифиллы) |
