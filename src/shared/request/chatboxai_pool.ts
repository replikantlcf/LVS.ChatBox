import { getChatboxAPIOrigin } from './chatbox-api-origin'

export { getChatboxAPIOrigin } from './chatbox-api-origin'

/** Local origins that may serve the Chatbox API in the local-first build. */
const LOCAL_CHATBOX_ORIGINS = ['http://127.0.0.1', 'http://localhost', 'http://127.0.0.1:8002']

export function isChatboxAPI(input: RequestInfo | URL) {
  const url = typeof input === 'string' ? input : ((input as Request).url ?? input.toString())
  let origin: string
  try {
    origin = new URL(url).origin
  } catch {
    return false
  }
  return LOCAL_CHATBOX_ORIGINS.includes(origin) || origin === getChatboxAPIOrigin()
}

/**
 * No-op in the local-first build. Origin probing was removed together with the
 * vendor origin pool; the Chatbox API origin is fixed to the local one.
 */
export function reportChatboxAPINetworkError(): void {}
