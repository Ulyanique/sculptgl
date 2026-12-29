# Contributing

## Быстрый старт

Требуется Node.js ≥ 18 (рекомендуется 22, см. `.nvmrc`) и npm —
npm каноничен (`package-lock.json` — единственный lockfile; yarn/pnpm
lockfiles намеренно в `.gitignore`).

```sh
npm ci            # чистые зависимости
npm run dev       # webpack watch + статический сервер на :8080
```

Открыть http://localhost:8080. `file://` не подходит — воркеры и
ресурсы грузятся относительно корня сервера.

## Команды

| Команда | Что делает |
| --- | --- |
| `npm run dev` | watch + http-server `0.0.0.0:8080` (основной сценарий) |
| `npm run watch` / `npm run server` | по отдельности |
| `npm run build` | дев-сборка в `app/` |
| `npm run release` | продакшн (минификация + Babel) в `app/` |
| `npm run website` | вариант для сайта (GA-шаблон) |
| `npm run smoke` | проверка собранного `app/` (index/boot/bundle/CSP) |
| `npm run test:unit` | unit-тесты `node --test` (харнесс — ниже) |
| `npm test` | smoke + unit |
| `npm run lint` | ESLint flat config |
| `npm run test:e2e` | Playwright (`npx playwright install chromium` один раз) |
| `npm run standalone` | Electron-упаковка win32 x64 в `standalone/` |
| `node tools/gen-envmap.mjs <hdr>` | генерация окружения (см. `tools/README.md`) |

Архитектура, пайплайны и карта модулей — [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
Дорожная карта — [`ROADMAP.md`](ROADMAP.md); история — [`CHANGELOG.md`](CHANGELOG.md).

## Стиль кода

Кодовая база двух поколений — не пытайтесь переформатировать всё разом:

- **Legacy `src/`** (~25k строк): `var`, function-объекты, классы с
  аксессорами. ESLint для него настроен **warn-only** — новые
  предупреждения допустимы только если не избежать; массовые фиксы
  запрещены. Касаетесь файла — правьте локально в его стиле.
- **Новый код** (`tools/`, `test/`, `e2e/`, корневые конфиги, а также
  `tools/boot.js`) — строгий ESLint: `no-var`, `prefer-const`, `eqeqeq`,
  `no-undef`, `no-unused-vars` = error. Писать современным ESM.

Декомпозиция больших файлов идёт через извлечение модулей с
делегирующими методами (образец: `src/mesh/MeshNeighborhood.js`,
`src/mesh/VertexCacheOptimize.js`) — публичный API не меняется.

## Тесты

Харнесс (`test/`): Node ESM-loader (`register.mjs`/`loader.mjs`)
зеркалит webpack-алиасы модулей и `.glsl`-импорты;
`browser-stubs.mjs` даёт минимум глобалок (`window`, `document`-стаб).
Запуск: `npm run test:unit` (глоб `test/*.test.mjs` важен — голый
`node --test test/` не работает).

Правила:

1. **Новая логика — с тестами.** Чистая математика/парсеры/топология
   тестируются в Node; GL/рендер — через e2e или ручную проверку.
2. **Рефакторинг — сначала характеристические тесты** на публичный API
   (фиксируют текущее поведение, включая quirks), потом перенос кода;
   тесты должны остаться зелёными без правок ожиданий.
3. Имена тестов описывают поведение; для геометрии сравнивайте
   позиционно-устойчивые сигнатуры (индексы вершин могут ремаппиться
   оптимизацией — см. ARCHITECTURE).

## Проверка перед PR

```sh
npm ci
npm run build && npm run release && npm run smoke
npm test            # smoke + unit
npm run lint        # 0 errors (warnings по legacy допустимы)
npx playwright test --list   # e2e спек валиден (полный прогон — в CI/локально)
```

Изменения рендера/шейдеров дополнительно проверить в браузере
(рендер + мазок + свитч материала, ноль ошибок в консоли).

## Документация

- Новая/изменённая функциональность → запись в `CHANGELOG.md`
  (секция Unreleased, Keep-a-Changelog).
- Выполнен пункт ROADMAP → отметить чекбокс в `ROADMAP.md`;
  детали аудита — `docs/IMPROVEMENTS.md`.
- Структурные изменения (новые модули, пайплайны) → обновить
  `docs/ARCHITECTURE.md`.
- Релиз: версия в `package.json`, секция в CHANGELOG, тег `vX.Y.Z`.

## Заметки по сборке

- `app/` никогда не чистится целиком: рядом с генерируемыми файлами
  лежат трекаемые ассеты (CSS, `resources/`, `worker/`).
- `app/worker/*.js` — ручные копии `src/worker/*.js`: синхронизировать при правках.
- CSP на страницах: `<meta>` в шаблонах `tools/index.*.html`;
  новый внешний ресурс = правка политики в трёх шаблонах (и проверка
  в браузере, что ничего не заблокировалось).
- Окружения/маткапы: новые окружения — только через
  `tools/gen-envmap.mjs` (`tools/README.md`), бинари в git не класть.
