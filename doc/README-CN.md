<p align="right">
  <a href="../README.md">English</a> |
  <a href="README-CN.md">简体中文</a>
</p>

<h1 align="center">
<img src='./statics/icon.png' width='30'>
<span>
    LVS.ChatBox
    <span style="font-size:8px; font-weight: normal;">(Private Edition)</span>
</span>
</h1>
<p align="center">
    <em>LVS.ChatBox 是 <a href="https://github.com/chatboxai/chatbox">Chatbox Desktop</a>（GPLv3）的隐私优先桌面 fork：
    本地模型、智能体记忆、隐私默认值，无云端商业化。</em>
</p>

## LVS.ChatBox 与原版有何不同

- **无云端商业化** — 已移除 “Chatbox AI” 提供商，仅使用你自己的 API Key（OpenAI、Anthropic、本地模型等）
- **无 phone-home** — GA4/Plausible、Sentry、protect 等厂商端点已移除或中和（详见 [`security-audit/`](../security-audit)）
- **隐私默认值** — 错误上报与自动更新默认关闭；内置 Soul 与默认系统提示词
- **Local-first** — 自动发现本地端点（Ollama / LM Studio / vLLM）、连接测试、模型选择器 LOCAL 徽章、离线模型目录缓存、按模型 endpoint 覆盖 + fallback、流式指标（TTFT、tokens/sec）
- **Local-only 模式** — “飞行模式”全局开关 + 域名白名单 + 网络请求检视器
- **智能体记忆** — 全局与项目（按工作目录）记忆、pin/限制、编辑、导出/导入（JSON、Markdown）、从本地智能体导入（Claude、Codex、opencode、Cursor、Gemini）、来源审计
- **数据** — 一键完整备份、会话导出（Markdown/JSON）、可选的对话历史搜索
- **无 vendor 功能** — 已移除内置浏览器、VibeDrop 与内置 MCP 服务器（仅保留自定义 MCP）
- **网络搜索** — DuckDuckGo / Bing 免 Key（默认 Bing），Tavily/Bocha/Querit 需 Key

本版本仅提供桌面端（Windows x64/arm64、Linux x64/arm64、macOS x64/arm64），无移动/网页版。

## 下载

从 [Releases](https://github.com/replikantlcf/LVS.ChatBox/releases) 下载对应平台的安装包。

## 快速开始

1. 安装 [Releases](https://github.com/replikantlcf/LVS.ChatBox/releases) 中的最新构建
2. 配置提供商：填入你的 API Key，或添加本地模型（自动探测 Ollama `:11434`、LM Studio `:1234`、vLLM `:8000`，一键使用）
3. 可选：在设置（Agent）中开启 **Local-only mode**，白名单外的请求将被拦截，Network inspector 记录所有出站请求
4. 开始使用

## 开发

前置：Node.js v22（>=22.13 <23）、pnpm >=10.17.0（`corepack enable`）、Git。

```bash
git clone https://github.com/replikantlcf/LVS.ChatBox.git
cd LVS.ChatBox
pnpm install
pnpm dev        # 开发模式（热重载）
pnpm package    # 打包当前平台（产物在 release/build）
pnpm test:unit  # unit 测试
pnpm lint       # Biome
pnpm check      # tsc --noEmit
```

Remote：`origin` = upstream `chatboxai/chatbox`；`lvs` = 本 fork。同步 upstream：`git fetch origin && git merge origin/main`。

## License

[GPLv3](../LICENSE)，与 upstream 一致。
