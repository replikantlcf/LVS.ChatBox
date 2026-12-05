// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  localOnlyMode: false,
  localOnlyAllowedHosts: [] as string[],
  memoryEnabled: true,
  memoryEntryMaxChars: 1000,
  memoryPromptMaxChars: 5000,
  memoryPromptMaxEntries: 20,
  setSettings: vi.fn(),
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: { component: () => React.ReactNode }) => options,
}))

vi.mock('@/stores/settingsStore', () => ({
  useSettingsStore: <T,>(selector: (s: typeof state) => T) => selector(state),
}))

vi.mock('@/stores/toastActions', () => ({
  add: vi.fn(),
}))

vi.mock('@/stores/uiStore', () => ({
  useUIStore: <T,>(selector: (s: { agentModeSmartSwitchingDefault: boolean; setAgentModeSmartSwitchingDefault: (v: boolean) => void }) => T) =>
    selector({ agentModeSmartSwitchingDefault: true, setAgentModeSmartSwitchingDefault: vi.fn() }),
}))

vi.mock('@/utils/feature-flags', () => ({
  featureFlags: { agentMode: true },
}))

vi.mock('@/components/settings/agent-persona', () => ({
  CopilotMemoriesSection: () => null,
  MemoriesSection: () => null,
  ProjectMemoriesSection: () => null,
  SoulEditor: () => null,
}))

import { RouteComponent } from './agent'

function renderPage() {
  return render(
    <MantineProvider>
      <RouteComponent />
    </MantineProvider>
  )
}

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  })),
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  state.localOnlyMode = false
  state.localOnlyAllowedHosts = []
})

describe('Agent settings — local profile', () => {
  it('applies the local profile (local-only on, auto-update off) and notifies', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Reset to local profile' }))
    expect(state.setSettings).toHaveBeenCalledWith({ localOnlyMode: true, autoUpdate: false })
  })

  it('disables the reset button while local-only mode is already on', () => {
    state.localOnlyMode = true
    renderPage()
    expect(screen.getByRole('button', { name: 'Reset to local profile' })).toBeDisabled()
  })
})
