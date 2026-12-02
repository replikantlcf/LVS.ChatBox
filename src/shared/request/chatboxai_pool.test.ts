import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getChatboxAPIOrigin } from './chatbox-api-origin'
import {
  isChatboxAPI,
  reportChatboxAPINetworkError,
  resetChatboxAPIOriginProbingForTest,
  startChatboxAPIOriginProbing,
} from './chatboxai_pool'

const LOCAL_ORIGIN = 'http://127.0.0.1'
const LOCAL_API_ORIGIN = 'http://localhost:8002'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  resetChatboxAPIOriginProbingForTest()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('privacy contract: API origins', () => {
  it('always returns the local API origin', () => {
    expect(getChatboxAPIOrigin()).toBe(LOCAL_API_ORIGIN)
  })

  it('classifies only local origins as Chatbox API', () => {
    expect(isChatboxAPI(`${LOCAL_ORIGIN}/api/user`)).toBe(true)
    expect(isChatboxAPI(`${LOCAL_API_ORIGIN}/api/user`)).toBe(true)
    expect(isChatboxAPI(new URL(`${LOCAL_ORIGIN}/api/user`))).toBe(true)
    expect(isChatboxAPI('https://api.chatboxai.app/api/user')).toBe(false)
    expect(isChatboxAPI('https://api.chatboxai.app.example.org/api/user')).toBe(false)
    expect(isChatboxAPI('not a url')).toBe(false)
  })

  it('never probes external origins when the environment override is active', async () => {
    vi.stubEnv('USE_LOCAL_API', '1')
    const fetchMock = vi.fn()
    startChatboxAPIOriginProbing({ fetch: fetchMock })
    reportChatboxAPINetworkError()
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000)

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('only probes the local origin when no override is active', async () => {
    const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(
      async () => new Response(JSON.stringify({ data: { api_origins: [LOCAL_ORIGIN] } }), { status: 200 })
    )
    startChatboxAPIOriginProbing({ fetch: fetchMock })
    await vi.advanceTimersByTimeAsync(60_000)

    const probed = fetchMock.mock.calls.map(([url]) => new URL(String(url)).origin)
    expect(new Set(probed)).toEqual(new Set([LOCAL_ORIGIN]))
  })
})
