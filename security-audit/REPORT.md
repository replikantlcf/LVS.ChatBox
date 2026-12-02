# Аудит Chatbox (Community Edition) на телеметрию и «шпионские» функции

Дата: 2026-11-30. Метод: итеративный ручной анализ (8 итераций), все утверждения подтверждены grep/sed — см. `evidence/*.txt`.

## Вердикт

**Скрытых закладок (malicious backdoor) не обнаружено.** Нет eval-загрузки удалённого кода, нет скрытых CDP-портов, нет скрытых WebSocket/IPC-каналов, нет обфусцированных сетевых вызовов, postinstall не выполняет ничего вредного.

**Однако легальная телеметрия обширна, включена по умолчанию (opt-out) и часть «phone-home» работает даже при выключенной телеметрии.** Детали ниже.

---

## 1. Google Analytics 4 (GA4)

- ID: `G-B365F44W6E`, Measurement API secret: `3H5zJ3WTSAm-4jOajRDP7A` (закоммичен в код).
- Три канала отправки:
  1. **Десктоп**: main-процесс, `src/main/analystic-node.ts:31-60` — POST на `https://www.google-analytics.com/mp/collect`. Отправляет: `user_id`/`client_id` = **UUID устройства** (`store.getConfig().uuid`), версию приложения, ОС, платформу, имя события + параметры.
  2. **Web**: `gtag.js` подгружается в HTML **безусловно** (`src/renderer/index.html:36-39`), `gtag('config')` вызывается только при включённой телеметрии (`web_platform.ts:130-144`).
  3. **Mobile**: то же gtag (`mobile_platform.ts:246-260`).
- Гейтинг: `settings.allowReportingAndTracking` (по умолчанию **true** — `packages/chatbox-core/src/domain/settings/settings-defaults.ts:42`).
- События: `app_open` (время фокуса окна, `ga_init.ts:60-64`), `send_message`, `clear_conversation_list`, toggle MCP, knowledge base, agent mode и т.д. (полный список — `evidence/07-events-catalog.txt`). **Содержимое чатов/промптов не отправляется** — параметры низкокардинальные (provider, model, category).

## 2. Sentry (самохостед)

- DSN: `https://eca691c5e01ebfa05958fca1fcb487a9@sentry.midway.run/697` — не sentry.io, а **свой инфраструктурный домен `midway.run`** (`src/main/adapters/sentry.ts:27`, `src/renderer/setup/sentry_init.ts:26`).
- Что шлётся: ошибки main/renderer процессов, стектрейсы, хлебные крошки, метаданные Knowledge Base (100% семплинг KB-трейсов).
- **Приватность**: `src/shared/utils/sentry_policy.ts` — серьёзный санитайзер: удаляет `event.user`, маскирует keys/api_keys/Bearer/tokens (список 19 суффиксов), маскирует пути `/Users/…`, `/home/…`, URL-хвосты, `request.data`. Дедупликация и priority-based семплинг (normal — 20%).
- Гейтинг: тот же `allowReportingAndTracking`, реагирует на переключение в runtime (`sentry.ts:67-80`).
- `118` вызовов `captureException` (Knowledge Base, file-loaders, main process).
- **Build-time**: `sentryVitePlugin` в `electron.vite.config.ts:174-189, 277-292` загружает sourcemaps на `https://sentry.midway.run/` при сборке (org `sentry`).

## 3. Plausible (самохостед)

- Скрипт: `https://plausible.midway.run/js/script.local.hash.manual.js` (десктоп) / `script.manual.js` (web), data-domain `app.chatboxai.app` / `web.chatboxai.app` — `src/renderer/index.html:40-44`.
- **Manual mode** — pageview'ы и события шлются только явным вызовом; гейт в `utils/track.ts:16-18` и `plausible_init.ts:26-28`.
- URL'ы нормализуются (`normalizePlausibleUrl`) — динамические маршруты (id сессий) не попадают в отчёты.

## 4. «Phone-home» в API Chatbox (самое важное)

`src/renderer/packages/remote.ts` + `src/shared/request/chatboxai_pool.ts`:

- **`checkNeedUpdate` (remote.ts:141-156)** — каждые 2 часа (`useVersion.ts:56-63`) шлёт на `chatboxai.app`: **uuid устройства**, ОС, версию и флаг `allowReportingAndTracking: 0/1`. **Работает даже при выключенной телеметрии** — устройство идентифицируемо, а сам факт отключения телеметрии виден серверу.
- **`recordAdvancedModelListClick` (remote.ts:812-830)** — шлёт `license_key` + model_id на `/api/user/behavior_events/record` (поведенческая аналитика привязанная к аккаунту; вызывается в `useChatboxAIProTrial.ts:20`).
- **`recordCopilotUsage` (remote.ts:212-223)** — `device_id` = uuid на `/api/system_copilots/record_usage`.
- **`requestLoginTicketId` (remote.ts:868-910)** — device_type + device_name + app_version при логине.
- **Remote config** (`/api/remote_config/*`): сервер управляет фичами (product_ids, knowledge_base_models, session_rag config, setting_chatboxai_first).
- **`getNextClientNotification` (remote.ts:353-361)** — сервер пушит в-апп уведомления (marketing-диалоги) с markdown-контентом.
- **API origin pool (chatboxai_pool.ts:126-146)** — клиент опрашивает `/api/api_origins` и принимает **server-advertised origins** (любой https-домен, если в ответе есть хотя бы один встроенный). Т.е. контролируемый сервер Chatbox может перенаправить **весь API-трафик (включая auth-токены и license keys)** на другой домен. Защита: только https + должен совпасть хотя бы один builtin-origin. Это осознанный failover-механизм, но вектор supply-chain.

## 5. Автообновление

- `src/main/app-updater.ts:103-109` — feed'ы: `chatboxai.app`, `api.chatboxai.app`, `api.ai-chatbox.com`, `api.chatboxapp.xyz`, `api.chatboxai.com` — `/api/auto_upgrade`. Часовой таймер, autoDownload=true. Стандартный electron-updater, подписи/целостность — на стороне electron-builder.

## 6. Антипиратский механизм (`protect.ts`) — найден, **выключен**

- `src/renderer/setup/protect.ts` — импортируется в `index.tsx:36`. Код: `setInterval` каждые 1400 мс проверяет `location.hostname`; при несовпадении с `localhost`/`chatboxai.app` **редиректит на https://chatboxai.app/**. Хосты и URL зашифрованы XOR-обфускацией (key `202315626747`).
- **Статус: `protect()` закомменчен** («迁移过程中，暂时关闭保护»). Если включить — любое локальное/зеркальное развёртывание web-версии будет уводить трафик на chatboxai.app.

## 7. VibeDrop

- `src/renderer/packages/vibedrop.ts` — публикация HTML-артефактов на `https://api.vibedrop.cc` по ключу, выпущенному бэкендом Chatbox (`issueVibedropKey`, remote.ts:1119-1150). Третья сторона получает: email (из JWT) + публикуемый пользователем HTML. Только при явном действии пользователя («publish»).

## 8. Проверено и НЕ является закладкой

| Что | Вывод |
|---|---|
| `eval` / `new Function` / динамический код | Не найдено (grep) |
| `atob`/`btoa`/base64 | Только легитимное: импорт конфигов, файлы, OAuth JWT |
| `javascript-obfuscator` + `webpack-obfuscator` | В legacy `.erb/configs/webpack.config.main.prod.ts:70-75`, комментарий: «может быть распознано как вредоносное»; активный билд — electron-vite, обфускатор там не подключён |
| `postinstall` (`.erb/scripts/postinstall.cjs`) | Только проверка нативных зависимостей |
| QA-окна/CDP (`qa-*.ts`) | Локальный harness (`CHATBOX_QA=1`), dev-only |
| `web-vitals` | Вызывается без хэндлера (`index.tsx:178`) — noop |
| JK-аналитика (`analytics/jk.ts`) | **No-op stub**: «No-op analytics stubs for open-source edition» — в pro-репо, вероятно, живая |
| `operation-log.ts` | Локальный лог команд агента c redaction секретов — не уходит в сеть |
| `web_logger.ts` / `mobile_logger.ts` | Локальные логи (IndexedDB/файлы) |
| Firebase / Mixpanel | Не используются (только упоминания в MCP-реестре) |
| OpenTelemetry | Только devDep, в коде не используется |
| Доступ к FS | Чтение файлов — только по явному действию пользователя (drag&drop, выбор); deepseek-download — только HTTPS, лимит 4 ГБ |

## 9. Ключевой вывод для приватности

1. **Опция «Enable optional anonymous reporting» по умолчанию ВКЛЮЧЕНА** (opt-out). Отключается в Settings → Advanced.
2. При выключенной телеметрии **всё равно уходит**: uuid + ОС + версия + факт отключения на `chatboxai.app/chatbox_need_update` каждые 2 часа (и при проверках апдейтов).
3. Все «серверные» сервисы (GA4, Plausible, Sentry) — GA4 у Google, остальное на инфраструктуре `midway.run` / `chatboxai.app`.
4. Содержимое диалогов никуда из телеметрии **не** отправляется (проверены все event-параметры и санитайзер Sentry).
5. Максимально «серый» элемент — `protect.ts` (выключен) и server-advertised API origins (легитимный failover, но расширяет доверие к серверу).
