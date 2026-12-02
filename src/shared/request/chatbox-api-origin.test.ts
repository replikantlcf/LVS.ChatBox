import { describe, expect, it } from 'vitest'
import { getChatboxAPIOrigin } from './chatbox-api-origin'

describe('getChatboxAPIOrigin', () => {
  it('always returns the local API origin', () => {
    expect(getChatboxAPIOrigin()).toBe('http://localhost:8002')
  })
})
