import { isBackgroundStreamRequest } from '@shared/utils/background-stream'
import platform from '@/platform'
import { backgroundStreamPrototypeEnabled } from '@/native/background-stream'
import { ApiError, BaseError, NetworkError } from '../../shared/models/errors'
import { recordNetworkRequest } from '../../shared/request/network-log'
import { isLocalHost } from '../../shared/utils/network_utils'
import { desktopDirectRequestFromWindow } from './desktop-direct-request'
import { handleMobileRequest } from './mobile-request'

interface RequestOptions {
  method: string
  headers?: RequestInit['headers']
  body?: RequestInit['body']
  signal?: AbortSignal
  retry?: number
  useProxy?: boolean
}

async function retryRequest<T>(fn: () => Promise<T>, retry: number, url: string): Promise<T> {
  let requestError: BaseError | null = null

  for (let i = 0; i <= retry; i++) {
    try {
      return await fn()
    } catch (e) {
      // ApiError represents an upstream response and AbortError is an explicit
      // caller cancellation; neither belongs in the network retry path.
      if (e instanceof ApiError || (e instanceof Error && e.name === 'AbortError')) {
        throw e
      }
      let origin = 'unknown'
      try {
        origin = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'http://localhost').origin
      } catch {}
      requestError = e instanceof BaseError ? e : new NetworkError((e as Error).message, origin)

      if (i < retry) {
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
    }
  }

  throw requestError || new Error('Unknown error')
}

function buildHeaders(options: RequestOptions, url: string): Headers {
  const headers = new Headers(options.headers)
  headers.set('Content-Type', 'application/json')

  if (options.useProxy && !isLocalHost(url) && platform.type !== 'mobile' && platform.type !== 'desktop') {
    headers.set('CHATBOX-TARGET-URI', url)
    headers.set('CHATBOX-PLATFORM', platform.type)
  }

  return headers
}

async function doRequest(url: string, options: RequestOptions): Promise<Response> {
  const { signal, retry = 3, useProxy = false, body, method } = options
  let requestUrl = url
  const headers = buildHeaders(options, url)
  const nativeBackgroundStream =
    platform.type === 'mobile' && backgroundStreamPrototypeEnabled && isBackgroundStreamRequest(url, body, headers)

  if (useProxy && !isLocalHost(url) && platform.type !== 'mobile' && platform.type !== 'desktop') {
    const version = await platform.getVersion()
    headers.set('CHATBOX-VERSION', version || 'unknown')
    requestUrl = 'http://127.0.0.1/proxy-api/completions' // [privacy-patch] vendor cors-proxy neutralized
  }

  const makeRequest = async () => {
    let res: Response
    const started = Date.now()
    const doFetch = async () => {
      if (platform.type === 'mobile' && (useProxy || nativeBackgroundStream)) {
        return handleMobileRequest(requestUrl, method, headers, body, signal)
      } else if (platform.type === 'desktop' && useProxy && !isLocalHost(url)) {
        return desktopDirectRequestFromWindow(requestUrl, method, headers, body, signal)
      } else {
        return fetch(requestUrl, { method, headers, body, signal })
      }
    }
    let origin = ''
    try {
      origin = new URL(requestUrl, typeof window !== 'undefined' ? window.location.origin : 'http://localhost').origin
    } catch {
      origin = ''
    }
    try {
      res = await doFetch()
      recordNetworkRequest({
        method,
        url: requestUrl,
        origin,
        status: res.status,
        ok: res.ok,
        latencyMs: Date.now() - started,
      })
    } catch (e) {
      recordNetworkRequest({
        method,
        url: requestUrl,
        origin,
        ok: false,
        latencyMs: Date.now() - started,
        error: e instanceof Error ? e.message : String(e),
      })
      throw e
    }

    if (!res.ok) {
      const err = await res.text().catch(() => null)
      throw new ApiError(
        `Status Code ${res.status}`,
        err ?? undefined,
        res.status,
        undefined,
        res.headers.get('retry-after') ?? undefined
      )
    }
    return res
  }

  return retryRequest(makeRequest, nativeBackgroundStream ? 0 : retry, requestUrl)
}

export const apiRequest = {
  async post(
    url: string,
    headers: Record<string, string>,
    body: RequestInit['body'],
    options?: Partial<RequestOptions>
  ) {
    return doRequest(url, { ...options, method: 'POST', headers, body })
  },

  async get(url: string, headers: Record<string, string>, options?: Partial<RequestOptions>) {
    return doRequest(url, { ...options, method: 'GET', headers })
  },
}

export async function fetchWithProxy(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return doRequest(input.toString(), {
    method: init?.method || 'GET',
    headers: init?.headers,
    body: init?.body,
    signal: init?.signal || undefined,
    useProxy: true,
  })
}
