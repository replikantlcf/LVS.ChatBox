#!/usr/bin/env bash
# Launches the Windows build under Wine (Xvfb) in QA mode with CDP enabled.
#
# Prerequisites:
#   - prepare-profile.sh has been run (creates the profile + .qa-task-id)
#   - the mock provider is running: node test/qa/wine/mock-server.mjs
#   - release/build/win-unpacked exists (electron-builder build --win --x64)
#
# Usage:
#   WINEPREFIX=~/.wine-chatbox-qa CDP_PORT=9333 ./launch-wine.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

WINEPREFIX="${WINEPREFIX:-$HOME/.wine-chatbox-qa}"
PROFILE_DIR="$WINEPREFIX/drive_c/chatbox-qa-profile"
APP_DIR="${APP_DIR:-$REPO_ROOT/release/build/win-unpacked}"
CDP_PORT="${CDP_PORT:-9333}"

if [ ! -f "$PROFILE_DIR/.qa-task-id" ]; then
  echo "missing $PROFILE_DIR/.qa-task-id — run prepare-profile.sh first" >&2
  exit 1
fi
if [ ! -x "$APP_DIR/LVS.ChatBox.exe" ]; then
  echo "missing $APP_DIR/LVS.ChatBox.exe — build the Windows package first" >&2
  exit 1
fi

export WINEPREFIX
export WINEDEBUG=-all
export CHATBOX_QA=1
export CHATBOX_QA_TASK_ID="$(cat "$PROFILE_DIR/.qa-task-id")"
export CHATBOX_QA_WINDOW=center

exec xvfb-run -a -s "-screen 0 1400x900x24" \
  wine "$APP_DIR/LVS.ChatBox.exe" \
  "--remote-debugging-port=$CDP_PORT" \
  --user-data-dir='C:\chatbox-qa-profile' \
  --disable-gpu --no-sandbox
