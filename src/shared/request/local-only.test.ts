import { afterEach, describe, expect, test, vi } from 'vitest'
import { enforceLocalOnly, isAllowedLocalOrigin, isLocalHost, isLocalOnlyEnabled, setLocalOnlyPolicy } from './local-only'

afterEach(() => {
  setLocalOnlyPolicy({ enabled: false, allowedHosts: [] })
})

describe('isLocalHost', () => {
  test('matches loopback, localhost, .local and private LAN', () => {
    for (const host of ['localhost', '127.0.0.1', '0.0.0.0', '::1', 'mydev.local', '10.1.2.3', '172.16.0.1', '192.168.1.5']) {
      expect(isLocalHost(host), host).toBe(true)
    }
  })

  test('rejects public hosts', () => {
    for (const host of ['example.com', '8.8.8.8', '172.15.0.1', '172.32.0.1', '192.169.0.1']) {
      expect(isLocalHost(host), host).toBe(false)
    }
  })
})

describe('isAllowedLocalOrigin', () => {
  test('allows local endpoints without allow-list', () => {
    for (const url of ['http://localhost:11434/v1', 'http://127.0.0.1:8000', 'http://192.168.0.10:11434/v1', 'http://[::1]:5000']) {
      expect(isAllowedLocalOrigin(url, []), url).toBe(true)
    }
  })

  test('allows allow-listed hosts (case/port independent)', () => {
    expect(isAllowedLocalOrigin('https://Example.COM:8443/api', ['example.com'])).toBe(true)
    expect(isAllowedLocalOrigin('http://api.internal', ['api.internal'])).toBe(true)
  })

  test('blocks non-local hosts not in allow-list', () => {
    expect(isAllowedLocalOrigin('https://api.openai.com/v1', ['example.com'])).toBe(false)
  })
})

describe('isLocalOnlyEnabled', () => {
  test('reflects the active policy', () => {
    expect(isLocalOnlyEnabled()).toBe(false)
    setLocalOnlyPolicy({ enabled: true, allowedHosts: [] })
    expect(isLocalOnlyEnabled()).toBe(true)
  })
})

describe('enforceLocalOnly', () => {
  test('does nothing when policy is disabled', () => {
    expect(enforceLocalOnly('https://api.openai.com/v1')).toBe('https://api.openai.com/v1')
  })

  test('allows local and allow-listed origins when enabled', () => {
    setLocalOnlyPolicy({ enabled: true, allowedHosts: ['mylan.example'] })
    expect(enforceLocalOnly('http://127.0.0.1:11434/v1')).toBe('http://127.0.0.1:11434/v1')
    expect(enforceLocalOnly('https://mylan.example/api')).toBe('https://mylan.example/api')
  })

  test('blocks and logs non-local origins when enabled', () => {
    setLocalOnlyPolicy({ enabled: true, allowedHosts: [] })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => enforceLocalOnly('https://api.openai.com/v1')).toThrowError(/Local-only mode/)
    expect(warn).toHaveBeenCalled()
  })
})
