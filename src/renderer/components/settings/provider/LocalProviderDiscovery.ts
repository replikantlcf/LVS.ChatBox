import { fetchRemoteModels } from '@shared/models/openai-compatible'
import { type ProviderModelInfo } from '@shared/types'
import { createModelDependencies } from '@/adapters'

export interface LocalEndpointCandidate {
  /** Human-readable engine name (Ollama, LM Studio, vLLM). */
  label: string
  /** OpenAI-compatible API base used as provider `apiHost`. */
  apiHost: string
  /** `/models` endpoint probed to check if the engine is running. */
  probeUrl: string
}

export const LOCAL_ENDPOINT_CANDIDATES: LocalEndpointCandidate[] = [
  {
    label: 'Ollama',
    apiHost: 'http://localhost:11434/v1',
    probeUrl: 'http://localhost:11434/v1/models',
  },
  {
    label: 'LM Studio',
    apiHost: 'http://localhost:1234/v1',
    probeUrl: 'http://localhost:1234/v1/models',
  },
  {
    label: 'vLLM',
    apiHost: 'http://localhost:8000/v1',
    probeUrl: 'http://localhost:8000/v1/models',
  },
]

export const LOCAL_PROBE_TIMEOUT_MS = 2500

export interface DiscoveredLocalProvider {
  label: string
  apiHost: string
  models: ProviderModelInfo[]
}

/**
 * Probe a single local endpoint for an OpenAI-compatible `/models` list.
 * Returns null when the endpoint is unreachable or has no models.
 */
export async function probeLocalEndpoint(
  candidate: LocalEndpointCandidate,
  timeoutMs: number = LOCAL_PROBE_TIMEOUT_MS
): Promise<DiscoveredLocalProvider | null> {
  try {
    const timedFetch = ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) })) as typeof fetch
    const dependencies = await createModelDependencies()
    const models = await fetchRemoteModels(
      {
        apiHost: candidate.apiHost,
        apiKey: '',
        customFetch: timedFetch,
      },
      dependencies
    )
    if (models.length === 0) return null
    return { label: candidate.label, apiHost: candidate.apiHost, models }
  } catch {
    return null
  }
}

/**
 * Probe all known local endpoints in parallel (each probe is timeout-bounded,
 * so a dead endpoint never blocks the others).
 */
export async function discoverLocalProviders(
  timeoutMs: number = LOCAL_PROBE_TIMEOUT_MS,
  candidates: LocalEndpointCandidate[] = LOCAL_ENDPOINT_CANDIDATES
): Promise<DiscoveredLocalProvider[]> {
  const results = await Promise.all(candidates.map((candidate) => probeLocalEndpoint(candidate, timeoutMs)))
  return results.filter((result): result is DiscoveredLocalProvider => result !== null)
}

export interface LocalConnectionTestResult {
  ok: boolean
  latencyMs: number
  models: ProviderModelInfo[]
  error?: string
}

/**
 * Test a connection to an OpenAI-compatible endpoint: measure latency of the
 * `/models` call and return the model list (with context windows when the
 * endpoint provides them).
 */
export async function testLocalConnection(
  apiHost: string,
  timeoutMs: number = LOCAL_PROBE_TIMEOUT_MS
): Promise<LocalConnectionTestResult> {
  const started = Date.now()
  try {
    const timedFetch = ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) })) as typeof fetch
    const dependencies = await createModelDependencies()
    const models = await fetchRemoteModels(
      {
        apiHost,
        apiKey: '',
        customFetch: timedFetch,
      },
      dependencies
    )
    return { ok: true, latencyMs: Date.now() - started, models }
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      models: [],
      error: error instanceof Error ? error.message : String(error),
    }
  }
}
