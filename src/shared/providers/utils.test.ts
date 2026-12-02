import { describe, expect, test } from 'vitest'
import { resolveModelEndpoints } from './utils'

describe('resolveModelEndpoints', () => {
  test('returns the provider host when no override or fallbacks', () => {
    expect(resolveModelEndpoints({ apiHost: undefined }, { apiHost: 'http://host:11434/v1' })).toEqual([
      'http://host:11434/v1',
    ])
  })

  test('prefers the per-model override over the provider host', () => {
    expect(
      resolveModelEndpoints({ apiHost: 'http://model-host:8000/v1' }, { apiHost: 'http://host:11434/v1' })
    ).toEqual(['http://model-host:8000/v1', 'http://host:11434/v1'])
  })

  test('appends fallbacks after the primary host', () => {
    expect(
      resolveModelEndpoints(
        { apiHost: undefined },
        { apiHost: 'http://primary', fallbackApiHosts: ['http://fallback-1', 'http://fallback-2'] }
      )
    ).toEqual(['http://primary', 'http://fallback-1', 'http://fallback-2'])
  })

  test('dedupes by case-insensitive host and drops blank entries', () => {
    expect(
      resolveModelEndpoints(
        { apiHost: 'HTTP://SAME' },
        { apiHost: 'http://same', fallbackApiHosts: ['', '  ', 'http://other'] }
      )
    ).toEqual(['HTTP://SAME', 'http://other'])
  })

  test('returns an empty list when nothing is configured', () => {
    expect(resolveModelEndpoints(undefined, undefined)).toEqual([])
    expect(resolveModelEndpoints({ apiHost: '   ' }, { apiHost: '', fallbackApiHosts: [] })).toEqual([])
  })
})
