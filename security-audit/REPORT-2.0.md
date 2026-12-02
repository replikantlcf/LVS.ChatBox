# Chatbox CE — Аудит телеметрии и приватности 2.0
## Данные для чек-листа по отключению/удалению функций сбора данных (для домашнего использования)

Дата: 2026-11-30 · Версия кода: HEAD `/home/user/chatbox` · Метод: 2 волны итеративного анализа (статический), все утверждения — `file:line`, подтверждаются grep'ом (артефакты: `security-audit/evidence/*.txt`, `security-audit/patches/privacy-patch-full.patch`).

Ограничения: node-рантайм в среде аудита недоступен — `tsc`/`pnpm test` не выполнялись; патчи верифицированы вручную и минимальны. Динамический перехват трафика (mitmproxy) рекомендуется как финальный шаг верификации (раздел 9).

---

## 1. Executive summary

| Класс | Что | Риск для домашнего использования | Статус |
|---|---|---|---|
| **A. Содержимое** | Дефолтный провайдер = **ChatboxAI-гейтвей**: все промпты/ответы идут на `api.chatboxai.app` | **КРИТИЧЕСКИЙ** | Только смена провайдера |
| **A. Содержимое** | VibeDrop: публикация HTML-артефактов + email на сторонний сервис | Высокий (явное действие) | Только отключить функцию |
| **B. Идентификатор** | UUID устройства уходит на сервер **даже при выключенной телеметрии** (update-check каждые 2 ч, remote dialog 24 ч, copilot usage) | Высокий | Патч `remote.ts` |
| **C. Телеметрия** | GA4 (Google) + Plausible + Sentry (**включая session replays 5% — запись экрана с чатами**) | Высокий | Патч / настройка |
| **D. Удалённое управление** | Сервер задаёт: API-домены (origin pool), фичи (remote_config), маркетинг-диалоги, обновления | Средний (failover) | Частично патчится |
| **E. Build-time** | Sourcemaps на Sentry (только если задан `SENTRY_AUTH_TOKEN`) | Низкий для локального билда | Ничего делать не нужно |
| **F. Антипиратство** | `protect.ts` — редирект не-`chatboxai.app` доменов, XOR-обфуск | Нулевой (выключен), но код жив | Патч |
| **G. Фичи-поверхности** | Встроенный браузер, MCP, skills, desktop-direct-request (arbitrary fetch из main) | Зависит от использования | Не телеметрия; риск выполнения кода |

**Главный вывод для домашнего использования:** выключение галки «Enable optional anonymous reporting» закрывает только класс C. Класс A (содержимое чатов через дефолтный провайдер) и класс B (uuid в update-check) работают независимо от неё.

---

## 2. Полный инвентарь исходящего трафика

Легенда: **Гейт** — условие отправки. `—` = нет гейта (всегда). «настр.» = настраивается в UI.

### A. Содержимое пользователя

| # | Канал | Эндпоинт | Данные | Триггер / частота | Гейт |
|---|---|---|---|---|---|
| A-1 | ChatboxAI gateway (OpenAI/Anthropic/Google apiStyle) | `api.chatboxai.app/gateway/{openai,anthropic,google-ai-studio,openai-responses}/v1` — `src/shared/providers/definitions/models/chatboxai.ts:128-165` | **Полные промпты, сообщения, tool calls, изображения** + Bearer=license key | Каждое сообщение при активном провайдере ChatboxAI | `—` (это и есть функция; **провайдер по умолчанию** — `src/shared/defaults.ts:23-24`) |
| A-2 | Web search «built-in» | `api.chatboxai.app` (через `getChatboxWebSearchRequestOptions`, `remote.ts:614-625`) | Запрос поиска + URL | Явное использование встроенного веб-поиска | `—` |
| A-3 | Разбор веб-ссылок (free) | `cors-proxy.chatboxai.app/api/fetch-webpage` — `remote.ts:597` | URL | Вставка ссылки/URL в чат без Pro-лицензии | `—` |
| A-4 | VibeDrop publish | `api.vibedrop.cc/v1/sites/inline` — `src/renderer/packages/vibedrop.ts:98` | Публикуемый HTML + email (из JWT) + vdKey | Кнопка «Publish» | `—` (явное действие) |
| A-5 | Разбор файлов (Pro) | `api.chatboxai.app/api/files/*` — `remote.ts:451-546` | **Содержимое файла** | Attach файла при активной лицензии | `—` |

### B. Идентификаторы устройства/аккаунта

| # | Канал | Эндпоинт | Данные | Триггер / частота | Гейт |
|---|---|---|---|---|---|
| B-1 | Update-check | `{api}/chatbox_need_update/{version}` — `remote.ts:141-156`, вызов `hooks/useVersion.ts:56-63` | **uuid устройства, ОС, версия, флаг allowReportingAndTracking (0/1)** | Каждые **2 часа** + при старте | **`—` (уходит даже при выключенной телеметрии)** |
| B-2 | Copilot usage | `{api}/api/system_copilots/record_usage` — `remote.ts:212-223` | device_id=uuid, id копилота, действие | Использование системных копилотов | `—` |
| B-3 | Behavior events | `{api}/api/user/behavior_events/record` — `remote.ts:812-830` | **license_key**, model_id | Клик в списке моделей Pro | `—` |
| B-4 | Remote dialog | `{api}/api/dialog_config` — `remote.ts:363-374`, вызов `pages/RemoteDialogWindow.tsx:25-42` | **uuid, язык, версия** | При старте + каждые **24 ч** (`setInterval`, RemoteDialogWindow.tsx:40) | `—` |
| B-5 | Login ticket | `{api}/api/auth/request_login_ticket` — `remote.ts:868-910` | device_type, device_name, app_version | При логине в аккаунт Chatbox | `—` |
| B-6 | Заголовки всех API-запросов | `remote.ts:129-137` | `CHATBOX-PLATFORM(-TYPE)`, `CHATBOX-VERSION`, `CHATBOX-OS`, `CHATBOX-CHANNEL` | Каждый запрос к Chatbox API | `—` |
| B-7 | GA4 user_id | google-analytics.com — см. C-1 | uuid как user_id/client_id | События + app_open | `allowReportingAndTracking` |

### C. Событийная телеметрия (все — гейт `allowReportingAndTracking`, default **true**, `packages/chatbox-core/src/domain/settings/settings-defaults.ts:42`)

| # | Канал | Куда | Данные | Детали |
|---|---|---|---|---|
| C-1 | GA4 | `google-analytics.com/mp/collect` (desktop, `src/main/analystic-node.ts:31-60`, api_secret `3H5zJ3WTSAm-4jOajRDP7A`); `googletagmanager.com/gtag/js` (web/mobile, `index.html:36-39`) | uuid, ОС, версия, события: `app_open` (time engagement), `send_message`, `clear_conversation_list`, `remote_dialog_window`, license-кнопки, MCP toggles и т.д. (каталог: `evidence/07-events-catalog.txt`) | Содержимое чатов **не** отправляется; параметры низкокардинальные |
| C-2 | Plausible (self-hosted) | `plausible.midway.run`, data-domain `app.chatboxai.app` — `index.html:40-44` | pageview'ы (нормализованные URL, без id сессий), события: knowledge_base_*, mcp_*, agent_mode_*, sandbox_dead_link | Manual mode — только явные вызовы |
| C-3 | Sentry (self-hosted) | DSN `eca691c5e01ebfa05958fca1fcb487a9@sentry.midway.run/697` — `main/adapters/sentry.ts:27`, `renderer/setup/sentry_init.ts:26` | Ошибки main/renderer, стектрейсы, breadcrumbs; **`replaysSessionSampleRate: 0.05` / `replaysOnErrorSampleRate: 0.05` — SESSION REPLAYS (запись UI, потенциально включая текст на экране)** | Санитайзер `shared/utils/sentry_policy.ts` (user=undefined, redact keys/tokens/paths); KB-трейсы 100% |

### D. Удалённое управление / конфигурация

| # | Канал | Эндпоинт | Что даёт серверу | Гейт |
|---|---|---|---|---|
| D-1 | API origin pool | `{api}/api/api_origins` — `shared/request/chatboxai_pool.ts:126-146` | **Перенаправить весь API-трафик (вкл. токены/license keys) на server-advertised https-домен** (валидация: https + ≥1 builtin origin в списке) | `—` |
| D-2 | Remote config | `{api}/api/remote_config/{product_ids,knowledge_base_models,setting_chatboxai_first,...}` — `remote.ts:248-257` | Фичи/цены/модели | `—` |
| D-3 | Client notifications | `{api}/api/client_notifications/next` — `remote.ts:353-361` | Push-уведомления с markdown + картинками (`assets.chatboxai.app`) | `—` |
| D-4 | Auto-update | feed'ы `chatboxai.app` + 4 API-домена, `/api/auto_upgrade` — `main/app-updater.ts:103-109` | Обновления (autoDownload=true, каждые час) | `settings.autoUpdate` (default **true**) |
| D-5 | Model manifest / model list | `{api}/api/model_manifest`, `/api/chatbox_ai/model_list` — `remote.ts:680-810` | Каталог моделей | `—` |
| D-6 | Session RAG config | `{api}/api/session_rag/config` — `remote.ts:277-315` | Реранк-модели/флаги | `—` |

### E. Build-time

| # | Канал | Куда | Данные | Гейт |
|---|---|---|---|---|
| E-1 | `sentryVitePlugin` | `https://sentry.midway.run/` — `electron.vite.config.ts:174-189, 277-292` | **Sourcemaps production-билда** | Только если `SENTRY_AUTH_TOKEN` в env (CI). Локально — нет |

### F. Антипиратство

| # | Канал | Файл | Поведение | Статус |
|---|---|---|---|---|
| F-1 | Domain lock | `renderer/setup/protect.ts` (импорт: `index.tsx:36`) | Каждые 1400 мс: hostname ∉ {localhost, chatboxai.app} → редирект на `https://chatboxai.app/`. Строки XOR-обфускованы (key `202315626747`) | **`protect()` закомменчен**, код в билде |

### G. Не телеметрия, но поверхности риска (учесть при «домашнем» использовании)

| # | Поверхность | Файл | Примечание |
|---|---|---|---|
| G-1 | Desktop direct request | `main/desktop-direct-request.ts` | Main-процесс выполняет fetch на **произвольный http/https URL** по IPC от renderer (CORS-bypass для встроенного поиска/браузера) |
| G-2 | Встроенный браузер | `main/built-in-browser/*` | Полноценный BrowserWindow: loadURL, script-run, page-debugger — исполнение JS на страницах (фича agent mode) |
| G-3 | MCP | `main/mcp/*`, `renderer/packages/mcp/*` | Спавн внешних процессов по конфигу пользователя; OAuth-клиент `chatboxai.app/.well-known/oauth-client` (`mcp/oauth-provider.ts:44`) |
| G-4 | Skills | `renderer/components/settings/skills/*` | Registry-ссылки на skills.sh; установка — явное действие |
| G-5 | Sandbox / user-exec | `main/sandbox/*`, `operation-log.ts` | Выполнение команд агента; локальный лог с redaction — в сеть не уходит |
| G-6 | Deep link `chatbox://` | `main/deeplinks.ts` | `provider/import`, `mcp/install` — импорт конфигов из URL |
| G-7 | Auto-launch | `main/autoLauncher.ts` | Автозапуск из реестра/launchd; сетевых вызовов нет |
| G-8 | Статические ассеты | `static.chatboxai.app` (аватары demo-копилотов), `assets.chatboxai.app` (изображения уведомлений), `download.chatboxai.app` (demo-картинки) | Только рендер изображений, данных не отправляют |
| G-9 | Auto-backup | `main/store-node.ts:44-58` | Локальный бэкап конфига каждые 10 мин — в сеть не уходит |

---

## 3. Что проверено и НЕ является угрозой (negative findings)

- `eval` / `new Function` / динамическая компиляция — **нет** (grep по src+packages).
- Скрытые CDP-порты / `openDevTools` в prod — нет (только dev-скрипт `start:cdp` и QA-harness `qa-*.ts` с `CHATBOX_QA=1`).
- WebSocket'ы на удалённые хосты — нет.
- `atob`/`btoa`/base64 — только легитимно (импорт конфигов, файлы, JWT).
- `javascript-obfuscator`/`webpack-obfuscator` — legacy `.erb/configs/webpack.config.main.prod.ts:70-75`; активный пайплайн — electron-vite, обфускатор не подключён.
- `postinstall` — только проверка нативных зависимостей; `strictDepBuilds: true` (pnpm) — установка скриптов зависимостей запрещена по умолчанию.
- JK-аналитика (`analytics/jk.ts`) — **no-op stub** в CE («No-op analytics stubs for open-source edition»).
- Firebase/Mixpanel — не используются. OpenTelemetry — devDep, в коде не подключён. `web-vitals` вызывается без хэндлера (noop).
- `operation-log.ts` — локальный лог команд с redaction секретов.
- OAuth (OpenAI/Copilot) — прямые коннекты к `chatgpt.com`/`api.githubcopilot.com`, без vendor-реле.
- `team-sharing/` — Docker-демо LAN-раздачи; `features/` — Gherkin-сценарии; `.codex/skills` — конфиги агентов.
- `electron-builder.yml` publish → Cloudflare R2 — только для `electron:publish-*` (`--publish always`), локальные `package*` — `--publish never`.

---

## 4. Чек-лист (actionable)

Полная версия с точными инструкциями: `security-audit/checklist.md` (версия 2.0).
Кумулятивный патч **v2.1 (40 файлов, −935/+164 строк, включая 12 тестовых): `security-audit/patches/privacy-patch-v2.1.patch`** (актуальный);
v2 (31 файл, −468/+124): `security-audit/patches/privacy-patch-v2.patch` (подмножество v2.1);
минимальный вариант v1 (9 файлов, −139/+22): `security-audit/patches/privacy-patch-full.patch`.
`dns-blocklist.txt` — только справочно (системный DNS-блок **не используется** — см. решение ниже).

| # | Мера | Механизм | Что закрывает |
|---|---|---|---|
| 1 | Сменить провайдер на локальный (Ollama / OpenAI-compatible) и убрать license key ChatboxAI | Настройка | **A-1, A-5** (критично) |
| 2 | Settings → Advanced → выключить «Enable optional anonymous reporting» | Настройка | C-1…C-3 |
| 3 | Settings → выключить autoUpdate (и betaUpdate) | Настройка | D-4 |
| 4 | Сборка с `USE_LOCAL_API=1` | Build-флаг (встроенный механизм, `chatbox-api-origin.ts:8`) | Весь функциональный Chatbox API (A-1 на сетевом уровне, B-1…B-6, D-1…D-3, D-5, D-6) |
| 5 | `git apply security-audit/patches/privacy-patch-v2.patch` | Код | C-1…C-3 (DSN и sampling-литералы удалены из бинаря), B-1…B-4 (полные no-op), F-1 + литеральные вендор-эндпоинты (feedUrls, cors-proxy ×2, VibeDrop, artifact-preview, native-дефолты, 48 URL статики) |
| 6 | Не использовать: VibeDrop publish/skill, built-in web search, MCP с OAuth | Дисциплина | A-2…A-4 (остаточные) |
| 7 | Верификация: grep доменов в `release/app/dist/**` + прогон через mitmproxy | QA | Доказательство |

### Важно про патч
- Все тестовые последствия **включены в патч** (7 файлов): rewrite `analystic-node.test.ts` (контракт: ofetch не вызывается), 2 теста `store-node.test.ts` на `Sentry.init` → «never called», `ga_init.test.ts` (disableKey из константы), ассерты/фикстуры `request`/`native-account`/`native-license`/`ClientNotificationWindow` на `127.0.0.1`.
- **Верифицировано прогонем** (2026-11-30): `pnpm test:unit` → 8765 passed; 4 падения идентичны чистому HEAD (pre-existing). `pnpm check` (tsc) — без ошибок.
- v1 имел латентный баг в web/mobile-сборках: gtag-скрипт удалялся, а `window.gtag('event')` вызывался без гейта → TypeError. В v2 `initTracking`/`trackingEvent` (`web_platform.ts`, `mobile_platform.ts`) — no-op.
- В v2 блоки `Sentry.init` удалены целиком (а не ранний return до них): `replaysSessionSampleRate`/DSN не попадают в бандлы, нет unreachable-кода и неиспользуемых импортов (biome-clean).
 - `electron.vite.config.ts` (E-1) патч **не нужен** локально — гейтится `SENTRY_AUTH_TOKEN`.
 - **v2.1 (фикс, найден live wine-тестом 2026-11-30)**: build-флаг `USE_LOCAL_API` оказывался недостаточным — в renderer-бандле `process.env` подменяется Vite-define на `{}`, поэтому runtime-проверка в `getChatboxAPIOrigin()` не срабатывала и renderer ходил в `api.chatboxai.app` (подтверждено соединениями к пулу `8.212.x.x`/`47.57.x.x`). v2.1: `getChatboxAPIOrigin()` → безоговорочно `localhost:8002`; `DEFAULT_POOL`/`PRIMARY_ALIASES` (`chatboxai_pool.ts`) → `127.0.0.1`/`localhost:8002` (5 вендор-доменов выведены из бинаря, `isChatboxAPI` классифицирует только локальные); fallback `async-client.ts` (image gen) и `main/skills/builtin-sync.ts` (`/api/builtin_skills`) → `localhost:8002`. После: **0** соединений к вендор-пулу (live-проверено), все egress → `127.0.0.1`/`localhost:8002`.
- Решение 2026-11-30: вместо DNS-блок-листа в системе — переписывание адресов сбора на `127.0.0.1` в коде; свойство приватности становится portable (переезжает с репозиторием).

---

## 5. Карта «что видно серверу» при домашнем использовании после всех мер

После патча v2 + `USE_LOCAL_API=1` + локальный провайдер:

| Сервер | До патча | После (v2 + USE_LOCAL_API + локальный провайдер) |
|---|---|---|
| api.chatboxai.app | uuid, ОС, версия, флаг телеметрии, license key, модельные клики, **весь контент чатов** | **0 запросов** (v2.1: origin закреплён на `localhost:8002` в main и renderer; phone-home — no-op'ы; **live-проверено под Wine 10: 0 соединений к пулу**) |
| google-analytics.com | uuid + события | **0** (no-op + ID/secret из бинаря удалены, скрипты из HTML удалены) |
| plausible.midway.run | pageview'ы + события | **0** (скрипты удалены из HTML) |
| sentry.midway.run | ошибки + replay'ы | **0** (init не вызывается, DSN в бинаре → `127.0.0.1`) |
| api.vibedrop.cc | по явному publish | **0** (эндпоинт → `127.0.0.1`; skill остаётся, но его исполнение — явное действие агента) |
| chatboxai.app (feed) | update-check | **0** (feedUrls → `127.0.0.1` + autoUpdate off) |
| static/assets/download.chatboxai.app | GET-изображения | **0** (48 URL → `127.0.0.1`; картинки демо не грузятся — осознанно) |
| cors-proxy / artifact-preview.chatboxai.app | разбор ссылок, **HTML-артефакты** | **0** (→ `127.0.0.1`) |

Остаточное (не трафик приложения): UI-ссылки `docs.chatboxai.app`/`app.vibedrop.cc` (только по клику пользователя в браузере); MCP OAuth — только при добавлении MCP-серверов; бета-ветки origins — только при build-флагах, которые не ставятся.
