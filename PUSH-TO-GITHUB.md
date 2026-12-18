# LVS.ChatBox — перенос локальных правок на GitHub

Пошаговый план: из локального репозитория (корень рабочей копии) → публичный/приватный GitHub-репозиторий `replikantlcf/LVS.ChatBox`, чтобы другие могли скачать сборку или собрать сами.

## 0. Текущая топология

| Remote | URL | Роль |
|---|---|---|
| `origin` | `https://github.com/chatboxai/chatbox` | upstream (только fetch — не пушим туда) |
| `lvs` | `https://github.com/replikantlcf/LVS.ChatBox.git` | наш форк (сюда пушим) |

- Рабочая ветка: `main`.
- Локальный `main` опережает `origin/main` на ~35 коммитов (все LVS-правки + синки upstream) и опережает `lvs/main` на ~20 (последние фичи: memory scope destination, settingId rename, брендинг README).
- `release/build/` уже в `.gitignore` — артефакты не попадут в git.

## 1. Предполётные проверки (обязательно)

```bash
git status                 # должно быть: nothing to commit, working tree clean
git log --oneline lvs/main..HEAD   # глазами проверить: что именно улетит на GitHub
git remote -v              # убедиться, что lvs = replikantlcf/LVS.ChatBox
```

Гейты качества (все должны быть зелёными):

```bash
pnpm check                          # tsc --noEmit + генерация routes
pnpm lint                           # 0 новых ошибок vs pre-existing
pnpm test:unit                      # ~8600 passed; 4 pre-existing падения допустимы
pnpm check:error-i18n-keys          # паритет i18n-ключей
pnpm check:shared-boundaries
pnpm check:renderer-colors
```

Проверка секретов перед пушем (ничего из `.env`, ключей, токенов не должно быть в дифе):

```bash
git diff lvs/main..HEAD -- | grep -iE "api[_-]?key|secret|token|password" | grep -v test | head
# визуально: git diff lvs/main..HEAD --stat
```

## 2. Публикация кода на GitHub

```bash
git push lvs main
```

Если `lvs/main` на GitHub был очищен/пересоздан и есть конфликт истории:

```bash
git push lvs main --force-with-lease   # только после явного решения
```

Проверка: `git fetch lvs && git log --oneline lvs/main -3` — последний коммит совпадает с локальным HEAD.

## 3. Сборка релизных артефактов

Сборка на целевой ОС (кросс-сборка macOS из Linux невозможна; Windows из Linux — только через wine/WSL, проверено: `electron-builder build --win` работает):

```bash
# Windows: NSIS x64 + arm64
pnpm run package                     # текущая платформа

# все платформы разом (кроме mac из Linux):
pnpm run package:all
```

Артефакты появляются в `release/build/`:
- `LVS.ChatBox-<version>-Setup.exe` (win x64), arm64
- `LVS.ChatBox-<version>-x64.AppImage` / `.deb`, arm64
- `LVS.ChatBox-<version>-arm64.dmg` / `-x64.dmg` (сборка на macOS)

Важно: скрипты `package`/`package:all` уже используют `--publish never` — автоматической отправки на S3 нет (удалено), загрузка на GitHub — ручная (шаг 4).

Версия берётся из `package.json` (`"version": "0.0.1"`). Перед релизом поднимите номер:

```bash
npm version patch --no-git-tag-version   # или вручную правка package.json
```

## 4. Создание GitHub Release

Через `gh` CLI (нужен `gh auth login`):

```bash
TAG="v$(node -p "require('./package.json').version")"
# артефакты называются productName-версия, например:
#   release/build/LVS.ChatBox-0.0.1-Setup.exe
# подставьте фактические имена из release/build/

gh release create "$TAG" \
  "release/build/LVS.ChatBox-0.0.1-Setup.exe" \
  "release/build/LVS.ChatBox-0.0.1-x64.AppImage" \
  "release/build/LVS.ChatBox-0.0.1-x64.deb" \
  --title "LVS.ChatBox $TAG (Private Edition)" \
  --notes "Приватное издание: без коммерции и phone-home, local-first, память агента. См. README." \
  --target main
```

Альтернатива без CLI: GitHub → repository → **Releases → Draft a new release** → выбрать tag, прикрепить файлы из `release/build/`.

Для macOS-сборки повторяете шаг 3 на Mac-машине и докидываете DMG в тот же релиз (`gh release edit $TAG --add-files ...`).

## 5. Проверка доступности для других

```bash
# как чужой пользователь:
git clone https://github.com/replikantlcf/LVS.ChatBox.git
cd LVS.ChatBox
pnpm install
pnpm dev                 # должно стартовать
# либо просто скачать инсталлятор со страницы Releases
```

Чек-лист на чистом профиле:
- Приложение стартует, в title bar «LVS.ChatBox»
- Настройки: нет раздела «Chatbox AI», web-search по умолчанию Bing
- `config.json` после первого запуска: `allowReportingAndTracking: false`, `autoUpdate: false`
- Network inspector: в local-only mode — ноль запросов вне white-list
- LOCAL-бейдж виден на локальном провайдере

## 6. Дальнейшая поддержка (повторяемо)

1. **Синк upstream:** `git fetch origin && git merge origin/main` → прогнать гейты (шаг 1) → решить конфликты (LVS-правки обычно в `settings-*`, `request/`, `agent-persona`, i18n) → `git push lvs main`.
2. **Релиз:** шаг 3–5 с новой версией.
3. **Доки:** обновлять README/FAQ при каждом значимом изменении (гигиена описаний — часть процесса).

## 7. Rollback

```bash
git revert <commit>      # точечный откат
# или: git reset --hard <хороший-коммит> + git push lvs main --force-with-lease
gh release delete $TAG   # убрать сломанный релиз
```

## 8. Безопасность (не нарушать)

- В репозиторий не попадают: секреты, API-ключи, `.env`; `release/build/`, `node_modules/` — в `.gitignore`.
- `custom_win_sign.js` — пустой stub (подписи нет), реальных ключей не содержит.
- Push только в `lvs`; в `origin` (upstream) не пушить никогда.
- Репозиторий может быть приватным — сменить видимость: GitHub → Settings → General → Danger Zone.
