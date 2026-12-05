import { MantineProvider } from '@mantine/core'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))
vi.mock('../common/ScalableIcon', () => ({
  ScalableIcon: () => <span data-testid="chevron" />,
}))
vi.mock('../icons/ProviderIcon', () => ({
  default: () => <span data-testid="provider-icon" />,
}))

import { ProviderRowHeader } from './ProviderRowHeader'

function renderHeader(provider: { id: string; name: string; isLocal?: boolean }) {
  return renderToStaticMarkup(
    <MantineProvider>
      <ProviderRowHeader provider={provider} modelCount={3} collapsed={false} onToggle={() => {}} />
    </MantineProvider>
  )
}

describe('ProviderRowHeader LOCAL badge', () => {
  it('shows the LOCAL badge for local providers', () => {
    const html = renderHeader({ id: 'ollama', name: 'Ollama', isLocal: true })
    expect(html).toContain('Ollama')
    expect(html).toContain('LOCAL')
  })

  it('omits the badge for remote providers', () => {
    const html = renderHeader({ id: 'openai', name: 'OpenAI' })
    expect(html).toContain('OpenAI')
    expect(html).not.toContain('LOCAL')
  })
})
