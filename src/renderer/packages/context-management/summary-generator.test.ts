import type { Message } from '@shared/types'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { chatMock, createModelMock } = vi.hoisted(() => ({
  chatMock: vi.fn(),
  createModelMock: vi.fn(),
}))

vi.mock('@/adapters', () => ({ createModel: createModelMock }))
vi.mock('@/i18n/locales', () => ({ languageNameMap: { en: 'English' } }))
vi.mock('@/packages/model-calls/message-utils', () => ({
  convertToModelMessages: vi.fn(async () => [{ role: 'user', content: 'Summarize' }]),
}))
vi.mock('@/packages/prompts', () => ({
  summarizeConversation: vi.fn(() => [
    { id: 'summary-prompt', role: 'user', contentParts: [{ type: 'text', text: 'Summarize' }] },
  ]),
}))
vi.mock('@/stores/settingActions', () => ({ getRemoteConfig: vi.fn(() => ({})) }))
vi.mock('@/stores/settingsStore', () => ({
  settingsStore: {
    getState: () => ({
      getSettings: () => ({
        language: 'en',
        defaultChatModel: { provider: 'openai', model: 'gpt-4.1' },
      }),
    }),
  },
}))
vi.mock('@/utils/sentry', () => ({ reportError: vi.fn() }))
vi.mock('@/packages/model-setting-utils', () => ({
  getModelDisplayName: vi.fn(async (settings: { modelId?: string }) => `OpenAI (${settings.modelId})`),
  getMessageProviderName: vi.fn(() => 'OpenAI'),
}))

import { summarizeConversation } from '@/packages/prompts'
import { generateSummaryWithStream } from './summary-generator'

describe('generateSummaryWithStream', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    chatMock.mockResolvedValue({ contentParts: [{ type: 'text', text: 'Summary' }] })
    createModelMock.mockResolvedValue({
      isSupportVision: () => false,
      chat: chatMock,
    })
  })

  it('passes the custom prompt to the conversation formatter', async () => {
    const messages: Message[] = [{ id: 'u1', role: 'user', contentParts: [{ type: 'text', text: 'Conversation' }] }]
    await generateSummaryWithStream({ sessionId: 's1', messages, language: 'en', prompt: 'Keep all decisions.' })
    expect(summarizeConversation).toHaveBeenCalledWith(messages, 'English', 'Keep all decisions.')
  })

  it('passes the owning session id to the model request', async () => {
    const messages: Message[] = [{ id: 'user-1', role: 'user', contentParts: [{ type: 'text', text: 'Conversation' }] }]

    await expect(
      generateSummaryWithStream({ sessionId: 'session-1', messages, language: 'en' })
    ).resolves.toMatchObject({ success: true, summary: 'Summary' })

    expect(chatMock).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ sessionId: 'session-1' }))
  })

  it('reports the model and usage of the summary request', async () => {
    chatMock.mockResolvedValue({
      contentParts: [{ type: 'text', text: 'Summary' }],
      usage: { inputTokens: 900, outputTokens: 100, totalTokens: 1000, cachedInputTokens: 600 },
      finishReason: 'stop',
    })
    const messages: Message[] = [{ id: 'user-1', role: 'user', contentParts: [{ type: 'text', text: 'Conversation' }] }]

    const result = await generateSummaryWithStream({
      sessionId: 'session-1',
      messages,
      language: 'en',
      sessionSettings: { provider: 'openai', modelId: 'gpt-5' },
    })

    expect(result.generationInfo).toEqual({
      aiProvider: 'openai',
      aiProviderName: 'OpenAI',
      model: 'OpenAI (gpt-5)',
      modelId: 'gpt-5',
      usage: { inputTokens: 900, outputTokens: 100, totalTokens: 1000, cachedInputTokens: 600 },
      finishReason: 'stop',
    })
  })
})
