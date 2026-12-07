# LVS.ChatBox — план работ по приватизации форка

Форк chatbox-desktop → LVS.ChatBox. Задачи: убрать коммерцию (Chatbox AI),
перебрендировать UI, приватные дефолты, новый Soul, DuckDuckGo-поиск.

## Чек-лист

### 1. Приветственная страница «Начало работы» (guide)
- [x] `useGuideSession.ts`: «I'm Boxy, your setup guide assistant» → «I'm LVS.ChatBox, your private AI assistant»
- [x] `useGuideSession.ts`: «Chatbox is an all-in-one AI chat client» → «LVS.ChatBox is an …»
- [x] Удалить пункт «Contact us: hi@chatboxai.com» (ru: «Свяжитесь с нами: …») в обе ветки текста (cn/en)
- [x] Обновить i18n-ключи/значения во всех 15 локалях (ru: «Привет! Я приватный AI-помощник LVS.ChatBox!»)

### 2. Ребрендинг «Chatbox» → «LVS.ChatBox» в UI-текстах
- [x] Все значения (не ключи!) в 15 `translation.json`: слово «Chatbox» → «LVS.ChatBox» (регистрозависимо, word-boundary; URL и `ChatboxAI` не трогать)
- [x] `AppTitleBar.tsx`: название приложения в title bar
- [x] `about.tsx`: название в «О приложении»
- [x] `agent-persona/prompt.ts`: «running inside the LVS.ChatBox client»
- [x] `index.html`: title/meta веб-версии

### 3. Настройки «Провайдер моделей»: удалить раздел Chatbox AI
- [x] `provider/route.tsx`: убрать выделение ChatboxAI первым и спец-навигацию
- [x] `ProviderList.tsx`: исключить chatbox-ai из списка карточек
- [x] `modals/Settings.tsx`: удалить роут `/settings/provider/chatbox-ai`
- [x] `useProviders.ts`: убрать ветку активации по licenseKey
- [x] `defaults.ts`: дефолт нового чата ChatboxAI/chatboxai-4 → OpenAI/gpt-4o; картинок DALL-E-3 → gpt-image-1
- [ ] Провайдер-регистрация (`definitions/chatboxai.ts`) оставлена для совместимости сохранённых настроек — не удалять

### 4. Настройки «Поиск в интернете»
- [x] `web-search/constants.ts`: убрать `build-in` (Chatbox AI), добавить `duckduckgo`
- [x] `web-search/index.ts`: case `duckduckgo` (класс `DuckDuckGoSearch` уже был), убрать case `build-in`, `PROVIDERS_WITH_PARSE_LINK` без build-in
- [x] `duckduckgo.ts`: декодировать редирект-ссылки `uddg=`
- [x] `settings-schema.ts`: enum без `build-in`, `duckduckgo` добавлен, catch('bing')
- [x] `settings-defaults.ts`: провайдер по умолчанию `bing`
- [x] `-modelRigSettings.ts`: fallback `build-in` → `bing` (3 места)
- [x] `web-search.tsx`: убрать заметку build-in и блок «try Chatbox AI»
- [x] `native-web-search.ts`: тип/опции без build-in, +duckduckgo (regex-парсер, без DOMParser), дефолт bing, удалить `searchNativeChatbox`
- [x] `configuration-issue.ts`: без `chatbox-ai-sign-in`, `duckduckgo` не требует ключа
- [x] Удалить `WebSearchUnavailableBanner` (срабатывал только для sign-in в Chatbox AI) + его тест

### 5. Приватные дефолты
- [x] `allowReportingAndTracking: false` (Отчет об ошибках — выкл)
- [x] `autoUpdate: false` (Автоматические обновления — выкл)

### 6. Soul по умолчанию
- [x] `agentPersonaStore.ts` `buildSoulTemplate()` → текст из локального файла `new_soul.txt` (вне репозитория)

### 7. Системная инструкция
- [x] `DEFAULT_SYSTEM_PROMPT = 'You are AI-assistant'` (settings-defaults.ts)

### 8. Убрать welcome-карточку «Добро пожаловать в Chatbox»
- [x] `routes/index.tsx` (Новый чат): не рендерить `ChatboxWelcomeCard`
- [x] `routes/session/$sessionId.tsx`: то же (template-сессии)
- [x] `routes/image-creator/index.tsx`: то же
- [x] Удалить `ChatboxWelcomeCard.tsx`, `utils/homeWelcomeCard.ts` + тест, сторис, мок в `-sendScroll.test.tsx`

### 9. Тесты
- [x] `pnpm test:unit` — 8534 passed; 4 фэйла предсуществующие (3× user-exec-runner — окружение, 1× SQLiteSessionRowStorage.staging — флейка; оба подтверждены на чистом HEAD)
- [x] `tsc --noEmit` — 0 ошибок
- [x] `pnpm lint` — 0 новых проблем vs чистый HEAD (исправлены 4: noUnusedImports ×2, useExhaustiveDependencies, noUnusedVariables)

### 10. Функциональное тестирование (Wine)
- [x] Сборка Windows (`electron-builder build --win`): `release/build/win-unpacked/Chatbox.exe` (x64) + arm64 + NSIS
- [x] Удалить AppData wine-префикса (чистый запуск)
- [x] Запустить `Chatbox.exe` под wine (чистый профиль) — проверка пройдена, см. отчёт

## Отчёт

**Сборка и запуск.** Собрана Windows-сборка (x64) и запущена под Wine 10.0 с чистым профилем
(`AppData/Roaming/ai.chatbox.app` удалён до запуска). Приложение стартует без ошибок, связанных с
правами (в логах только штатный wine-шум и предсуществующие предупреждения).

**Проверено по чистому профилю (config.json после первого запуска):**
- Системная инструкция: `defaultPrompt = "You are AI-assistant"` ✓
- Отчёт об ошибках: `allowReportingAndTracking = false` ✓
- Автообновления: `autoUpdate = false` ✓

**Проверено по собранному бандлу (renderer):**
- «LVS.ChatBox» встречается 2646 раз; пользовательских вхождений «Chatbox» без префикса — нет
  (остатки — только i18n-ключи, значения перебрендилены) ✓
- Guide-приветствие: «Привет! Я приватный AI-помощник LVS.ChatBox!» (ru) /
  «I'm LVS.ChatBox, your private AI assistant» (en) ✓; строки «Contact us: hi@chatboxai.com»
  из welcome-страницы удалены ✓
- Welcome-карточка «Добро пожаловать в Chatbox / Welcome to Chatbox!» не рендерится —
  компонент и все его использования удалены ✓
- Chatbox AI: роут настроек `provider/chatbox-ai` удалён, из списка провайдеров и дефолтов
  исключён (дефолт — OpenAI/gpt-4o, image — gpt-image-1) ✓
- Поиск: `build-in` полностью удалён (0 вхождений), `duckduckgo` добавлен,
  дефолт `bing` ✓
- Новый Soul из `new_soul.txt` присутствует в бандле ✓

**Не тронено (намеренно):** i18n-ключи (совпадают с `t(...)` в исходниках), email
`hi@chatboxai.com` в общих текстах ошибок поддержки, провайдер `chatbox-ai` в реестре
(совместимость сохранённых конфигов), `name/productName` = `ai.chatbox.app`.
