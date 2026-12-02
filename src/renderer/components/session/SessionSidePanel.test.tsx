// @vitest-environment jsdom

import type { SessionHeader } from '@shared/types'
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { rendererApplication } from '@/app/renderer-application'
import { usePersistedSessionEdit } from './SessionSidePanel'

describe('conversation settings edits', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const session: SessionHeader = {
    id: 's1',
    name: 'Pricing',
    type: 'chat',
    settings: { temperature: 0.3, topP: 0.9 },
  }

  it('commits header fields and system prompts through their row commands', async () => {
    const updateHeader = vi.spyOn(rendererApplication.sessions, 'updateSessionHeader').mockResolvedValue(session)
    const setPrompt = vi.spyOn(rendererApplication.sessions, 'setSessionSystemPrompt').mockResolvedValue(session)
    const { result } = renderHook(() => usePersistedSessionEdit(session))

    await result.current({ settings: { temperature: undefined, stream: false }, name: ' Plans ' })
    expect(setPrompt).not.toHaveBeenCalled()
    const headerUpdater = updateHeader.mock.calls[0][1] as (header: SessionHeader) => SessionHeader
    expect(headerUpdater(session)).toEqual({ ...session, name: 'Plans', settings: { topP: 0.9, stream: false } })

    await result.current({ systemPrompt: ' Answer in French. ' })
    expect(updateHeader).toHaveBeenCalledTimes(1)
    expect(setPrompt).toHaveBeenCalledWith('s1', 'Answer in French.')

    await result.current({ name: 'French', systemPrompt: 'Translate.' })
    expect(updateHeader).toHaveBeenCalledTimes(2)
    expect(setPrompt).toHaveBeenLastCalledWith('s1', 'Translate.')
  })

  it('propagates a failed header save to the settings controls', async () => {
    vi.spyOn(rendererApplication.sessions, 'updateSessionHeader').mockRejectedValue(new Error('Disk full'))
    const { result } = renderHook(() => usePersistedSessionEdit(session))
    await expect(result.current({ settings: { stream: false } })).rejects.toThrow('Disk full')
  })
})
