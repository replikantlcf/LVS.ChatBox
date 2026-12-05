/**
 * Single source of truth for "is this endpoint on the local machine / private LAN?"
 * Used by the local-only policy, the proxy bypass and local-model heuristics so the
 * three call sites can never drift apart.
 */

/** Normalize a host: lowercase, trim, strip IPv6 brackets. */
export function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/^\[|\]$/g, '')
}

/**
 * True when the host is the local machine (loopback/localhost/.local) or a private
 * LAN address. Loopback is matched as a whole 127.0.0.0/8 so every loopback octet
 * stays local.
 */
export function isLocalHost(host: string): boolean {
  const h = normalizeHost(host)
  if (!h) return false
  if (h === 'localhost' || h.endsWith('.local') || h === '::1') return true
  if (h.startsWith('127.') || h === '0.0.0.0') return true
  const octets = h.split('.').map(Number)
  if (octets.length === 4 && octets.every((n) => Number.isInteger(n))) {
    if (octets[0] === 10) return true
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true
    if (octets[0] === 192 && octets[1] === 168) return true
  }
  return false
}

/**
 * Extract the host (no port, no brackets) from a URL string, a URL object, or a
 * bare "host:port" endpoint; returns '' when nothing usable remains.
 */
export function hostFromEndpoint(input: string | URL): string {
  if (input instanceof URL) return normalizeHost(input.hostname)
  const raw = String(input).trim()
  if (!raw) return ''
  // Only parse as a URL when a scheme is present: "localhost:11434" would parse
  // as scheme "localhost:" with host "11434" otherwise.
  if (raw.includes('://')) {
    try {
      const host = new URL(raw).hostname
      if (host) return normalizeHost(host)
    } catch {
      // fall through to the bare-endpoint handling
    }
  }
  let host = raw.replace(/^https?:\/\//, '').split('/')[0]
  if (host.startsWith('[')) {
    // Bracketed IPv6, optional ":port" after the closing bracket.
    host = host.slice(0, host.indexOf(']') + 1)
    return normalizeHost(host)
  }
  const colons = (host.match(/:/g) ?? []).length
  if (colons === 1) {
    // Bare "host:port"; drop the port. Two or more colons mean a bare IPv6 literal.
    host = host.split(':')[0]
  }
  return normalizeHost(host)
}

/** True when the endpoint (URL, URL object, or "host:port") targets a local host. */
export function isLocalEndpoint(input: string | URL): boolean {
  return isLocalHost(hostFromEndpoint(input))
}
