// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TestId } from '@shared/automation/testids'
import { NetworkInspectorRow } from './NetworkInspectorRow'

const mocks = vi.hoisted(() => ({
  clearNetworkLog: vi.fn(),
  getNetworkLog: vi.fn((): readonly {
    id: number
    method: string
    url: string
    ok: boolean
    status?: number
    latencyMs: number
    error?: string
  }[] => []),
  onNetworkLogChange: vi.fn(() => () => {}),
}))

vi.mock('@shared/request/network-log', () => mocks)

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}))

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverStub)

function renderRow() {
  return render(
    <MantineProvider>
      <NetworkInspectorRow />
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
})

describe('NetworkInspectorRow', () => {
  it('shows the empty state when no requests were recorded', () => {
    renderRow()
    expect(screen.getByText('No requests recorded yet.')).toBeTruthy()
    expect(screen.getByTestId(TestId.settings.networkInspectorClear).hasAttribute('disabled')).toBe(true)
  })

  it('renders recorded requests, newest first, and clears the log on request', () => {
    mocks.getNetworkLog.mockReturnValue([
      { id: 1, method: 'GET', url: 'http://localhost:8002/api', ok: true, status: 200, latencyMs: 12 },
      { id: 2, method: 'POST', url: 'http://127.0.0.1:11434/v1/models', ok: false, status: undefined, latencyMs: 3, error: 'fetch failed' },
    ])
    renderRow()
    expect(screen.getByText('http://localhost:8002/api')).toBeTruthy()
    expect(screen.getByText('http://127.0.0.1:11434/v1/models')).toBeTruthy()
    expect(screen.getByText('fetch failed')).toBeTruthy()
    // Newest entry first.
    expect(screen.getByText('http://127.0.0.1:11434/v1/models').compareDocumentPosition(
      screen.getByText('http://localhost:8002/api')
    ) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    fireEvent.click(screen.getByTestId(TestId.settings.networkInspectorClear))
    expect(mocks.clearNetworkLog).toHaveBeenCalledTimes(1)
  })
})
