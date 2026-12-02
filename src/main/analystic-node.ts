import type { AnalyticsEventParams } from '../shared/analytics'

export function event(_name: string, _params: AnalyticsEventParams = {}): Promise<null> {
  // [privacy-patch] GA4 Measurement Protocol egress disabled for local use
  return Promise.resolve(null)
}
