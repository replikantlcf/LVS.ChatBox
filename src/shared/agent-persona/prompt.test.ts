import {
  COPILOT_PROMPT_MAX_CHARS,
  MEMORY_PROMPT_MAX_CHARS,
  SOUL_MAX_CHARS,
  SOUL_VIRTUAL_PATH,
} from '@shared/types/agent-persona'
import { describe, expect, test } from 'vitest'
import {
  boundCopilotPersona,
  buildAgentIdentityPrompt,
  buildAgentPersonaPrompt,
  buildMemoriesSection,
  buildSoulSection,
  cosineSimilarity,
  DEFAULT_SOUL_PERSONA,
  extractSoulContent,
  selectMemoriesForPrompt,
} from './prompt'
import type { MemoryEntry } from '@shared/types/agent-persona'

describe('buildAgentIdentityPrompt', () => {
  test('formats desktop macOS', () => {
    const prompt = buildAgentIdentityPrompt({ platformType: 'desktop', os: 'Mac' })
    expect(prompt).toContain('You are AI-agent, running inside the Chatbox client.')
    expect(prompt).toContain('Current platform: Desktop (macOS)')
  })

  test('omits unknown OS', () => {
    const prompt = buildAgentIdentityPrompt({ platformType: 'web', os: 'Unknown' })
    expect(prompt).toContain('Current platform: Web')
    expect(prompt).not.toContain('Unknown')
  })
})

describe('extractSoulContent', () => {
  test('treats an unedited template as empty', () => {
    const template = `# Soul

> This file defines who your Chatbox agent is.
> Keep it short and sharp.

## Personality & Tone

<!-- e.g. Concise and direct. -->

## Boundaries

<!-- e.g. Private things stay private. -->
`
    expect(extractSoulContent(template)).toBe('')
  })

  test('keeps user content while preserving structure', () => {
    const soul = `# Soul

## Personality & Tone

Direct, dry humor, no filler.

<!-- guidance comment -->
`
    const extracted = extractSoulContent(soul)
    expect(extracted).toContain('Direct, dry humor, no filler.')
    expect(extracted).not.toContain('guidance comment')
  })
})

describe('buildSoulSection', () => {
  test('falls back to the default persona for empty content', () => {
    expect(buildSoulSection('')).toContain(DEFAULT_SOUL_PERSONA)
  })

  test('references the virtual path for self-editing', () => {
    expect(buildSoulSection('')).toContain(SOUL_VIRTUAL_PATH)
  })

  test('truncates oversized souls with a marker', () => {
    const section = buildSoulSection(`custom persona ${'x'.repeat(SOUL_MAX_CHARS + 100)}`)
    expect(section).toContain('[Soul truncated for context safety]')
    expect(section.length).toBeLessThan(SOUL_MAX_CHARS + 500)
  })

  test('splices a Copilot overlay after the global Soul inside the same section', () => {
    const section = buildSoulSection('Be dry and terse.', 'You are a pirate copilot. Always say arr.')
    const soulIx = section.indexOf('Be dry and terse.')
    const overlayIx = section.indexOf('You are a pirate copilot. Always say arr.')
    expect(soulIx).toBeGreaterThan(section.indexOf('<soul>'))
    expect(overlayIx).toBeGreaterThan(soulIx)
    expect(section).toContain('This session is using a Copilot.')
    expect(section).toContain(SOUL_VIRTUAL_PATH)
    expect(section.indexOf('</soul>')).toBeGreaterThan(overlayIx)
  })

  test('keeps the default persona when only a Copilot overlay is present', () => {
    const section = buildSoulSection('', 'You are a pirate copilot.')
    expect(section).toContain(DEFAULT_SOUL_PERSONA)
    expect(section).toContain('You are a pirate copilot.')
  })

  test('ignores blank Copilot overlays', () => {
    const section = buildSoulSection('Be dry and terse.', '   ')
    expect(section).toContain('Be dry and terse.')
    expect(section).not.toContain('This session is using a Copilot.')
  })

  test('keeps a Copilot overlay within the editor budget intact', () => {
    const overlay = `pirate ${'x'.repeat(COPILOT_PROMPT_MAX_CHARS - 20)}`
    const section = buildSoulSection('Be dry and terse.', overlay)
    expect(section).toContain(overlay)
    expect(section).not.toContain('[Copilot truncated for context safety]')
  })

  test('caps an oversized Copilot overlay once, including the truncation marker', () => {
    const overlay = `pirate ${'x'.repeat(COPILOT_PROMPT_MAX_CHARS + 200)}`
    const section = buildSoulSection('Be dry and terse.', overlay)
    expect(section).toContain('[Copilot truncated for context safety]')
    expect(section).not.toContain(overlay)
    expect(section.match(/\[Copilot truncated for context safety\]/g)).toHaveLength(1)
  })
})

describe('boundCopilotPersona', () => {
  test('returns undefined for blank input', () => {
    expect(boundCopilotPersona(undefined)).toBeUndefined()
    expect(boundCopilotPersona('   ')).toBeUndefined()
  })

  test('keeps a 32k-character overlay intact', () => {
    const overlay = 'You are a writing coach. '.padEnd(32_000, 'x')
    expect(overlay).toHaveLength(32_000)
    expect(boundCopilotPersona(overlay)).toBe(overlay)
  })

  test('caps overlay text to the Copilot budget and stays idempotent', () => {
    const overlay = `pirate ${'x'.repeat(COPILOT_PROMPT_MAX_CHARS + 200)}`
    const bounded = boundCopilotPersona(overlay)
    expect(bounded).toBeDefined()
    expect(bounded).toContain('[Copilot truncated for context safety]')
    expect(bounded?.startsWith('pirate ')).toBe(true)
    expect(bounded?.length).toBeLessThan(overlay.length)
    expect(boundCopilotPersona(bounded)).toBe(bounded)
  })
})

describe('buildMemoriesSection', () => {
  test('empty memories produce no section', () => {
    expect(buildMemoriesSection([])).toBe('')
  })

  test('renders entries with ids for delete_memory', () => {
    const section = buildMemoriesSection([{ id: 'm1', content: 'User prefers pnpm', createdAt: 1 }])
    expect(section).toContain('- [m1] User prefers pnpm')
  })

  test('keeps newest entries when over budget and notes omissions', () => {
    const bigEntry = 'y'.repeat(900)
    const memories = Array.from({ length: 20 }, (_, i) => ({
      id: `m${i}`,
      content: `${i}-${bigEntry}`,
      createdAt: i,
    }))
    const section = buildMemoriesSection(memories)
    expect(section.length).toBeLessThan(MEMORY_PROMPT_MAX_CHARS + 800)
    // Newest survives, oldest is dropped.
    expect(section).toContain('[m19]')
    expect(section).not.toContain('[m0]')
    expect(section).toContain('memories omitted')
  })

  test('honours a custom prompt budget', () => {
    const bigEntry = 'y'.repeat(900)
    const memories = Array.from({ length: 20 }, (_, i) => ({
      id: `m${i}`,
      content: `${i}-${bigEntry}`,
      createdAt: i,
    }))
    // A ~1000 budget fits only the newest entry (~903 chars).
    const section = buildMemoriesSection(memories, { promptMaxChars: 1000 })
    expect(section).toContain('[m19]')
    expect(section).not.toContain('[m18]')
    expect(section).toContain('memories omitted')
  })

  test('caps the number of injected entries via promptMaxEntries', () => {
    // Plenty of room in the char budget; only the entry cap should bite.
    const memories = Array.from({ length: 12 }, (_, i) => ({
      id: `m${i}`,
      content: `fact ${i}`,
      createdAt: i,
    }))
    const section = buildMemoriesSection(memories, { promptMaxEntries: 5 })
    // Newest survive (newest-first), oldest dropped.
    expect(section).toContain('[m11]')
    expect(section).toContain('[m7]')
    expect(section).not.toContain('[m6]')
    expect(section).not.toContain('[m0]')
    expect(section).toContain('memories omitted')
  })

  test('pinned entries claim the entry cap before unpinned ones', () => {
    const pinned = { id: 'p', content: 'pinned fact', createdAt: 1, pinned: true }
    const unpinned = Array.from({ length: 5 }, (_, i) => ({
      id: `u${i}`,
      content: `fact ${i}`,
      createdAt: i + 10,
    }))
    const section = buildMemoriesSection([pinned, ...unpinned], { promptMaxEntries: 3 })
    // Pinned survives plus the two newest unpinned; older unpinned are dropped.
    expect(section).toContain('[p] (pinned)')
    expect(section).toContain('[u4]')
    expect(section).toContain('[u3]')
    expect(section).not.toContain('[u2]')
  })

  test('pinned facts claim the budget before unpinned ones and are marked', () => {
    const bigEntry = 'y'.repeat(900)
    const oldPinned = { id: 'pinned', content: `old-${bigEntry}`, createdAt: 1, pinned: true }
    const newest = { id: 'new', content: `new-${bigEntry}`, createdAt: 100 }
    const section = buildMemoriesSection([oldPinned, newest], { promptMaxChars: 1200 })
    // The old pinned fact survives while the newer unpinned one is evicted.
    expect(section).toContain('[pinned] (pinned)')
    expect(section).not.toContain('[new]')
    expect(section).toContain('memories omitted')
  })

  test('lists pinned entries before unpinned ones', () => {
    const section = buildMemoriesSection([
      { id: 'a', content: 'fact a', createdAt: 1 },
      { id: 'p', content: 'fact p', createdAt: 2, pinned: true },
    ])
    expect(section.indexOf('[p]')).toBeLessThan(section.indexOf('[a]'))
  })
})

describe('buildAgentPersonaPrompt', () => {
  test('orders identity, soul, then memories', () => {
    const prompt = buildAgentPersonaPrompt({
      platformType: 'desktop',
      os: 'Windows',
      soul: 'Persona body text.',
      memories: [{ id: 'm1', content: 'A fact', createdAt: 1 }],
    })
    const identityIx = prompt.indexOf('You are AI-agent')
    const soulIx = prompt.indexOf('## Soul')
    const memoriesIx = prompt.indexOf('## Memories')
    expect(identityIx).toBeGreaterThanOrEqual(0)
    expect(soulIx).toBeGreaterThan(identityIx)
    expect(memoriesIx).toBeGreaterThan(soulIx)
  })

  test('applies the user-tunable memory budget and entry cap', () => {
    const memories = Array.from({ length: 12 }, (_, i) => ({
      id: `m${i}`,
      content: `fact ${i}`,
      createdAt: i,
    }))
    // Default (no options) would keep all 12; the caps must trim them.
    const uncapped = buildAgentPersonaPrompt({
      platformType: 'desktop',
      os: 'Windows',
      soul: 'Persona.',
      memories,
    })
    expect(uncapped).toContain('[m0]')
    const capped = buildAgentPersonaPrompt({
      platformType: 'desktop',
      os: 'Windows',
      soul: 'Persona.',
      memories,
      promptMaxEntries: 3,
    })
    expect(capped).toContain('[m11]')
    expect(capped).not.toContain('[m0]')
    expect(capped).toContain('memories omitted')
  })

  test('places Copilot overlay inside Soul and before Memories', () => {
    const prompt = buildAgentPersonaPrompt({
      platformType: 'desktop',
      os: 'Windows',
      soul: 'Persona body text.',
      copilotPersona: 'You are a pirate copilot.',
      memories: [{ id: 'm1', content: 'A fact', createdAt: 1 }],
    })
    const overlayIx = prompt.indexOf('You are a pirate copilot.')
    expect(overlayIx).toBeGreaterThan(prompt.indexOf('Persona body text.'))
    expect(overlayIx).toBeLessThan(prompt.indexOf('## Memories'))
  })
})

describe('cosineSimilarity', () => {
  test('returns 1 for parallel vectors and 0 for orthogonal', () => {
    expect(cosineSimilarity([1, 2, 3], [2, 4, 6])).toBeCloseTo(1)
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
  })

  test('returns -Infinity for non-comparable vectors', () => {
    expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(Number.NEGATIVE_INFINITY)
    expect(cosineSimilarity([], [])).toBe(Number.NEGATIVE_INFINITY)
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(Number.NEGATIVE_INFINITY)
  })
})

describe('selectMemoriesForPrompt', () => {
  const entry = (id: string, createdAt: number, extra: Partial<MemoryEntry> = {}): MemoryEntry => ({
    id,
    content: `fact ${id}`,
    createdAt,
    ...extra,
  })

  test('ranks unpinned by similarity to the query embedding', () => {
    const memories = [
      entry('a', 1, { embedding: [1, 0] }), // most similar to [1,0]
      entry('b', 2, { embedding: [0, 1] }), // orthogonal
      entry('c', 3, { embedding: [0.9, 0.1] }), // second most similar
    ]
    const { accepted, omitted } = selectMemoriesForPrompt(memories, {
      budget: 10_000,
      maxEntries: 2,
      queryEmbedding: [1, 0],
    })
    expect(omitted).toBe(1)
    expect(accepted.map((m) => m.id)).toEqual(['a', 'c'])
  })

  test('pinned facts are eviction-proof even when less similar', () => {
    const memories = [
      entry('p', 1, { pinned: true, embedding: [0, 1] }),
      entry('a', 2, { embedding: [1, 0] }),
      entry('b', 3, { embedding: [0.9, 0.1] }),
    ]
    const { accepted } = selectMemoriesForPrompt(memories, {
      budget: 10_000,
      maxEntries: 2,
      queryEmbedding: [1, 0],
    })
    expect(accepted.map((m) => m.id)).toContain('p')
    expect(accepted).toHaveLength(2)
  })

  test('falls back to recency when no query embedding is provided', () => {
    const memories = [entry('a', 1), entry('b', 2), entry('c', 3)]
    const { accepted } = selectMemoriesForPrompt(memories, { budget: 10_000, maxEntries: 2 })
    expect(accepted.map((m) => m.id)).toEqual(['c', 'b'])
  })

  test('embeds unembeddable entries after embedded ones when ranking by similarity', () => {
    const memories = [
      entry('plain', 99), // no embedding, very recent
      entry('a', 1, { embedding: [1, 0] }),
    ]
    const { accepted } = selectMemoriesForPrompt(memories, {
      budget: 10_000,
      maxEntries: 2,
      queryEmbedding: [1, 0],
    })
    expect(accepted.map((m) => m.id)).toEqual(['a', 'plain'])
  })

  test('respects the character budget', () => {
    const memories = [entry('a', 1, { embedding: [1, 0] }), entry('b', 2, { embedding: [1, 0] })]
    // Budget small enough for a single "- [x] fact x" line (~14 chars) only.
    const { accepted, omitted } = selectMemoriesForPrompt(memories, {
      budget: 20,
      maxEntries: 10,
      queryEmbedding: [1, 0],
    })
    expect(accepted).toHaveLength(1)
    expect(omitted).toBe(1)
  })
})
