import { projectKeyFromWorkingDirectory } from '@shared/types/agent-persona'
import { describe, expect, it } from 'vitest'
import { InMemoryKeyValueStorage } from '../../testing/InMemoryKeyValueStorage'
import { MemoryService } from './MemoryService'
import { createMemoryTools } from './memory-tools'

const execution = { toolCallId: 'call', messages: [], context: undefined }

/** Mirrors agent-harness.ts: copilot selection -> global -> project when a working directory is set. */
function scopeFor(workingDirectory: string): { type: 'global' } | { type: 'project'; projectKey: string } {
  const projectKey = projectKeyFromWorkingDirectory(workingDirectory, 'linux')
  return projectKey ? { type: 'project', projectKey } : { type: 'global' }
}

describe('memory scope destination', () => {
  it('saves to global on request, keeps project default, and global fact follows the user to other projects', async () => {
    const storage = new InMemoryKeyValueStorage()
    const memory = new MemoryService({ storage })
    const appScope = scopeFor('/home/user/projects/app')
    const otherScope = scopeFor('/home/user/projects/other')
    if (appScope.type !== 'project' || otherScope.type !== 'project') throw new Error('Expected project scopes')

    const { tools, description } = createMemoryTools({ memory, scope: appScope })

    // 1. The model now sees a scope parameter with an explicit global option.
    const json = (tools.save_memory.inputSchema as { jsonSchema: { properties: Record<string, unknown> } }).jsonSchema
    expect(json.properties.scope).toMatchObject({ enum: ['project', 'global'] })
    expect(description).toContain('"global" for facts about the user that apply everywhere')

    // 2. Default save lands in the project store only.
    const projectSave = await tools.save_memory.execute?.({ content: 'App uses pnpm workspaces' }, execution)
    expect(projectSave).toMatchObject({ message: expect.stringContaining('project memory') })

    // 3. Reassigning a fact globally via the scope parameter.
    const globalSave = await tools.save_memory.execute?.(
      { content: 'User prefers answers in Russian', scope: 'global' },
      execution
    )
    expect(globalSave).toMatchObject({ message: expect.stringContaining('global memory') })

    // 4. Next session in the SAME project sees both; a session in a DIFFERENT project
    //    sees the global fact and not the project one — exactly what the user asked for.
    const sameProject = await memory.listMemoriesForScope(appScope)
    const otherProject = await memory.listMemoriesForScope(otherScope)
    expect(sameProject.map((entry) => entry.content).sort()).toEqual([
      'App uses pnpm workspaces',
      'User prefers answers in Russian',
    ])
    expect(otherProject.map((entry) => entry.content)).toEqual(['User prefers answers in Russian'])

    // 5. delete_memory from the project session reaches the global entry too.
    const globalEntry = (await memory.listMemories())[0]
    await expect(tools.delete_memory.execute?.({ id: globalEntry.id }, execution)).resolves.toEqual({
      message: `Memory ${globalEntry.id} deleted.`,
      content: 'User prefers answers in Russian',
    })
    expect(await memory.listMemories()).toEqual([])

    // 6. An unknown scope value is rejected with a helpful error, nothing written.
    await expect(
      tools.save_memory.execute?.({ content: 'Nowhere fact', scope: 'copilot' }, execution)
    ).resolves.toEqual({
      error: 'Scope "copilot" is not available in this session. Available scopes: project, global.',
    })
    expect(await memory.listProjectMemories(appScope.projectKey)).toHaveLength(1)
  })

  it('global and copilot sessions keep the single-destination schema', async () => {
    const fresh = () => new MemoryService({ storage: new InMemoryKeyValueStorage() })
    const globalJson = (
      createMemoryTools({ memory: fresh() }).tools.save_memory.inputSchema as {
        jsonSchema: { properties: Record<string, unknown> }
      }
    ).jsonSchema
    expect(globalJson.properties).not.toHaveProperty('scope')

    const copilot = fresh()
    await copilot.enableCopilotMemory({ id: 'cp1', name: 'Tutor' })
    const copilotScope = (await copilot.getCopilotMemorySelection('cp1')).scope
    const copilotJson = (
      createMemoryTools({ memory: copilot, scope: copilotScope }).tools.save_memory.inputSchema as {
        jsonSchema: { properties: Record<string, unknown> }
      }
    ).jsonSchema
    expect(copilotJson.properties).not.toHaveProperty('scope')
  })
})
