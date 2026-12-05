import type { AbortSignalLike } from '../types/adapters'
import { ModelProviderEnum } from '../types/provider'

type NativeFetchInit = NonNullable<Parameters<typeof fetch>[1]>
type NativeFetch = (input: string, init?: NativeFetchInit) => Promise<Response>

/**
 * Native-safe web search for the RN mobile shell.
 *
 * Uses JSON HTTP APIs only (no DOMParser/HTML scraping), so it runs on React
 * Native `fetch`. Tavily is the first provider; `apiHost` is injectable so the
 * Android emulator can verify against a local mock without credentials.
 */

export interface NativeWebSearchResultItem {
  title: string
  link: string
  snippet: string
}

/** Same provider set the renderer's Web Search settings expose. */
export type NativeWebSearchProvider = 'bing' | 'duckduckgo' | 'deepseek' | 'tavily' | 'bocha' | 'querit' | 'searxng'

export const nativeWebSearchProviderOptions: Array<{ id: NativeWebSearchProvider; label: string }> = [
  { id: 'bing', label: 'Bing Search' },
  { id: 'duckduckgo', label: 'DuckDuckGo' },
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'tavily', label: 'Tavily' },
  { id: 'bocha', label: 'BoCha' },
  { id: 'querit', label: 'Querit' },
  { id: 'searxng', label: 'SearXNG' },
]

export interface NativeWebSearchSettings {
  enabled?: boolean
  provider: NativeWebSearchProvider
  apiKey: string
  apiHost: string
}

// Web parity (defaults.ts extension.webSearch.provider): Bing is the default.
export const defaultNativeWebSearchSettings: NativeWebSearchSettings = {
  provider: 'bing',
  apiKey: '',
  apiHost: '',
}

export function normalizeNativeWebSearchSettings(
  settings: Partial<NativeWebSearchSettings> | undefined
): NativeWebSearchSettings {
  const provider = nativeWebSearchProviderOptions.some((option) => option.id === settings?.provider)
    ? (settings?.provider as NativeWebSearchProvider)
    : defaultNativeWebSearchSettings.provider
  return {
    enabled: settings?.enabled,
    provider,
    apiKey: settings?.apiKey ?? '',
    apiHost: settings?.apiHost ?? '',
  }
}

export interface NativeWebSearchOptions {
  provider?: NativeWebSearchProvider
  apiKey?: string
  apiHost?: string
  signal?: AbortSignalLike
  fetchFn?: NativeFetch
  maxResults?: number
  /** Querit-only knobs (renderer settings webSearch.queritMaxResults / queritTimeRange). */
  queritTimeRange?: string | null
}

const TAVILY_DEFAULT_HOST = 'https://api.tavily.com'
const DEFAULT_MAX_RESULTS = 8
/** DeepSeek search accepts queries of at most 128 characters. */
const DEEPSEEK_MAX_QUERY_LENGTH = 128
/** DeepSeek fetch accepts URLs of at most 8192 characters. */
const DEEPSEEK_MAX_FETCH_URL_LENGTH = 8192

interface TavilyResponseItem {
  title?: string
  url?: string
  content?: string
}

/** The parts of the settings that hold the API keys of key-authenticated search providers. */
export interface NativeWebSearchCredentialSources {
  extension: { webSearch: { tavilyApiKey?: string; bochaApiKey?: string; queritApiKey?: string } }
  providers?: Readonly<Record<string, { apiKey?: string } | undefined>>
}

/**
 * Resolves the API key a search provider authenticates with. DeepSeek search
 * shares the DeepSeek model provider key; the other providers keep their own
 * key in the web search settings.
 */
export function resolveNativeWebSearchApiKey(
  sources: NativeWebSearchCredentialSources,
  provider: NativeWebSearchProvider
): string {
  switch (provider) {
    case 'deepseek':
      return sources.providers?.[ModelProviderEnum.DeepSeek]?.apiKey ?? ''
    case 'tavily':
      return sources.extension.webSearch.tavilyApiKey ?? ''
    case 'bocha':
      return sources.extension.webSearch.bochaApiKey ?? ''
    case 'querit':
      return sources.extension.webSearch.queritApiKey ?? ''
    default:
      return ''
  }
}

export function getNativeWebSearchProviderLabel(provider: NativeWebSearchProvider): string {
  return nativeWebSearchProviderOptions.find((option) => option.id === provider)?.label ?? provider
}

export function hasNativeWebSearchConfiguration(
  settings: Pick<NativeWebSearchSettings, 'provider' | 'apiKey'> & Partial<Pick<NativeWebSearchSettings, 'apiHost'>>
): boolean {
  if (
    settings.provider === 'deepseek' ||
    settings.provider === 'tavily' ||
    settings.provider === 'bocha' ||
    settings.provider === 'querit'
  ) {
    return Boolean(settings.apiKey.trim())
  }
  if (settings.provider === 'searxng') return Boolean(settings.apiHost?.trim())
  return true // bing and duckduckgo need no credentials
}

export async function searchNativeWeb(
  query: string,
  options: NativeWebSearchOptions
): Promise<NativeWebSearchResultItem[]> {
  const provider = options.provider ?? 'tavily'
  if (provider === 'deepseek') return searchNativeDeepSeek(query, options)
  if (provider === 'bing') return searchNativeBing(query, options)
  if (provider === 'duckduckgo') return searchNativeDuckDuckGo(query, options)
  if (provider === 'bocha') return searchNativeBocha(query, options)
  if (provider === 'querit') return searchNativeQuerit(query, options)
  if (provider === 'searxng') return searchNativeSearxng(query, options)
  return searchNativeTavily(query, options)
}

interface SearxngResponseItem {
  title?: unknown
  url?: unknown
  content?: unknown
  snippet?: unknown
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

async function searchNativeSearxng(
  query: string,
  options: NativeWebSearchOptions
): Promise<NativeWebSearchResultItem[]> {
  const fetchFn = options.fetchFn ?? fetch
  const host = (options.apiHost?.trim() ?? '').replace(/\/+$/, '')
  if (!host) throw new Error('SearXNG instance URL is required')

  const response = await fetchFn(`${host}/search?q=${encodeURIComponent(query)}&format=json`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: options.signal as NativeFetchInit['signal'],
  } as NativeFetchInit)
  if (!response.ok) throw new Error(`SearXNG search failed with status ${response.status}`)

  const payload = (await response.json()) as { results?: unknown }
  if (!Array.isArray(payload.results)) throw new Error('SearXNG returned an invalid JSON search response')
  return payload.results
    .filter((item): item is SearxngResponseItem => typeof item === 'object' && item !== null)
    .map((item) => {
      const title = nonEmptyString(item.title)
      const link = nonEmptyString(item.url)
      if (!title || !link) return null
      return {
        title,
        link,
        snippet: nonEmptyString(item.content) ?? nonEmptyString(item.snippet) ?? '',
      }
    })
    .filter((item): item is NativeWebSearchResultItem => item !== null)
}

// BoCha and Querit are plain JSON APIs, shared verbatim with the renderer
// provider shells (packages/web-search/bocha.ts, querit.ts).

interface BochaResponse {
  code?: number | string
  msg?: string | null
  message?: string | null
  data?: { webPages?: { value?: Array<{ name: string; url: string; summary?: string; snippet?: string }> } }
  webPages?: { value?: Array<{ name: string; url: string; summary?: string; snippet?: string }> }
}

const BOCHA_ENDPOINTS = ['https://api.bocha.cn/v1/web-search', 'https://api.bochaai.com/v1/web-search']

async function searchNativeBocha(query: string, options: NativeWebSearchOptions): Promise<NativeWebSearchResultItem[]> {
  const fetchFn = options.fetchFn ?? fetch
  let payload: BochaResponse | undefined
  let lastError: unknown

  for (const endpoint of BOCHA_ENDPOINTS) {
    try {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${options.apiKey ?? ''}`,
        },
        body: JSON.stringify({ query, freshness: 'noLimit', summary: true, count: 10 }),
        signal: options.signal as NativeFetchInit['signal'],
      } as NativeFetchInit)
      if (!response.ok) {
        lastError = new Error(`BoCha API error: ${response.status}`)
        continue
      }
      const res = (await response.json()) as BochaResponse
      const responseCode = Number(res.code)
      if (!Number.isNaN(responseCode) && responseCode !== 200) {
        lastError = new Error(res.msg || res.message || `BoCha API error: ${res.code}`)
        continue
      }
      if ((res.code ?? null) !== null && Number.isNaN(responseCode)) {
        lastError = new Error(res.msg || res.message || `BoCha API error: ${res.code}`)
        continue
      }
      const results = res.data?.webPages?.value ?? res.webPages?.value
      if (!Array.isArray(results)) {
        lastError = new Error('BoCha API malformed payload: webPages.value is not an array')
        continue
      }
      payload = res
      break
    } catch (error) {
      lastError = error
    }
  }

  if (!payload) {
    throw lastError || new Error('BoCha API request failed on all endpoints')
  }

  const results = payload.data?.webPages?.value || payload.webPages?.value || []
  return results.map((result) => ({
    title: result.name,
    link: result.url,
    snippet: result.summary || result.snippet || '',
  }))
}

export const QUERIT_SEARCH_URL = 'https://api.querit.ai/v1/search'

async function searchNativeQuerit(
  query: string,
  options: NativeWebSearchOptions
): Promise<NativeWebSearchResultItem[]> {
  const fetchFn = options.fetchFn ?? fetch
  const timeRange = options.queritTimeRange === 'none' ? null : (options.queritTimeRange ?? null)
  const body: { query: string; count: number; filters?: { timeRange: { date: string } } } = {
    query,
    count: options.maxResults ?? 5,
  }
  if (timeRange) {
    body.filters = { timeRange: { date: timeRange } }
  }

  const response = await fetchFn(QUERIT_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.apiKey ?? ''}`,
    },
    body: JSON.stringify(body),
    signal: options.signal as NativeFetchInit['signal'],
  } as NativeFetchInit)
  if (!response.ok) {
    throw new Error(`Querit search failed with status ${response.status}`)
  }
  const payload = (await response.json()) as {
    error_code?: number
    error?: unknown
    results?: { result?: Array<{ title: string; url: string; snippet: string }> }
  }
  if (payload.error_code !== 200) {
    // Keep the renderer's diagnostic: an HTTP 200 with a business error_code
    // (e.g. invalid/expired key) otherwise yields zero results with no trace.
    console.error('Querit search API error:', payload.error_code, payload.error)
    return []
  }
  if (!payload.results?.result || !Array.isArray(payload.results.result)) {
    return []
  }
  return payload.results.result.map((result) => ({
    title: result.title,
    link: result.url,
    snippet: result.snippet,
  }))
}

async function searchNativeTavily(
  query: string,
  options: NativeWebSearchOptions
): Promise<NativeWebSearchResultItem[]> {
  const fetchFn = options.fetchFn ?? fetch
  const host = (options.apiHost?.trim() || TAVILY_DEFAULT_HOST).replace(/\/+$/, '')
  // Cap is opt-in: the renderer Tavily provider passes no maxResults, preserving the
  // pre-extraction behavior of returning every result Tavily sent (its own server-side
  // default). Native callers can pass maxResults to bound both request and response.
  const maxResults = options.maxResults

  const body: {
    query: string
    search_depth: string
    include_domains: string[]
    exclude_domains: string[]
    max_results?: number
  } = {
    query,
    search_depth: 'basic',
    include_domains: [],
    exclude_domains: [],
  }
  if (maxResults !== undefined) {
    body.max_results = maxResults
  }

  const response = await fetchFn(`${host}/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.apiKey ?? ''}`,
    },
    body: JSON.stringify(body),
    signal: options.signal as NativeFetchInit['signal'],
  } as NativeFetchInit)
  if (!response.ok) {
    throw new Error(`Web search failed with status ${response.status}`)
  }

  const payload = (await response.json()) as { results?: TavilyResponseItem[] }
  const results = Array.isArray(payload.results) ? payload.results : []
  // No link filtering: matches the old renderer Tavily provider, which returned every
  // result Tavily sent (link-less items included) for the model to use.
  const items = results.map((item) => ({
    title: item.title ?? '',
    link: item.url ?? '',
    snippet: item.content ?? '',
  }))
  return maxResults !== undefined ? items.slice(0, maxResults) : items
}

/**
 * DuckDuckGo HTML SERP search — the renderer's DuckDuckGoSearch port for the native
 * shell (React Native has no DOMParser, so results are extracted with tolerant regexes).
 */
async function searchNativeDuckDuckGo(
  query: string,
  options: NativeWebSearchOptions
): Promise<NativeWebSearchResultItem[]> {
  const fetchFn = options.fetchFn ?? fetch
  const maxResults = options.maxResults ?? DEFAULT_MAX_RESULTS
  const response = await fetchFn('https://html.duckduckgo.com/html/', {
    method: 'POST',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    body: new URLSearchParams({ q: query, df: 'y' }).toString(),
    signal: options.signal as NativeFetchInit['signal'],
  } as NativeFetchInit)
  if (!response.ok) {
    throw new Error(`Web search failed with status ${response.status}`)
  }
  const html = await response.text()
  return extractDuckDuckGoResults(html).slice(0, maxResults)
}

export function extractDuckDuckGoResults(html: string): NativeWebSearchResultItem[] {
  const items: NativeWebSearchResultItem[] = []
  for (const block of html.split(/results_links/i).slice(1)) {
    const anchor = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block)
    if (!anchor) continue
    const link = decodeDuckDuckGoLink(anchor[1])
    const title = decodeHtmlEntities(stripTags(anchor[2])).trim()
    if (!link || !title) continue
    const snippetMatch = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/.exec(block)
    const snippet = snippetMatch ? decodeHtmlEntities(stripTags(snippetMatch[1])).trim() : ''
    items.push({ title, link, snippet })
  }
  return items
}

/** DuckDuckGo SERP links are `//duckduckgo.com/l/?uddg=<target>` redirects; unwrap them. */
export function decodeDuckDuckGoLink(href: string): string {
  if (!href) return href
  if (href.startsWith('//')) href = `https:${href}`
  if (!href.includes('uddg=')) return href
  try {
    const url = new URL(href)
    const uddg = url.searchParams.get('uddg')
    if (uddg) return decodeURIComponent(uddg)
  } catch {}
  return href
}

/**
 * Bing SERP search — the renderer's BingSearch port. React Native has no
 * DOMParser, so the `li.b_algo` items are extracted with tolerant regexes.
 */
async function searchNativeBing(query: string, options: NativeWebSearchOptions): Promise<NativeWebSearchResultItem[]> {
  const fetchFn = options.fetchFn ?? fetch
  const maxResults = options.maxResults ?? DEFAULT_MAX_RESULTS
  const response = await fetchFn(`https://www.bing.com/search?q=${encodeURIComponent(query)}`, {
    method: 'GET',
    headers: {
      // Bing serves an empty JS shell to non-browser clients (okhttp/CFNetwork),
      // so present a desktop browser. Results are still best-effort.
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: options.signal as NativeFetchInit['signal'],
  } as NativeFetchInit)
  if (!response.ok) {
    throw new Error(`Web search failed with status ${response.status}`)
  }
  const html = await response.text()
  return extractBingResults(html).slice(0, maxResults)
}

export function extractBingResults(html: string): NativeWebSearchResultItem[] {
  const items: NativeWebSearchResultItem[] = []
  const liPattern = /<li class="b_algo[^"]*"[\s\S]*?(?=<li class="b_algo|<\/ol>|$)/g
  for (const block of html.match(liPattern) ?? []) {
    const anchor = /<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block)
    if (!anchor) continue
    const link = decodeHtmlEntities(anchor[1])
    const title = decodeHtmlEntities(stripTags(anchor[2])).trim()
    if (!link || !title) continue
    const snippetMatch =
      /<p class="b_lineclamp[^"]*"[^>]*>([\s\S]*?)<\/p>/.exec(block) ??
      /<div class="b_caption"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/.exec(block)
    const snippet = snippetMatch ? decodeHtmlEntities(stripTags(snippetMatch[1])).trim() : ''
    items.push({ title, link, snippet })
  }
  return items
}

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, '')
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

export function formatNativeWebSearchContext(query: string, items: NativeWebSearchResultItem[]): string {
  if (items.length === 0) return ''
  const entries = items
    .map((item, index) => `${index + 1}. ${item.title}\n${item.link}\n${item.snippet}`.trim())
    .join('\n\n')
  return [
    '<WEB_SEARCH_RESULTS>',
    `The following are web search results for the query: ${query}`,
    'Use them to ground your answer and cite sources by their URLs when relevant.',
    '',
    entries,
    '</WEB_SEARCH_RESULTS>',
  ].join('\n')
}

async function searchNativeDeepSeek(
  query: string,
  options: NativeWebSearchOptions
): Promise<NativeWebSearchResultItem[]> {
  const normalizedQuery = Array.from(query.trim()).slice(0, DEEPSEEK_MAX_QUERY_LENGTH).join('')
  if (!normalizedQuery) throw new Error('DeepSeek search query is empty')
  const apiKey = options.apiKey?.trim()
  if (!apiKey) throw new Error('DeepSeek API key is required')
  const response = await (options.fetchFn ?? fetch)('https://api.deepseek.com/v1/tools/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ query: normalizedQuery, count: options.maxResults ?? DEFAULT_MAX_RESULTS }),
    signal: options.signal as NativeFetchInit['signal'],
  })
  const payload = (await response.json().catch(() => null)) as {
    results?: unknown
    error?: { message?: unknown }
  } | null
  if (!response.ok) {
    const detail = nonEmptyString(payload?.error?.message)
    throw new Error(`DeepSeek search failed with status ${response.status}${detail ? `: ${detail}` : ''}`)
  }
  if (!Array.isArray(payload?.results)) throw new Error('DeepSeek returned an invalid search response')
  return payload.results.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return []
    const result = item as Record<string, unknown>
    const title = nonEmptyString(result.title)
    const link = nonEmptyString(result.url)
    return title && link
      ? [{ title, link, snippet: nonEmptyString(result.summary) ?? nonEmptyString(result.snippet) ?? '' }]
      : []
  })
}

export interface NativeWebPage {
  url: string
  title: string
  content: string
}

/**
 * Reads one web page as Markdown through the DeepSeek Fetch API. The URL must be an HTTP(S) URL with a host,
 * without a username or password, and at most 8192 characters long. An untitled page is labeled by its hostname.
 */
export async function fetchNativeDeepSeekPage(
  url: string,
  options: Pick<NativeWebSearchOptions, 'apiKey' | 'signal' | 'fetchFn'>
): Promise<NativeWebPage> {
  const target = url.trim()
  let parsed: URL | null = null
  try {
    parsed = new URL(target)
  } catch {}
  if (
    !parsed ||
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    target.length > DEEPSEEK_MAX_FETCH_URL_LENGTH
  ) {
    throw new Error(
      `DeepSeek fetch only accepts HTTP or HTTPS URLs with a host, without a username or password, and at most ${DEEPSEEK_MAX_FETCH_URL_LENGTH} characters long`
    )
  }
  const apiKey = options.apiKey?.trim()
  if (!apiKey) throw new Error('DeepSeek API key is required')
  const response = await (options.fetchFn ?? fetch)('https://api.deepseek.com/v1/tools/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ url: target }),
    signal: options.signal as NativeFetchInit['signal'],
  })
  const payload = (await response.json().catch(() => null)) as {
    title?: unknown
    content?: unknown
    error?: { message?: unknown }
  } | null
  const detail = nonEmptyString(payload?.error?.message)
  if (!response.ok) {
    throw new Error(`DeepSeek fetch failed with status ${response.status}${detail ? `: ${detail}` : ''}`)
  }
  if (payload?.error) throw new Error(`DeepSeek fetch failed${detail ? `: ${detail}` : ''}`)
  if (typeof payload?.content !== 'string') throw new Error('DeepSeek returned an invalid fetch response')
  return { url: target, title: nonEmptyString(payload.title) ?? parsed.hostname, content: payload.content }
}
