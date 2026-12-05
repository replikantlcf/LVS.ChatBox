import { describe, expect, it } from 'vitest'
import { getChatboxAPIOrigin } from './chatbox-api-origin'
import { isChatboxAPI, reportChatboxAPINetworkError } from './chatboxai_pool'

const LOCAL_ORIGIN = 'http://127.0.0.1'
const LOCAL_API_ORIGIN = 'http://localhost:8002'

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

  it('never probes: network error reporting is a no-op', () => {
    expect(() => reportChatboxAPINetworkError()).not.toThrow()
  })
})
