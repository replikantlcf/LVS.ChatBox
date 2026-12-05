// @vitest-environment jsdom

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
  clearProjectMemories: vi.fn(),
  deleteProjectMemory: vi.fn(),
  listAllProjectMemories: vi.fn(),
  listMemories: vi.fn(),
  setMemoryContentForScope: vi.fn(),
  setMemoryPinnedForScope: vi.fn(),
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) => {
      let text = key
      for (const [name, value] of Object.entries(values ?? {})) text = text.replaceAll(`{{${name}}}`, String(value))
      return text
    },
  }),
}))

vi.mock('@/stores/agentPersonaStore', () => ({
  clearProjectMemories: mocks.clearProjectMemories,
  deleteProjectMemory: mocks.deleteProjectMemory,
  listAllProjectMemories: mocks.listAllProjectMemories,
  listMemories: mocks.listMemories,
  setMemoryContentForScope: mocks.setMemoryContentForScope,
  setMemoryPinnedForScope: mocks.setMemoryPinnedForScope,
}))

vi.mock('@/stores/settingsStore', () => ({
  useSettingsStore: (selector: (state: unknown) => unknown) =>
    selector({ memoryPromptMaxChars: undefined, memoryPromptMaxEntries: undefined }),
}))

vi.mock('@/stores/toastActions', () => ({
  add: vi.fn(),
}))

import { ProjectMemoriesSection } from './ProjectMemoriesSection'

function entry(id: string, content: string, createdAt = 1, pinned = false) {
  return { id, content, createdAt, pinned }
}

function renderSection() {
  render(
    <MantineProvider>
      <ProjectMemoriesSection />
    </MantineProvider>
  )
}

describe('ProjectMemoriesSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.listAllProjectMemories.mockResolvedValue({
      '/repo/a': [entry('pa', 'project fact A', 1), entry('pa-pin', 'pinned project fact', 3, true)],
    })
    mocks.listMemories.mockResolvedValue([entry('g', 'global fact', 1)])
    mocks.clearProjectMemories.mockResolvedValue(undefined)
    mocks.deleteProjectMemory.mockResolvedValue(true)
    mocks.setMemoryContentForScope.mockResolvedValue(true)
    mocks.setMemoryPinnedForScope.mockResolvedValue(true)
  })

  test('renders one group per project with the merged budget estimate', async () => {
    mocks.listAllProjectMemories.mockResolvedValue({
      '/repo/a': [entry('pa', 'project fact A', 1)],
      '/repo/b': [entry('pb', 'project fact B', 2)],
    })
    renderSection()
    expect(await screen.findByText('/repo/a')).toBeTruthy()
    expect(screen.getByText('/repo/b')).toBeTruthy()
    expect(screen.getByText('project fact A')).toBeTruthy()
    expect(screen.getByText('project fact B')).toBeTruthy()
    // The merged (global + project) budget estimate is shown per group.
    expect(screen.getAllByText(/chars with global/)).toHaveLength(2)
    expect(screen.getByText(/load alongside global memories/)).toBeTruthy()
  })

  test('deletes a single project entry', async () => {
    renderSection()
    await screen.findByText('project fact A')
    // Pinned entries render first, so the second delete button belongs to 'pa'.
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' })
    fireEvent.click(deleteButtons[1])
    expect(mocks.deleteProjectMemory).toHaveBeenCalledWith('/repo/a', 'pa')
  })

  test('toggling pin routes through the project scope', async () => {
    renderSection()
    await screen.findByText('project fact A')
    fireEvent.click(screen.getByRole('button', { name: 'Pin' }))
    expect(mocks.setMemoryPinnedForScope).toHaveBeenCalledWith({ type: 'project', projectKey: '/repo/a' }, 'pa', true)
  })

  test('clear requires confirmation and drops the whole project bucket', async () => {
    renderSection()
    await screen.findByText('/repo/a')
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear all' })[0])
    expect(mocks.clearProjectMemories).not.toHaveBeenCalled()
    await screen.findByText('Clear all memories for this project? This cannot be undone.')
    const confirmButton = screen.getAllByRole('button', { name: 'Clear all' })[1]
    fireEvent.click(confirmButton)
    await waitFor(() => expect(mocks.clearProjectMemories).toHaveBeenCalledOnce())
    expect(mocks.clearProjectMemories).toHaveBeenCalledWith('/repo/a')
  })

  test('hides the section when there are no project memories', async () => {
    mocks.listAllProjectMemories.mockResolvedValue({})
    renderSection()
    await waitFor(() => expect(screen.queryByText('Project Memories')).toBeNull())
  })
})
