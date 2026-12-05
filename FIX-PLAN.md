# FIX-PLAN — реализация правок по REVIEW-TIMLEAD

- **База:** origin/main → main (14 коммитов, local-first)
- **Дата:** 2026-12-03
- **Статус фактчека:** все file:line из REVIEW-TIMLEAD.md сверены с кодом — соответствуют
- **Статус: ВЫПОЛНЕНО** (2026-12-04). Гейты: tsc 0; lint 104 ошибок — все pre-existing (база origin/main: 106); i18n-keys OK; shared-boundaries OK; renderer-colors OK; prettier (main.ts, memory-tools.ts) OK; test:unit — 8596 passed, 4 падения pre-existing/окружение (user-exec-runner ×3 — падает и на origin/main; SQLite-staging 100k — timeout под параллельной нагрузкой, standalone зелёный).

## Решения (фиксированные)

- **C1 — НЕ ПРОВОДИТСЯ.** `enforceLocalOnly` не накладывается на `doRequest`/запросы к провайдерам: ИИ-модели могут жить в корпоративной/локальной сети. Транспорт запросов к моделям не трогаем.
- **Инвариант:** запросы к внешним провайдерам (OpenAI/Anthropic/любой кастомный apiHost) должны продолжать работать. Все изменения — только config-уровень и observability, не блокирующие.
- C2, C3, C4, C5, W1–W13 и все minor — исполняются.

## Фаза 1 — пользователь-видимые P0

### 1.1 C2 — Артефакт-превью (Artifact.tsx:263)
- Создать `src/renderer/static/preview/index.html` — самодостаточная страница (CSP `<meta>`, слушатель `postMessage` для `html`/`reload` сообщений, как сейчас отправляет `Artifact`).
- `iframeOrigin` направить на bundled-путь (dev: dev-server, prod: relative от dist). Учесть, что в `file://`-контексте origin iframe — `null`: `postMessage` из `Artifact` ставить `targetOrigin: '*'` (payload не содержит секретов) или оставить `'*'`-broadcast как сейчас.
- Fallback: если страница не загрузилась (onError) — показать «превью недоступно в local-режиме» вместо пустого iframe.
- **Приёмка:** HTML-артефакт рендерится в dev и prod; нет запросов к 127.0.0.1:80.

### 1.2 C3 — Демо-ассеты (initial_data.ts:62, 91, 120, 149, 216, 244, 330–515, 530–594, 657, 846)
- Оригиналы были на vendor-хостинге (нейтрализованы) — в репо их нет. Создать компактный набор локальных SVG-плейсхолдеров (аватары + image-demo) в `src/renderer/static/images/`.
- Заменить все `http://127.0.0.1/copilot-avatar/*` и `/image-demo/*` на bundled-пути.
- **Приёмка:** на первом запуске у нового пользователя все демо-аватары/картинки отображаются; zero external requests (проверить network-log).

### 1.3 C4 — Origin-пул (chatboxai_pool.ts, bootstrapRenderer.ts)
- В local-first сборке пул не несёт ценности: убрать probe-циклы (`PRIMARY_PROBE_INTERVAL_MS`, `FALLBACK_PROBE_INTERVAL_MS`, таймеры, `isOrigin` c `https://`-требованием, кэш `readCache`).
- `getChatboxAPIOrigin()` — стабильно возвращает локальный origin (единая константа, см. 3.6).
- Удалить вызовы `startChatboxAPIOriginProbing` из `src/renderer/app/bootstrapRenderer.ts:51` и `src/main/main.ts:757-761` — гонка initLocalOnlyPolicySync снимается сама.
- Обновить `src/shared/request/chatboxai_pool.test.ts` под новое поведение.
- **Приёмка:** нет периодических запросов к localhost:80; тесты пула зелёные; поведение `getChatboxAPIOrigin()` покрыто тестом.

### 1.4 C5 + W13 — renderer-colors и lint
- `scripts/renderer-color-baseline.json:62` — удалить stale-запись `VibedropPublish.tsx` (или `node scripts/check-renderer-colors.mjs --update`).
- `NetworkInspectorRow.tsx:54,57` — `#16a34a`/`#dc2626` → `c="chatbox-success"`/`c="chatbox-error"` (или `var(--chatbox-*)`).
- `ProviderConnectionTest.tsx:55` — `c="red"` → `c="chatbox-error"`.
- `BackupControls.tsx:255`, `$providerId.tsx:640` — `id="full-backup"`/`id="provider-connection-test"` → `useId()`.
- **Приёмка:** `check:renderer-colors` — зелёный; `pnpm lint` — 0 новых ошибок (счётчик не вырос над pre-existing 106).

## Фаза 2 — логика (W1–W13)

### 2.1 W1 — app-updater.ts:103-109
- `tryUpdate()`: ранний выход (1 `log.info` + return) до formation `feedUrls`; удалить 5 дубликатов мёртвого URL.
- **Приёмка:** на каждом чеке 0 исходящих попыток; лог 1 строка.

### 2.2 W2 — main.ts:889-909 (refresh local-only политики)
- Перенести `refreshLocalOnlyPolicy()` на `store.onDidAnyChange` (filter по ключу `settings`); убрать точечные вызовы из `setStoreValue` и `setAllStoreValues`; `delStoreValue` покрывается автоматически.
- **Приёмка:** тест: set/del/setAll `settings` → политика актуальна без рестарта.

### 2.3 W3 — MemoryService (кросс-дедуп global↔project)
- `addProjectMemory`: перед записью проверять совпадение по `content` (trimmed, case-insensitive) с глобальным списком; при совпадении — не дублировать (return существующую).
- **Приёмка:** тест: одинаковый факт в global и project → 1 копия в `listMemoriesForScope`, бюджет считается один раз.

### 2.4 W4 — MemoryEntryItem.tsx:41
- Валидация редактора: передать `memoryEntryMaxChars` из settings (settings.agent) в `MemoryEntryItem` вместо хардкода `MEMORY_ENTRY_MAX_CHARS`.
- **Приёмка:** тест: при `memoryEntryMaxChars=500` редактор блокирует >500; при 2000 — принимает до 2000.

### 2.5 W5 — MemoriesSection.tsx:149,178
- `listMemories()` — `.catch` + error-toast в `refresh()` и init-useEffect; `loading` всегда сбрасывается.
- **Приёмка:** сбой storage → toast, нет перманентного спиннера, нет unhandled rejection (тест с mocked reject).

### 2.6 W6 — ProjectMemoriesSection.tsx:59,67,72
- `handleDelete`/`handleClear`/`handleTogglePin` — try/catch + toast при сбое. `refresh()` (:38-45) — не глотать ошибки молча: передать в состояние ошибки (пустой список ≠ сбой).
- **Приёмка:** тесты на reject-пути.

### 2.7 W7 — i18n ключ `Other`
- Добавить `"Other"` во все 15 `packages/chatbox-i18n/src/locales/*/translation.json` (переводы по глоссарию).
- **Приёмка:** `check:error-i18n-keys` OK; скрипт-проверка паритета ключей en↔остальные — 0 дельты.

### 2.8 W8 — AddProviderModal.tsx:68
- `handleUseLocalProvider`: перед созданием проверять `customProviders` по нормализованному `apiHost` (strip scheme/порты по дефолту/хвостовые `/`); при совпадении — не создавать, показать существующий (или тост «уже добавлен»).
- **Приёмка:** тест: двойное «Use» Ollama → 1 провайдер.

### 2.9 W9 — uiStore.ts:32,38-40,205-241
- Удалить `'web'` из `SessionPanelTab`, `webTab`, `unseenWebTabs`, `revealSessionWebTab`, `forgetSessionWebTab`; обновить комментарий :31.
- **Приёмка:** tsc 0; тесты стора зелёные.

### 2.10 W10 — per-model endpoints / fallbackApiHosts (безопасно для внешних)
- Реализовать на **config-уровне** в `createCustomProviderModel` (providers/utils.ts:44+): резолвинг `model.apiHost ?? provider.apiHost` дополнить `resolveModelEndpoints` (использовать существующую функцию — она уже отсортирована по приоритету и дедуплена). Транспорт (`doRequest`) не трогаем.
- `fallbackApiHosts` начинает реально использоваться при пустом/недоступном первичном хосте на уровне выбора config; failover на уровне запросов — вне этой фазы.
- **Приёмка:** тесты: model.apiHost > provider.apiHost > fallbacks; запросы к внешним провайдерам без fallbacks — поведение не изменилось (regression-тесты request-слоя).

### 2.11 W11 — builtin-sync.ts:99-101
- `syncBuiltinSkills()`: убрать стук в `localhost:8002` (оставить только локальный manifest-путь); `getApiOrigin` — на общую константу (см. 3.6). Удалить мёртвую ветку `USE_LOCAL_API`. Обновить устаревший комментарий `src/main/skills/builtin/index.ts:7-8`.
- **Приёмка:** старт приложения — 0 запросов на :8002, 0 warn.

### 2.12 W12 — ProviderConnectionTest.tsx:16
- `handleTest` — mounted-guard (ref, сброс при unmount) против setState после await.
- **Приёмка:** тест: unmount во время теста → без warning/ошибки.

## Фаза 3 — гигиена (minor)

### 3.1 Формат
- `src/main/main.ts:1056` — убрать ведущий пробел; `memory-tools.ts:28` — убрать ведущий пробел в description. Прогнать `prettier --check` по обоим файлам.

### 3.2 Мёртвый код вырезки
- `package.json:188-189` — удалить `@vibedrop/cli`, `@vibedrop/sdk`; `pnpm install` (lock).
- `RemoteDialogWindow.tsx:19-20` — удалить `checkRemoteDialog` и вызовы.
- `SkillsSection.tsx:177,203` — убрать мёртвое `builtinDefaultsInitialized ? [] : []`.
- `test/integration/mcp/controller.test.ts:106` — обновить заголовок (без «builtin license credentials»).
- `SettingsManagementReal.stories.tsx:130,453` — заменить sample `chatbox-product-info`; перегенерировать `uiInventory.generated.ts`.
- `src/main/adapters/sentry.ts:12-40` — убрать мёртвый хук `onDidAnyChange`/`sentryInitialized`; API `initSentry()` оставить как no-op (точки вызова не трогать).

### 3.3 i18n / копирайт
- `agent.tsx:160` — placeholder в `t()`.
- `MemoriesSection.tsx:347` — «Local Claude and Codex» → «local agents» (+ переводы).
- `hooks/mcp.ts` — `trackEvent('toggle_mcp_server', { server_type: 'custom' })` — убрать константное поле.

### 3.4 Дедупликация логики
- **Local-host:** одна shared-утилита `isLocalHost` (строгие текущие семантики allow-list — **не расширять**, C1). Объединить `local-only.ts:55-78`, `network_utils.ts:6-23`, `openai-compatible.ts:139-154`; `extractHost` — резать порт везде одинаково.
- **Сортировка pinned-first/createdAt:** общий утил-хелпер; заменить в `MemoriesSection.tsx:449`, `CopilotMemoriesSection.tsx:130`, `ProjectMemoriesSection.tsx:139`.
- **getOS-маппинг:** хелпер в shared; использовать в `agent-harness.ts:245` и `memory-context.ts:19`.

### 3.5 Observability request-слоя (без блокировок!)
- `request.ts:235-281` — `uploadFile` (XHR): подключить только network-log (запись), **без** enforceLocalOnly.
- `request.ts:295-346` — `createAuthenticatedAfetch`: лог в network-log как у `afetch`.
- **Приёмка:** инспектор показывает все запросы; поведение запросов к внешним провайдерам не изменилось.

### 3.6 Магические origin-константы
- Единая константа `LOCAL_API_ORIGIN` (`http://localhost:8002`) в shared; заменить разбросанные литералы: `chatbox-api-origin.ts:1`, `chatboxai_pool.ts:11`, `builtin-sync.ts:101`, `native-account.ts:64`, `native-document-parser.ts:19`, `native-license.ts:26`, `native-report.ts:7`, `native-web-search.ts:86`.
- Убрать пустой stub `setDynamicChatboxAPIOrigin` (и вызовы из пула) и мёртвую env-ветку `isChatboxAPIOriginOverridden` — с сохранением поведения.

### 3.7 Мёртвые пути
- `agent-persona.ts:82-86` + `prompt.ts:150-186` — удалить similarity-recall (`embedding`, `embeddedModel`, `queryEmbedding`) из типов, промпта и тестов.
- VibeDrop-поля settings (`settings-schema.ts:535-541`): миграция **v11** — стереть `vibedropPublishKey`, `vibedropSlugs`, `vibedropSessionPublications`; убрать использование в `useAuthTokens.ts:38-45` и `export-projection.ts:22`.

### 3.8 Доки
- Удалить/обновить: `docs/technical/vibedrop-publish.md`, `docs/technical/chatbox-virtual-cli.md`, `docs/electron-cdp-automation.md:164`.

## Фаза 4 — тесты и верификация

### 4.1 Новые тесты
- LOCAL-бейдж в ModelSelectorV2.
- AddProviderModal: dedup по apiHost + discovery.
- ProviderConnectionTest: unmount-guard.
- NetworkInspectorRow: рендер.
- «Reset to local profile» — пользовательский путь.
- Regressions: request-слой для внешних провайдеров (запрос к `https://api.openai.com` и кастомному apiHost — без изменений).

### 4.2 Финальные гейты (все должны быть зелёными)
1. `node --max-old-space-size=8192 ./node_modules/typescript/bin/tsc --noEmit`
2. `pnpm lint` — 0 новых ошибок
3. `pnpm check:error-i18n-keys`
4. `pnpm check:shared-boundaries`
5. `check:renderer-colors`
6. `pnpm vitest run` по всем затронутым файлам + `pnpm test:unit` (full)

## Не трогаем (явный запрет)

- `src/renderer/utils/request.ts` `doRequest` — без enforceLocalOnly (решение C1).
- Транспорт запросов к провайдерам (fetch/IPC) — без блокировок и изменения порядка.
- Семантики allow-list local-host — только объединить, не расширять.
- Роут `/settings/provider/chatbox-ai` — живой, deep links на него корректны.

## Порядок и зависимости

- Фаза 1 — параллельно, независимы.
- Фаза 2 — параллельно; 2.10 после 3.6 не требуется, но 3.6 (константа origin) стоит сделать до 2.11.
- Фаза 3 — после 2; 3.7 v11-миграция требует проверить фикстуры `published-backups/*` и `migration.test.ts`.
- Фаза 4 — после всего; полный прогон гейтов.
