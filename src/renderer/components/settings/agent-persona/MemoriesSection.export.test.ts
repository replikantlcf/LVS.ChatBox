// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import type { MemoryEntry } from '@shared/types/agent-persona'
import { memoriesToJSON, memoriesToMarkdown, parseMemoriesExport } from './MemoriesSection'

const entry = (id: string, content: string, pinned = false): MemoryEntry => ({
  id,
  content,
  createdAt: 1,
  pinned,
})

describe('memoriesToJSON / parseMemoriesExport (JSON round-trip)', () => {
  test('round-trips contents', () => {
    const memories = [entry('a', 'uses pnpm'), entry('b', 'port is 8002', true)]
    const json = memoriesToJSON(memories)
    expect(JSON.parse(json).version).toBe(1)
    expect(parseMemoriesExport(json)).toEqual(['uses pnpm', 'port is 8002'])
  })

  test('accepts a bare array of contents', () => {
    expect(parseMemoriesExport('["x", "y"]')).toEqual(['x', 'y'])
  })

  test('ignores malformed JSON', () => {
    expect(parseMemoriesExport('{not json')).toEqual([])
  })
})

describe('memoriesToMarkdown / parseMemoriesExport (Markdown round-trip)', () => {
  test('round-trips contents', () => {
    const memories = [entry('a', 'fact one'), entry('b', 'fact two', true)]
    const md = memoriesToMarkdown(memories)
    expect(md).toContain('# Chatbox Memories')
    expect(parseMemoriesExport(md)).toEqual(['fact one', 'fact two'])
  })

  test('strips id and pinned prefix from markdown lines', () => {
    const md = ['# Memories', '', '- [id1] (pinned) kept fact', '- [id2] plain fact'].join('\n')
    expect(parseMemoriesExport(md)).toEqual(['kept fact', 'plain fact'])
  })
})

describe('parseMemoriesExport edge cases', () => {
  test('returns empty for blank input', () => {
    expect(parseMemoriesExport('')).toEqual([])
    expect(parseMemoriesExport('   \n  ')).toEqual([])
  })

  test('drops empty contents', () => {
    expect(parseMemoriesExport(JSON.stringify({ memories: [{ content: '  ' }, { content: 'ok' }] }))).toEqual(['ok'])
  })
})
