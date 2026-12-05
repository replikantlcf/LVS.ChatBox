// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AddProviderModal } from './AddProviderModal'

const storeState = vi.hoisted(() => ({
  customProviders: [
    { id: 'custom-provider-existing', name: 'Ollama (localhost:11434)', type: 'openai', isCustom: true },
  ],
  providers: {
    'custom-provider-existing': { apiHost: 'http://localhost:11434/', apiKey: '', models: [] },
  },
  setSettings: () => {},
}))

const navigate = vi.hoisted(() => vi.fn())
const setSettings = vi.hoisted(() => vi.fn())

vi.mock('@/stores/settingsStore', () => ({
  useSettingsStore: <T,>(selector: (state: typeof storeState) => T) => selector({ ...storeState, setSettings }),
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
}))

vi.mock('./LocalProviderDiscovery', () => ({
  discoverLocalProviders: vi.fn(async () => [
    { label: 'Ollama', apiHost: 'http://localhost:11434', models: ['llama'] },
    { label: 'LM Studio', apiHost: 'http://127.0.0.1:1234/v1', models: ['qwen'] },
  ]),
}))

vi.mock('@/components/common/AdaptiveModal', () => ({
  AdaptiveModal: Object.assign(
    ({ opened, children }: { opened: boolean; children?: React.ReactNode }) =>
      opened ? <div role="dialog">{children}</div> : null,
    {
      Actions: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
      CloseButton: () => <button type="button">close</button>,
    }
  ),
}))

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverStub)

function renderModal() {
  const i18n = createInstance()
  i18n.init({ lng: 'en', resources: { en: { translation: {} } } })
  return render(
    <I18nextProvider i18n={i18n}>
      <MantineProvider>
        <AddProviderModal opened onClose={() => {}} />
      </MantineProvider>
    </I18nextProvider>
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
  navigate.mockReset()
  setSettings.mockReset()
})

describe('AddProviderModal local endpoints', () => {
  it('adopts the existing provider when the endpoint is already configured', async () => {
    renderModal()
    const useButtons = await screen.findAllByTestId('settings-add-provider-local-use')
    fireEvent.click(useButtons[0])

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1))
    expect(navigate).toHaveBeenCalledWith({
      to: '/settings/provider/$providerId',
      params: { providerId: 'custom-provider-existing' },
    })
    expect(setSettings).not.toHaveBeenCalled()
  })

  it('creates a new provider for an endpoint that is not configured yet', async () => {
    renderModal()
    const useButtons = await screen.findAllByTestId('settings-add-provider-local-use')
    fireEvent.click(useButtons[1])

    await waitFor(() => expect(setSettings).toHaveBeenCalledTimes(1))
    const [nextCustomProviders, nextProviders] = setSettings.mock.calls[0][0].customProviders
      ? [setSettings.mock.calls[0][0].customProviders, setSettings.mock.calls[0][0].providers]
      : [null, null]
    expect(nextCustomProviders).toHaveLength(2)
    const added = nextCustomProviders[nextCustomProviders.length - 1]
    expect(nextProviders[added.id].apiHost).toBe('http://127.0.0.1:1234/v1')
    expect(navigate).toHaveBeenCalledTimes(1)
  })
})
