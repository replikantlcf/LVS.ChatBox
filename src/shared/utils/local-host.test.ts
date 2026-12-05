import { describe, expect, it } from 'vitest'
import { hostFromEndpoint, isLocalEndpoint, isLocalHost } from './local-host'

describe('isLocalHost', () => {
  it('accepts loopback, localhost and .local names', () => {
    expect(isLocalHost('localhost')).toBe(true)
    expect(isLocalHost('127.0.0.1')).toBe(true)
    expect(isLocalHost('127.5.6.7')).toBe(true)
    expect(isLocalHost('::1')).toBe(true)
    expect(isLocalHost('myhost.local')).toBe(true)
  })

  it('accepts private LAN ranges only', () => {
    expect(isLocalHost('10.0.0.5')).toBe(true)
    expect(isLocalHost('172.16.0.1')).toBe(true)
    expect(isLocalHost('172.31.255.255')).toBe(true)
    expect(isLocalHost('192.168.1.10')).toBe(true)
    expect(isLocalHost('172.15.0.1')).toBe(false)
    expect(isLocalHost('172.32.0.1')).toBe(false)
    expect(isLocalHost('8.8.8.8')).toBe(false)
    expect(isLocalHost('example.com')).toBe(false)
  })

  it('rejects empty and garbage values', () => {
    expect(isLocalHost('')).toBe(false)
    expect(isLocalHost('   ')).toBe(false)
  })
})

describe('hostFromEndpoint', () => {
  it('extracts the host from full URLs', () => {
    expect(hostFromEndpoint('http://127.0.0.1:11434/v1')).toBe('127.0.0.1')
    expect(hostFromEndpoint('https://api.example.com/v1')).toBe('api.example.com')
    expect(hostFromEndpoint(new URL('http://localhost:8002/x'))).toBe('localhost')
  })

  it('strips the port from bare host:port endpoints', () => {
    expect(hostFromEndpoint('localhost:11434')).toBe('localhost')
    expect(hostFromEndpoint('192.168.1.10:8080')).toBe('192.168.1.10')
  })

  it('returns an empty string when nothing usable remains', () => {
    expect(hostFromEndpoint('')).toBe('')
    expect(hostFromEndpoint('   ')).toBe('')
  })
})

describe('isLocalEndpoint', () => {
  it('classifies URLs and bare endpoints alike', () => {
    expect(isLocalEndpoint('http://127.0.0.1:11434/v1')).toBe(true)
    expect(isLocalEndpoint('localhost:11434')).toBe(true)
    expect(isLocalEndpoint('http://localhost:8002/api')).toBe(true)
    expect(isLocalEndpoint('https://api.openai.com/v1')).toBe(false)
    expect(isLocalEndpoint('http://8.8.8.8/x')).toBe(false)
  })
})
