#!/usr/bin/env bash
# Prepares a Wine profile directory for QA-testing the Windows build.
#
# Usage:
#   WINEPREFIX=~/.wine-chatbox-qa ./prepare-profile.sh
#
# The app is launched separately with launch-wine.sh; it reads the task id from
# the profile's .qa-task-id file.
set -euo pipefail

WINEPREFIX="${WINEPREFIX:-$HOME/.wine-chatbox-qa}"
PROFILE_DIR="$WINEPREFIX/drive_c/chatbox-qa-profile"
TASK_ID="${TASK_ID:-wine-ui-$(date +%s)}"

rm -rf "$PROFILE_DIR"
mkdir -p "$PROFILE_DIR"
echo "$TASK_ID" > "$PROFILE_DIR/.qa-task-id"

cat > "$PROFILE_DIR/config.json" <<'EOF'
{
  "configVersion": 15,
  "configs": {
    "uuid": "qa-wine-profile-0001"
  },
  "settings": {
    "language": "en",
    "languageInited": true,
    "theme": 2,
    "fontSize": 14,
    "enableMarkdownRendering": true,
    "enableMermaidRendering": true,
    "enableLaTeXRendering": true,
    "showModelName": true,
    "showTokenUsed": true,
    "showWordCount": false,
    "showAvatar": true,
    "messageLayout": "classic",
    "autoGenerateTitle": false,
    "autoCompaction": true,
    "localOnlyMode": false,
    "allowReportingAndTracking": false,
    "customProviders": [
      {
        "id": "qa-mock",
        "name": "QA Mock Provider",
        "type": "openai",
        "isCustom": true,
        "description": "Local mock OpenAI-compatible provider for Wine UI QA"
      }
    ],
    "providers": {
      "qa-mock": {
        "apiKey": "qa-test-key",
        "apiHost": "http://127.0.0.1:8787/v1",
        "models": [
          {
            "modelId": "qa-model",
            "nickname": "QA Model",
            "type": "chat",
            "capabilities": [],
            "contextWindow": 32768,
            "maxOutput": 4096
          }
        ]
      }
    },
    "defaultChatModel": {
      "provider": "qa-mock",
      "model": "qa-model"
    },
    "extension": {
      "webSearch": { "provider": "bing" },
      "knowledgeBase": { "models": {} },
      "documentParser": { "type": "local" }
    },
    "mcp": { "servers": [] },
    "skills": {
      "enabledSkillNames": [],
      "translationEnabled": true,
      "builtinDefaultsInitialized": true,
      "appliedDefaultBuiltinSkillNames": []
    },
    "__version": 11
  },
  "windowState": {
    "width": 1280,
    "height": 800,
    "x": 0,
    "y": 0,
    "mode": 0,
    "normalBoundsVersion": 1
  }
}
EOF

echo "profile: $PROFILE_DIR"
echo "task-id: $TASK_ID"
