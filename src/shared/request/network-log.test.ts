import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearNetworkLog, getNetworkLog, onNetworkLogChange, recordNetworkRequest } from './network-log'

describe('network-log', () => {
  beforeEach(() => {
    clearNetworkLog()
    vi.restoreAllMocks()
  })

  it('records requests and returns them in order', () => {
    recordNetworkRequest({ method: 'GET', url: 'http://a/x', origin: 'http://a', status: 200, ok: true, latencyMs: 5 })
    recordNetworkRequest({ method: 'POST', url: 'http://b/y', origin: 'http://b', status: 201, ok: true, latencyMs: 10 })

    const log = getNetworkLog()
    expect(log).toHaveLength(2)
    expect(log[0].url).toBe('http://a/x')
    expect(log[0].method).toBe('GET')
    expect(log[1].url).toBe('http://b/y')
    expect(log[1].status).toBe(201)
  })

  it('records failures with an error message', () => {
    recordNetworkRequest({ method: 'GET', url: 'http://c', origin: 'http://c', ok: false, latencyMs: 1, error: 'fetch failed' })

    const log = getNetworkLog()
    expect(log[0].ok).toBe(false)
    expect(log[0].status).toBeUndefined()
    expect(log[0].error).toBe('fetch failed')
  })

  it('bounds the log to a maximum number of entries', () => {
    for (let i = 0; i < 250; i++) {
      recordNetworkRequest({ method: 'GET', url: `http://h/${i}`, origin: 'http://h', ok: true, latencyMs: 1 })
    }
    const log = getNetworkLog()
    expect(log.length).toBeLessThanOrEqual(200)
    expect(log[log.length - 1].url).toBe('http://h/249')
  })

  it('notifies subscribers on record and clear', () => {
    const listener = vi.fn()
    const unsubscribe = onNetworkLogChange(listener)

    recordNetworkRequest({ method: 'GET', url: 'http://d', origin: 'http://d', ok: true, latencyMs: 1 })
    expect(listener).toHaveBeenCalledTimes(1)

    clearNetworkLog()
    expect(listener).toHaveBeenCalledTimes(2)
    expect(getNetworkLog()).toHaveLength(0)

    unsubscribe()
    recordNetworkRequest({ method: 'GET', url: 'http://e', origin: 'http://e', ok: true, latencyMs: 1 })
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
