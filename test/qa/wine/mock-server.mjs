import { createServer } from 'node:http'

const PORT = Number(process.env.MOCK_PORT || 8787)

const CONTENT = [
  '# QA Response',
  '',
  'Multi-line math block:',
  '',
  '$$',
  '\\begin{aligned}',
  'E &= mc^2 \\\\',
  'F &= ma',
  '\\end{aligned}',
  '$$',
  '',
  'Inline math \\( a^2 + b^2 = c^2 \\) plus an empty @{} array:',
  '',
  '$$',
  '\\left[\\begin{array}{@{}c@{}}',
  '\\end{array}\\right]',
  '$$',
  '',
  '```cpp',
  '#include <iostream>',
  'int main() {',
  '  std::cout << "hello++" << std::endl;',
  '  return 0;',
  '}',
  '```',
  '',
  '```c#',
  'Console.WriteLine("c# ok");',
  '```',
  '',
  '| Column A | Column B |',
  '| -------- | -------- |',
  '| 1        | 2        |',
  '',
  '- list item one',
  '- list item two',
  '',
  'Done.',
].join('\n')

const THINK = '<think>Reasoning check: stream chunks, KaTeX, code fences.</think>\n\n'
const FULL = THINK + CONTENT

function chunks(text, size = 48) {
  const out = []
  let i = 0
  while (i < text.length) {
    let end = Math.min(i + size, text.length)
    if (end < text.length) {
      const nl = text.lastIndexOf('\n', end)
      const sp = text.lastIndexOf(' ', end)
      const cut = Math.max(nl, sp)
      if (cut > i) end = cut + 1
    }
    out.push(text.slice(i, end))
    i = end
  }
  return out
}

function sseChunk(delta, finish = null, usage = undefined) {
  return {
    id: 'chatcmpl-qa',
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: 'qa-model',
    choices: [{ index: 0, delta, finish_reason: finish }],
    ...(usage ? { usage } : {}),
  }
}

const server = createServer((req, res) => {
  const url = req.url || ''
  console.log(`[mock] ${req.method} ${url}`)

  if (req.method === 'GET' && url.includes('/models')) {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ object: 'list', data: [{ id: 'qa-model', object: 'model', owned_by: 'qa' }] }))
    return
  }

  if (req.method === 'POST' && url.includes('/chat/completions')) {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      console.log(`[mock] body len=${body.length} raw=${body.slice(0, 80)}`)
      let parsed = {}
      try {
        parsed = JSON.parse(body || '{}')
      } catch {}
      console.log(`[mock] chat request: model=${parsed.model} stream=${parsed.stream} msgs=${(parsed.messages || []).length}`)

      // Echo fenced user content back so the assistant reply exercises the
      // markdown pipeline with the same fences the user typed.
      const messages = Array.isArray(parsed.messages) ? parsed.messages : []
      const lastUser = [...messages].reverse().find((m) => m && m.role === 'user')
      console.log(`[mock] lastUser content type=${typeof lastUser?.content} raw=${JSON.stringify(lastUser?.content).slice(0, 300)}`)
      const userText = typeof lastUser?.content === 'string' ? lastUser.content : ''
      const hasFences = userText.includes('```')
      const replyContent = hasFences ? '<think>Echo check: render user fences.</think>\n\n' + userText : FULL

      if (parsed.stream === false) {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(
          JSON.stringify({
            id: 'chatcmpl-qa',
            object: 'chat.completion',
            created: Math.floor(Date.now() / 1000),
            model: 'qa-model',
            choices: [{ index: 0, message: { role: "assistant", content: replyContent }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 10, completion_tokens: 120, total_tokens: 130 },
          })
        )
        return
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      })

      const parts = chunks(replyContent)
      let idx = 0
      const timer = setInterval(() => {
        if (res.writableEnded || res.destroyed) {
          clearInterval(timer)
          return
        }
        if (idx < parts.length) {
          res.write(`data: ${JSON.stringify(sseChunk({ content: parts[idx] }))}\n\n`)
          idx += 1
          return
        }
        res.write(
          `data: ${JSON.stringify(
            sseChunk({}, 'stop', { prompt_tokens: 10, completion_tokens: 120, total_tokens: 130 })
          )}\n\n`
        )
        res.write('data: [DONE]\n\n')
        clearInterval(timer)
        res.end()
      }, 60)

      res.on('close', () => clearInterval(timer))
    })
    return
  }

  res.writeHead(404, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ error: { message: `not found: ${url}` } }))
})

server.listen(PORT, '127.0.0.1', () => console.log(`[mock] listening on http://127.0.0.1:${PORT}`))
