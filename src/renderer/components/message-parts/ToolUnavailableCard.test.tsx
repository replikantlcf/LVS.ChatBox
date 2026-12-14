// @vitest-environment jsdom

import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  isSmallScreen: false,
  navigateToSettings: vi.fn(),
}))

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

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { tool?: string }) => (values?.tool ? key.replace('{{tool}}', values.tool) : key),
  }),
}))

vi.mock('@/hooks/useScreenChange', () => ({ useIsSmallScreen: () => mocks.isSmallScreen }))
vi.mock('@/modals/settings-navigation', () => ({ navigateToSettings: mocks.navigateToSettings }))
vi.mock('@/components/common/ChatboxAIErrorMessage', () => ({
  ChatboxAIErrorMessage: ({ errorCode }: { errorCode: number }) => <span>Known error {errorCode}</span>,
}))

import { ToolUnavailableCard } from './ToolUnavailableCard'

describe('ToolUnavailableCard', () => {
  beforeEach(() => {
    mocks.isSmallScreen = false
    mocks.navigateToSettings.mockReset()
  })

  it('shows the known localized error detail without sign-in upsell buttons', () => {
    render(
      <MantineProvider>
        <ToolUnavailableCard toolLabel="Web Search" toolName="web_search" errorCode={20024} />
      </MantineProvider>
    )

    expect(screen.getByRole('status')).toBeTruthy()
    expect(screen.getByText('Web Search could not run')).toBeTruthy()
    expect(screen.getByText('Known error 20024')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Sign in to Chatbox AI' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Web Search settings' })).toBeNull()
  })

  it('is a translucent glass fill whose background comes from classes, not inline styles', () => {
    render(
      <MantineProvider>
        <ToolUnavailableCard toolLabel="Web Search" toolName="web_search" errorCode={20024} />
      </MantineProvider>
    )
    const card = screen.getByRole('status')
    expect(card.classList).toContain('chatbox-glass-fill')
    expect(card.style.background).toBe('')
    expect(card.style.backgroundColor).toBe('')
  })

  it('uses the known localized error detail for other Chatbox AI tool failures', () => {
    render(
      <MantineProvider>
        <ToolUnavailableCard toolLabel="Web Search" toolName="web_search" errorCode={20025} />
      </MantineProvider>
    )

    expect(screen.getByText('Web Search could not run')).toBeTruthy()
    expect(screen.getByText('Known error 20025')).toBeTruthy()
  })

  it('renders the same guidance on small screens', () => {
    mocks.isSmallScreen = true
    render(
      <MantineProvider>
        <ToolUnavailableCard toolLabel="Web Search" toolName="web_search" errorCode={20024} />
      </MantineProvider>
    )

    expect(screen.getByText('Known error 20024')).toBeTruthy()
  })
})
