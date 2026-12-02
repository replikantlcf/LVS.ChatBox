import { session } from 'electron'
import * as store from './store-node'

export function init() {
  const { proxy } = store.getSettings()
  if (proxy) {
    void ensure(proxy)
  }
}

/** Applies the proxy to the app's default session. */
export async function ensure(proxy?: string): Promise<void> {
  await session.defaultSession.setProxy(proxy ? { proxyRules: proxy } : {})
}
