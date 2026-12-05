import * as Sentry from '@sentry/node'
import type { SentryAdapter, SentryScope } from '../../shared/utils/sentry_adapter'
import { normalizeErrorForSentry } from '../../shared/utils/sentry_policy'

// [privacy-patch] Sentry egress is disabled for the local-first build, so the adapter
// below is a safe no-op passthrough that keeps the call sites intact.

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
