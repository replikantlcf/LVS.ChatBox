// @vitest-environment jsdom
// Temporary smoke test: verifies the MCP settings surface after the builtin
// MCP servers were removed (no builtin section, no presets, custom list intact).

import { MantineProvider } from '@mantine/core'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@/test-utils'

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn(
    (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    })
  ),
})

const mocks = vi.hoisted(() => ({
  setSettings: vi.fn(),
  toggle: vi.fn(),
  servers: [
    {
      id: 'srv-1',
      name: 'My Custom Server',
      enabled: true,
      protocolMode: 'auto',
      transport: { type: 'http', url: 'https://mcp.example.com' },
    },
    {
      id: 'srv-2',
      name: 'Disabled Server',
      enabled: false,
      protocolMode: 'auto',
      transport: { type: 'stdio', command: 'npx', args: [] },
    },
  ],
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/analytics/plausible', () => ({ bucketPlausibleCount: (n: number) => n }))
vi.mock('@/packages/mcp/controller', () => ({ mcpController: { updateServer: vi.fn(), stopServer: vi.fn() } }))
vi.mock('@/packages/toast', () => ({ toastError: vi.fn() }))
vi.mock('@/platform', () => ({ default: { type: 'desktop' } }))
vi.mock('@/utils/track', () => ({ trackEvent: vi.fn() }))
vi.mock('@mantine/spotlight', () => ({ spotlight: { registerItem: vi.fn(), open: vi.fn() }, Spotlight: () => null }))
vi.mock('@/hooks/mcp', () => ({
  useMCPServerStatus: () => null,
  useToggleMCPServer: () => mocks.toggle,
}))
vi.mock('@/stores/settingsStore', () => ({
  useMcpSettings: () => ({ servers: mocks.servers }),
  useSettingsStore: (selector: (state: unknown) => unknown) => selector({ setSettings: mocks.setSettings }),
}))

import CustomServersSection from '@/components/settings/mcp/CustomServersSection'

function renderSection() {
  render(
    <MantineProvider>
      <CustomServersSection />
    </MantineProvider>
  )
}

describe('MCP settings after builtin removal', () => {
  beforeEach(() => {
    mocks.setSettings.mockReset()
    mocks.toggle.mockReset()
  })

  test('renders custom servers only, without builtin section or presets', async () => {
    renderSection()
    expect(await screen.findByText('My Custom Server')).toBeTruthy()
    expect(screen.getByText('Disabled Server')).toBeTruthy()
    expect(screen.queryByText('Builtin MCP Servers')).toBeNull()
    expect(screen.queryByText('One-click MCP servers for Chatbox AI subscribers')).toBeNull()
    expect(screen.queryByText('Wolters Kluwer China')).toBeNull()
    expect(screen.queryByText('Eastmoney MX')).toBeNull()
  })

  test('toggling a custom server delegates to the shared toggle handler', async () => {
    renderSection()
    const toggle = (await screen.findByRole('switch', { name: 'My Custom Server' })) as HTMLInputElement
    fireEvent.click(toggle)
    expect(mocks.toggle).toHaveBeenCalledWith('srv-1', false)
    await waitFor(() => expect(mocks.toggle).toHaveBeenCalledTimes(1))
  })
})
