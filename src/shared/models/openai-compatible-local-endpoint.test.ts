import { describe, expect, test } from 'vitest'
import { isLocalEndpoint } from './openai-compatible'

describe('isLocalEndpoint', () => {
  test('matches loopback and localhost forms', () => {
    for (const host of [
      'http://localhost',
      'http://localhost:11434/v1',
      'localhost',
      'localhost:11434',
      'http://127.0.0.1',
      'http://127.0.0.1:8080/v1',
      '127.0.0.1',
      'http://0.0.0.0:5000',
      'http://[::1]:11434',
      '::1',
      'http://myhost.local',
      'myhost.local:8000',
    ]) {
      expect(isLocalEndpoint(host), host).toBe(true)
    }
  })

  test('matches private LAN ranges', () => {
    for (const host of [
      'http://10.0.0.5/v1',
      'http://10.255.255.255',
      'http://172.16.0.1',
      'http://172.31.255.255',
      'http://192.168.1.10',
      'http://192.168.255.254:11434/v1',
      '172.20.10.2',
    ]) {
      expect(isLocalEndpoint(host), host).toBe(true)
    }
  })

  test('rejects public and non-address hosts', () => {
    for (const host of [
      'https://api.openai.com/v1',
      'https://openrouter.ai/api/v1',
      'api.example.com',
      'http://8.8.8.8',
      'http://172.15.0.1',
      'http://172.32.0.1',
      'http://192.169.0.1',
      'http://1.2.3.4',
      '',
    ]) {
      expect(isLocalEndpoint(host), host).toBe(false)
    }
  })

  test('ignores trailing path after the host', () => {
    expect(isLocalEndpoint('http://192.168.0.10:11434/v1')).toBe(true)
    expect(isLocalEndpoint('http://8.8.8.8/v1')).toBe(false)
  })
})
