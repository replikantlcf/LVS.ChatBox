import * as Sentry from '@sentry/react'
import { settingsStore } from '@/stores/settingsStore'

let sentryInitPromise: Promise<boolean> | undefined

function initializeSentry(): Promise<boolean> {
  // [privacy-patch] Sentry egress (incl. session replays) disabled for local use
  return Promise.resolve(false)
}

export function initSentry(): Promise<boolean> {
  sentryInitPromise ??= initializeSentry()
  return sentryInitPromise
}

settingsStore.subscribe((settings, previousSettings) => {
  if (settings.allowReportingAndTracking === previousSettings.allowReportingAndTracking) {
    return
  }

  sentryInitPromise = undefined
  if (settings.allowReportingAndTracking) {
    void initSentry()
  } else {
    void Sentry.close(2000)
  }
})

export default Sentry
