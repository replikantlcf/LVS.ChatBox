import * as Sentry from '@sentry/node'
import type { SentryAdapter, SentryScope } from '../../shared/utils/sentry_adapter'
import { normalizeErrorForSentry } from '../../shared/utils/sentry_policy'
import { store } from '../store-node'

let sentryInitialized = false

function initSentry(): boolean {
  if (sentryInitialized) {
    return true
  }

  // [privacy-patch] Sentry egress disabled for local use
  return false
}

initSentry()

store.onDidAnyChange((settings, previousSettings) => {
  const reportingEnabled = settings?.settings?.allowReportingAndTracking === true
  const reportingWasEnabled = previousSettings?.settings?.allowReportingAndTracking === true
  if (reportingEnabled === reportingWasEnabled) {
    return
  }

  if (reportingEnabled) {
    initSentry()
  } else {
    sentryInitialized = false
    void Sentry.close(2000)
  }
})

/**
 * 主进程的 Sentry 适配器实现
 * 使用 @sentry/node 进行错误上报
 */
export class MainSentryAdapter implements SentryAdapter {
  captureException(error: unknown): void {
    Sentry.captureException(normalizeErrorForSentry(error))
  }

  withScope(callback: (scope: SentryScope) => void): void {
    Sentry.withScope((sentryScope) => {
      const scope: SentryScope = {
        setTag(key: string, value: string): void {
          sentryScope.setTag(key, value)
        },
        setExtra(key: string, value: unknown): void {
          sentryScope.setExtra(key, value)
        },
      }
      callback(scope)
    })
  }
}

export const sentry = new MainSentryAdapter()

export function flushSentry(timeout: number): Promise<boolean> {
  return Sentry.flush(timeout)
}
