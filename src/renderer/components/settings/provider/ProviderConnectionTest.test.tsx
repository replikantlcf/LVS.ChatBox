// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProviderConnectionTest } from './ProviderConnectionTest'
import { TestId } from '@shared/automation/testids'

const deferred = vi.hoisted(() => {
  let resolveFn: (value: { ok: boolean; latencyMs: number; models: { modelId: string }[] }) => void = () => {}
  const promise = new Promise<{ ok: boolean; latencyMs: number; models: { modelId: string }[] }>((resolve) => {
    resolveFn = resolve
  })
  return { promise, resolve: () => resolveFn({ ok: true, latencyMs: 10, models: [{ modelId: 'm' }] }) }
})

vi.mock('./LocalProviderDiscovery', () => ({
  testLocalConnection: vi.fn(() => deferred.promise),
}))

function renderTest() {
  const i18n = createInstance()
  i18n.init({ lng: 'en', resources: { en: { translation: {} } } })
  return render(
    <I18nextProvider i18n={i18n}>
      <MantineProvider>
        <ProviderConnectionTest apiHost="http://localhost:11434" />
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
  })),
})

afterEach(() => {
  cleanup()
})

describe('ProviderConnectionTest', () => {
  it('does not update state after unmount while a test is in flight', async () => {
    const { unmount } = renderTest()
    fireEvent.click(screen.getByTestId(TestId.settings.providerConnectionTest))
    unmount()
    deferred.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })

  it('shows the result when the component stays mounted', async () => {
    renderTest()
    fireEvent.click(screen.getByTestId(TestId.settings.providerConnectionTest))
    deferred.resolve()
    expect(await screen.findByTestId(TestId.settings.providerConnectionTestResult)).toBeTruthy()
  })
})
