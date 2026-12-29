# SculptGL: анализ проекта и предлагаемые улучшения

Документ — результат аудита репозитория (декабрь 2026). Пункты из раздела
«Что сделано в этом PR» уже реализованы; остальное — роадмап по приоритетам,
каждый следующий шаг оформляется отдельным PR.

## Что это

SculptGL 0.9.0 — браузерный WebGL-редактор скульптинга: ~25 тыс. строк JS
в `src/` (110 webpack-модулей), GLSL-шейдеры, импорт/экспорт OBJ/STL/PLY/SGL,
undo/redo, 10 локалей GUI, legacy-сборка Electron-standalone.

Структура:

| Часть | Роль |
| --- | --- |
| `src/SculptGL.js` | ввод: мышь/тач/планшет, Hammer.js жесты, загрузка файлов |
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

Остаточные аудит-предупреждения (18) сидят почти все в дереве
`electron`/`electron-packager` (11.x) — см. P1 ниже. CI ставит зависимости
с `--ignore-scripts`, потому что бинарь Electron не нужен веб-сборке.

## Предлагаемые улучшения (роадмап)

### P1 — тесты и качество (следующий PR)

1. **Юнит-тесты без WebGL** на чистом node-тестере (`node:test`, без новых
   зависимостей): `math3d/Geometry`, `Picking` на синтетических меша́х,
   roundtrip импорт→экспорт для OBJ/STL/PLY (ascii+binary фикстуры в
   `test/fixtures/`). Это ловит 80% регрессий парсеров и топологии.
2. **Headless e2e**: Playwright + SwiftShader — страница открывается,
   canvas непустой (проверка дисперсии пикселей скриншота), клик кистью
   меняет меш. Существующий smoke-скрипт — заготовка под это.
3. **ESLint (flat config)** вместо лежачих `.jshintrc`/`.jsbeautifyrc`,
   удалить оба легаси-конфига; постепенно `var` → `const/let` в меняемых файлах.
4. **Проверка паритета переводов**: скрипт, сверяющий ключи всех 10 локалей
   с английским словарём (простой подсчёт строк с `:` уже показывает расхождения).

### P1 — зависимости с риском

5. **hammerjs не обновлялся годами** — вся сенсорная логика (`SculptGL.js`:
   pan/pinch/doubletap) висит на нём. Замена на Pointer Events + ручной
   пинч — ~150 строк, убирает зависимость и чинит известные баги iOS-жестов.
6. **Electron 11 (2020)** — источник criticaI-аудитов (`xmldom` через
   `plist`/`electron-packager`). Варианты: либо `electron` + `@electron/packager`
   (современный форк) с переписыванием `standalone/main.js` на актуальные API
   (`app.whenReady()`, `webPreferences`, `loadFile`), либо честно удалить
   standalone-сборку. Нужен продукт-селект: standalone вообще кто-то использует?
7. **yagui** — собственная GUI-библиотека автора; зафиксирована `^2.0.2`,
   ок, но при апгрейде следить за API.

### P2 — платформа и производительность

8. **Переход на WebGL2**: `Scene.js` берёт `getContext('webgl')` —
   WebGL1 заморожен, на части платформ deprecated. Путь: feature-detect
   `webgl2` с фолбэком, GLSL ES 3.0 (`#version 300 es`, `in/out` вместо
   `attribute/varying`). Это самый большой кусок работы, делать отдельным PR.
9. **`browserslist` + цели для `@babel/preset-env`**: сейчас в release
   пресеты без целей → транспайлится вообще всё. Задать
   `targets: { browsers: [...] }` — бандл станет меньше, код чище.
10. **Бандл 563 KiB (release)**: webpack уже ворнит. Кандидаты на lazy-load
    (`import()`): экспортёры/импортёры, переводы (71 KiB), загрузки в
    Sketchfab/Sculpteo. Оценка эффекта — smoke-скриптом по размеру.
11. **Ремешинг в Web Worker**: `Remesh`/`MarchingCubes` — тяжёлый синхронный
    CPU-код в главном потоке; воркер-инфраструктура уже есть (`app/worker/`,
    zip.js с воркерами) — вынести туда расчёт поля дистанций.
12. **Ресурсы**: `app/resources/` — 4.7 MB PNG (5 окружений ~0.8 MB каждое)
    грузятся все сразу при старте? Проверить и лениво подгружать выбранное;
    рассмотреть WebP/уменьшение. `tools/envmap.exe` (4.5 MB Windows-бинарь)
    лежит в git — вынести в GitHub Release/внешний тулчейн, оставить README.

### P2 — поддерживаемость кода

13. **`src/mesh/Mesh.js` — 2347 строк**, самый большой файл проекта: разделить
    на topology/geometry/render-data (части уже намечены подпапками
    `dynamic/`, `multiresolution/`, `meshStatic/`).
14. **`src/misc/Polyfill.js`** — полифиллы для браузеров с `window.Map`
    через объекты и `requestAnimationFrame` с префиксами `moz/webkit`:
    после введения browserslist (п.9) удалить мёртвый код.
15. **TODO-шлейф**: `HoleFilling.js` («stupid naive hole filling»),
    `StateDynamic.js` (полный апдейт топологии вместо локального),
    `Remesh.js` — почистить или завести issues.
16. **Мёртвый вариант `webad`**: скрипт `npm run webad` есть, но
    `webpack.config.js` его не обрабатывает (падает в dev-index), а
    `tools/index.webad.html` не используется. Документировать или удалить.

### P3 — UX, доступность, безопасность

17. A11y: `aria-label` на canvas, видимый фокус, подсказка горячих клавиш
    (сейчас шорткаты видны только в тултипах GUI), поддержка `prefers-reduced-motion` для turntable.
18. CSP-заголовки для хостинга + SRI/локальная копия Google Fonts
    (сейчас шрифт тянется с fonts.googleapis.com — офлайн/privacy минус).
19. Парсеры импортов едят недоверенные файлы — добавить лимиты размеров
    и безопасные фикстуры в тесты (п.3-4 это покроет).
20. Релизный процесс: теги версий, CHANGELOG, артефакт сборки из CI
    (zip `app/`), чтобы не собирать руками.

## Метрики «было/стало»

| Метрика | До | После PR |
| --- | --- | --- |
| `npm run build`/`release` на Node 22 | ❌ `ERR_OSSL_EVP_UNSUPPORTED` | ✅ оба за ~1–8 с |
| Команд для dev-запуска | 2 терминала | 1 (`npm run dev`) |
| Lockfile в репо | 3 (yarn+npm+pnpm) | 1 (`package-lock.json`) |
| `npm audit` | 37 (6 critical) | 18 (2 critical, дерево electron) |
| Runtime-зависимости | 6 (вкл. raw-loader, http-server) | 4 |
| CI / тесты | нет | smoke в репо; GH Actions workflow приложен к PR |
| Release-бандл | не собирался на совр. Node | 563 KiB |
