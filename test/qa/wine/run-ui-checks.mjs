import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(fileURLToPath(new URL('../../../package.json', import.meta.url)))
const WebSocket = require('ws')

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a)
    return m ? [m[1], m[2] ?? 'true'] : [a, 'true']
  })
)
const CDP_PORT = Number(args['cdp-port'] || 9333)
const SHOTS = args.shots || path.join(process.cwd(), 'qa-shots')
mkdirSync(SHOTS, { recursive: true })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const MESSAGE = [
  'QA test 3: echo fences',
  '',
  '```c++',
  'int main() { return 0; }',
  '```',
  '',
  '```f#',
  'printfn "f# ok"',
  '```',
  '',
  '```ts{1,3}',
  'const x = 1',
  '```',
  '',
  '```python:main.py',
  'print("py")',
  '```',
  '',
  'End of echo test.',
].join('\n')

const report = { steps: [], checks: {}, consoleErrors: [], pageErrors: [] }
const step = (name, ok, extra) => {
  report.steps.push({ name, ok, ...(extra ? { extra } : {}) })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + JSON.stringify(extra) : ''}`)
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    this.consoleErrors = []
    this.pageErrors = []
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString())
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message))
        else resolve(msg.result)
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 300))
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails
        this.pageErrors.push(`${d.text} ${d.exception?.description || ''}`.slice(0, 300))
      }
    })
  }
  send(method, params = {}) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          reject(new Error(`timeout: ${method}`))
        }
      }, 30000)
    })
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error('eval error: ' + JSON.stringify(r.exceptionDetails).slice(0, 300))
    return r.result.value
  }
  async shot(name, fullPage = false) {
    const r = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: fullPage })
    const file = path.join(SHOTS, name)
    writeFileSync(file, Buffer.from(r.data, 'base64'))
    console.log(`[shot] ${file}`)
  }
  async waitForExpr(expression, timeoutMs = 60000, intervalMs = 500) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      try {
        if (await this.eval(expression)) return true
      } catch {}
      await sleep(intervalMs)
    }
    return false
  }
}

let page
for (let i = 0; i < 30; i++) {
  try {
    const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()
    page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
    if (page) break
  } catch {}
  await sleep(2000)
}
if (!page) throw new Error('no CDP page target')
const ws = new WebSocket(page.webSocketDebuggerUrl, { maxPayload: 64 * 1024 * 1024 })
await new Promise((res, rej) => {
  ws.once('open', res)
  ws.once('error', rej)
})
const cdp = new Cdp(ws)
await cdp.send('Page.enable')
await cdp.send('Runtime.enable')

const ready = await cdp.waitForExpr(`!!document.querySelector('textarea[data-testid="message-input"]')`, 60000)
step('app ready', ready)
if (!ready) finish()
await sleep(1000)

// Font workaround (Wine environment: generic/alias families render zero-size).
await cdp.eval(`
  (() => {
    const root = document.documentElement;
    root.style.setProperty('--mantine-font-family', "'DejaVu Sans', 'Liberation Sans'");
    root.style.setProperty('--mantine-font-family-monospace', "'DejaVu Sans Mono', 'Liberation Mono'");
    if (!document.getElementById('qa-font-workaround')) {
      const style = document.createElement('style');
      style.id = 'qa-font-workaround';
      style.textContent = [
        "html, body, button, input, textarea, select, optgroup,",
        ".msg-block, .msg-content, .msg-content p, .msg-content li, .msg-content h1, .msg-content h2, .msg-content h3,",
        ".mantine-Text-root, .mantine-Group-root, .mantine-Stack-root {",
        "  font-family: 'DejaVu Sans', 'Liberation Sans', sans-serif !important;",
        "}",
        "code, pre, .code-block-container, .font-mono {",
        "  font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace !important;",
        "}",
        ".katex, .katex * { font-family: 'DejaVu Sans', 'Liberation Sans', sans-serif !important; }",
      ].join('\\n');
      document.head.appendChild(style);
    }
    return true;
  })()
`)
await sleep(600)

// Send the fence message.
const typed = await cdp.eval(`
  (() => {
    const ta = document.querySelector('textarea[data-testid="message-input"]');
    if (!ta) return 'no-textarea';
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, ${JSON.stringify(MESSAGE)});
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    return ta.value;
  })()
`)
step('input accepts fenced message', typed === MESSAGE)
await sleep(300)

const assistantCountBefore = await cdp.eval(
  `document.querySelectorAll('[data-testid="message-item"][data-message-role="assistant"]').length`
)
await cdp.eval(`document.querySelector('[data-testid="message-send"]')?.click()`)

// Sampling: document-relative position of the FIRST transcript item during the
// stream (auto-scroll moves viewport-relative top; docTop = top + scrollTop).
//
// #1838 retuned for #1618: when a code block switches from plain text to
// streaming Shiki highlighting (grammar load), the message height changes once
// per block and legitimately shifts the list position. The old gate
// (docSpread <= 4) predates #1618 and flags those one-time shifts as failures.
// The retuned gate keeps the original intent — the list must not jump around
// unstably — and measures:
//   - oscillations: direction changes between non-zero docTop deltas during the
//     stream (real reflow jitter flips direction repeatedly; grammar-switch
//     shifts are monotonic and settle), and
//   - settleSpread: docTop spread over samples taken AFTER the stream completes
//     (the layout must come to rest within 4px).
// docSpread stays reported for information only.
const docTopProbe = `
  (() => {
    const items = document.querySelectorAll('[data-testid="message-item"]');
    const first = items[0];
    const scroller = document.querySelector('[data-virtuoso-scroller]') || document.scrollingElement;
    if (!first || !scroller) return null;
    return Math.round((first.getBoundingClientRect().top + scroller.scrollTop) * 10) / 10;
  })()
`
const docTopSamples = []
const viewportTopSamples = []
const streamStart = Date.now()
let sawStreaming = false
while (Date.now() - streamStart < 15000) {
  const state = await cdp
    .eval(`
      (() => {
        const items = document.querySelectorAll('[data-testid="message-item"][data-message-role="assistant"]');
        const last = items[items.length - 1];
        return {
          count: items.length,
          rendering: !!last && last.className.includes('rendering'),
          done: !!last && last.className.includes('render-done') && last.textContent.includes('End of echo test.'),
        };
      })()
    `)
    .catch(() => null)
  if (state) {
    if (state.count > assistantCountBefore) sawStreaming = true
    if (state.rendering) {
      const tops = await cdp
        .eval(`
          (() => {
            const items = document.querySelectorAll('[data-testid="message-item"]');
            const first = items[0];
            const scroller = document.querySelector('[data-virtuoso-scroller]') || document.scrollingElement;
            if (!first || !scroller) return null;
            return [first.getBoundingClientRect().top, scroller.scrollTop];
          })()
        `)
        .catch(() => null)
      if (tops) {
        viewportTopSamples.push(Math.round(tops[0] * 10) / 10)
        docTopSamples.push(Math.round((tops[0] + tops[1]) * 10) / 10)
      }
    }
    if (state.done && docTopSamples.length >= 3) break
  }
  await sleep(150)
}

// Post-completion settling: the layout must come to rest once the stream ends.
await sleep(600)
const settleSamples = []
for (let i = 0; i < 4; i++) {
  const tops = await cdp
    .eval(`
      (() => {
        const items = document.querySelectorAll('[data-testid="message-item"]');
        const first = items[0];
        const scroller = document.querySelector('[data-virtuoso-scroller]') || document.scrollingElement;
        if (!first || !scroller) return null;
        return [first.getBoundingClientRect().top, scroller.scrollTop];
      })()
    `)
    .catch(() => null)
  if (tops) settleSamples.push(Math.round((tops[0] + tops[1]) * 10) / 10)
  await sleep(150)
}

const spread = (arr) => (arr.length > 1 ? Math.max(...arr) - Math.min(...arr) : null)
const docSpread = spread(docTopSamples)
const viewportSpread = spread(viewportTopSamples)
const settleSpread = spread(settleSamples)
// Direction changes between non-zero deltas: jitter flips sign repeatedly, a
// grammar-switch shift moves one way and settles. 0.5px skips sub-pixel noise.
const oscillations = (() => {
  let changes = 0
  let prevSign = 0
  for (let i = 1; i < docTopSamples.length; i++) {
    const delta = docTopSamples[i] - docTopSamples[i - 1]
    if (Math.abs(delta) <= 0.5) continue
    const sign = delta > 0 ? 1 : -1
    if (prevSign !== 0 && sign !== prevSign) changes += 1
    prevSign = sign
  }
  return changes
})()
step('reply echoed user content and completed', sawStreaming && (await cdp.waitForExpr(`
  (() => {
    const items = document.querySelectorAll('[data-testid="message-item"][data-message-role="assistant"]');
    const last = items[items.length - 1];
    return !!last && last.className.includes('render-done') && last.textContent.includes('End of echo test.');
  })()`, 30000)), { samples: docTopSamples.length })
step(
  'streaming list settles without oscillation (#1838, retuned for #1618 grammar-switch shifts)',
  docSpread !== null && oscillations <= 2 && settleSpread !== null && settleSpread <= 4,
  {
    docSpread,
    viewportSpread,
    oscillations,
    settleSpread,
    note: 'one-time docTop shifts at #1618 grammar switches are expected; the gate is oscillation during the stream + post-completion stability (<=4px)',
  }
)

await sleep(1000)
await cdp.shot('20-echo-final.png')
await cdp.shot('21-echo-fullpage.png', true)

const checks = await cdp.eval(`
  (() => {
    const items = document.querySelectorAll('[data-testid="message-item"]');
    const assistant = Array.from(items).filter((e) => e.getAttribute('data-message-role') === 'assistant');
    const last = assistant[assistant.length - 1];
    if (!last) return { err: 'no assistant' };
    const headers = Array.from(last.querySelectorAll('.code-block-header')).map((e) => e.textContent.trim());
    const zeroPHs = Array.from(last.querySelectorAll('p, li')).filter(
      (p) => p.getBoundingClientRect().height === 0
    ).length;
    const text = last.textContent;
    return {
      headers,
      zeroPHs,
      hasCppLabel: headers.some((h) => /^C\\+\\+$/.test(h)),
      hasFSharpLabel: headers.some((h) => /^F#$/.test(h)),
      hasTsLabel: headers.some((h) => /^TS$/.test(h)),
      hasPythonLabel: headers.some((h) => /^PYTHON$/.test(h)),
      echoedCode: text.includes('int main() { return 0; }') && text.includes('printfn') && text.includes('const x = 1'),
      katexCount: last.querySelectorAll('.katex').length,
    };
  })()
`)
report.checks = checks
step('assistant code labels: C++ (#1879)', checks.hasCppLabel, { headers: checks.headers })
step('assistant code labels: F# (#1879)', checks.hasFSharpLabel)
step('assistant code labels: TS (ts{1,3} meta stripped)', checks.hasTsLabel)
step('assistant code labels: PYTHON (python:main.py meta stripped)', checks.hasPythonLabel)
step('echoed code content present', checks.echoedCode)
step('all text blocks have height (fonts)', checks.zeroPHs === 0, { zeroPHs: checks.zeroPHs })

report.consoleErrors = cdp.consoleErrors.slice(0, 20)
report.pageErrors = cdp.pageErrors.slice(0, 20)
step('no page exceptions', cdp.pageErrors.length === 0, { count: cdp.pageErrors.length })

finish()

function finish() {
  const reportFile = path.join(SHOTS, 'report.json')
  writeFileSync(reportFile, JSON.stringify(report, null, 2))
  console.log(`\n[report] ${reportFile}`)
  const failed = report.steps.filter((s) => !s.ok)
  console.log(`[report] ${report.steps.length - failed.length}/${report.steps.length} steps passed`)
  ws.close()
  process.exit(failed.length ? 1 : 0)
}
