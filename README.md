<h1 align="center">
<img src='./doc/statics/icon.png' width='30'>
<span>
    LVS.ChatBox
    <span style="font-size:8px; font-weight: normal;">(Private Edition)</span>
</span>
</h1>
<p align="center">
    <em>Приватный AI-ассистент на рабочем столе.<br />
    LVS.ChatBox — форк Chatbox Desktop: локальные модели, память агента, приватные дефолты, без облачной коммерции.</em>
</p>

<p align="center">
<a href="https://github.com/replikantlcf/LVS.ChatBox/releases" target="_blank">
<img alt="macOS" src="https://img.shields.io/badge/-macOS-black?style=flat-square&logo=apple&logoColor=white" />
</a>
<a href="https://github.com/replikantlcf/LVS.ChatBox/releases" target="_blank">
<img alt="Windows" src="https://img.shields.io/badge/-Windows-blue?style=flat-square&logo=windows&logoColor=white" />
</a>
<a href="https://github.com/replikantlcf/LVS.ChatBox/releases" target="_blank">
<img alt="Linux" src="https://img.shields.io/badge/-Linux-yellow?style=flat-square&logo=linux&logoColor=white" />
</a>
<a href="https://github.com/replikantlcf/LVS.ChatBox/releases" target="_blank">
<img alt="Downloads" src="https://img.shields.io/github/downloads/replikantlcf/LVS.ChatBox/total.svg?style=flat" />
</a>
<a href="#приватность">
<img alt="Privacy" src="https://img.shields.io/badge/-Local%20First-green?style=flat-square&logo=shield&logoColor=white" />
</a>
</p>

<p align="center">
  <a href="./doc/statics/snapshot_light.png">
    <img src="./doc/statics/snapshot_light.png" width="400"/>
  </a>
  <a href="./doc/statics/snapshot_dark.png">
    <img src="./doc/statics/snapshot_dark.png" width="400"/>
  </a>
</p>

---

## LVS.ChatBox

Приватный форк [Chatbox Desktop](https://github.com/chatboxai/chatbox) (GPLv3) для командной работы с LLM.
Это **desktop-издание**: мобильных и веб-сборок в этом форке нет.

**Что отличает LVS.ChatBox от оригинала:**

- **Без облачной коммерции** — провайдер «Chatbox AI» убран из настроек и дефолтов; приложение работает только с вашими ключами (OpenAI, Anthropic, локальные и т.д.) и без подписок
- **Без phone-home** — аналитика (GA4/Plausible), Sentry, антипиратский «protect» и прочие вендор-эндпоинты удалены или нейтрализованы (подробно: [`security-audit/`](./security-audit))
- **Приватные дефолты** — отчёт об ошибках и автоматические обновления выключены по умолчанию; собственный Soul агента и системная инструкция
- **Local-first** — авто-поиск локальных эндпоинтов (Ollama / LM Studio / vLLM), тест подключения, LOCAL-бейдж в пикере моделей, оффлайн-кэш каталога моделей, per-model endpoint override + fallback-хосты, метрики стриминга (TTFT, tokens/sec)
- **Local-only режим** — глобальный переключатель «авиа режима» с white-list доменов и живым network-inspector всех исходящих запросов
- **Память агента** — глобальная и проектная (per-working-directory) память, pin + лимиты, редактирование, экспорт/импорт (JSON, Markdown), импорт из локальных агентов (Claude, Codex, opencode, Cursor, Gemini), аудит источников (`sourceSessionId`)
- **Данные** — one-click full backup, экспорт сессии в Markdown/JSON, опциональный поиск по истории диалогов
- **Без vendor-фич** — удалены built-in browser, VibeDrop-публикации и встроенные MCP-серверы (остались только кастомные MCP)
- **Поиск в интернете** — DuckDuckGo и Bing без ключа (дефолт — Bing), Tavily/Bocha/Querit по ключу; коммерческий build-in поиск удалён

Сборки: Windows (x64/arm64, NSIS), Linux (x64/arm64, AppImage/deb), macOS (x64/arm64, DMG) — в [Releases](https://github.com/replikantlcf/LVS.ChatBox/releases).

---

## Download

Скачайте установщик для вашей платформы со страницы [Releases](https://github.com/replikantlcf/LVS.ChatBox/releases):

| Платформа | Формат |
|---|---|
| Windows 10+ (x64 / arm64) | `LVS.ChatBox-<version>-Setup.exe` (NSIS) |
| Linux (x64 / arm64) | AppImage / deb |
| macOS 11+ (Intel / Apple Silicon) | DMG |

## Quick Start

1. Скачайте и установите последнюю сборку из [Releases](https://github.com/replikantlcf/LVS.ChatBox/releases)
2. Подключите провайдера: ваш API-ключ (OpenAI, Anthropic, …) — или локальную модель: при добавлении провайдера приложение само ищет Ollama (`:11434`), LM Studio (`:1234`), vLLM (`:8000`) и предлагает готовые модели одним кликом
3. При необходимости включите **Local-only mode** в настройках (Agent) — тогда все запросы вне white-list блокируются, а network-inspector показывает каждый исходящий запрос
4. Работайте: чат, Agent/Work Mode, память, бэкапы

### System Requirements

| Platform | Minimum Version | Architecture |
|----------|----------------|--------------|
| Windows | Windows 10 | x64, arm64 |
| macOS | macOS 11 (Big Sur) | Intel / Apple Silicon |
| Linux | Ubuntu 20.04+ / AppImage supported distros | x64, arm64 |

## Features

### 🤖 Поддержка моделей
- **Мульти-провайдеры**: OpenAI, Azure OpenAI, Anthropic Claude, Google Gemini, DeepSeek, Mistral, OpenRouter и любой OpenAI-совместимый эндпоинт
- **Локальные модели**: Ollama, LM Studio, vLLM — авто-дисквери, тест подключения (latency + список моделей), ручной override capability `tool_use` для Agent/Work Mode
- **Per-model endpoint**: отдельный `apiHost` на модель + fallback-хосты на уровне конфигурации
- **Метрики стриминга**: time-to-first-token и tokens/sec для локальных моделей
- **Генерация изображений** через Image-провайдеры (DALL·E / gpt-image-1 и др.)

### 🧠 Память агента
- Глобальная память + проектная память (scope по рабочей директории)
- Pin фактов, лимиты (длина записи, бюджет промпта), редактирование
- Экспорт/импорт: JSON и Markdown; импорт из локальных агентов (Claude/Codex/opencode/Cursor/Gemini)
- Аудит: видно, из какой сессии сохранён факт; ядро семантического recall (top-k по similarity, pinned — eviction-proof)

### 🔒 Приватность
- Нет телеметрии и phone-home: GA4/Plausible/Sentry/protect удалены (отчёт и патчи — в [`security-audit/`](./security-audit))
- `allowReportingAndTracking = false` и `autoUpdate = false` по умолчанию
- **Local-only mode**: блокировка всех запросов вне white-list локальных эндпоинтов
- **Network inspector**: живой лог всех исходящих запросов (метод/URL/статус/latency) в Advanced → Network
- Все данные (сессии, память, настройки) хранятся локально на вашем устройстве

### 📦 Данные и переносимость
- One-click full backup (sessions + settings + память + Soul) и restore
- Экспорт сессии: Markdown и JSON; экспорт из списка истории
- Поиск по истории диалогов (опционально)
- Кастомные MCP-серверы (встроенные удалены)

### 🖥️ User Experience
- Markdown, Latex и подсветка кода; prompt-библиотека; цитирование сообщений
- Dark theme, keyboard shortcuts, streaming-ответы
- 15 языков интерфейса (EN, RU, ZH-Hans/ZH-Hant, JA, KO, DE, FR, ES, AR, IT, NB, PT, SV, TR)
- Командный шаринг OpenAI API-ресурсов — [team-sharing/](./team-sharing/README.md)

## FAQ

- [Frequently Asked Questions](./doc/FAQ.md) / [中文](./doc/FAQ-CN.md)

## Upstream

Репозиторий форка от [chatboxai/chatbox](https://github.com/chatboxai/chatbox) (GPLv3).
Upstream-коммиты периодически сливаются в `main` (remote `origin`); локальные правки LVS.ChatBox — поверх (remote `lvs` — этот репозиторий).

## How to Contribute

- Баги и фичи: [Issues](https://github.com/replikantlcf/LVS.ChatBox/issues)
- PR: ветка от `main`, тесты (`pnpm test:unit`), `pnpm lint`, `pnpm check` — зелёные
- Переводы: `packages/chatbox-i18n/src/locales/*/translation.json` (15 локалей, ключи синхронны)

## Development

### Prerequisites

- **Node.js** v22 (>=22.13.0 <23.0.0, см. `.node-version`)
- **pnpm** >=10.17.0 — `corepack enable && corepack prepare pnpm@latest --activate`
- **Git**

### Quick Setup

```bash
git clone https://github.com/replikantlcf/LVS.ChatBox.git
cd LVS.ChatBox
pnpm install
pnpm dev          # режим разработки с hot-reload
```

### Remotes и синхронизация с upstream

| Remote | Роль |
|---|---|
| `origin` | upstream: `chatboxai/chatbox` |
| `lvs` | этот форк: `replikantlcf/LVS.ChatBox` |

```bash
git fetch origin
git merge origin/main   # подтянуть upstream-исправления
git push lvs main       # опубликовать форк
```

Подробный план публикации (гейты, сборка, GitHub Release, откат) — [`PUSH-TO-GITHUB.md`](./PUSH-TO-GITHUB.md).

### Build Commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Development server с hot-reload |
| `pnpm package` | Сборка+паковка для текущей платформы (artifacts в `release/build`) |
| `pnpm package:all` | Сборка для всех платформ |
| `pnpm build` | Production-сборка без паковки |
| `pnpm test` / `pnpm test:unit` | Vitest: полный / unit-сьют |
| `pnpm lint` | Biome lint |
| `pnpm check` | tsc --noEmit + генерация routes/worker |
| `pnpm check:error-i18n-keys` | Паритет i18n-ключей |
| `pnpm check:shared-boundaries` | Границы shared-модулей |
| `pnpm check:renderer-colors` | Цветовые токены renderer |

### Project Structure

```
LVS.ChatBox/
├── src/
│   ├── main/               # Electron main process
│   ├── renderer/           # React renderer (UI)
│   ├── preload/            # Electron preload scripts
│   └── shared/             # Shared utilities (request layer, local-only, network-log)
├── packages/
│   ├── chatbox-core/       # Доменная логика (MemoryService, settings, backup)
│   ├── chatbox-i18n/       # Локализация (15 локалей)
│   └── chatbox-react/      # React-утилиты
├── doc/                    # FAQ и ассеты
├── docs/                   # Техническая документация
├── security-audit/         # Отчёты, evidence и патчи приватизации
├── team-sharing/           # Командный шаринг API-ресурсов
├── electron-builder.yml    # Конфиг паковки (appId: ai.chatbox.app)
└── package.json
```

### Development Tips

- `pnpm lint` и `pnpm check` перед коммитом
- Локальная модель для живых проверок — любой OpenAI-совместимый эндпоинт (Ollama `:11434`, LM Studio `:1234`, vLLM `:8000`)
- UI проверять в light и dark темах; i18n-ключи добавлять во все 15 локалей

### Troubleshooting

**Issue**: `pnpm install` fails
- **Solution**: pnpm (не npm/yarn) и Node v22; `corepack enable` если pnpm не найден

**Issue**: Build fails on Windows
- **Solution**: `pnpm config set script-shell "C:\\Program Files\\git\\bin\\bash.exe"` (Git Bash)

**Issue**: Changes not reflecting in development
- **Solution**: остановите dev-сервер, удалите `node_modules/.vite`, перезапустите

## Development launch options

Skip onboarding and open a page with `CHATBOX_SKIP_GUIDE=1 CHATBOX_START_PAGE=/settings pnpm dev`, or pass `--skip-guide --start-page=/settings` after `pnpm exec electron-vite dev --`. Web development also accepts `?skipGuide=1`.

## License

[GPLv3](./LICENSE) — как и upstream [chatboxai/chatbox](https://github.com/chatboxai/chatbox).
