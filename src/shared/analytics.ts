export const GOOGLE_ANALYTICS_MEASUREMENT_ID = '' // [privacy-patch] GA4 measurement id removed
export const GOOGLE_ANALYTICS_APP_OPEN_EVENT = 'app_open'

export type AnalyticsEventValue = string | number | boolean
export type AnalyticsEventParams = Record<string, AnalyticsEventValue>
