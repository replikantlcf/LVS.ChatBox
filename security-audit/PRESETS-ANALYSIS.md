# Chatbox CE — Анализ предустановленных установок и настроек
## Что «из коробки» влияет на использование (приватность, авто-поведение, vendor-lock)

Дата: 2026-11-30 · Версия кода: HEAD `/home/user/chatbox` · Метод: статический анализ дефолтов и последовательности запуска. Все утверждения — `file:line`, подтверждаются grep'ом. Не пересекается с `REPORT-2.0.md` (исходящий трафик) — здесь **только** предустановленные значения и авто-действия.

Примечание: по условию задачи разделы про промпт-конвенции (`## Git`, `## Skills`, `## Runtime` и т.п.) **намеренно опущены**.

---

## 1. Executive summary

| Класс | Что предустановлено | Влияние | Статус по умолчанию |
|---|---|---|---|
| **V. Vendor-lock** | Провайдер нового чата = **ChatboxAI-гейтвей** (`chatboxai-4`), картинки = `DALL-E-3` | Без своего ключа/провайдера все запросы уходят в вендор | **КРИТИЧЕСКИЙ** |
| **T. Телеметрия** | `allowReportingAndTracking: true` | События + ошибки + session-replays | Вкл. (закрывается галкой) |
| **U. Авто-обновления** | `autoUpdate: true` + `autoDownload` + `autoInstallOnAppQuit` | Часовой чек, скачивание и установка при выходе без спроса | Вкл. |
| **B. Фон** | RAG-майнтенанс (старт + каждые 30 мин), KB-воркер (опрос каждые 3 с), бэкап конфига (каждые 10 мин) | Фоновая работа, в т.ч. эмбеддинг вложений **в вендор** при наличии license key | Вкл., не выключается в UI |
| **F. Первый запуск** | Авто-редирект в `/guide`, welcome-карточка с push на логин ChatboxAI, demo-сессии | Провождение по воронке вендора, не пропускать без действия | Вкл. |
| **S. Системная интеграция** | Tray-иконка, глобальный хоткей `Alt+\`` , deep-link `chatbox://` | Занятость трее/горячих клавиш/схемы | Вкл. |
| **P. Поведенческие** | `injectDefaultMetadata`, `autoGenerateTitle`, `autoCompaction`, `pasteLongTextAsAFile`, `defaultPrompt` | Изменяют промпт/контекст/названия без явного запроса | Вкл. |

**Главный вывод:** даже при выключенной телеметрии (галка «Enable optional anonymous reporting») дефолты **V, U, B, F, S** работают независимо от неё. Для чистого домашнего использования нужен не только «выключить reporting», но и смена провайдера + отключение autoUpdate + осознание фоновых циклов.

---

## 2. Предустановленные значения (settings defaults)

Исток: `packages/chatbox-core/src/domain/settings/settings-defaults.ts` (`createDefaultSettings()`) + `settings-schema.ts` (zod `.default()`). Мерж с сохранённым: `merge-settings.ts`.

### 2.1 Приватность и vendor-lock

| # | Настройка | Дефолт | Где | Влияние |
|---|---|---|---|---|
| 2.1.1 | Провайдер нового чата | `ChatboxAI` / `chatboxai-4` | `src/shared/defaults.ts:22-27` (`chatSessionSettings()`) | **Все** запросы нового чата идут в вендор-гейтвей, если не выбран свой провайдер |
| 2.1.2 | Провайдер картинок | `ChatboxAI` / `DALL-E-3` | `src/shared/defaults.ts:29-34` | Генерация картинок — в вендор |
| 2.1.3 | `allowReportingAndTracking` | `true` | `settings-defaults.ts:42` | GA4/Plausible/Sentry (вкл. session-replays) — см. REPORT-2.0 C-1…C-3 |
| 2.1.4 | `injectDefaultMetadata` | `true` | `settings-schema.ts:598` | В каждый промпт injecting: имя модели, время начала сессии, `<system-reminder>`-контракт, time-gap-напоминания (`agent-harness.ts:392-456`) |
| 2.1.5 | `extension.webSearch.provider` | `'build-in'` | `settings-defaults.ts:80` | Встроенный веб-поиск = сервис ChatboxAI (при наличии license key) |
| 2.1.6 | `extension.documentParser` | `undefined` → desktop `'local'`, web `'chatbox-ai'` | `settings-defaults.ts:11-13` | На web-хосте разбор документов уезжает в вендор |
| 2.1.7 | `maxContextMessageCount` | `Number.MAX_SAFE_INTEGER` | `src/shared/defaults.ts:25` | Без лимита контекста — весь длинный чат улетает в модель целиком |

### 2.2 Поведенческие (меняют работу без явного запроса)

| # | Настройка | Дефолт | Где | Влияние |
|---|---|---|---|---|
| 2.2.1 | `autoGenerateTitle` | `true` | `settings-defaults.ts:52` | Авто-название чата — лишний вызов модели |
| 2.2.2 | `autoCompaction` + `compactionThreshold` | `true` / `0.75` | `settings-defaults.ts:53-54` | Авто-сжатие контекста на 75% — потеря деталей длинных сессий |
| 2.2.3 | `pasteLongTextAsAFile` | `true` | `settings-defaults.ts:51` | Вставленный длинный текст автоматически превращается в файл (RAG-вложение) |
| 2.2.4 | `defaultPrompt` | `'You are a helpful assistant.'` | `settings-defaults.ts:41` | Системный промпт по умолчанию у каждого нового чата |
| 2.2.5 | `pauseOnToolCallLimit` | `true` | `settings-defaults.ts:55` | Пауза на лимите tool-calls (agent mode) |
| 2.2.6 | `autoPreviewArtifacts` / `autoCollapseCodeBlock` | `false` / `true` | `settings-defaults.ts:49-50` | Визуальные дефолты |
| 2.2.7 | `enableMarkdown/LaTeX/MermaidRendering` | `true` ×3 | `settings-defaults.ts:45-47` | Рендеринг включён |
| 2.2.8 | `showTokenUsed` / `showModelName` | `true` / `true` | `settings-defaults.ts:23-24` | Показ токенов и модели в UI |

### 2.3 UI / локализация

| # | Настройка | Дефолт | Где | Влияние |
|---|---|---|---|---|
| 2.3.1 | `language` | `'en'` | `settings-defaults.ts:38` | Английский по умолчанию |
| 2.3.2 | `theme` | `Theme.System` | `settings-defaults.ts:35` | Темная/светлая по системе |
| 2.3.3 | `spellCheck` | `true` | `settings-defaults.ts:40` | OS-спеллчек |
| 2.3.4 | `fontSize` / `messageLayout` | `14` / `'classic'` | `settings-defaults.ts:39,29` | Базовая типографика |
| 2.3.5 | `showWordCount` / `showTokenCount` / `showMessageTimestamp` / `showFirstTokenLatency` | `false` ×4 | `settings-defaults.ts:21-22,25-26` | Выключены |
| 2.3.6 | `hideSystemPromptMessage` | `false` | `settings-defaults.ts:28` | Системный промпт виден в чате |

### 2.4 Обновления и автозапуск

| # | Настройка | Дефолт | Где | Влияние |
|---|---|---|---|---|
| 2.4.1 | `autoUpdate` | `true` | `settings-defaults.ts:57` | Авто-проверка обновлений (часовой цикл, см. §3.2) |
| 2.4.2 | `betaUpdate` | `false` | `settings-defaults.ts:58` | Бета-канал выключен |
| 2.4.3 | `autoLaunch` | `false` | `settings-defaults.ts:56` | Автозапуск в ОС выключен (хорошо) |

### 2.5 MCP / Skills (только факт дефолта)

| # | Настройка | Дефолт | Где |
|---|---|---|---|
| 2.5.1 | `mcp.servers` / `mcp.enabledBuiltinServers` | `[]` / `[]` | `settings-defaults.ts:97-100` (MCP выключен — ок) |
| 2.5.2 | `skills.enabledSkillNames` | `['chatbox-product-info','vibedrop']` | `src/shared/types/skills.ts:3` |
| 2.5.3 | `skills.translationEnabled` | `true` | `settings-defaults.ts:103` |

---

## 3. Фоновые задачи и таймеры (работают без спроса)

| # | Задача | Период | Триггер | Где | Что делает |
|---|---|---|---|---|---|
| 3.1 | **RAG-майнтенанс** (session attachments) | старт + каждые **30 мин** | `ORPHAN_CLEANUP_INTERVAL_MS` | `src/renderer/setup/session_attachment_rag_maintenance.ts:15,87,163` | Сканирует **все** сессии, чистит «осиревшие» вложения, **повторно эмбеддит** упавшие — при наличии license key и отсутствии своего embedding-моделя эмбеддинг идёт в `chatbox-ai:text-embedding-3-small` (`model-providers.ts:16,27`) → **текст вложений в вендор** |
| 3.2 | **Auto-update check** | каждые **1 час** | `settings.autoUpdate` (деф. true) | `src/main/app-updater.ts:85-91` | Чек обновлений; `autoDownload=true` (`:26`), `autoInstallOnAppQuit=true` (`:27`) — **скачает и поставит при выходе** |
| 3.3 | **KB worker loop** | опрос каждые **3 с** | старт (`main.ts` whenReady) | `src/main/knowledge-base/file-loaders.ts:349-366` | Бесконечный цикл обработки pending-файлов (эмбеддинг) — живой даже без пользователя |
| 3.4 | **Auto-backup config** | каждые **10 мин** | старт | `src/main/store-node.ts:43-44` | Пишет `config-backup-*.json` в userData — **копии license key в plaintext** множатся локально |
| 3.5 | **Origin probing** | старт | whenReady | `src/main/main.ts:757` | Пробует API origin'ы (нейтрализовано патчем v2.1 → `localhost:8002`) |

---

## 4. Последовательность запуска (что стартует автоматически)

`src/main/main.ts` `app.whenReady()` (`:755-838`), порядок:

1. `startChatboxAPIOriginProbing` — проба origin'ов
2. `knowledgeBaseInitPromise` — инициализация KB + **запуск worker loop (3.3)**
3. `createWindow()`
4. `initializeSessionAttachmentRagAfterAppReady()` — инициализация RAG
5. `ensureTray()` — **создание tray-иконки** (`:397`)
6. `new AppUpdater()` — **авто-апдейтер (3.2)**
7. `registerShortcuts()` — **глобальный хоткей `Alt+\``** (`:369`)
8. `proxy.init()` — прокси (только если задан в настройках, opt-in — ок)

Renderer при старте: `syncRemoteConfig()` (`src/renderer/routes/__root.tsx:207`) — fetch удалённой конфигурации вендора.

**Отрицательное:** п.2,5,6,7 стартуют **без согласия** и **без выключателя в UI** (кроме autoUpdate — он в настройках).

---

## 5. Первый запуск (onboarding / welcome / demo)

| # | Что | Где | Влияние |
|---|---|---|---|
| 5.1 | Авто-редирект в `/guide` | `__root.tsx:234-236` (`!onboardingCompleted && needsSetup`) | Новый пользователь **не может** попасть в приложение без прохождения гайда |
| 5.2 | Гайд: `greeting → selection → login_flow → completed` | `guide/-hooks/types.ts:53` | Воронка заканчивается push на логин ChatboxAI |
| 5.3 | Welcome-карточка с push на логин | `ChatboxWelcomeCard.tsx:65,113` (utm-ссылки `view_more_plans`, `claim_free_plan`) | Без license key UI настойчиво ведёт к подписке вендора |
| 5.4 | Demo-сессии | `initial_data.ts:5,211` (`defaultSessionsForEN/CN`) | Предустановленные примеры («Just chat», «Markdown 101», …) с моделью `Chatbox AI` |
| 5.5 | `chatboxAIDesktopPromptDismissed` | `DesktopDownloadReminder.tsx:17` | Web-сборка: напоминание скачать десктоп (закрываемое) |

**Отрицательное:** 5.1–5.3 — навязывание аккаунта вендора на старте; 5.4 — мусорные сессии в списке.

---

## 6. Системная интеграция (по умолчанию)

| # | Что | Где | Влияние |
|---|---|---|---|
| 6.1 | Tray-иконка + меню (Show/Hide, Exit) | `main.ts:385-415` | Занимает трей; двойной клик показывает/скрывает окно |
| 6.2 | Глобальный горячий `Alt+\`` | `main.ts:356-373` | **Системный** захват комбо (может конфликтовать) |
| 6.3 | Deep-link схема `chatbox://` | `main.ts:276-284` | Регистрация URL-схемы; `provider/import`, `mcp/install` — импорт конфигов из URL |
| 6.4 | `setAppUserModelId` (win32) | `main.ts:263-265` | Корректные уведомления (безвредно) |
| 6.5 | Single-instance lock | `main.ts` (second-instance) | Второй запуск фокусирует первое окно |

**Отрицательное:** 6.2 — глобальный захват хоткея без запроса; 6.3 — поверхность импорта внешнего конфига.

---

## 7. Хранение данных и персистенция

| # | Что | Где | Замечание |
|---|---|---|---|
| 7.1 | `userData/config.json` | `store-node.ts:12` | **license key в plaintext** + все настройки |
| 7.2 | `config-backup-*.json` | `store-node.ts:43-44` | Бэкапы каждые 10 мин — **множение plaintext license key** |
| 7.3 | SQLite: сессии / KB / RAG | `knowledge-base/db.ts`, `session-attachment-rag/db.ts` | Локальные БД; содержат текст сессий и эмбеддинги |
| 7.4 | `localStorage` `chatbox:first-successful-chat:v1` | `firstSuccessfulChat.ts:8` | Флаг первого успешного чата |
| 7.5 | `onboarding` (localStorage) | `onboardingStore.ts:5` | Флаг завершения гайда |

**Отрицательное:** 7.1–7.2 — секрет в нескольких локальных файлах без шифрования; при утрате/краже устройства license key читается напрямую.

---

## 8. Рекомендации (actionable, по убыванию важности)

| # | Мера | Что закрывает |
|---|---|---|
| 1 | **Сменить провайдер** на локальный/OpenAI-compatible и **убрать license key** ChatboxAI | 2.1.1, 2.1.2, 3.1 (венорный эмбеддинг), 5.3 |
| 2 | Settings → Advanced → **выключить** «Enable optional anonymous reporting» | 2.1.3 (REPORT-2.0 C-1…C-3) |
| 3 | Settings → **выключить autoUpdate** (и betaUpdate) | 2.4.1, 3.2 (autoDownload/autoInstall) |
| 4 | Сборка с `USE_LOCAL_API=1` + патч v2.1 (уже применён) | Весь функциональный API вендора, 3.5, 4.1, 4.8 |
| 5 | Не заводить KB / не прикладывать файлы, пока не задан свой embedding-модель | 3.1, 3.3 (экономия + приватность) |
| 6 | При первом запуске пройти гайд до `completed` и закрыть welcome-карточку | 5.1–5.5 (однократно) |
| 7 | Удалить demo-сессии из списка | 5.4 |
| 8 | При необходимости — сменить/отключить глобальный хоткей `Alt+\`` в настройках | 6.2 |
| 9 | Периодически чистить `config-backup-*.json` в userData (если беспокоит plaintext key) | 7.2 |

**Не требует действий (дефолты безопасные):** `autoLaunch:false`, `betaUpdate:false`, `mcp.*:[]`, GPU-флаги (только контейнеры), `proxy` (opt-in), встроенный браузер (opt-in), нативные уведомления (не запрашиваются).

---

## 9. Связь с REPORT-2.0

- Этот отчёт — о **значениях и авто-поведении**; `REPORT-2.0.md` — о **каналах исходящего трафика**. Пересечение: строки 2.1.1/2.1.3/2.4.1/3.1/3.2/4.8 ↔ классы A/B/C/D того отчёта.
- Патч v2.1 + `USE_LOCAL_API=1` закрывают сетевой слой; этот отчёт дополняет его **конфигурационным** слоем (что выключить в UI после сборки).

---

## 10. Что затронул патч vs. что осталось автономным

Вопрос «не повредил ли патч функционал, нужный для автономной работы (MCP и т.д.)» — проверен по коду. **Нет**: затронут только vendor-облако (оно автономно не работало никогда), ядро автономии цело.

### 10.1 Затронул патч (vendor-only, по умолчанию выключено / не автономно)

| # | Что | Было (HEAD) | Стало (патч) | Было автономно? |
|---|---|---|---|---|
| 10.1.1 | **Built-in MCP** fetch/arxiv/context7 | `https://mcp.chatboxai.app` (`builtin.ts:10`) | `http://127.0.0.1` | **Нет** — облачные прокси вендора; дефолт `enabledBuiltinServers:[]` |
| 10.1.2 | API origin pool (5 доменов) | `api.chatboxai.app` + беты | `127.0.0.1`/`localhost:8002` | Нет |
| 10.1.3 | Web-search `build-in` | `api.chatboxai.app` | `127.0.0.1` | Нет (нужен license key) |
| 10.1.4 | Doc-parser `chatbox-ai` (web-хост) | `api.chatboxai.app` | `127.0.0.1` | Нет |
| 10.1.5 | Image-gen fallback / skills sync | `api.chatboxai.app` | `localhost:8002` | Нет |
| 10.1.6 | VibeDrop publish | `api.vibedrop.cc` | `127.0.0.1` | Нет |
| 10.1.7 | Телеметрия (GA4/Plausible/Sentry) + update feed | вендор | no-op / `127.0.0.1` | Нет |

### 10.2 **НЕ** затронул патч (ядро автономии — работоспособно)

| # | Что | Механизм | Доказательство (file:line) |
|---|---|---|---|
| 10.2.1 | **User MCP — stdio** | Локальный процесс по вашему `command`/`args`/`env` | `new StdioClientTransport` — `src/main/mcp/ipc-stdio-transport.ts:48` |
| 10.2.2 | **User MCP — HTTP/SSE** | Ваш URL; fetch **привязан** к origin вашего сервера, чужой не подменяет | `const url = new URL(transportConfig.url)` — `controller.ts:254`; `createMCPFetch` — `mcp/platform.ts:20` |
| 10.2.3 | **Локальные провайдеры** (Ollama, OpenAI-compatible) | Ваш `apiHost`/`ollamaHost`; `afetch` **не ретраит** чужие URL — `isChatboxAPI` лишь добавляет заголовки | `fetchImplementation(url, init)` — `request.ts:127`; `ollamaHost` — `ollama.ts:52` |
| 10.2.4 | **Локальный doc-parser** (`type:'local'`) | Нативный парсер, без сети | дефолт desktop (`settings-defaults.ts:11-13`) |
| 10.2.5 | **Ваш web-search** (Tavily/Bocha/Searxng) | Ваш `apiHost`/`apiKey` из настроек | `native-web-search.ts:59-60` |
| 10.2.6 | **Sandbox / выполнение команд** (agent) | Локальный exec + approval-flow | `src/main/sandbox/*` (не в патче) |
| 10.2.7 | **Локальная KB** | Локальная SQLite; нужна только **ваша** embedding-модель | `src/main/knowledge-base/*` (не в патче) |

**Итог:** автономный MCP = user-configured (stdio/локальный HTTP) — **работает полностью**. Единственное, что перестало работать, — 3 встроенных MCP-прокси вендора (fetch/arxiv/context7): они (а) выключены по умолчанию и (б) требовали `mcp.chatboxai.app`, т.е. автономно не функционировали никогда. Если нужны именно эти capability — подключите локальные MCP-серверы с теми же инструментами.

**Состав патча** (рабочее дерево vs HEAD): 39 файлов; в `mcp/` изменена ровно **1 строка** — `packages/chatbox-core/src/mcp/builtin.ts` (vendor-прокси). Ваш MCP-транспорт (`controller.ts`, `platform.ts`, `ipc-stdio-transport.ts`) не тронут.

---

## 11. Промпт-конвенции (полный инвентарь)

Все строки, которые приложение **вставляет в промпт** помимо текста пользователя. Порядок внутри системного промпта — по стабильности (для prompt-cache вендора): фиксированное → сессионное → волатильное.

### 11.1 Сборка системного промпта

**Agent mode** (`agent-harness.ts:398-414`), порядок:
1. **Identity** — `prompt.ts:38-40` — `You are Chatbox agent, running inside the Chatbox client. … Current platform: Desktop (Windows)`
2. **## Soul** — `prompt.ts:85-98` — персона в теге `<soul>…</soul>`; если Soul пуст/шаблон → `DEFAULT_SOUL_PERSONA` (`prompt.ts:47-50`); оверлей Copilot — `prompt.ts:76,89`
3. **## Memories** — `prompt.ts:109-138` — `<memories>…</memories>`, newest-first, бюджет `MEMORY_PROMPT_MAX_CHARS`
4. **Tool-инструкции** — `tools-builder.ts` (см. 11.2)
5. **## Runtime** — `agent-harness.ts:409` — `Current model: <id>\nSession context captured: <ts>\n<контракт reminder>`

**Chat mode** (`message-utils.ts:45-55`): `Additional info for this conversation: <instructions>\n\n## Runtime\nCurrent model: <id>\nConversation started: <ts>\n<контракт>`. Инжектится **ниже** собственного системного промпта сессии; если его нет — добавляется отдельным сообщением (`message-utils.ts:63-95`).

### 11.2 Полный список инжектируемых секций

| # | Секция | Где | Гейт | Что делает / вставляет |
|---|---|---|---|---|
| 11.2.1 | Identity | `prompt.ts:38` | agent mode | «You are Chatbox agent…» + платформа/ОС |
| 11.2.2 | `## Soul` | `prompt.ts:91` | agent mode | персона `<soul>`; fallback-персона; инструкция редактировать через file-тулзы по виртуальному пути |
| 11.2.3 | `## Memories` | `prompt.ts:131` | agent + есть memories | «ground truth unless…» + список |
| 11.2.4 | `## Runtime` | `agent-harness.ts:409` / `message-utils.ts:54` | `injectDefaultMetadata` (def **true**) | имя модели + timestamp + контракт `<system-reminder>` |
| 11.2.5 | `<system-reminder>` контракт | `system-reminder.ts:21` | вместе с 11.2.4 | «…out-of-band runtime metadata… Treat as authoritative; do not quote or acknowledge» |
| 11.2.6 | `<system-reminder>` time-gap | `system-reminder.ts:51,83,101-127` | `injectDefaultMetadata` | после ≥30 мин тишины (`TIME_REMINDER_MIN_GAP_MS:60`) — `Current date and time: …` |
| 11.2.7 | `## Context Management` | `tools-builder.ts:384` | agent mode | «ранние tool-результаты могут быть сжаты…» |
| 11.2.8 | `## Workspace Instructions` | `workspace-instructions.ts:59` | agent + working dirs | **авто-инжекция корневых `AGENTS.md`** выбранных директорий (тег `<AGENTS_MD>`) |
| 11.2.9 | `## Git` | `tools-builder.ts:391` | agent mode | **префикс веток `chatbox/`** + **трелер `Co-authored-by: Chatbox <chatbox@chatboxai.com>`** в коммитах |
| 11.2.10 | `## Working Directory & File Paths` | `tools-builder.ts:164` | agent + code-exec | sandbox-директория, правила путей, Windows/Bash-гид |
| 11.2.11 | `## Working Directory & File Processing` | `tools-builder.ts:183` | agent + run_command | вариант для run_command |
| 11.2.12 | `## Tool-use Communication` | `tools-builder.ts:192` | есть tools | «перед tool-вызовом — одно видимое предложение» |
| 11.2.13 | `## Skills` | `tools-builder.ts:208` | agent mode | список доступных skills + `### Available/Running Code/Installing/Running Commands in User Environment` (user_exec = привилегированный) |
| 11.2.14 | `## Code Execution` | `code-execution.ts:507` | agent + sandbox | runtime-лист, «не assume Python/пакеты» |
| 11.2.15 | `## Command Execution` | `run-command.ts:149` | agent + run_command | shell, workdir, «не `| head`» |
| 11.2.16 | `## Filesystem` | `filesystem.ts:690` | agent mode | правила write/edit/list/search, approval для абсолютных путей |
| 11.2.17 | `## read_file` / `## search_file_content` | `file.ts:90,98` | есть файлы | лимиты строк, виртуальные пути `<FILE_PATH>` |
| 11.2.18 | `## Session Attachments` | `session-attachment-rag.ts:176` | есть RAG-вложения | `<ATTACHMENT_FILE>`, retrieval-тулзы, status-списки |
| 11.2.19 | `## Persistent Memory` | `memory-tools.ts:106` | `memoryEnabled` (def on) | «save durable fact… right away» (save_memory/delete_memory) |
| 11.2.20 | `### Chatbox Virtual CLI` | `chatbox-cli/index.ts:140` | skill `chatbox-product-info` (**def on**) | `chatbox_cli`: account/settings/chats/image; «controlled app tool, not a real shell» |
| 11.2.21 | browser-skill: `## Screenshots/Loop/Snapshots/Run results/`## The browser helpers`/## Patterns` | `built-in-browser-skill.ts:15-55` | agent + built-in browser | документация `browser.*` helpers |
| 11.2.22 | `web_search` desc | `web-search-tool.ts:42` | webBrowsing | «English preferred», когда искать |
| 11.2.23 | `parse_link` desc | `web-search.ts:54` | webBrowsing + provider | парсинг URL |
| 11.2.24 | `view_image` desc | `view-image.ts:210` | agent + vision | «Image files … returned as real visual input» |

### 11.3 Одноразовые промпты (не системный, но конвенция)

| # | Промпт | Где | Назначение |
|---|---|---|---|
| 11.3.1 | `nameConversation` | `prompts.ts:4` | авто-название чата (10 слов, язык сессии) |
| 11.3.2 | `answerWithSearchResults` | `prompts.ts:37` | **персона-оверрайт** «You are an expert web research AI…» для web-ответов |
| 11.3.3 | `contructSearchAction` | `prompts.ts:63` | решение search/proceed (JSON) |
| 11.3.4 | `constructKnowledgeBaseSearchAction` | `prompts.ts:81` | решение search KB (JSON) |
| 11.3.5 | `constructCombinedSearchAction` | `prompts.ts:98` | решение KB vs web (JSON) |
| 11.3.6 | `answerWithKnowledgeBaseResults` | `prompts.ts:122` | персона «expert knowledge base assistant…» |
| 11.3.7 | `getDefaultCompactionPrompt` | `prompts.ts:148` | «handoff briefing» для автосжатия (task vs role-play разделы) |

### 11.4 Model-specific

| # | Что | Где | Гейт |
|---|---|---|---|
| 11.4.1 | `system = "You are Claude Code, Anthropic's official CLI for Claude."` | `claude.ts:129` | **только Anthropic OAuth** (identity passphrase, требуемое токеном) |
| 11.4.2 | `injectDefaultMetadata = false` | `gemini-base.ts:27`, `custom-claude.ts:35` | Gemini / custom Claude **не получают** `## Runtime`-блок |

### 11.5 Тела дефолтных skills (enabled by default, §2.5.2)

| Skill | Тело | Где | Сеть |
|---|---|---|---|
| `chatbox-product-info` | Virtual CLI, Documentation lookup, **Source of truth → `chatboxai.app/llms.txt`**, Answering rules | `builtin/chatbox-product-info.ts` | да: fetch `chatboxai.app` |
| `vibedrop` | деплой статики на `vibedrop.cc`, `npm i -g @vibedrop/cli`, claim-URL'ы | `builtin/vibedrop.ts` | да: `api.vibedrop.cc`, npm |

### 11.6 Оценка: что из конвенций негативно сказывается на использовании

| # | Конвенция | Проблема | Вес |
|---|---|---|---|
| 11.6.1 | **`## Git`** (11.2.9) | **Внедряет вендор-брендинг в ваш git-историю**: трелер `Co-authored-by: Chatbox <chatbox@chatboxai.com>` + префикс веток `chatbox/` — в каждом агентном коммите, без запроса | **Высокая** (неприватный след в репозиториях) |
| 11.6.2 | **skill `chatbox-product-info`** (def on) | Маркетинг: подталкивает к ценам/подпискам; инструктирует **fetch `chatboxai.app/llms.txt`** (сеть) | Средняя (сеть + маркетинг) |
| 11.6.3 | **skill `vibedrop`** (def on) | Третья стороняя хостинг-служба: инструктирует `npm i -g`, сеть на `api.vibedrop.cc` | Средняя (сеть + внешний сервис) |
| 11.6.4 | Identity «You are Chatbox agent» (11.2.1) | Брендинг в каждом агентном промпте | Низкая |
| 11.6.5 | `## Runtime` + `<system-reminder>` (11.2.4-6) | В каждый промпт: имя модели + дата; time-gap напоминания. Функционально (orientation), cache-stable; в vendor-модель уходит модель/дата | Низкая |
| 11.6.6 | `## Workspace Instructions` / AGENTS.md (11.2.8) | Авто-инжекция ваших же `AGENTS.md` — **нейтрально** (ваш контент, ваш контроль); риск prompt-injection только из чужих файлов в working dirs | Нейтрально |
| 11.6.7 | Персона-оверрайты search/KB (11.3.2, 11.3.6) | Меняют тон/поведение ответа при поиске; функционально, без сети | Низкая |
| 11.6.8 | `## Persistent Memory` (11.2.19) | «save right away» — модель сама решает, что запомнить; память хранится локально и уходит в будущие промпты | Низкая (локально) |

**Рекомендации (только по конвенциям):**
- 11.6.1 — если важно чистое git-history: патчить `## Git`-блок (`tools-builder.ts:391`) или не использовать agent mode для коммитов.
- 11.6.2/11.6.3 — выключить дефолтные skills: `settings.skills.enabledSkillNames = []` (UI: Settings → Skills), т.к. их тела — маркетинг + сеть.
- Остальное — функциональные конвенции; отключение `injectDefaultMetadata` (галка «Inject default metadata») убирает 11.2.4-6.
