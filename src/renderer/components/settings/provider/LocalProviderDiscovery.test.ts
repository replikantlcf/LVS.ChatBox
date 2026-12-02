import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LOCAL_ENDPOINT_CANDIDATES,
  discoverLocalProviders,
  probeLocalEndpoint,
  testLocalConnection,
} from './LocalProviderDiscovery'

vi.mock('@/adapters', () => ({
  createModelDependencies: vi.fn().mockResolvedValue({}),
}))

function modelsResponse(models: { id: string }[]) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ object: 'list', data: models }),
  }
}

describe('LocalProviderDiscovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('discovers a running local endpoint and maps its models with tool_use', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes('11434')) return modelsResponse([{ id: 'llama3.1:8b' }])
      throw new TypeError('fetch failed')
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await discoverLocalProviders(2500)

    expect(result).toHaveLength(1)
    expect(result[0].label).toBe('Ollama')
    expect(result[0].apiHost).toBe('http://localhost:11434/v1')
    expect(result[0].models).toEqual([{ modelId: 'llama3.1:8b', type: 'chat', capabilities: ['tool_use'] }])
  })

  it('returns an empty list when no endpoint is reachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))

    const result = await discoverLocalProviders(2500)

    expect(result).toEqual([])
  })

  it('ignores endpoints that report no models', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => modelsResponse([])))

    const result = await probeLocalEndpoint(LOCAL_ENDPOINT_CANDIDATES[0])

    expect(result).toBeNull()
  })

  it('treats aborted (timed-out) probes as unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('The operation was aborted', 'AbortError')))

    const result = await probeLocalEndpoint(LOCAL_ENDPOINT_CANDIDATES[1])

    expect(result).toBeNull()
  })

  it('testLocalConnection returns latency and models for a reachable endpoint', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        modelsResponse([
          { id: 'llama3.1:8b' },
          { id: 'qwen2.5:7b' },
        ])
      )
    )

    const result = await testLocalConnection('http://localhost:11434/v1')

    expect(result.ok).toBe(true)
    expect(result.latencyMs).toBeGreaterThanOrEqual(0)
    expect(result.models).toHaveLength(2)
    expect(result.models[0]).toEqual({ modelId: 'llama3.1:8b', type: 'chat', capabilities: ['tool_use'] })
  })

  it('testLocalConnection surfaces the error for an unreachable endpoint', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))

    const result = await testLocalConnection('http://localhost:11434/v1')

    expect(result.ok).toBe(false)
    expect(result.models).toEqual([])
    expect(result.error).toBeTruthy()
  })
})
