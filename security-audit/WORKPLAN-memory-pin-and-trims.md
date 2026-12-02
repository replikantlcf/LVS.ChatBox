# План работ: настраиваемые лимиты памяти, закрепление фактов, обрезка вендор-конвенций

Дата: 2026-12-01 · Репозиторий: `/home/user/chatbox` (HEAD, поверх privacy-patch v2.1) · Статус: **на утверждение** (не применять до ОК).

Состав:
1. Ответ на вопрос «Soul vs Memories».
2. Функция: настраиваемые `MEMORY_ENTRY_MAX_CHARS` / `MEMORY_PROMPT_MAX_CHARS` + **закрепление (pin)** отдельных фактов (защита от вытеснения) — UI в Settings → «Агент и память» (`/settings/agent`).
3. Полное удаление: `## Git`, встроенный браузер + browser-skill, skills `chatbox-product-info` и `vibedrop`.
4. Смена Identity `You are Chatbox agent` → `You are AI-agent`.
5. Предлагаемые дополнительные улучшения (на выбор).
6. План по шагам + манифест файлов + тесты + риски.

---

## 0. Ответ на вопрос №1: Soul или Memories?

**Да, критично важные детали — в Soul.** Причины (код):

| | Soul | Memories |
|---|---|---|
|.Injectция | **всегда** (агентный промпт), лимит **16 000** симв. (`SOUL_MAX_CHARS`, `prompt.ts:85-98`) | бюджет **8 000** симв. (`MEMORY_PROMPT_MAX_CHARS`), **newest-first** |
|Вытеснение | нет (только обрезка при >16k) | **старые записи вырезаются** с пометкой `[N older memories omitted]` (`prompt.ts:109-138`) |
|Контроль | редактируется вручную (SoulEditor) и агентом | пишет только агент (`save_memory`); UI — только чтение+delete |
|Семантика | «кто вы, тон, границы, постоянные факты» | «устойчивые факты окружения», модель сама решает |

Вывод: «язык — русский», «стиль — лаконично», «проект X = стек Y» и прочее **постоянное** — в Soul. Остальное (эфемерное) — в Memories. Точку «закрепить конкретный memory» закрывает новая функция **pin** (п.2): закреплённые записи получают приоритет и не вытесняются.

---

## 1. Функция A — настраиваемые лимиты памяти

**Цель:** значения `MEMORY_ENTRY_MAX_CHARS` (def 1000) и `MEMORY_PROMPT_MAX_CHARS` (def 8000) становятся настройками, редактируемыми в UI.

### 1.1 Схема настроек
- `packages/chatbox-core/src/domain/settings/settings-schema.ts` — рядом с `memoryEnabled` (`:622`) добавить:
  - `memoryEntryMaxChars: z.number().int().min(100).max(10_000).optional().catch(undefined)`
  - `memoryPromptMaxChars: z.number().int().min(1_000).max(100_000).optional().catch(undefined)`
- `packages/chatbox-core/src/domain/settings/settings-defaults.ts` — добавить дефолты `memoryEntryMaxChars: 1000`, `memoryPromptMaxChars: 8000` (чтобы контракт был явным).

### 1.2 Прокидать в сервисы
- `packages/chatbox-core/src/application/memory/MemoryService.ts`:
  - `MemoryServiceOptions` — добавить `limits?: { entryMaxChars?: number; promptMaxChars?: number }`.
  - `addition()` (`:398-399`) и `importMemories()` (`:223`) — использовать `entryMaxChars` вместо константы.
  - `MEMORY_MAX_ENTRIES` — **не трогаем** (100 записей, не в задаче).
- `src/renderer/stores/memoryRuntime.ts` (`rendererMemoryService`, `:130`) — передать `limits` из `settingsStore` (live-селектор: при изменении настройки сервис перечитывает на каждом вызове — добавить getter `getLimits()` в опции).
- `src/shared/agent-persona/prompt.ts` → `buildMemoriesSection(memories, options)` (`:109`) — добавить `options.promptMaxChars` (fallback `MEMORY_PROMPT_MAX_CHARS`).
- Вызовы `buildMemoriesSection` прокидывают лимит из снапшота/настроек:
  - `src/renderer/stores/session/agent-harness.ts:380`
  - `src/renderer/packages/mobile-work-mode/memory-context.ts:51`
- `packages/chatbox-core/src/application/memory/memory-tools.ts:26` — в описании tool `save_memory` подставлять фактический `entryMaxChars`.
- `src/main/agent-persona/local-memory-scanner.ts:86` — сканер локальных memory при импорте уважать `entryMaxChars`.

### 1.3 UI (Settings → «Агент и память», `src/renderer/routes/settings/agent.tsx`)
- Новый `SettingsSection title="Memory limits"` (после «Behavior»):
  - `SettingRow` + Mantine `NumberInput` «Max characters per fact» (100…10 000) → `setSettings({ memoryEntryMaxChars })`.
  - `SettingRow` + `NumberInput` «Max characters injected into the prompt» (1 000…100 000) → `setSettings({ memoryPromptMaxChars })`.
  - Подсказка: «Newer facts are kept first; oldest are dropped when the budget is exceeded. Pinned facts are exempt (see below)».
- Компоненты: `SettingsLayout.tsx` (`SettingRow`), `NumberInput` из `@mantine/core` (пример `src/renderer/modals/ModelEdit.tsx:203`).

### 1.4 i18n
- `packages/chatbox-i18n/src/locales/{en,ru,zh-Hans,…}/translation.json` — ключи: `Memory limits`, `Max characters per fact`, `Max characters injected into the prompt` (+описание). Минимум `en` + `ru`.

---

## 2. Функция B — закрепление (pin) фактов, защита от вытеснения

**Цель:** пользователь может закрепить отдельные memory; закреплённые всегда попадают в промпт (приоритет перед вытеснением).

### 2.1 Модель данных
- `src/shared/types/agent-persona.ts` → `MemoryEntrySchema` (`:57-60`): добавить `pinned: z.boolean().optional().default(false)` (тип `MemoryEntry.pinned?: boolean`).
- Обратная совместимость: старые записи без поля → `pinned=false`.

### 2.2 Сервис
- `MemoryService.ts`:
  - Методы `pinMemory(id)`, `unpinMemory(id)` (глобальные) + `pinCopilotMemory(id, memoryId)` / `unpinCopilotMemory(...)` (область копилота) — по образцу `deleteMemoryEntry` (`:198-207`).
  - `pinMemoryForScope(scope, id)` / `unpinMemoryForScope(scope, id)`.
- Очередь `enqueue` — мутации сериализуются как у delete.

### 2.3 Инъекция в промпт (ключевое)
- `buildMemoriesSection` (`prompt.ts:109-138`) — новая логика бюджета:
  1. **Сначала** все `pinned` (newest-first внутри pinned) — занимают бюджет до `promptMaxChars`.
  2. Остаток бюджета — непиненные, newest-first.
  3. Если сами pinned превышают `promptMaxChars` — обрезать pinned newest-first до бюджета (pin = приоритет, не безлимит).
  4. Пометка `[N older memories omitted]` считается по непиненным.
- Формат строки pinned — маркер для отладки: `- [id] (pinned) content` (опционально, чтобы пользователь видел закрепление в дебаге).

### 2.4 UI
- `src/renderer/components/settings/agent-persona/MemoryEntryItem.tsx` — добавить `ActionIcon` с `IconPin`/`IconPinFilled` (Mantine Tabler) → `onTogglePin`. Закреплённые — выделены (badge/цвет).
- `MemoriesSection.tsx` — подключить `pinMemory`/`unpinMemory` (из `rendererMemoryService`), порядок отображения: pinned сверху.
- `CopilotMemoriesSection.tsx` — то же для области копилота (если поддерживается).

### 2.5 Границы
- Агент (`save_memory`) **не** ставит pin — pin только вручную. (Описание tool не меняется.)
- Пин не обходит `MEMORY_MAX_ENTRIES` и `entryMaxChars` (лимиты записи).

### 2.6 i18n
- Ключи: `Pinned`, `Pin`, `Unpin`, `Pinned facts are always included in the prompt`.

---

## 3. Удаление вендор-конвенций и функционала

### 3.1 `## Git` (мелкая, точечная)
- `src/renderer/stores/session/tools-builder.ts:390-397` — **убрать** блок `instructions += \n## Git … Co-authored-by: Chatbox …`.
- **Соседний** `## Workspace Instructions` (строка 389, AGENTS.md) **оставить** (нейтрально, ваш контент).
- Проверить: `## Context Management` (`:384`) остаётся.

### 3.2 Встроенный браузер + browser-skill (крупная)
Удалять целиком (≈30 файлов). Состав:
- **Main:** `src/main/built-in-browser/*` (24 файла: controller, page-*, script-run, extract, …).
- **Wiring main:** `src/main/main.ts:57` (import), `:1269` (`registerBuiltInBrowserHandlers()`); `src/main/proxy.ts:5` (`builtInBrowser.setProxy` — убрать вызов, оставить `session.setProxy`).
- **Preload:** `src/preload/index.ts` — каналы built-in browser.
- **Renderer platform:** `src/renderer/platform/desktop-built-in-browser.ts` (весь файл), `src/renderer/platform/desktop_platform.ts:25,43,56` (поле `builtInBrowser`), `src/renderer/platform/index.ts` + интерфейс `BuiltInBrowser` (`src/renderer/platform/interfaces.ts`).
- **Toolset + skill:** `src/renderer/packages/model-calls/toolsets/built-in-browser.ts`, `built-in-browser-skill.ts`; импорты/вызовы в `tools-builder.ts:19-24, 556-571, 588-596` (toolsetSkills).
- **UI:** `src/renderer/components/chat/BuiltInBrowserPanel.tsx`, `src/renderer/components/session/SessionSidePanel.tsx` (browserTabs), `src/renderer/components/message-parts/ToolCallPartUI.tsx` (render browser tool).
- **Не затрагивается:** `web_search`/`parse_link` (отдельная фича web-browsing), `view_image` (остаётся; browser был одним из потребителей `imageResults`).

### 3.3 Skill `chatbox-product-info` (с развязкой `chatbox_cli`)

Решение 2026-12-01: skill удаляется, **`chatbox_cli` сохраняется** и активируется независимо от skill'а.

- **Развязка (desktop):** `src/renderer/stores/session/tools-builder.ts:615-622` — перенести регистрацию `chatbox_cli` из skill-гейта в безусловный блок agent mode (рядом с MCP/`web_search`). `buildChatboxCliToolSet()` самодостаточен: его `description` (`### Chatbox Virtual CLI`, `chatbox-cli/index.ts:138-152`) — отдельная функция, не производная тела skill'а; модель сохраняет инструкции.
- **Удаление skill:**
  - `src/main/skills/builtin/chatbox-product-info.ts` — удалить.
  - `src/main/skills/builtin/index.ts` — убрать из `builtinSkills[]`.
  - `src/shared/types/skills.ts:3` — `DEFAULT_ENABLED_BUILTIN_SKILL_NAMES` → `['data-analysis', 'frontend-design']`.
  - `src/renderer/components/settings/skills/SkillsSection.tsx:177,203` — убрать legacy-упоминания (`appliedDefaultBuiltinSkillNames`).
  - Mobile: `src/shared/mobile-work/LocalWorkMode.ts:105` — гейт `isMobileSkillEnabled('chatbox-product-info')` → безусловная регистрация `chatbox_cli` (при наличии `productInfoHost`); `builtin-skills.ts` (skill из массива), `skill-settings.ts` (id) — убрать.
  - `src/shared/skills/chatbox-product-info.ts` (`CHATBOX_PRODUCT_SOURCES/ANSWERING_RULES`) — удалить (использовался только телом skill'а desktop+mobile).
- **Сохраняется у CLI:** регистрация, все команды (`account/settings/chats/image/version`), инструкции в промпте. **Уходит:** только «product specialist»-поведение (цены/доки/llms.txt).
- Нюанс: `account refresh` — phone-home; в privacy-сборке эндпоинт уже `127.0.0.1` (падает gracefully), остальное локально.
- Мёртвого кода не остаётся (п.3.6/5.5 сняты).

### 3.4 Skill `vibedrop`
- `src/main/skills/builtin/vibedrop.ts` — удалить.
- `src/main/skills/builtin/index.ts` — убрать из `builtinSkills[]`.
- `src/shared/types/skills.ts:3` — убрать из `DEFAULT_ENABLED_BUILTIN_SKILL_NAMES`.
- Опционально (см. 5.2): полный removal фичи публикации `src/renderer/packages/vibedrop.ts` + `VibedropPublish.tsx` + модалка.

### 3.5 Итог по skills
Остаются: `data-analysis`, `frontend-design`. `DEFAULT_ENABLED_BUILTIN_SKILL_NAMES = ['data-analysis','frontend-design']`.

### 3.6 Мёртвый код
- После развязки 3.3 — отсутствует: `chatbox_cli` жив, skill мёртв. `chatbox-cli/*` и `toolsets/chatbox-cli.ts` остаются (активны).

---

## 4. Смена Identity
- `src/shared/agent-persona/prompt.ts:38` — `You are Chatbox agent, running inside the Chatbox client.` → `You are AI-agent, running inside the Chatbox client.`
- Проверить тесты, фикстуры с этой строкой: `grep -rn "You are Chatbox agent" src packages --include=*.test.ts`.
- Остальные две строки identity (`:39-40`) без изменений.

---

## 5. Предлагаемые дополнительные улучшения (на утверждение)

| # | Улучшение | Обоснование | Риск | Рекомендация |
|---|---|---|---|---|
| 5.1 | Показ **использования бюджета** памяти в UI (e.g. «5 200 / 8 000 chars, 3 pinned») | Видно, насколько близки к вытеснению | Низкий | **Да** (мелкий) |
| 5.2 | Полный removal VibeDrop-публикации (`vibedrop.ts` + `VibedropPublish.tsx`) | Сейчас только skill удалён, но UI публикации артефактов жив (эндпоинт уже →127.0.0.1 патчем) | Низкий | **Да** (чистота) |
| 5.3 | Дефолт `injectDefaultMetadata: false` | Не шлёт «Current model: …» + дату в каждый промпт | Низкий (теряется time-awareness) | **Вопрос** — по желанию |
| 5.4 | Убрать `Smart Switching` (push «Work Mode» на первом сообщении) | Вендор-подталкивание в agent mode | Низкий | **Вопрос** |
| 5.5 | ~~Удалить `chatbox-cli`~~ — снято (2026-12-01): CLI сохранён и развязан от skill (§3.3) | — | — | Не нужно |
| 5.6 | `## Tool-use Communication` / `## Context Management` — оставить | Функциональны для agent mode | — | Не трогать |

---

## 6. План по шагам (порядок выполнения)

| Шаг | Задача | Файлы | Верификация |
|---|---|---|---|
| S1 | Лимиты памяти: схема+дефолты+сервис+prompt | §1.1-1.2 | `tsc`; юнит-тесты `MemoryService`, `buildMemoriesSection` (новые кейсы: кастомные лимиты, pin-приоритет) |
| S2 | Pin: модель+сервис+инъекция | §2.1-2.3 | Тесты: pinned не вытесняются; overflow pinned; scope copilot |
| S3 | UI лимиты + pin | §1.3, §2.4, §1.4, §2.6 | Ручной: Settings → «Агент и память»; i18n en/ru |
| S4 | `## Git` | §3.1 | `grep "Co-authored-by: Chatbox" release/app/dist` → 0 |
| S5 | Identity | §4 | `grep "You are AI-agent"` в бандле; тесты |
| S6 | Skills: `chatbox-product-info` (с развязкой CLI) + `vibedrop` | §3.3-3.4 | `grep "chatbox-product-info\|vibedrop" release/app/dist` → 0; `grep "chatbox_cli" release/app/dist` → **>0** (CLI жив) |
| S7 | Встроенный браузер | §3.2 | Сборка без ошибок; `grep "built-in-browser" release/app/dist` → 0; app стартует, agent mode работает без browser |
| S8 | (опц.) 5.1-5.5 по выбору | — | — |
| S9 | Сборка + live-прогон | — | `USE_LOCAL_API=1` сборка; wine-запуск; grep бандлов; `pnpm test:unit` |

**Порядок мотивации:** S1→S2→S3 (одна фича, тесты сразу), затем S4→S5 (мелкие), S6 (skills), S7 (крупный removal в конце, чтобы не ломать промежуточные сборки).

---

## 7. Манифест изменений (сводка)

**Новые/изменённые (функция):** `settings-schema.ts`, `settings-defaults.ts`, `MemoryService.ts`, `memoryRuntime.ts`, `prompt.ts`, `agent-harness.ts`, `mobile-work-mode/memory-context.ts`, `memory-tools.ts`, `local-memory-scanner.ts`, `agent-persona.ts`, `agent.tsx`, `MemoryEntryItem.tsx`, `MemoriesSection.tsx`, `CopilotMemoriesSection.tsx`, `translation.json` ×N.

**Удалённые:** `tools-builder.ts` (блок `## Git`; регистрация CLI переносится, а не удаляется), `prompt.ts:38` (identity), `src/main/built-in-browser/*` (24), `desktop-built-in-browser.ts`, `toolsets/built-in-browser{,-skill}.ts`, `BuiltInBrowserPanel.tsx`, `skills/builtin/chatbox-product-info.ts`, `skills/builtin/vibedrop.ts`, `shared/skills/chatbox-product-info.ts`, (опц.) `packages/vibedrop.ts`.

**Сохранённые (были под вопросом):** `packages/chatbox-cli/*`, `toolsets/chatbox-cli.ts` — `chatbox_cli` активен, развязан от skill.

**Затронутый wiring:** `main.ts` (×2), `proxy.ts`, `preload/index.ts`, `desktop_platform.ts`, `platform/index.ts`, `interfaces.ts`, `SessionSidePanel.tsx`, `ToolCallPartUI.tsx`, `builtin/index.ts`, `skills.ts`, `SkillsSection.tsx`, `mobile-work/*`.

---

## 8. Тесты и верификация

- **Юнит:** новые кейсы `MemoryService` (limity, pin/unpin, scope), `buildMemoriesSection` (pin-приоритет, overflow, дефолты), `settings` (схема принимает новые поля).
- **Регрессия:** `pnpm --config.engine-strict=false test:unit` (база: 4 pre-existing fail + 1 flaky — не ухудшать).
- **Типы:** `pnpm check` (tsc) — без новых ошибок.
- **Бандлы:** после сборки `grep -rn "Co-authored-by: Chatbox\|You are Chatbox agent\|built-in-browser\|chatbox-product-info\|vibedrop\|mcp.chatboxai.app" release/app/dist` → ожидаемо 0 (кроме осознанно оставленного).
- **Live (wine):** запуск `win-unpacked/Chatbox.exe`; проверка: Settings-страница «Агент и память» рендерится, лимиты меняются, pin работает; agent mode без browser; 0 внешних соединений (как в v2.1).

---

## 9. Риски и открытые вопросы

1. **Удаление встроенного браузера** — крупное; нужно убедиться, что `parse_link` и `view_image` не ломаются (они независимы, но общая `imageResults`-plomка в `tools-builder`). Митигация: после S7 прогнать agent mode + web-browsing.
2. **`chatbox_cli`** — снято (2026-12-01): CLI сохранён, развязан от skill (§3.3).
3. **VibeDrop UI** (5.2) — удалять ли публикацию артефактов полностью?
4. **`injectDefaultMetadata`** (5.3) — выключать дефолт?
5. **Пересборка инсталлятора** — после всех изменений нужен повторный `electron-builder` (см. NOTE: текущий Setup.exe со старым asar).
6. **i18n** — новые ключи минимум en/ru; остальные языки — через i18n-процесс.

**Решения по умолчанию (если не укажете иное):** 5.1 = да, 5.2 = да, 5.3 = нет (оставить), 5.4 = нет (оставить), 5.5 = снято.
