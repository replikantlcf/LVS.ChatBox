import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(fileURLToPath(new URL('../../../package.json', import.meta.url)))
const WebSocket = require('ws')

const arg = (name) => {
  const m = new RegExp(`--${name}=(.*)`).exec(process.argv.join(' '))
  return m ? m[1] : null
}
const SHOTS = arg('shots') || path.join(process.cwd(), 'qa-shots')
mkdirSync(SHOTS, { recursive: true })

const targets = await (await fetch('http://127.0.0.1:9333/json/list')).json()
const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
const ws = new WebSocket(page.webSocketDebuggerUrl, { maxPayload: 1 << 26 })
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
let id = 1
const pending = new Map()
ws.on('message', (d) => {
  const m = JSON.parse(d)
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id)
    pending.delete(m.id)
    m.error ? p.rej(new Error(m.error.message)) : p.res(m.result)
  }
})
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = id++
  pending.set(i, { res, rej })
  ws.send(JSON.stringify({ id: i, method, params }))
  setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error('timeout')) } }, 20000)
})
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result.value
await send('Runtime.enable')
await send('Page.enable')

const out = await ev(`(() => {
  const res = {};
  // #1838: vertical scrollbar width zeroed on .msg-content
  const mc = document.querySelector('.msg-block .msg-content');
  if (mc) {
    const sb = getComputedStyle(mc, '::-webkit-scrollbar');
    res.scrollbarWidth = sb ? sb.width : 'n/a';
    res.msgContentOverflow = getComputedStyle(mc).overflowY;
  } else res.scrollbarWidth = 'no .msg-content';
  // Sidebar structure (#1851 region)
  const sidebar = document.querySelector('[data-testid="sidebar"]');
  res.sidebar = sidebar ? {
    visible: sidebar.getClientRects().length > 0,
    newChat: !!sidebar.querySelector('[data-testid="new-chat-button"]'),
    chatsSection: !!sidebar.querySelector('[data-testid="sidebar-chats-section"]'),
    settingsTrigger: !!sidebar.querySelector('[data-testid="settings-trigger"]'),
    sessionItems: sidebar.querySelectorAll('[data-testid="session-item"]').length,
  } : 'no sidebar';
  // Branding: app title / about
  res.titleBar = !!document.querySelector('[data-testid="app-title-bar"]');
  // Transcript stats
  const items = document.querySelectorAll('[data-testid="message-item"]');
  res.messages = items.length;
  const assistants = Array.from(items).filter(e => e.getAttribute('data-message-role') === 'assistant');
  const last = assistants[assistants.length - 1];
  res.lastAssistant = last ? {
    headers: Array.from(last.querySelectorAll('.code-block-header')).map(e => e.textContent.trim()),
    providerLabel: last.textContent.includes('QA Mock Provider (qa-model)'),
    tokenChip: /\\d+ tokens/.test(last.textContent),
    zeroHeightBlocks: Array.from(last.querySelectorAll('p, li, h1')).filter(e => e.getBoundingClientRect().height === 0).length,
  } : null;
  // Reasoning chips across the transcript
  res.reasoningChips = document.body.textContent.includes('Deeply thought') || document.body.textContent.includes('Echo check');
  return res;
})()`)

const shot = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync(path.join(SHOTS, '30-final-state.png'), Buffer.from(shot.data, 'base64'))
const shotFull = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
writeFileSync(path.join(SHOTS, '31-final-full.png'), Buffer.from(shotFull.data, 'base64'))

console.log(JSON.stringify(out, null, 2))
writeFileSync(path.join(SHOTS, 'final-checks.json'), JSON.stringify(out, null, 2))
ws.close()
process.exit(0)
