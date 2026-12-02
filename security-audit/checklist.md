# Чек-лист: отключение/удаление сбора данных в Chatbox CE (домашнее использование)

Версия 2.0 (2026-11-30). Изменения: DNS-блок-лист в системе **не используется** — все адреса сбора
нейтрализуются в коде (патч v2 + build-флаг `USE_LOCAL_API`), свойство приватности живёт в репозитории.

Для каждого пункта: **Что** → **Как** (настройка / код) → **Проверка**.
Нумерация инвентаря — из `REPORT-2.0.md` раздел 2.

---

## 1. Настройки UI (без перекомпиляции)

### 1.1 Локальный LLM-провайдер (закрывает A-1, A-5 — КРИТИЧЕСКИЙ)
- Что: дефолт новой установки — `provider: ChatboxAI, modelId: chatboxai-4` (`src/shared/defaults.ts:23-24`); все сообщения идут на `api.chatboxai.app/gateway/*` (`src/shared/providers/definitions/models/chatboxai.ts:128-165`).
- Как: Settings → Provider → выбрать Ollama / LM Studio / OpenAI-compatible (локальный эндпоинт) и использовать его во всех сессиях. Удалить/не вводить license key ChatboxAI.
- Проверка:
  - mitmproxy: при переписке с локальной моделью нет запросов ни к `api.chatboxai.app`, ни к `127.0.0.1:8002` gateway.
  - Даже при случайном выборе ChatboxAI-провайдера запросы уходят на `http://localhost:8002` (см. 2.0) и никуда не выходят.

### 1.2 Выключить «Enable optional anonymous reporting» (C-1…C-3)
- Что: `allowReportingAndTracking` (default true, `packages/chatbox-core/.../settings-defaults.ts:42`).
- Как: Settings → Advanced → снять галку.
- Проверка:
  - `grep allowReportingAndTracking ~/.config/Chatbox/config.json` → `false`.
  - mitmproxy: нет запросов к `google-analytics.com`, `plausible.midway.run`, `sentry.midway.run` (после патча v2 и без него — см. 2.1…2.3).

### 1.3 Выключить автообновления (D-4)
- Как: Settings → Advanced → autoUpdate off (+ betaUpdate off).
- Проверка: `config.json` → `"autoUpdate": false`; в логах main нет `Update timer started`. После патча v2 фид'ы обновления всё равно указаны на `127.0.0.1`.

### 1.4 (опционально) Выключить autoLaunch
- Как: Settings → Advanced → autoLaunch off.
- Проверка: `main/autoLauncher.ts` — синхронизация с реестром/launchd; сетевых вызовов нет.

---

## 2. Код-патчи (перекомпиляция обязательна)

 ### 2.0 Build-флаг `USE_LOCAL_API` (НЕдостаточен сам по себе — см. 2.1b)
 - Что: встроенный механизм — `src/shared/request/chatbox-api-origin.ts:8`: при `USE_LOCAL_API` API-origin = `http://localhost:8002`, проба server-advertised origin'ов отключена (`chatboxai_pool.ts:242`); флаг определяется в сборке для main (`electron.vite.config.ts:218`) и renderer (`:364`); в preload `process.env` не используется.
 - **Найденный при wine-тесте дефект**: в renderer `process.env` подменяется Vite-define на `{}`, поэтому runtime-проверка `environment.USE_LOCAL_API` в `getChatboxAPIOrigin()` в renderer-бандле никогда не срабатывала — renderer ходил в `api.chatboxai.app` даже при `USE_LOCAL_API=1` в сборке И в runtime (подтверждено live-тестом: соединения к пулу `8.212.x.x`/`47.57.x.x` при обеих вариантах окружения). Закрывается патчем v2.1 (2.1b).
 - Как: собирать с `USE_LOCAL_API=1 pnpm package` (для совместимости; с v2.1 флаг опционален).
 - Закрывает (D-класс и функциональный API) в main-процессе: `getAPIOrigin()` → gateway (A-1), `chatbox_need_update`, `dialog_config`, copilot usage, behavior events, `remote_config`, `model_manifest`, files, login ticket, `session_rag`, `issueVibedropKey`; собственные origin-разрешители `src/main/skills/builtin-sync.ts` (phone-home `/api/builtin_skills` при старте) и `src/renderer/routes/guide/-utils/guideApi.ts`.
 - Проверка: `grep -r "localhost:8002" release/app/dist` → строка присутствует.

 ### 2.1 Патч v2 (31 файл, +124/−468)
 `security-audit/patches/privacy-patch-v2.patch` — кумулятивный (заменяет v1; v1 остаётся как подмножество для минимального варианта).
 **Актуальный кумулятивный патч — v2.1 (40 файлов, +164/−935): `security-audit/patches/privacy-patch-v2.1.patch`** (v2 + фикс renderer-origin, см. 2.1b).
 Применение:
 ```
 git apply security-audit/patches/privacy-patch-v2.1.patch
 pnpm build          # USE_LOCAL_API=1 опционален (оставлен для совместимости)
 ```

Состав по группам:

| Группа | Файлы | Что делает |
|---|---|---|
| GA4 (C-1, B-7) | `src/main/analystic-node.ts` — файл сокращён до no-op `event()` (мёртвый Measurement-код и неиспользуемые импорты удалены), `api_secret` → `''`; `src/shared/analytics.ts` — measurement ID → `''`; 3 HTML-файла (`index.html`, `index.ejs`, `index.web.ejs`) — удалены `<script>` gtag.js + Plausible | Весь GA4- и Plausible-трафик; секрет и ID исчезают из бинаря |
| GA4 web/mobile (латентный баг v1) | `src/renderer/platform/web_platform.ts`, `mobile_platform.ts` — `initTracking`/`trackingEvent` → no-op | Без них `window.gtag` undefined → TypeError на каждом событии в web/mobile-сборках |
| Plausible (C-2) | (удаление скриптов из HTML, выше) | `window.plausible` undefined → `trackEvent`/`initPlausibleTracking` noop |
| Sentry (C-3, replays 5%) | `src/main/adapters/sentry.ts` и `src/renderer/setup/sentry_init.ts` — блоки `Sentry.init({...})` (включая DSN и `replaysSessionSampleRate`) удалены целиком, инициализация → false; мёртвые импорты/константы вычищены (biome-clean) | Ошибки + session replays; DSN и sampling-литералы исчезают из бинаря; нет unreachable-кода (lint) |
| Phone-home без гейта (B-1…B-4) | `src/renderer/packages/remote.ts` — `checkNeedUpdate` → полный no-op (`return false`), `recordCopilotUsage` → no-op, `recordAdvancedModelListClick` → no-op; `src/renderer/pages/RemoteDialogWindow.tsx` — `checkRemoteDialog` ранит `return` | uuid, license_key, факт отключения телеметрии никуда не уходят; запросов нет вообще |
| Антипиратство (F-1) | `src/renderer/setup/protect.ts` — тело `protect()` → `return` | Domain lock мёртв |
| Вендор-эндпоинты в литералах (A-3, A-4, D-4, residual) | `src/main/app-updater.ts` — 5 feedUrls → `http://127.0.0.1/api/auto_upgrade`; `remote.ts:597` — cors-proxy fetch-webpage → `127.0.0.1`; `src/renderer/utils/request.ts` — cors-proxy proxy-api (web-сборки) → `127.0.0.1`; `src/renderer/packages/vibedrop.ts` — `VIBEDROP_API_ORIGIN` → `127.0.0.1`; `src/renderer/components/Artifact.tsx` — iframe-превью артефактов (класс A: шлёт HTML!) → `127.0.0.1`; `src/shared/services/native-{report,web-search,license,document-parser,account}.ts` — дефолтные origins → `127.0.0.1`; `src/renderer/packages/initial_data.ts`, `src/renderer/components/NotificationMarkdown.tsx` — 48 URL статики (аватары/картинки) → `127.0.0.1`; `packages/chatbox-core/src/mcp/builtin.ts` — `BUILTIN_MCP_BASE_URL` (встроенные MCP-серверы Fetch/arXiv на `mcp.chatboxai.app`) → `127.0.0.1` | Исходящий трафик на вендорскую инфраструктуру сводится к нулю |
| Тесты (7 файлов) | `src/main/analystic-node.test.ts` — rewrite на контракт приватности; `src/main/store-node.test.ts` — 2 теста на `Sentry.init` → «init не вызывается никогда»; `src/renderer/setup/ga_init.test.ts` — `disableKey` выводится из константы; `src/renderer/utils/request.test.ts`, `src/shared/services/native-account.test.ts`, `src/shared/services/native-license.test.ts`, `src/renderer/pages/ClientNotificationWindow.test.tsx` — ассерты/фикстуры на старых вендор-URL → `127.0.0.1` (см. 2.2) | `pnpm test:unit` green после `git apply` (проверено: 8765 passed; 4 pre-existing окружение-флейка идентичны чистому HEAD) |

 - Проверка: см. раздел 4.1.

 ### 2.1b Патч v2.1 — фикс renderer-origin (найден живым wine-тестом)
 - `src/shared/request/chatbox-api-origin.ts` — `getChatboxAPIOrigin()` → безоговорочно `http://localhost:8002` (ранее: runtime-проверка `environment.USE_LOCAL_API`, которая в renderer-бандле мёртва, т.к. `process.env` = `{}` после Vite-define). Функция общая для main и renderer — один фикс закрывает оба бандла; `setDynamicChatboxAPIOrigin` сохранён (пользовательский origin из настроек теперь не влияет на egress — целевое следствие).
 - `src/shared/request/chatboxai_pool.ts` — `DEFAULT_POOL` → `['http://127.0.0.1']`, `PRIMARY_ALIASES` → `['http://localhost:8002']` (5 вендор-доменов `api.chatboxai.app/chatbox.run/chatboxai.com/ai-chatbox.com/chatboxapp.xyz` исчезают из бинаря; `isChatboxAPI()` классифицирует только локальные origin'ы; пробы, если запускаются, идут только на 127.0.0.1).
 - `packages/chatbox-core/src/application/image-generation/async-client.ts` — fallback `apiOrigin` `https://api.chatboxai.app` → `http://localhost:8002`.
 - `src/main/skills/builtin-sync.ts` — `getApiOrigin()` → безоговорочно `http://localhost:8002` (ранее env-гейт; без runtime-переменной phone-home `/api/builtin_skills` шёл в вендор).
 - Тесты: `chatbox-api-origin.test.ts` (контракт: всегда локальный origin), `chatboxai_pool.test.ts` (контракт приватности: локальный пул, нет внешних проб), `request.test.ts` (фикстуры vendor-URL → `localhost:8002`), `async-client.test.ts` (fallback-URL), `remote.client-notification.test.ts` (endpoint → `localhost:8002`).
 - **Live-верификация (Wine 10.0, Debian trixie, Xvfb, win64-префикс)**: до фикса — соединения network-процесса к пулу `api.chatboxai.app` (`8.212.67.205`/`47.57.238.74`/`8.212.41.115`) при любом окружении; после фикса — **0 соединений к вендор-пулу**, все fetch приложения → `localhost:8002`/`127.0.0.1` (логи app + `ss -tnp`). Приложение полнофункционально под Wine (Electron main/network/renderer, миграции сессий, sync skills).

 ### 2.2 Тесты (все изменения входят в патч)
- `src/main/analystic-node.test.ts` — rewrite: 5 тестов ассертов GA URL → 2 теста контракта (ofetch не вызывается; `event()` → null). Регрессия, восстанавливающая egress, будет ловиться мок-ом ofetch.
- `src/main/store-node.test.ts` — 2 теста ассертировали вызов `Sentry.init`; заменены на контракт «init не вызывается никогда» (документированное следствие удаления `Sentry.init`-блоков).
- `src/renderer/setup/ga_init.test.ts` — хардкод `ga-disable-G-B365F44W6E` → выводится из `GOOGLE_ANALYTICS_MEASUREMENT_ID` (сейчас `''`).
- `request.test.ts`, `native-account.test.ts`, `native-license.test.ts`, `ClientNotificationWindow.test.tsx` — ассерты/фикстуры на вендор-URL (cors-proxy, license/account API, доверенные asset-URL в sanitizer) → `127.0.0.1`.
- Не затрагиваются (мокируют зависимости): `ModelSelectorV2/index.test.tsx`, `telemetry_init.test.ts`.
- **Результат прогона** (node v24, pnpm 10.33.0, `--config.engine-strict=false`): `pnpm test:unit` → 8765 passed; 4 падения (`user-exec-runner.test.ts` ×3, `SQLiteSessionRowStorage.staging` ×1) идентичны чистому HEAD — pre-existing, к патчу отношения не имеют. `pnpm check` (tsc) — без ошибок.
- `pnpm test:unit` → green; `pnpm check` → tsc без ошибок (no-op'ы сохраняют сигнатуры, неиспользуемые параметры префиксованы `_`).

---

## 3. Сетевые меры

### 3.1 DNS-блок-лист в систему НЕ пишется (решение 2026-11-30)
- `dns-blocklist.txt` оставлен только как справочный (архитектурный обзор доменов).
- Вся нейтрализация — в коде (2.0, 2.1): свойство приватности portable, переезжает вместе с репозиторием и не зависит от сети хоста.

### 3.2 Что остаётся «живым» и почему (осознанно)
- **UI-ссылки** (открытие в браузере по клику пользователя, не трафик приложения): `docs.chatboxai.app` (`$providerId.tsx:517`), `app.vibedrop.cc` (VIBEDROP_MANAGE_URL и др.).
- **VibeDrop skill** (`src/main/skills/builtin/vibedrop.ts`) — текст инструкции для агента; трафик появляется только если агент реально выполнит `npx @vibedrop/cli`. Отключается в Settings → Skills.
- **Бета-ветки origins** (`api-beta.chatboxai.app`, `beta-new-db.chatboxai.app`, `beta.chatboxai.app`) — активны только при build-флагах `USE_BETA_API`/`USE_NEWDB_API`/`USE_LOCAL_CHATBOX`, которые не ставятся.
- **MCP OAuth** (`chatboxai.app/.well-known/oauth-client`) — только при добавлении MCP-серверов с OAuth (встроенные MCP-серверы `mcp.chatboxai.app` нейтрализованы патчем).
- **Гатевей ChatboxAI (A-1)** — при `USE_LOCAL_API` упирается в `localhost:8002`; функционально ChatboxAI-провайдер мёртв, контент чатов в сеть не выходит даже при ошибке выбора провайдера.

---

## 4. Верификационный план (доказательная база)

### 4.1 Статика после сборки (усилено: DSN-константы более НЕ допускаются)
```
grep -riE "googletagmanager|google-analytics|plausible\.midway|sentry\.midway" release/app/dist
grep -riE "G-B365F44W6E|3H5zJ3WTSAm|eca691c5e01ebfa05958fca1fcb487a9" release/app/dist
grep -riE "replaysSessionSampleRate" release/app/dist
grep -riE "chatboxai\.app|vibedrop\.cc|midway\.run" release/app/dist
```
Ожидание: пусто. Допустимые исключения — проверять вручную:
- UI-ссылки (docs/dashboard, `getChatboxOrigin()`) — строки в бандле, трафик только по клику;
- `HTTP-Referer: https://chatboxai.app` в заголовках 7 provider-файлов (`shared/providers/definitions/models/*`) — уходит провайдерам моделей, не вендору Chatbox;
- `format-chat.tsx:112-135` — шаблон HTML-экспорта чата (иконка `chatboxai.app/icon.png`, `cdn.tailwindcss.com`, `cdn.jsdelivr.net`) — грузится только при открытии экспортированного пользователем файла;
- текст VibeDrop skill;
- fallback'ы origin'ов (`builtin-sync.ts:103`, `remote.ts:119-121`, `chatbox-api-origin.ts:9-10`) — активны только без `USE_LOCAL_API` / с бета-флагами, которые не ставятся;
- комментарии в исходниках (не попадают в бандлы).

### 4.2 Динамика (mitmproxy)
```
HTTPS_PROXY=http://127.0.0.1:8080 pnpm start
```
Сценарии: (а) старт приложения; (б) переписка с локальной моделью; (в) открытие Settings; (г) переписка при (случайно) выбранном ChatboxAI-провайдере; (д) ожидание 2ч-окна update-check (или форс через перезапуск).
Критерий PASS: ноль запросов к доменам из `dns-blocklist.txt` И ноль запросов к `api.chatboxai.app` при любом провайдере.

### 4.3 Тесты
- Переписать `src/main/analystic-node.test.ts` (все 5 тестов, см. 2.2).
- `pnpm test:unit` → green.
- `pnpm check` → tsc без ошибок.

### 4.4 Логи приложения
- `~/.config/Chatbox/logs/main.log` — нет строк `analystic_tracking_event`, `remote-dialog`, `auto_updater`.

 ### 4.4b Live-тест под Wine (выполнен 2026-11-30)
 - Среда: системный Wine 10.0 (Debian trixie), win64-префикс, Xvfb 1600x900; бинарник `release/build/win-unpacked/Chatbox.exe` (собран с патчем).
 - Результат: приложение работает (полное дерево Electron-процессов, логи миграций сессий и skills); до фикса v2.1 — исходящие соединения к пулу `api.chatboxai.app`; после — **0** (все egress → `127.0.0.1`/`localhost:8002`). Остаточные внешние соединения (Google `CN=google.com`, единичный Cloudflare) — внутренняя инфраструктура Chromium (не в логах приложения), не каналы Chatbox.

 ### 4.5 Rollback
 - `git apply -R security-audit/patches/privacy-patch-v2.1.patch`.
