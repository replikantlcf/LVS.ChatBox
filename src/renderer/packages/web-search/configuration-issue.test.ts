import { describe, expect, it } from 'vitest'
import { getWebSearchConfigurationIssue, type WebSearchReadinessSettings } from './configuration-issue'

function readiness(
  webSearch: WebSearchReadinessSettings['extension']['webSearch'],
  overrides: Omit<Partial<WebSearchReadinessSettings>, 'extension'> = {}
): WebSearchReadinessSettings {
  return { extension: { webSearch }, ...overrides }
}

describe('getWebSearchConfigurationIssue', () => {
  it('no configuration needed for keyless providers', () => {
    expect(getWebSearchConfigurationIssue(readiness({ provider: 'bing' }))).toBeNull()
    expect(getWebSearchConfigurationIssue(readiness({ provider: 'duckduckgo' }))).toBeNull()
  })

  it('reports missing third-party provider configuration', () => {
    expect(getWebSearchConfigurationIssue(readiness({ provider: 'tavily' }))).toBe('tavily-api-key')
    expect(getWebSearchConfigurationIssue(readiness({ provider: 'bocha' }))).toBe('bocha-api-key')
    expect(getWebSearchConfigurationIssue(readiness({ provider: 'querit' }))).toBe('querit-api-key')
    expect(getWebSearchConfigurationIssue(readiness({ provider: 'searxng', searxngBaseUrl: '  ' }))).toBe(
      'searxng-instance'
    )
    expect(getWebSearchConfigurationIssue(readiness({ provider: 'tavily', tavilyApiKey: 'tavily-key' }))).toBeNull()
  })

  it('uses the DeepSeek model provider key for DeepSeek search', () => {
    expect(getWebSearchConfigurationIssue(readiness({ provider: 'deepseek' }))).toBe('deepseek-api-key')
    expect(
      getWebSearchConfigurationIssue(readiness({ provider: 'deepseek' }, { providers: { deepseek: { apiKey: '  ' } } }))
    ).toBe('deepseek-api-key')
    expect(
      getWebSearchConfigurationIssue(
        readiness({ provider: 'deepseek' }, { providers: { deepseek: { apiKey: 'model-key' } } })
      )
    ).toBeNull()
  })

  it('checks a provider other than the selected one', () => {
    const settings = readiness({ provider: 'bing' }, { providers: { deepseek: { apiKey: 'model-key' } } })
    expect(getWebSearchConfigurationIssue(settings, 'deepseek')).toBeNull()
    expect(getWebSearchConfigurationIssue(settings, 'tavily')).toBe('tavily-api-key')
  })
})
