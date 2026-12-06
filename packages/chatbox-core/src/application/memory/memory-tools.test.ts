import { asSchema } from 'ai'
import { describe, expect, it, vi } from 'vitest'
import { InMemoryKeyValueStorage } from '../../testing/InMemoryKeyValueStorage'
import { MemoryService } from './MemoryService'
import { createMemoryTools } from './memory-tools'

const execution = { toolCallId: 'memory-call', messages: [], context: undefined }

describe('memory tools', () => {
  it.each([
    {
      name: 'save_memory',
      valid: { content: 'Prefers short answers' },
      // Without a project scope there is no scope parameter, so passing one is rejected.
      invalid: [{}, { content: 42 }, { content: 'Fact', extra: true }, { content: 'Fact', scope: 'project' }],
    },
    { name: 'delete_memory', valid: { id: 'saved-id' }, invalid: [{}, { id: 42 }, { id: 'saved-id', extra: true }] },
  ])('validates $name arguments before execution', async ({ name, valid, invalid }) => {
    const memory = new MemoryService({ storage: new InMemoryKeyValueStorage() })
    const { tools } = createMemoryTools({ memory })
    const schema = asSchema(tools[name].inputSchema)
    expect(await schema.validate?.(valid)).toEqual({ success: true, value: valid })
    for (const input of invalid) {
      const result = await schema.validate?.(input)
      expect(result?.success).toBe(false)
      if (result && !result.success) expect(result.error.message).toContain('Tool was not executed')
    }
    expect(await memory.listMemories()).toEqual([])
  })

  it.each(['global', 'copilot'] as const)(
    'distinguishes %s deletion in the current library from a missing id',
    async (scopeType) => {
      const memory = new MemoryService({ storage: new InMemoryKeyValueStorage() })
      await memory.enableCopilotMemory({ id: 'tutor', name: 'Tutor' })
      const scope =
        scopeType === 'global' ? ({ type: 'global' } as const) : (await memory.getCopilotMemorySelection('tutor')).scope
      const added = await memory.addMemoryForScope(scope, 'Outdated preference')
      if (!added.ok) throw new Error('Memory setup failed')
      const { tools } = createMemoryTools({ memory, scope })

      await expect(tools.delete_memory.execute?.({ id: added.entry.id }, execution)).resolves.toEqual({
        message: `Memory ${added.entry.id} deleted.`,
        content: 'Outdated preference',
      })
      await expect(tools.delete_memory.execute?.({ id: added.entry.id }, execution)).resolves.toEqual({
        error: `No memory found with id ${added.entry.id}.`,
      })
      expect(await memory.listCopilotMemories('tutor')).toEqual([])
    }
  )

  it('returns the deleted content from the selected scope when ids overlap', async () => {
    const memory = new MemoryService({ storage: new InMemoryKeyValueStorage(), createId: () => 'same-id' })
    await memory.addMemory('Global preference')
    await memory.enableCopilotMemory({ id: 'tutor', name: 'Tutor' })
    const scope = (await memory.getCopilotMemorySelection('tutor')).scope
    await memory.addMemoryForScope(scope, 'Tutor preference')
    const { tools } = createMemoryTools({ memory, scope })
    const output = await tools.delete_memory.execute?.({ id: 'same-id' }, execution)
    expect(output).toEqual({ message: 'Memory same-id deleted.', content: 'Tutor preference' })
    expect(
      await tools.delete_memory.toModelOutput?.({ toolCallId: 'memory-call', input: { id: 'same-id' }, output })
    ).toEqual({
      type: 'text',
      value: 'Memory same-id deleted.',
    })
    expect((await memory.listMemories()).map((entry) => entry.content)).toEqual(['Global preference'])
  })

  it('returns the same unavailable-context error for an old save and delete without touching the new library', async () => {
    const storage = new InMemoryKeyValueStorage()
    const memory = new MemoryService({ storage, createId: () => 'same-id' })
    const owner = { id: 'tutor', name: 'Tutor' }
    await memory.enableCopilotMemory(owner)
    const scope = (await memory.getCopilotMemorySelection(owner.id)).scope
    const { tools } = createMemoryTools({ memory, scope })
    await memory.retireCopilot(owner.id)
    await memory.enableCopilotMemory(owner)
    await memory.addCopilotMemory(owner.id, 'Current preference')
    const write = vi.spyOn(storage, 'set')

    const deleted = await tools.delete_memory.execute?.({ id: 'same-id' }, execution)
    expect(deleted).toEqual({
      error: 'The memory context for this call is no longer available. Start a new generation.',
    })
    expect(memory.getSnapshot().error).toBeNull()
    await expect(tools.save_memory.execute?.({ content: 'Outdated preference' }, execution)).resolves.toEqual(deleted)
    expect(write).not.toHaveBeenCalled()
    expect((await memory.listCopilotMemories(owner.id)).map((entry) => entry.content)).toEqual(['Current preference'])
    await expect(memory.deleteCopilotMemory(owner.id, 'same-id')).resolves.toBe(true)
    await expect(memory.addCopilotMemory(owner.id, 'Updated preference')).resolves.toMatchObject({ ok: true })
    expect(memory.getSnapshot()).toMatchObject({
      error: null,
      copilotMemories: { tutor: [{ content: 'Updated preference' }] },
    })
  })

  describe('project scope', () => {
    const projectScope = { type: 'project', projectKey: '/work/app' } as const

    it('exposes the scope parameter only for a project session', () => {
      const freshMemory = () => new MemoryService({ storage: new InMemoryKeyValueStorage() })
      const getJson = (inputSchema: unknown) =>
        (inputSchema as { jsonSchema: { properties: Record<string, { enum?: string[] }>; required: string[] } })
          .jsonSchema
      const projectJson = getJson(
        createMemoryTools({ memory: freshMemory(), scope: projectScope }).tools.save_memory.inputSchema
      )
      expect(Object.keys(projectJson.properties).sort()).toEqual(['content', 'scope'])
      expect(projectJson.properties.scope.enum).toEqual(['project', 'global'])
      expect(projectJson.required).toEqual(['content'])

      const globalJson = getJson(createMemoryTools({ memory: freshMemory() }).tools.save_memory.inputSchema)
      expect(Object.keys(globalJson.properties)).toEqual(['content'])
    })

    it.each([
      { requested: undefined, destination: 'project' },
      { requested: 'project', destination: 'project' },
      { requested: 'global', destination: 'global' },
    ])('saves to the $destination store when scope is $requested', async ({ requested, destination }) => {
      const memory = new MemoryService({ storage: new InMemoryKeyValueStorage() })
      const { tools } = createMemoryTools({ memory, scope: projectScope })
      const input =
        requested === undefined ? { content: 'A durable fact' } : { content: 'A durable fact', scope: requested }
      const output = await tools.save_memory.execute?.(input, execution)
      expect(output).toMatchObject({ message: expect.stringContaining(`${destination} memory`) })
      if (destination === 'global') {
        expect((await memory.listMemories()).map((entry) => entry.content)).toEqual(['A durable fact'])
        expect(await memory.listProjectMemories(projectScope.projectKey)).toEqual([])
      } else {
        expect((await memory.listProjectMemories(projectScope.projectKey)).map((entry) => entry.content)).toEqual([
          'A durable fact',
        ])
        expect(await memory.listMemories()).toEqual([])
      }
    })

    it('rejects a destination the project session cannot write to', async () => {
      const memory = new MemoryService({ storage: new InMemoryKeyValueStorage() })
      const { tools } = createMemoryTools({ memory, scope: projectScope })
      await expect(
        tools.save_memory.execute?.({ content: 'A durable fact', scope: 'copilot' }, execution)
      ).resolves.toEqual({
        error: 'Scope "copilot" is not available in this session. Available scopes: project, global.',
      })
      expect(await memory.listMemories()).toEqual([])
      expect(await memory.listProjectMemories(projectScope.projectKey)).toEqual([])
    })

    it('deletes a stale entry from the project store first, then the global one', async () => {
      const memory = new MemoryService({ storage: new InMemoryKeyValueStorage() })
      const { tools } = createMemoryTools({ memory, scope: projectScope })
      const projectEntry = await memory.addProjectMemory(projectScope.projectKey, 'Project fact')
      const globalEntry = await memory.addMemory('Global fact')
      if (!projectEntry.ok || !globalEntry.ok) throw new Error('Memory setup failed')

      await expect(tools.delete_memory.execute?.({ id: projectEntry.entry.id }, execution)).resolves.toEqual({
        message: `Memory ${projectEntry.entry.id} deleted.`,
        content: 'Project fact',
      })
      await expect(tools.delete_memory.execute?.({ id: globalEntry.entry.id }, execution)).resolves.toEqual({
        message: `Memory ${globalEntry.entry.id} deleted.`,
        content: 'Global fact',
      })
      expect(await memory.listMemories()).toEqual([])
      expect(await memory.listProjectMemories(projectScope.projectKey)).toEqual([])
      await expect(tools.delete_memory.execute?.({ id: 'missing' }, execution)).resolves.toEqual({
        error: 'No memory found with id missing.',
      })
    })
  })

  it('propagates a storage failure and preserves the memory entry', async () => {
    const storage = new InMemoryKeyValueStorage()
    const memory = new MemoryService({ storage })
    const added = await memory.addMemory('Saved preference')
    if (!added.ok) throw new Error('Memory setup failed')
    const failure = new Error('Storage write failed')
    vi.spyOn(storage, 'set').mockRejectedValueOnce(failure)
    const { tools } = createMemoryTools({ memory })

    await expect(tools.delete_memory.execute?.({ id: added.entry.id }, execution)).rejects.toBe(failure)
    expect(memory.getSnapshot().error).toBe(failure)
    expect(await memory.listMemories()).toEqual([added.entry])
  })
})
