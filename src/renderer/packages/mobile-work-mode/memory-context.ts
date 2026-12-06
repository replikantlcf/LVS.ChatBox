import {
  buildMemoriesSection,
  captureChatMemorySnapshot,
  createMemoryToolContext,
  resolveSessionPromptContextSnapshot,
} from '@chatbox/core/application/memory'
import type { BasicGenerationToolPreparation, GenerationPreparationRequest } from '@chatbox/core/generation'
import type { SessionPromptContextSnapshot } from '@shared/types'
import type { ModelDependencies } from '@shared/types/adapters'
import { combineMemoryStateTokens, osNameToPlatform, projectKeyFromWorkingDirectory } from '@shared/types/agent-persona'
import { languageNameMap } from '@/i18n/locales'
import { buildAgentMemoryTools } from '@/packages/model-calls/toolsets/agent-memory'
import {
  buildConversationHistorySearchTool,
  conversationHistorySearchInstructions,
} from '@/packages/model-calls/toolsets/conversation-history-search'
import { getOS } from '@/packages/navigator'
import { getCopilotMemorySelection } from '@/stores/copilotStore'
import { rendererMemoryService } from '@/stores/memoryRuntime'

/** Same platform mapping as the desktop harness so a project key is stable across devices. */
function osPlatformFromNavigator(): 'win32' | 'darwin' | 'linux' {
  return osNameToPlatform(getOS())
}

export async function prepareCapacitorMemoryContext(
  request: GenerationPreparationRequest<ModelDependencies>,
  persist: (snapshot: SessionPromptContextSnapshot) => void
): Promise<BasicGenerationToolPreparation> {
  const selection = await getCopilotMemorySelection(request.session.copilotId)
  let scope = selection.scope
  // Mirror the desktop harness: with a working directory set, scope memory to
  // that project (global + project facts) so facts do not leak between projects.
  if (scope.type === 'global') {
    const projectKey = projectKeyFromWorkingDirectory(
      request.settings.workingDirectories?.[0],
      osPlatformFromNavigator()
    )
    if (projectKey) scope = { type: 'project', projectKey }
  }
  const enabled = scope.type === 'copilot' || request.globalSettings.memoryEnabled !== false
  const memoryStateToken = combineMemoryStateTokens(
    selection.memoryStateToken,
    scope.type === 'global' || scope.type === 'project' ? request.globalSettings.memoryStateToken : ''
  )
  const snapshot = await resolveSessionPromptContextSnapshot(
    {
      effectiveAgentMode: 'off',
      memoryEnabled: enabled,
      memoryStateToken,
      memoryScope: scope,
      settings: request.settings,
      messages: request.messages,
      targetMsgIx: request.targetMessageIndex,
      history: request.history,
      copilotId: request.session.copilotId,
      persist,
    },
    {
      listMemoriesForScope: (memoryScope) => rendererMemoryService.listMemoriesForScope(memoryScope),
      capture: (_directories, _mode, memoryScope) => captureChatMemorySnapshot(rendererMemoryService, memoryScope),
      matchesDirectories: () => true,
    }
  )
  const toolsAvailable = enabled && request.model.isSupportToolUse('agent')
  const memory = toolsAvailable
    ? buildAgentMemoryTools({
        scope,
        languageName: languageNameMap[request.globalSettings.language],
        entryMaxChars: request.globalSettings.memoryEntryMaxChars,
      })
    : { tools: {}, description: '' }
  const tools = { ...memory.tools }
  if (request.globalSettings.conversationHistorySearchEnabled === true && request.model.isSupportToolUse()) {
    const currentUserMessageId = request.messages
      .slice(0, request.targetMessageIndex)
      .findLast((message) => message.role === 'user')?.id
    tools.search_conversation_history = buildConversationHistorySearchTool(request.session.id, currentUserMessageId)
  }
  const memories =
    enabled && snapshot
      ? buildMemoriesSection(snapshot.memories, {
          includeToolGuidance: toolsAvailable,
          promptMaxChars: request.globalSettings.memoryPromptMaxChars,
          promptMaxEntries: request.globalSettings.memoryPromptMaxEntries,
        })
      : ''
  return {
    tools,
    instructions: `${memories}${memory.description}${tools.search_conversation_history ? conversationHistorySearchInstructions : ''}`,
    memoryToolContext: createMemoryToolContext(scope, enabled),
  }
}
