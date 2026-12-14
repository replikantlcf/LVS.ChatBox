import { beforeEach, describe, expect, it, vi } from 'vitest'

const ofetchMock = vi.hoisted(() => vi.fn())

vi.mock('ofetch', () => ({ ofetch: ofetchMock }))
vi.mock('@/platform', () => ({
  default: {
    type: 'web',
    getPlatform: vi.fn().mockResolvedValue('web'),
    getVersion: vi.fn().mockResolvedValue('web'),
  },
}))
vi.mock('@/stores/authInfoStore', () => ({
  authInfoStore: {
    getState: () => ({ getTokens: () => null }),
  },
}))

import { getNextClientNotification } from './remote'

describe('getNextClientNotification', () => {
  beforeEach(() => ofetchMock.mockReset())

  // [privacy-patch] the client notification feed is disabled in the local-first build.
  it('is a no-op: resolves to null without making any network call', async () => {
    await expect(
      getNextClientNotification({
        locale: 'zh-Hant',
        displayed_batch_ids: ['018f6f6e-7c8f-7b0e-a3f2-2f6e1bf6dc40'],
      })
    ).resolves.toBeNull()

    expect(ofetchMock).not.toHaveBeenCalled()
  })
})
