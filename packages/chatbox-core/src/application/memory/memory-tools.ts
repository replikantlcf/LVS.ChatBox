import { MEMORY_ENTRY_MAX_CHARS, type MemoryScope } from '@shared/types/agent-persona'
import { validatedToolSchema } from '@shared/validated-tool-schema'
import type { ToolSet } from 'ai'
import { type AddMemoryResult, MemoryContextUnavailableError, type MemoryService } from './MemoryService'

const GLOBAL_SCOPE: MemoryScope = { type: 'global' }

/**
 * Stores this session may write to. A project session can target its own
 * project store or the global one; every other scope has exactly one store.
 */
function destinationsFor(scope: MemoryScope): string[] {
  return scope.type === 'project' ? ['project', 'global'] : [scope.type]
}

function destinationFor(scope: MemoryScope, requested: string | undefined): MemoryScope | undefined {
  if (requested === undefined) return scope
  if (requested === 'global') return GLOBAL_SCOPE
  if (requested === 'project') return scope.type === 'project' ? scope : undefined
  if (requested === 'copilot') return scope.type === 'copilot' ? scope : undefined
  return undefined
}

function formatMemoryOutput(output: unknown): string {
  const record = typeof output === 'object' && output !== null ? (output as Record<string, unknown>) : {}
  const error = typeof record.error === 'string' ? record.error : undefined
  if (error) return `Error: ${error}`
  const message = typeof record.message === 'string' ? record.message : undefined
  return message ?? JSON.stringify(output)
}

function buildSaveMemoryTool(
  memory: MemoryToolsPort,
  scope: MemoryScope,
  languageName: string | undefined,
  entryMaxChars: number,
  sourceSessionId: string | undefined
): ToolSet[string] {
  const destinations = destinationsFor(scope)
  const scopeChoiceAvailable = destinations.length > 1
  const languageLine = languageName
    ? `\nWrite it in the user's preferred language (${languageName}), regardless of the conversation language, so it stays readable in Settings.`
    : ''
  const scopeLine = scopeChoiceAvailable
    ? '\nPick the destination with the scope parameter: project-specific conventions (architecture, tooling, codebase rules) go to project; facts about the user themselves (preferences, language, environment, corrections to your approach) go to global so they apply in every session.'
    : ''
  return {
    description: `Save a durable fact to your persistent memory for future sessions.
Save only facts that will still matter across sessions: stable user preferences, environment details, corrections to your approach, project-level conventions. Do not save one-off task state, secrets, or anything the user asked to keep out of memory. Keep each entry a single compact fact under ${entryMaxChars} characters.${scopeLine}${languageLine}`,
    inputSchema: validatedToolSchema({
      type: 'object',
      properties: {
        content: {
          type: 'string',
          description: 'The fact to remember, as one compact self-contained sentence or two',
        },
        ...(scopeChoiceAvailable
          ? {
              scope: {
                type: 'string',
                enum: destinations,
                description:
                  "Destination memory store. 'project' (default) keeps the fact in the current project's memory only; 'global' stores it in the cross-project memory that loads in every session.",
              },
            }
          : {}),
      },
      required: ['content'],
      additionalProperties: false,
    }),
    execute: async (input) => {
      const { content, scope: requestedScope } = input as { content: string; scope?: string }
      const targetScope = destinationFor(scope, requestedScope)
      if (!targetScope)
        return {
          error: `Scope "${requestedScope}" is not available in this session. Available scopes: ${destinations.join(', ')}.`,
        }
      const result = await memory.addMemoryForScope(targetScope, content, sourceSessionId)
      if (!result.ok) return { error: result.error }
      return {
        message: `Memory saved with id ${result.entry.id} to ${targetScope.type} memory. It will be loaded in future agent sessions.`,
      }
    },
    toModelOutput: ({ output }: { output: unknown }): { type: 'text'; value: string } => ({
      type: 'text',
      value: formatMemoryOutput(output),
    }),
  }
}

function buildDeleteMemoryTool(memory: MemoryToolsPort, scope: MemoryScope): ToolSet[string] {
  return {
    description:
      'Delete a stale or incorrect entry from your persistent memory by id. Ids appear as [id] prefixes in the Memories section of your system prompt. The deletion applies from the next session.',
    inputSchema: validatedToolSchema({
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'The id of the memory entry to delete',
        },
      },
      required: ['id'],
      additionalProperties: false,
    }),
    execute: async (input) => {
      const { id } = input as { id: string }
      try {
        // A project session's Memories section merges project and global entries,
        // so an id that is not in the project store may still be a global one.
        let deleted = await memory.deleteMemoryForScope(scope, id)
        if (!deleted && scope.type === 'project') deleted = await memory.deleteMemoryForScope(GLOBAL_SCOPE, id)
        return deleted
          ? { message: `Memory ${id} deleted.`, content: deleted.content }
          : { error: `No memory found with id ${id}.` }
      } catch (error) {
        if (error instanceof MemoryContextUnavailableError) return { error: error.message }
        throw error
      }
    },
    toModelOutput: ({ output }: { output: unknown }): { type: 'text'; value: string } => ({
      type: 'text',
      value: formatMemoryOutput(output),
    }),
  }
}

export type MemoryToolsPort = Pick<MemoryService, 'addMemoryForScope' | 'deleteMemoryForScope'> & {
  addMemoryForScope(scope: MemoryScope, content: string, sourceSessionId?: string): Promise<AddMemoryResult>
}
export interface MemoryToolsOptions {
  memory: MemoryToolsPort
  /** Native name of the user's UI language (for example 简体中文); memories are written in it. */
  languageName?: string
  /** Memory store the tools read and write; defaults to the global one. */
  scope?: MemoryScope
  /** Effective per-entry character cap (from settings); defaults to MEMORY_ENTRY_MAX_CHARS. */
  entryMaxChars?: number
  /** The session saving the fact (recorded on the entry for provenance/audit). */
  sourceSessionId?: string
}

export function createMemoryTools(options: MemoryToolsOptions): { tools: ToolSet; description: string } {
  const scope = options.scope ?? GLOBAL_SCOPE
  const scopeLine =
    scope.type === 'copilot'
      ? '\n- Your memory belongs to the assistant persona of this conversation: entries load only in future sessions that use the same assistant.'
      : scope.type === 'project'
        ? '\n- You have two memory stores: the current project\'s memory (default destination) and global memory, which loads in every session. Use save_memory\'s scope parameter to choose per fact: "project" for this project\'s conventions, "global" for facts about the user that apply everywhere. delete_memory reaches both stores.'
        : ''
  return {
    tools: {
      save_memory: buildSaveMemoryTool(
        options.memory,
        scope,
        options.languageName,
        options.entryMaxChars ?? MEMORY_ENTRY_MAX_CHARS,
        options.sourceSessionId
      ),
      delete_memory: buildDeleteMemoryTool(options.memory, scope),
    },
    description: `
## Persistent Memory
You have cross-session memory. The Memories section is a snapshot taken at session start, so writes apply to future sessions only.
- When the user states a durable preference, corrects your approach, or you learn a stable fact about their environment, save it with save_memory right away.
- When an existing memory turns out to be wrong or obsolete, delete it with delete_memory (then save a corrected entry if needed).${scopeLine}
`,
  }
}
