/**
 * Local-only ("airplane") mode: when enabled, network requests are restricted to
 * local endpoints (loopback / private LAN) plus a user-configured host allow-list.
 * Any other origin is blocked (and logged) before it reaches the network.
 *
 * The policy is set once at boot by the main process and the renderer, and read
 * lazily on every request so a runtime setting change takes effect without a
 * restart.
 */

export interface LocalOnlyPolicy {
  enabled: boolean
  allowedHosts: string[]
}

let policy: LocalOnlyPolicy = { enabled: false, allowedHosts: [] }

export function setLocalOnlyPolicy(next: LocalOnlyPolicy): void {
  policy = next
}

export function getLocalOnlyPolicy(): LocalOnlyPolicy {
  return policy
}

/**
 * True when local-only mode is active. Vendor endpoints (model manifest, RAG
 * config, remote web search) should be skipped outright so they do not fire and
 * surface as blocked/failed requests in the logs.
 */
export function isLocalOnlyEnabled(): boolean {
  return policy.enabled
}

function resolveUrlString(url: RequestInfo | URL): string {
  if (typeof url === 'string') return url
  if (url instanceof URL) return url.toString()
  if (typeof Request !== 'undefined' && url instanceof Request) return url.url
  return String(url)
}

function extractHost(raw: string): string {
  try {
    return new URL(raw).hostname
  } catch {
    // Non-URL form such as "host:11434"; strip scheme/port and keep IPv6 brackets.
    return raw.replace(/^https?:\/\//, '').split('/')[0]
  }
}

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/^\[|\]$/g, '')
}

/** True when the host is the local machine or a private LAN address. */
export function isLocalHost(host: string): boolean {
  const h = normalizeHost(host)
  if (!h) return false
  if (h === 'localhost' || h.endsWith('.local') || h === '::1') return true
  if (h === '127.0.0.1' || h === '0.0.0.0') return true
  const octets = h.split('.').map(Number)
  if (octets.length === 4 && octets.every((n) => Number.isInteger(n))) {
    if (octets[0] === 10) return true
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true
    if (octets[0] === 192 && octets[1] === 168) return true
  }
  return false
}

/** True when the request URL targets a local host or one of the allowed hosts. */
export function isAllowedLocalOrigin(url: RequestInfo | URL, allowedHosts: string[]): boolean {
  const host = normalizeHost(extractHost(resolveUrlString(url)))
  if (!host) return false
  if (isLocalHost(host)) return true
  const allowed = new Set(allowedHosts.map((h) => normalizeHost(h)).filter(Boolean))
  return allowed.has(host)
}

/**
 * Enforce the active local-only policy. Returns the URL string when allowed;
 * throws (and logs) when the request would leave the local allow-list.
 */
export function enforceLocalOnly(url: RequestInfo | URL): string {
  if (!policy.enabled) return resolveUrlString(url)
  const str = resolveUrlString(url)
  if (isAllowedLocalOrigin(str, policy.allowedHosts)) return str
  console.warn(`[local-only] blocked non-local request: ${str}`)
  throw new Error(`Local-only mode: request to "${str}" is blocked.`)
}
