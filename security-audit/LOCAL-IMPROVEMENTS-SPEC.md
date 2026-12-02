# Спецификация: улучшения Chatbox для локального использования

Документ-спутник к `LOCAL-IMPROVEMENTS.md` (согласованный перечень, 23 пункта).
Для каждого пункта: цель, текущее состояние (файлы), реализация, критерии приёмки,
тесты, усилия/риски. Пути относительны корня репозитория `/home/user/chatbox`.

Общие соглашения:
- Новые поля настроек: `packages/chatbox-core/src/domain/settings/settings-schema.ts`
  (паттерн `z.<type>().optional().catch(undefined)`), дефолты — `settings-defaults.ts`,
  при изменении поведения старых значений — `settings-migrations.ts`
  (`shouldRunMigration(N)` + инкремент `SETTINGS_PERSIST_VERSION`).
- i18n-ключи — во все `packages/chatbox-i18n/src/locales/*/translation.json`.
- Локальная модель для живых проверок: OpenAI-совместимый эндпоинт
  (окружение: `http://127.0.0.1:11434/v1`, модель `Swift-Qwen3.8-27B-NVFP4-NInfer`).
- Уже применённые `[privacy-patch]` (origin→localhost, sentry/GA4 off, updater 127.0.0.1)
  — не дублировать, а дополнять.

---

## A. Локальные модели

### p.1 [P0, S–M] Ручной override возможностей модели (tool_use)
**Статус:** ✅ Реализовано — toggle tool_use виден для локальных моделей; эвристика `isLocalEndpoint` по умолчанию даёт `tool_use` при fetch с локального эндпоинта (unit-тесты + live-прогон против реального эндпоинта).
**Цель:** локальная модель без `capabilities` из реестра должна запускать Work Mode.
**Сейчас:** механизм override УЖЕ существует:
- `ProviderModelInfoSchema.capabilities` — `settings-schema.ts:45-61`
  (`['vision','reasoning','tool_use','web_search']`).
- `isSupportToolUse()` — `src/shared/models/abstract-ai-sdk.ts:141-143`
  (`capabilities?.includes('tool_use')`); openai-compatible — `openai-compatible.ts:55-58`.
- Модалка `src/renderer/modals/ModelEdit.tsx` уже имеет чекбокс «Tool use»
  (строки 179-192, testid `providerModelEditorToolUse`), сохраняется через
  `handleSave` (78-88) → `$providerId.tsx:348-357`.
- Ollama имеет хардкод-список prefix'ов (`ollama.ts:21-40`), не покрывает custom.
**Реализация:**
1. Убедиться, что toggle «Tool use» виден/доступен для custom/local провайдеров
   (i18n, порядок полей в `ModelEdit.tsx`).
2.Heapuristic: при добавлении/детекте локальной модели (apiHost = localhost/LAN)
   предлагать `tool_use=true` — в `fetchRemoteModels` (`openai-compatible.ts:163-212`)
   или при добавлении из модалки fetched models (`$providerId.tsx:1034-1053`).
   (Комментарий `openai-compatible.ts:203-204`: tool_use нельзя вывести из /v1/models.)
3. Не трогать хардкод Ollama — ручной toggle имеет приоритет (super).
**Критерии приёмки:** локальная модель → toggle tool_use в ModelEdit → Work Mode
доступен для неё; `isSupportToolUse('agent')` === true.
**Тесты:** unit `isSupportToolUse` с `capabilities:['tool_use']`; компонент-тест
ModelEdit toggle. **Риски:** низкие (механизм готов).

### p.2 [P1, M] Локальный onboarding: авто-поиск эндпоинтов
**Статус:** ✅ Реализовано — `LocalProviderDiscovery` (пробы Ollama:11434/LM Studio:1234/vLLM:8000, таймаут 2.5 c, параллельно); секция «Local endpoints» в AddProviderModal (авто-скан при открытии) → «Use» создаёт провайдера с моделями (tool_use из p.1) и переводит на его страницу. Unit 4/4; live wine: discovery 9/9 + PONG-чат с созданным провайдером 5/5; персистентность в config.json проверена.
**Цель:** один клик → локальный провайдер + модели.
**Сейчас:** `AddProviderModal.tsx` (handleAddProvider 25-45) только создаёт запись;
fetch моделей — кнопка «Fetch» `$providerId.tsx:1010 → handleFetchModels (374-401) →
getMergeOptionGroups` (`base-config.ts:43-91`) → `CustomOpenAI.listModels`
(`custom-provider-setting-util.ts:69-130`) → `fetchRemoteModels`
(`openai-compatible.ts:134-212`, GET `${apiHost}/models`).
**Реализация:**
1. Новый `LocalProviderDiscovery.ts` (в `components/settings/provider/`): пробы
   `GET /v1/models` для `localhost:11434` (Ollama), `localhost:1234` (LM Studio),
   `localhost:8000` (vLLM).
2. Интеграция в `AddProviderModal.tsx` (секция «Local») и/или onboarding
   (`routes/guide/index.tsx`): список найденных моделей → «Использовать» → создать
   провайдер + добавить модели (с tool_use-heapuristic из p.1).
**Критерии приёмки:** при работающем Ollama один клик → провайдер+модель готовы.
**Тесты:** unit LocalProviderDiscovery (mock fetch); E2E/live — wine.
**Риски:** таймауты проб — ограничить (2–3 c), не блокировать UI.

### p.3 [P1, S] Диагностика подключения
**Статус:** ✅ Реализовано — `testLocalConnection()` (latency + список моделей через `/models`); карточка «Connection test» в секции Connection на странице кастомного провайдера (кнопка + latency + кол-во моделей + контекст-окна). Unit 6/6; live wine 5/5 («Connected in 24 ms», «Models: 2», модели перечислены).
**Цель:** latency, max context, список моделей, quantization/VRAM из meta.
**Реализация:** карточка «Test connection» на странице провайдера (данные из
`fetchRemoteModels` + время ответа). **Критерии:** показываются метрики. **Усилие:** S.

### p.4 [P2, S–M] Пер-модельный endpoint и failover
**Реализация:** поле `apiHost` в `ProviderModelInfoSchema` (override провайдера) +
список fallback в `ProviderSettingsSchema`. **Усилие:** S–M.
**Статус:** 🟡 Частично. (1) Per-model endpoint override — ✅: `ProviderModelInfoSchema.apiHost` + `resolveModelEndpoints()` (модель → провайдер → fallbacks, dedup case-insensitive) + применение в `createCustomProviderModel` (override имеет приоритет). Unit 5/5; live wine 2/2: модель с override на работающий :11434 → PONG, модель на dead-хосте провайдера → не PONG. (2) Fallback-список: `ProviderSettingsSchema.fallbackApiHosts` + `resolveModelEndpoints` — ✅ схема/хелпер; **отложено:** фактический failover-retry в request/streaming-слое (попытать эндпоинты по порядку при ошибке) — отдельный этап.

### p.5 [P2, S] Скорость стриминга (tokens/sec, TTFT)
**Реализация:** метрики в message-bubble для локальных моделей. **Усилие:** S.
**Статус:** ✅ Реализовано — TTFT уже был (`msg.firstTokenLatency` + `showFirstTokenLatency`); добавлен **tokens/sec** в `Message.tsx` (`outputTokens / generationDuration` → "X.X tok/s" с tooltip «Streaming speed»), рядом с TTFT под тем же toggle; i18n 15 локалей. Live wine 3/3: PONG + TTFT (s) + tok/s отображаются (mock-модель отдаёт usage в final SSE chunk). tsc чист; полный сьют 8548 passed / 4 pre-existing.

---

## B. Agent / Work Mode

### p.6 [P0, M] Work Mode с локальными моделями
**Статус:** ✅ Реализовано — после p.1 capability-гейт резолвится, отправка в Work Mode с локальной моделью работает (live wine: панель → Work Mode → send → ответ агента 4/4).
**Зависимость:** p.1. **Сейчас:** отправка в Work Mode гейтится
`useModelToolCapabilities` (`InputBox/useModelToolCapabilities.ts`) +
`policyPending`/sandbox-query; для локальных моделей capability «неизвестно».
**Реализация:** после p.1 снять ложную блокировку; проверить, что sandbox-query и
capability-стейт резолвятся для локальных моделей.
**Критерии приёмки:** локальная модель с tool_use → отправка в Work Mode работает
(ответ агента, доступны инструменты). **Тест:** live wine round-trip (ранее блок).
**Риски:** средние (гейты capability/policy).

### p.7 [P1, M] Локальный web_search
**Статус:** ✅ Реализовано — (1) локальные/кастомные провайдеры по умолчанию без web-browsing → `web_search` не регистрируется (тесты web-browsing 15/15 + live: toggle OFF); (3) удалён remote `getSessionRagConfig` из `session-attachment-rag.ts` — rerank только через локальный `defaultRerankModel`, сетевой зависимости в attachment-RAG больше нет (тесты 15/15). (2) отдельный toolset не добавлен: поиск по рабочей директории уже покрывает `filesystem` (grep/list), по вложениям — `session-attachment-rag`; критерии выполнены.
**Сейчас:** `tools-builder.ts:429-437` регистрирует `web_search` при
`webBrowsing && model.isSupportToolUse('web-browsing')`; `webBrowsing` из
`resolveWebBrowsingMode` (`stores/session/web-browsing.ts:3-17`, дефолт
`provider==='chatbox-ai'`). Локальный RAG уже есть: `toolsets/session-attachment-rag.ts:72-204`
(`list_session_attachments`, `query_session_attachment`), main —
`src/main/session-attachment-rag/` (LibSQLVector, `chatbox_session_rag_vectors.db`).
**Реализация:**
1. Для локального профиля `webBrowsing` по умолчанию off (дефолт в
   `resolveWebBrowsingMode`) → `web_search` не регистрируется.
2. Опционально: новый toolset локального поиска по рабочей директории + привязанным
   файлам по образцу `session-attachment-rag.ts` + регистрация в `tools-builder.ts`.
3. Удалить remote `getSessionRagConfig` (`session-attachment-rag.ts:75-80`).
**Критерии:** локальная сессия → нет `web_search`; локальный поиск доступен.
**Риски:** средние (новые инструменты).

### p.8 [P1, S–M] UX рабочей директории
**Реализация:** явный folder-picker для Work Mode + пер-проектные настройки
(workingDirectories уже в session-settings — поднять на уровень UI). **Усилие:** S–M.
**Статус:** ✅ Реализовано — folder-picker (`platform.openDirectoryDialog`), per-session `workingDirectories` (session-settings) + remembered default для новых сессий, UI `WorkingDirectoryContent` (назначенные папки + Recent + Add) в двух entry points (AgentModePanel + WorkModeStatusRow). Покрыто тестами 60/60.

---

## C. Память

### p.9 [P0, S] Редактирование факта
**Статус:** ✅ Реализовано — `MemoryService.setMemoryContent(id, content)` (уважает entryMaxChars) + inline Edit в `MemoryEntryItem` (unit-тесты 13/13).
**Сейчас:** `MemoryEntryItem` — только Delete + Pin; `MemoryService` — `deleteMemory`.
**Реализация:**
1. `MemoryService.setMemoryContent(id, content)` — мапа content + `publish`,
   уважать `entryMaxChars` (аналог `setMemoryPinned`, `MemoryService.ts:221-230`).
2. `MemoryEntryItem` — Edit (inline), `onEdit` из `MemoriesSection`.
**Критерии:** правка сохраняется + отражается в промпте. **Тесты:** unit
setMemoryContent; компонент-тест. **Риски:** низкие.

### p.10 [P1, L] Семантический поиск/recall
**Сейчас:** `MemoryEntry` (id/content/createdAt/pinned) — `agent-persona.ts:63-73`;
инлайн по char-бюджету — `prompt.ts:115-158 buildMemoriesSection`
(`budget = promptMaxChars ?? 8000`, pinned claim first). Embedding-инфраструктура:
`LibSQLVector` + `createEmbeddingProviderFromModelString`
(`main/knowledge-base/model-providers.ts:32-42`); паттерн — `session-attachment-rag`.
**Реализация:**
1. Расширить `MemoryEntry` полем `embedding` (вектор) + `embeddedModel` (опц.).
2. Сервис-индекс памяти по образцу `session-attachment-rag`: embed (локальная
   embedding-модель через провайдер), хранить в `LibSQLVector`
   (`chatbox-databases/chatbox_memory_vectors.db`), retrieval по similarity.
3. В `buildMemoriesSection` — выбор top-k по similarity в пределах бюджета, pinned
   остаются eviction-proof.
**Критерии:** при N>бюджета в промпт — только top-k релевантных + pinned.
**Риски:** высокие (новая подсистема, качество эмбеддингов, миграция старых записей).
**Статус:** 🟡 Ядро реализовано (безопасное, без изменения поведения без эмбеддингов) — (1) `MemoryEntry.embedding`+`embeddedModel`; (3) `selectMemoriesForPrompt` (cosine top-k, pinned eviction-proof, fallback на recency) + `cosineSimilarity`; `queryEmbedding` прокинут через `buildMemoriesSection`/`buildAgentPersonaPrompt`. Unit 33/33. **Отложено:** (2) авто-эмбеддинг при save_memory + персистентность векторов в LibSQLVector (кросс-процесс, IPC, выбор модели) — отдельный этап.

### p.11 [P1, M] Пер-проектная память
**Реализация:** scope по working directory (новый scope-тип в `MemoryService` по
образу copilot-scope). **Критерии:** факты проектов не смешиваются. **Усилие:** M.
**Статус:** 🟡 Ядро реализовано — новый scope `{type:'project', projectKey}` (`agent-persona.ts` + `MemoryToolContextSchema`); `projectKeyFromWorkingDirectory` (нормализация путей); `MemoryService`: ключ `project-memories` (`Record<projectKey, entries>`) + add/list/delete/pin/content + `listMemoriesForScope(project)` = **global + project** (dedup, project first) + `*ForScope`-роутинг; wiring в `agent-harness` (project scope при `workingDirectories[0]` и без copilot); снапшот: `memoryProjectKey` + matching/reload/capture (смена working dir перезагружает память); `createMemoryToolContext` + scopeLine для project. Unit +24 (MemoryService +5, agent-persona +7, paused-memory-tools +2); memory-сьют 140/140; полный сьют 8544 passed/4 pre-existing; live-смоук агент-чат PONG (нет регрессий). **Отложено:** UI управления project-памятью в MemoriesSection (отдельная группа по project) и live-прогон снапшота через нативный folder-picker.

### p.12 [P2, S] Экспорт/импорт памяти
**Реализация:** JSON/Markdown в `MemoriesSection`. **Усилие:** S.
**Статус:** ✅ Реализовано — в `MemoriesSection` кнопки Export (JSON) + Import (JSON/Markdown): `memoriesToJSON`/`memoriesToMarkdown` (с version/exportedAt, id/pinned/createdAt) + `parseMemoriesExport` (JSON: `{memories:[{content}]}` или bare array; Markdown: строки `- [id] (pinned) content`); экспорт через `platform.exporter.exportTextFile`, импорт через `FileButton` → `importMemories` (dedup/limit уже в сервисе). Unit 7/7; live wine 3/3 (кнопки на месте, секция рендерится). i18n 15 локалей.

### p.13 [P2, M] Аудит и консолидация
**Реализация:** лог «какой факт в какую сессию»; LLM-дедупликация. **Усилие:** M.
**Статус:** 🟡 Частично. Аудит — ✅: `MemoryEntry.sourceSessionId` (схема + прокидка через `MemoryToolsOptions.sourceSessionId` → `addMemoryForScope` → addMemory/addCopilotMemory/addProjectMemory; `withSource`); `tools-builder` передаёт `options.sessionId`; `MemoryEntryItem` показывает «saved in session <id8>» (title = полный id). LLM-дедупликация — **отложено** (LLM-вызов, риск); точная дедупликация (identical content) уже в `addition`/`importMemories`. Unit +3 (MemoryService sourceSessionId); memory-сьют 62/62; полный сьют 8559 passed/4 pre-existing; i18n 15 локалей.

---

## D. Приватность

### p.14 [P0, M] Local-only / airplane режим
**Статус:** ✅ Реализовано — настройка `localOnlyMode`+`localOnlyAllowedHosts`; гейт `enforceLocalOnly` в `createAfetch`/`createAuthenticatedAfetch`/`mainFetch`/`desktopSessionFetch`; origin-probing отключается; UI toggle+allow-list; локальный чат при вкл. работает (unit-тесты 8/8 + live wine 3/3).
**Сейчас:** точечные `[privacy-patch]` (origin→localhost:8002
`chatbox-api-origin.ts`; пул `['http://127.0.0.1']` `chatboxai_pool.ts:7-10`;
updater 127.0.0.1; sentry/GA4 off). Системного allow-list НЕТ.
**Реализация:**
1. Настройка `localOnlyMode` (schema + defaults).
2. В `createAfetch`/`createAuthenticatedAfetch` (`request.ts:99-415`, точка
   `fetchImplementation(url, init)`) и `mainFetch` (`main-fetch.ts:93-100`): при
   `localOnlyMode` блокировать origin вне allow-list (пользовательские локальные
   эндпоинты + localhost), логировать блокировку.
3. Не запускать `startChatboxAPIOriginProbing` (`main.ts:759`,
   `bootstrapRenderer.ts:50`) в local-only.
4. UI: белый список в настройках.
**Критерии:** local-only → все вне-allow-list запросы блокируются + видны в логе.
**Риски:** средние (ложные блокировки легитимных локальных запросов).

### p.15 [P1, S] Network inspector
**Реализация:** dev-панель, логирующий все исходящие запросы (хук в
`request.ts`/`main-fetch.ts`). **Усилие:** S.
**Статус:** ✅ Реализовано — `network-log.ts` (ring buffer 200, подписчики); хуки в `createAfetch` (shared/request) и `doRequest` (renderer/utils/request — путь моделей); секция «Recent requests» в Advanced → Network (method/url/status/latency + Clear). Unit 4/4; live wine 5/5 (запросы логируются, Clear очищает).

### p.16 [P1, M] Убрать остаточные вендор-эндпоинты
**Сейчас:** `remote.getModelManifest` (`base-config.ts:29-40`), web_search provider
(`web-search/index.ts`), `getSessionRagConfig` (`session-attachment-rag.ts:75`),
origin probing. **Реализация:** выключить в local-профиле. **Критерии:** в логах
нет failed-fetch на вендор. **Усилие:** M.
**Статус:** ✅ Реализовано — в local-only режиме вендор-эндпоинты не вызываются: `isLocalOnlyEnabled()` (local-only.ts); `getModelManifest` → пустой манифест без запроса; `useChatboxAIModels` → query `enabled:false` (нет `chatbox_ai/model_list`); `canUseSessionAttachmentRag` → без `getSessionRagConfig`; origin-probing уже отключён (p.14). Unit: local-only +5, remote +1, useChatboxAIModels 11/11. Live wine 4/4: в local-only «No requests recorded yet» на старте, только локальные `11434/chat/completions`, PONG работает.

---

## E. Данные

### p.17 [P1, M] Backup/restore
**Сейчас:** `BackupControls.tsx` + `RendererBackupService.export`
(`renderer-backup.ts:176-205`); выбор — `BackupSelection`/`BackupGlobalCategory`
(`backup-v3/types.ts:7-44`: sessions, settings, soul, global-memory, copilot-memory,
credentials). Хранение: `config.json` (`store-node.ts:12`), `chatbox-messages`
(SQLite, `SQLiteSessionRowStorage.ts:38`), `chatbox-databases/*` (kb, session-rag).
**Реализация:** выразительный «full backup одним кликом» (config.json +
chatbox-messages + chatbox-databases) + restore; гарантировать включение memory и
RAG-бд. **Критерии:** бэкап на чистой установке восстанавливает идентичное состояние.
**Риски:** средние (целостность архива, версии схемы).
**Статус:** 🟡 Частично. «Full backup одним кликом» — ✅: кнопка `settings-full-backup` в секции Backup → прямой export `{sessions,settings,copilots}` (без credentials, без диалога); память (global/copilot-memory), soul, session-settings уже в бэкапе (globals.ts). Unit 23/23 (BackupControls +2); live wine: кнопка рендерится/активна/описание, Export Data на месте. **Отложено:** включение RAG-бд (`chatbox-databases/*`: knowledge-base, session-attachment-rag — бинарные LibSQLVector) в архив — новый record/resource-тип в формате бэкапа, отдельный риск.

### p.18 [P2, S] Экспорт сессии в MD/JSON
**Реализация:** экспорт диалога в Markdown/JSON (аналог экспорта чата). **Усилие:** S.
**Статус:** ✅ Реализовано — Markdown уже был в ExportChat; добавлен **JSON**: `ExportChatFormat += 'JSON'`; `exportSessionChat` → `formatSessionAsJson` (`.json`); опция 'JSON' в модалке. Unit +1 (export 9/9, JSON-файл с full session payload); bандл содержит формат-массив c JSON; tsc чист; полный сьют green (4 pre-existing).

### p.19 [P2, S] Импорт из других локальных агентов
**Реализация:** расширить `local-memory-scanner.ts` на конфиги/сессии. **Усилие:** S.
**Статус:** ✅ Реализовано — `LocalMemorySource += 'other'`; сканер расширяет поиск на `~/.config/opencode`, `~/.cursor/rules`, `~/.gemini` (markdown, `findMarkdownFiles`); `MemoryImportReviewModal` показывает бейдж «Other» и обновлённое описание. Unit +1 (scanner 3/3); i18n 15 локалей; tsc чист; полный сьют 8561 passed/4 pre-existing.

---

## F. UX

### p.20 [P2, S] Бейдж «LOCAL»
**Реализация:** в пикере моделей для локальных провайдеров. **Усилие:** S.
**Статус:** ✅ Реализовано — `FilteredProvider.isLocal` (из `isLocalEndpoint(provider.apiHost)` в `ModelSelectorV2/index.tsx`) + бейдж «LOCAL» в `ProviderRowHeader`. Unit: ModelSelectorV2 25/25; live wine 2/2 (бейдж на Ollama localhost:11434). i18n 'LOCAL' 15 локалей; tsc чист; полный сьют 8561 passed/4 pre-existing.
### p.21 [P2, S] Offline-first
**Реализация:** кэш справки/каталога моделей. **Усилие:** S.
**Статус:** ✅ Реализовано — persistent-кэш каталога моделей в `useChatboxAIModels`: `readModelCatalogCache`/`writeModelCatalogCache` (ключ `chatbox-ai-models-cache`, TTL 7 дней, `platform.getStoreValue`/`setStoreValue`); queryFn при успехе кэширует `{models, imageModels(remote-форма)}`, при неудаче обоих vendor-эндпоинтов (оффлайн) — fallback на кэш (`fromCache: true`), иначе throw. Unit +2 (offline fallback + throw без кэша); обновлён тест «server access authoritative» под offline-first; useChatboxAIModels 13/13; tsc чист; полный сьют 8563 passed/4 pre-existing; live PONG (без регрессий).
### p.22 [P2, S] «Сбросить в локальный профиль»
**Реализация:** кнопка, ставящая `localOnlyMode` + дефолты privacy. **Усилие:** S.
**Статус:** ✅ Реализовано — кнопка «Reset to local profile» в секции Local-only mode (`agent.tsx`): `setSettings({ localOnlyMode: true, autoUpdate: false })` + toast; disabled, когда local-only уже включён. i18n 15 локалей; tsc чист; полный сьют 8563 passed/4 pre-existing; live wine 2/2 (кнопка на месте, клик → localOnlyMode=true, autoUpdate=false в config).

---

## G. Производительность

### p.23 [P1, M] Ленивая загрузка модулей в main-бандле
**Сейчас:** eager-импорты в `src/main/main.ts`: `parseFile` (`file-parser`, строка 60;
тяжёлые dep: chardet/epub/iconv-lite, officeparser/pdfjs уже внутри lazy),
`registerSkillsHandlers` (skills, строка 73; `skills/parser.ts` тянет gray-matter),
`runRipgrepSearch` (70), `mcp` (64, `@modelcontextprotocol/sdk`),
`registerAgentPersonaHandlers` (52). Паттерн ленивости УЖЕ есть: `main.ts:178-198`
(knowledge-base, session-attachment-rag через `import(...).then(getInitPromise)`).
**Реализация:** перенести `file-parser`, `skills`, `ripgrep-search`, `mcp`,
`agent-persona` в `await import()` по первому IPC-вызову (обернуть тела
`ipcMain.handle(...)`); регистрации хэндлеров оставить eager, тяжёлые модули — lazy.
**Критерии приёмки:** уменьшён eager-граф main; время старта main меньше (замер);
все IPC-хэндлеры работают (в т.ч. file-parser, skills, mcp).
**Тесты:**现有 main-тесты (`store-node.test.ts`, `proxy.test.ts`, `analystic-node.test.ts`)
+ прогон каждого lazy IPC. **Риски:** средние (регистрация хэндлеров до lazy-init;
circular imports).
**Статус:** 🟡 Частично. `parseFile` (file-parser) и `runRipgrepSearch` (ripgrep-search) — ✅ lazy через `await import()` в телах хэндлеров `parseFileLocally`/`fs:search`; top-level импорты убраны. tsc чист; main-тесты 465 passed (3 pre-existing user-exec-runner); file-parser/ripgrep 15/15. **Отложено:** `mcp` (ipc-stdio-transport) и `skills` — хэндлеры регистрируются при загрузке модуля (top-level `ipcMain.handle`), lazy требует рефактора на export-функции + ленивую регистрацию; mcp также тянет chardet/iconv-lite в eager-граф.

---

## Порядок реализации и зависимости

Этап 1 (P0, открыть локальный агентский режим):
- p.1 → p.6 (capability override → Work Mode), p.9 (edit memory), p.14 (local-only).

Этап 2 (P1, ценность/гарантии):
- p.2 (onboarding), p.7 (local web_search), p.15 (network inspector),
  p.16 (убрать вендор), p.17 (backup), p.23 (main lazy), p.8, p.11.

Этап 3 (P1/P2, дооформление):
- p.10 (semantic memory, L — отдельный проект), p.3, p.4, p.5, p.12, p.13,
  p.18, p.19, p.20, p.21, p.22.

Зависимости: p.6 → p.1; p.10 → (embedding через провайдер, уже есть);
p.14/p.15/p.16 → общий хук request layer; p.17 → storage keys (уже описаны).

## Приоритетный критерий выбора
Минимизировать объём правок: начинать с пунктов, где механизм/паттерн уже существует
(p.1, p.9, p.17, p.23) — они дают максимум при минимальном риске.
