import { beforeEach, describe, expect, it, vi } from 'vitest'

const { ofetchMock } = vi.hoisted(() => ({
  ofetchMock: vi.fn(),
}))

vi.mock('ofetch', () => ({
  ofetch: ofetchMock,
}))

import { event } from './analystic-node'

// [privacy-patch] Contract: main-process analytics must never open a network connection.
describe('main-process analytics (privacy contract)', () => {
  beforeEach(() => {
    ofetchMock.mockReset()
  })

  it('event() does not trigger any network request', async () => {
    await event('app_open', { session_id: 123 })
    expect(ofetchMock).not.toHaveBeenCalled()
  })

  it('returns null so callers can .catch() without a response', async () => {
    expect(await event('send_message')).toBeNull()
  })
})
