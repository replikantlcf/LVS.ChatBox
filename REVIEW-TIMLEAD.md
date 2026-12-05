# Tech Lead Review — local-first diff (origin/main → main)

- **Дата:** 2026-12-03
- **Состав:** 14 коммитов, 297 файлов, +31 366 / −26 516 строк
- **Метод:** 4 параллельных ревью-агента (main/preload, renderer, shared+packages, кросс-проверки) + полная верификация (tsc, lint, i18n, boundaries, тесты)

## Вердикт

Вырезка вендорных фич (built-in browser, vibedrop, built-in MCP, S3 publish) выполнена **чисто и полностью** — висячих ссылок в коде ноль. Типы и тесты: **0 регрессий** (tsc — 0 ошибок; 789/789 тестов по всем 59 затронутым тест-файлам — зелёные).

Главные риски — **семантические**, не синтаксические:
1. Local-only режим не блокирует основной трафик к моделям (обход через `doRequest`).
2. «Нейтрализованные» эндпоинты заменены на `http://127.0.0.1` (порт 80), где ничего не слушается → сломанные артефакт-превью и демо-аватары у всех пользователей.
3. Origin-пул после локализации структурно нерабочий (вечный probe-цикл), в renderer стартует до применения политики (гонка).
4. Остатки мёртвого кода, 1 пропущенный i18n-ключ, красный `check:renderer-colors`.

## Результаты верификации

| Проверка | Результат |
|---|---|
| `tsc --noEmit` (8 GB) | OK, 0 ошибок |
| `pnpm lint` (biome) | 108 errors / 1963 warnings — **106 pre-existing** (nursery), **2 новых** из diff |
| `check:error-i18n-keys` | OK (49 ключей) |
| `check:shared-boundaries` | OK (22/22) |
| Тесты (все 59 изменённых test-файлов) | **789/789 пройдено** |
| `check:renderer-colors` | **FAIL** — 3 причины (см. ниже) |

## Критичные проблемы (закрыть до релиза)

### C1. Local-only mode не блокирует запросы к моделям
- **Где:** `src/renderer/utils/request.ts:58-82` (`doRequest`)
- Блокируются только vendor-запросы через `createAfetch`/`createAuthenticatedAfetch` (`src/shared/request/request.ts:159, :309`). Все запросы к провайдерам моделей (`apiRequest.post/get`, `desktopDirectRequestFromWindow`, `handleMobileRequest`) уходят в `fetch`/IPC **без** `enforceLocalOnly`.
- **Последствие:** в local-only mode чат с удалённым провайдером (OpenAI/Anthropic/...) продолжает работать — фича не выполняет заявленное в i18n «Block all network requests except local endpoints».
- **Рекомендация:** применить `enforceLocalOnly(url)` в `doRequest` и в desktop/mobile-ветках — единая точка перед любым исходящим запросом.

### C2. Артефакт-превью: мёртвый `http://127.0.0.1/preview`
- **Где:** `src/renderer/components/Artifact.tsx:263`
- iframe указывает на порт 80; статического preview-сервера и ассетов в `src/renderer/static/` нет. HTML-артефакты (демо-игры, генерируемый код) — пустой iframe у каждого пользователя.
- **Рекомендация:** забандлить `static/preview` (страница + CSP) в приложение или добавить fallback «превью недоступно в local-режиме».

### C3. Демо-ассеты стартовых сессий на мёртвом порту
- **Где:** `src/renderer/packages/initial_data.ts:62` (далее 91, 120, 149, 216, 244, 330–515, 530–594, 657, 846)
- Все аватары/демо-картинки — `http://127.0.0.1/copilot-avatar/*` и `/image-demo/*`. На первом запуске у нового пользователя — сломанные иконки.
- **Рекомендация:** перенести ассеты в `src/renderer/static/` (там уже есть `images/`, `logos/`) и ссылаться на bundled-пути.

### C4. Origin-пул структурно нерабочий + гонка в renderer
- **Где:** `src/shared/request/chatboxai_pool.ts:8, :78, :133`; `src/renderer/app/bootstrapRenderer.ts:51` vs `:104`
- `DEFAULT_POOL = ['http://127.0.0.1']` (http, порт 80), а `isOrigin` требует `https://` — условие успеха выполнимо **ни для одного ответа**. Итог: вечный re-probe каждые 5 минут к localhost:80, где ничего не слушается; логика кэша (`readCache`) мёртвая.
- Гонка: `startChatboxAPIOriginProbing` запускается в `initializeRenderer`, а `initLocalOnlyPolicySync()` — позже; guard на `localOnlyMode` видит `false` и probe-цикл стартует вопреки политике. В main порядок верный (`src/main/main.ts:757-761`).
- **Рекомендация:** в local-first сборке убрать probing целиком (пул не несёт ценности) — гонка и вечный цикл исчезнут; либо пробовать реальный origin `getChatboxAPIOrigin()`.

### C5. `check:renderer-colors` красный
- **Где:** `scripts/renderer-color-baseline.json:62` (stale-запись на удалённый `VibedropPublish.tsx`); `src/renderer/components/settings/NetworkInspectorRow.tsx:54,57`; `src/renderer/components/settings/provider/ProviderConnectionTest.tsx:55`
- Новые файлы с color-литералами (`rgba(128,128,128,.15)`, `#16a34a`, `#dc2626`, `c="red"`) + stale-база.
- **Рекомендация:** заменить на chatbox-токены (`--chatbox-*`, `c="chatbox-error"`) и `node scripts/check-renderer-colors.mjs --update`.

## Предупреждения (medium)

| # | Где | Суть | Рекомендация |
|---|---|---|---|
| W1 | `src/main/app-updater.ts:103-109` | «Нейтрализованный» апдейтер на каждом чеке стучит 5 раз в мёртвый URL `http://127.0.0.1/api/auto_upgrade`; electron-updater ходит своим http в обход `enforceLocalOnly` | Коротко замкнуть `tryUpdate()` (log + return) |
| W2 | `src/main/main.ts:889-909` | Refresh local-only политики только на `setStoreValue`/`setAllStoreValues`; `delStoreValue('settings')` и main-сайд записи не обновляют политику → режим «зависает» до рестарта | Обновлять из `store.onDidAnyChange` (хук уже есть в sentry.ts) |
| W3 | `packages/chatbox-core/.../MemoryService.ts:262-271, :199-216` | Дедуп `addProjectMemory` проверяет только project-список; одинаковый факт в global и project сохраняется дважды и дважды ест бюджет промпта | Кросс-проверка по content с глобальным списком |
| W4 | `src/renderer/components/settings/agent-persona/MemoryEntryItem.tsx:41` | Валидация против хардкода 1000 символов, а сервис применяет настраиваемый `memoryEntryMaxChars` (100–10000) → save молча возвращает false / UI блокирует раньше | Передать `memoryEntryMaxChars` в компонент |
| W5 | `src/renderer/.../MemoriesSection.tsx:149,178` | `listMemories()` без `.catch` → при сбое storage перманентный спиннер + unhandled rejection (в т.ч. в `refresh()` из всех мутаций) | Добавить `.catch` + error-toast |
| W6 | `src/renderer/.../ProjectMemoriesSection.tsx:59,67,72` | `handleDelete`/`handleClear`/`handleTogglePin` без catch/rollback/toast | Добавить обработку ошибок |
| W7 | `src/renderer/.../MemoryImportReviewModal.tsx:76` | Ключ i18n `Other` **отсутствует во всех 15 локалях** — бейдж источника на английском в не-английских локалях | Добавить ключ во все 15 `translation.json` |
| W8 | `src/renderer/.../provider/AddProviderModal.tsx:68` | `handleUseLocalProvider` без дедупликации — повторное «Use» создаёт дубликат провайдера | Проверять `customProviders` по apiHost |
| W9 | `src/renderer/stores/uiStore.ts:32,38-40,205-241` | Мёртвый код после вырезки browser: `webTab`, `unseenWebTabs`, `revealSessionWebTab`, `forgetSessionWebTab` | Удалить |
| W10 | `src/shared/providers/utils.ts:15-35, :44` | `resolveModelEndpoints` не вызывается нигде в production; `fallbackApiHosts` (settings-schema.ts:84) показывается, но не влияет ни на один запрос — ложное ощущение failover | Реализовать failover в request-слое или скрыть поле из UI |
| W11 | `src/main/skills/builtin-sync.ts:99-101` | `getApiOrigin()` теперь всегда `http://localhost:8002`; ветка `USE_LOCAL_API` удалена — на каждом старте стук в localhost:802 + warn; комментарий в `skills/builtin/index.ts:7-8` устарел | Убрать синк или пометить; обновить комментарий |
| W12 | `src/renderer/components/settings/provider/ProviderConnectionTest.tsx:16` | `handleTest` без unmount-гарда — setState после await при уходе со страницы | Добавить unmount-гард |
| W13 | Новые lint-ошибки из diff | `BackupControls.tsx:254` (`id="full-backup"`), `$providerId.tsx:639` (`id="provider-connection-test"`) — `useUniqueElementIds` | Использовать `useId()` |

## Замечания (minor)

- `src/main/main.ts:1056`, `packages/chatbox-core/.../memory-tools.ts:28` — ведущие пробелы, `prettier --check` падает.
- `test/integration/mcp/controller.test.ts:106` — заголовок теста устарел (builtin license credentials больше не существует).
- `package.json:188-189` — мёртвые devDeps `@vibedrop/cli`, `@vibedrop/sdk` — удалить + перегенерировать lock.
- `src/renderer/pages/RemoteDialogWindow.tsx:19-20` — dead code (`const enabled = false`).
- `src/renderer/components/settings/skills/SkillsSection.tsx:177,203` — мёртвое тернарное `builtinDefaultsInitialized ? [] : []`.
- `src/renderer/routes/settings/agent.tsx:160` — хардкод placeholder вне `t()`.
- `src/renderer/.../ProjectMemoriesSection.tsx:38-45` — `refresh()` глушит все ошибки (`catch → {}`): сбой неотличим от «памяти нет».
- Сортировка pinned-first/createdAt продублирована в 3 местах (MemoriesSection:449, CopilotMemoriesSection:130, ProjectMemoriesSection:139) — вынести в утил.
- `src/renderer/hooks/mcp.ts` — `trackEvent('toggle_mcp_server', { server_type: 'custom' })` — значение теперь константа, поле бессмысленно.
- `src/shared/request/local-only.ts:55-78` + `src/shared/models/openai-compatible.ts:139-154` + `src/shared/utils/network_utils.ts:6-23` — три копии логики «local host» с разными семантиками (порт, `0.0.0.0`, `.local`) — риск рассинхрона; `extractHost` в non-URL форме не режет порт.
- `src/shared/request/request.ts:235-281, :295-346` — `uploadFile` (XHR) обходит network-log и `enforceLocalOnly`; `createAuthenticatedAfetch` не логгится — инспектор показывает неполную картину.
- `src/shared/types/agent-persona.ts:82-86`, `src/shared/agent-persona/prompt.ts:150-186` — мёртвый путь similarity-recall (`embedding`/`embeddedModel` никто не заполняет).
- `src/shared/request/chatbox-api-origin.ts:1-13` и др. — магические константы локальных origin (`localhost:8002`, `127.0.0.1` порт 80) разбросаны по 7+ файлам; `setDynamicChatboxAPIOrigin` — пустой stub, вызываемый из пула; `isChatboxAPIOriginOverridden` читает мёртвые env-переменные.
- `packages/chatbox-core/src/domain/settings/settings-schema.ts:535-541` — остатки VibeDrop (`vibedropPublishKey`, `vibedropSlugs`, `vibedropSessionPublications`) в схеме + использование в `useAuthTokens.ts:38-45` — завершить вырезку миграцией v11.
- `src/main/adapters/sentry.ts:12-40` — после privacy-патча `initSentry()` неизменно false: хук и вызовы Sentry — мёртвый/дезертирующий код.
- `src/renderer/dev/uiInventory.generated.ts:13629` + `SettingsManagementReal.stories.tsx:130,453` — sample `chatbox-product-info` — перегенерировать инвентарь.
- Устаревшие доки: `docs/technical/vibedrop-publish.md`, `docs/technical/chatbox-virtual-cli.md`, `docs/electron-cdp-automation.md:164`.
- `src/renderer/.../MemoriesSection.tsx:347` — протухший текст «Local Claude and Codex memories», сканер теперь берёт и opencode/cursor/gemini.
- Дублирование маппинга `getOS()` (`agent-harness.ts:245`, `mobile-work-mode/memory-context.ts:18`) — вынести в shared.
- Разрывы покрытия тестами: LOCAL-бейдж ModelSelectorV2, AddProviderModal (Local endpoints), ProviderConnectionTest, NetworkInspectorRow, «Reset to local profile».

## Рекомендации (приоритизация)

**До релиза (P0):**
1. C1 — единая точка `enforceLocalOnly` для всех исходящих запросов (renderer `doRequest`, desktop IPC, mobile, XHR `uploadFile`).
2. C2/C3 — решить проблему порта 80: забандлить preview-страницу и демо-ассеты в `static/` или явно обозначить недоступность в UI.
3. C4 — убрать origin-probing в local-first сборке (растворяет и гонку, и вечный цикл).
4. C5 + W13 — починить `check:renderer-colors` и 2 новых lint-ошибки.
5. W7 — ключ `Other` во все 15 локалей.
6. W5/W6 — `.catch` + toast в memory-секциях (перманентный спиннер — видимый баг).

**До релиза (P1):**
7. W1/W2 — коротко замкнуть updater; перенести refresh политики на `store.onDidAnyChange`.
8. W4 — `memoryEntryMaxChars` в MemoryEntryItem.
9. W8 — дедупликация провайдеров по apiHost.
10. W3 — кросс-дедуп global↔project в MemoryService.

**После релиза (P2 — гигиена):**
11. Вынести local-host check в одну shared-утилиту + общий `LOCAL_API_ORIGIN`-констант.
12. Удалить мёртвый код: `@vibedrop/*` devDeps, uiStore web-табы, RemoteDialogWindow, SkillsSection-тернарное, similarity-recall, sentry-остатки, `USE_LOCAL_API`.
13. VibeDrop-поля — миграция v11.
14. `resolveModelEndpoints`/`fallbackApiHosts` — реализовать или убрать из UI.
15. Перегенерировать uiInventory, почистить 3 устаревших дока, prettier по `main.ts`/`memory-tools.ts`.
16. Тесты на LOCAL-бейдж, ProviderConnectionTest, AddProviderModal.

## Что проверено и чисто

- Типизация: `tsc --noEmit` — 0 ошибок (включая все 14 коммитов).
- Тесты: 789/789 по всем 59 затронутым test-файлам (батчи 243+171+375).
- i18n: `check:error-i18n-keys` OK; 2120 ключей синхронны по 15 локалям (кроме одного пропущенного `Other` — W7).
- Shared boundaries: 22/22.
- Вырезка: ноль висячих ссылок на built-in-browser / vibedrop / built-in MCP / chatbox-ai роут в коде; миграция v10 сносит legacy-настройки `enabledBuiltinServers`.
- App id: старые `xyz.chatboxapp.app`/`xyz.chatboxapp.ce` — 0 вхождений; `ai.chatbox.app` консистентен (package.json, electron-builder.yml, notarize.js, release/app).
