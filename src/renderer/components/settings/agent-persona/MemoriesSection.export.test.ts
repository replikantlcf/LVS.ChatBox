// @vitest-environment jsdom

import type { MemoryEntry } from '@shared/types/agent-persona'
import { describe, expect, test } from 'vitest'
import { memoriesToJSON, memoriesToMarkdown, parseMemoriesExport } from './MemoriesSection'

const entry = (id: string, content: string, pinned = false): MemoryEntry => ({
  id,
  content,
  createdAt: 1,
  pinned,
})

const EMPTY = { global: [], projects: {} }

describe('memoriesToJSON / parseMemoriesExport (JSON round-trip)', () => {
  test('round-trips contents', () => {
    const memories = [entry('a', 'uses pnpm'), entry('b', 'port is 8002', true)]
    const json = memoriesToJSON(memories)
    expect(JSON.parse(json).version).toBe(1)
    expect(parseMemoriesExport(json)).toEqual({ global: ['uses pnpm', 'port is 8002'], projects: {} })
  })

  test('round-trips project buckets', () => {
    const memories = [entry('a', 'global fact')]
    const projects = {
      '/repo/a': [entry('p1', 'project fact', true)],
      '/repo/b': [entry('p2', 'other project fact')],
      '/repo/empty': [],
    }
    const json = memoriesToJSON(memories, projects)
    const parsed = JSON.parse(json)
    expect(parsed.memories).toHaveLength(1)
    expect(Object.keys(parsed.projects).sort()).toEqual(['/repo/a', '/repo/b'])
    expect(parseMemoriesExport(json)).toEqual({
      global: ['global fact'],
      projects: { '/repo/a': ['project fact'], '/repo/b': ['other project fact'] },
    })
  })

  test('omits the projects field when there are no project entries', () => {
    const json = memoriesToJSON([entry('a', 'fact')], { '/repo/a': [] })
    expect(JSON.parse(json).projects).toBeUndefined()
    expect(parseMemoriesExport(json)).toEqual({ global: ['fact'], projects: {} })
  })

  test('accepts a bare array of contents', () => {
    expect(parseMemoriesExport('["x", "y"]')).toEqual({ global: ['x', 'y'], projects: {} })
  })

  test('ignores malformed JSON', () => {
    expect(parseMemoriesExport('{not json')).toEqual(EMPTY)
  })
})

describe('memoriesToMarkdown / parseMemoriesExport (Markdown round-trip)', () => {
  test('round-trips contents', () => {
    const memories = [entry('a', 'fact one'), entry('b', 'fact two', true)]
    const md = memoriesToMarkdown(memories)
    expect(md).toContain('# LVS.ChatBox Memories')
    expect(parseMemoriesExport(md)).toEqual({ global: ['fact one', 'fact two'], projects: {} })
  })

  test('round-trips project sections', () => {
    const md = memoriesToMarkdown([entry('a', 'global fact')], { '/repo/a': [entry('p1', 'project fact', true)] })
    expect(md).toContain('## Project: /repo/a')
    expect(parseMemoriesExport(md)).toEqual({
      global: ['global fact'],
      projects: { '/repo/a': ['project fact'] },
    })
  })

  test('strips id and pinned prefix from markdown lines', () => {
    const md = ['# Memories', '', '- [id1] (pinned) kept fact', '- [id2] plain fact'].join('\n')
    expect(parseMemoriesExport(md)).toEqual({ global: ['kept fact', 'plain fact'], projects: {} })
  })
})

describe('parseMemoriesExport edge cases', () => {
  test('returns empty for blank input', () => {
    expect(parseMemoriesExport('')).toEqual(EMPTY)
    expect(parseMemoriesExport('   \n  ')).toEqual(EMPTY)
  })

  test('drops empty contents', () => {
    expect(parseMemoriesExport(JSON.stringify({ memories: [{ content: '  ' }, { content: 'ok' }] }))).toEqual({
      global: ['ok'],
      projects: {},
    })
  })

  test('routes markdown lines after a project header to that project', () => {
    const md = [
      '# Chatbox Memories',
      '',
      '- [a] global fact',
      '',
      '## Project: /repo/a',
      '',
      '- [b] project fact',
      '',
      '## Project: /repo/b',
      '',
      '- [c] second project fact',
    ].join('\n')
    expect(parseMemoriesExport(md)).toEqual({
      global: ['global fact'],
      projects: { '/repo/a': ['project fact'], '/repo/b': ['second project fact'] },
    })
  })
})
