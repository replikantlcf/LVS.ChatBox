import { getLogger } from '@/lib/utils'
import platform from '@/platform'

const log = getLogger('global-errors')

function describeReason(reason: unknown): string {
  if (reason instanceof Error) return reason.stack || `${reason.name}: ${reason.message}`
  if (typeof reason === 'string') return reason
  try {
    return JSON.stringify(reason) ?? String(reason)
  } catch {
    return String(reason)
  }
}

window.addEventListener('error', (event) => {
  const location = `${event.filename ?? '?'}:${event.lineno ?? '?'}:${event.colno ?? '?'}`
  const stack =
    event.error instanceof Error ? event.error.stack || `${event.error.name}: ${event.error.message}` : event.message
  void platform
    .appLog('error', `[window.error] ${stack} (handler location: ${location}, href: ${window.location.href})`)
    .catch(() => log.error('[window.error] failed to forward', String(event.message)))
})

window.addEventListener('unhandledrejection', (event) => {
  void platform
    .appLog('error', `[unhandledrejection] ${describeReason(event.reason)} (href: ${window.location.href})`)
    .catch(() => log.error('[unhandledrejection] failed to forward'))
})
