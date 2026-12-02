import { setLocalOnlyPolicy } from '@shared/request/local-only'
import { settingsStore } from '@/stores/settingsStore'

/**
 * Keep the shared local-only network policy in sync with the renderer settings.
 * Applies the current values and subscribes so runtime changes take effect
 * without a restart. Call once after the settings store is hydrated.
 */
export function initLocalOnlyPolicySync(): void {
  const apply = () => {
    const s = settingsStore.getState()
    setLocalOnlyPolicy({
      enabled: s.localOnlyMode === true,
      allowedHosts: Array.isArray(s.localOnlyAllowedHosts) ? s.localOnlyAllowedHosts : [],
    })
  }
  apply()
  settingsStore.subscribe(apply)
}
