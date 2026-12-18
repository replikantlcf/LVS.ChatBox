import NiceModal from '@ebay/nice-modal-react'
import { Box, Group, Paper, SimpleGrid, Stack, Text } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'
import { NewChatButton, NewChatTip, ProviderSettingsButton } from '@/routes/guide/-components/ActionButton'
import { GuideMessage } from '@/routes/guide/-components/GuideMessage'
import { UserTypeCards } from '@/routes/guide/-components/UserTypeCards'
import type { GuideToolName, GuideToolPart, GuideUIMessage, UserType } from '@/routes/guide/-hooks/useGuideSession'
import { settingsStore } from '@/stores/settingsStore'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
    },
  },
})

const meta: Meta = {
  title: 'Real Components/Guide',
  decorators: [
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <NiceModal.Provider>
          <StoryRouter>
            <GuideStoryEnvironment />
            <Box p="lg" bg="var(--chatbox-background-primary)" style={{ maxWidth: 980, minHeight: 560 }}>
              <Story />
            </Box>
          </StoryRouter>
        </NiceModal.Provider>
      </QueryClientProvider>
    ),
  ],
}

export default meta

export const GuideActionButtonsStates: StoryObj = {
  name: 'Guide action settings and new chat states',
  parameters: {
    uiInventoryTargets: ['src/renderer/routes/guide/-components/ActionButton'],
  },
  render: () => (
    <Stack gap="lg">
      <SurfaceLabel
        title="ActionButton"
        description="Actual guide action components for provider settings, new chat, and the onboarding tip."
      />
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <ActionSurface label="Provider settings">
          <ProviderSettingsButton />
        </ActionSurface>
        <ActionSurface label="New chat">
          <NewChatButton label="Start a new chat" />
        </ActionSurface>
        <Paper withBorder radius="md" p="md">
          <Text size="xs" c="dimmed" mb="xs">
            New chat tip
          </Text>
          <NewChatTip />
        </Paper>
      </SimpleGrid>
    </Stack>
  ),
}

export const UserTypeCardsStates: StoryObj = {
  name: 'Guide user type cards active disabled and selected states',
  parameters: {
    uiInventoryTargets: ['src/renderer/routes/guide/-components/UserTypeCards'],
  },
  render: () => <UserTypeCardsFixture />,
}

export const GuideMessageStates: StoryObj = {
  name: 'Guide message user assistant streaming and tool part states',
  parameters: {
    uiInventoryTargets: ['src/renderer/routes/guide/-components/GuideMessage'],
  },
  render: () => <GuideMessageFixture />,
}

function UserTypeCardsFixture() {
  const [selected, setSelected] = useState<UserType | null>(null)

  useEffect(() => {
    setTimeout(() => {
      const firstCard = document.querySelector('[data-story-user-type-selected] button')
      if (firstCard instanceof HTMLButtonElement) {
        firstCard.click()
      }
    }, 300)
  }, [])

  return (
    <Stack gap="lg">
      <SurfaceLabel
        title="UserTypeCards"
        description="Actual onboarding user-type card group with recommended state, hover-ready actions, disabled state, and selected state."
      />
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <Paper withBorder radius="md" p="md">
          <Text size="xs" c="dimmed" mb="xs">
            Active
          </Text>
          <UserTypeCards onSelect={setSelected} />
          <Text size="sm" c="dimmed">
            Selected: {selected ?? 'None'}
          </Text>
        </Paper>
        <Paper withBorder radius="md" p="md">
          <Text size="xs" c="dimmed" mb="xs">
            Disabled
          </Text>
          <UserTypeCards onSelect={() => undefined} disabled />
        </Paper>
        <Paper withBorder radius="md" p="md" data-story-user-type-selected>
          <Text size="xs" c="dimmed" mb="xs">
            Selected
          </Text>
          <UserTypeCards onSelect={() => undefined} />
        </Paper>
      </SimpleGrid>
    </Stack>
  )
}

function GuideMessageFixture() {
  const [selectedType, setSelectedType] = useState<UserType | null>(null)

  return (
    <Stack gap="lg">
      <SurfaceLabel
        title="GuideMessage"
        description="Actual guide chat message renderer with user bubble, assistant markdown, streaming loader, and rendered tool parts."
      />
      <Paper withBorder radius="md" p="md">
        <Stack gap={0}>
          <GuideMessage message={userMessage} />
          <GuideMessage message={assistantGreetingMessage} isLastMessage={false} onSelectUserType={setSelectedType} />
          <GuideMessage message={streamingMessage} isLastMessage />
          <GuideMessage message={toolMessage} isLastMessage onSelectUserType={setSelectedType} />
        </Stack>
      </Paper>
      <Group gap="lg">
        <Text size="sm" c="dimmed">
          Selected user type: {selectedType ?? 'None'}
        </Text>
      </Group>
    </Stack>
  )
}

function ActionSurface({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Paper withBorder radius="md" p="md">
      <Text size="xs" c="dimmed" mb="xs">
        {label}
      </Text>
      {children}
    </Paper>
  )
}

function GuideStoryEnvironment() {
  settingsStore.setState((state) => ({
    ...state,
    language: 'en',
    languageInited: true,
  }))
  return null
}

function toolPart(toolName: GuideToolName, toolCallId: string, result?: Record<string, unknown>): GuideToolPart {
  return {
    type: `tool-${toolName}`,
    toolName,
    toolCallId,
    state: 'result',
    result: result ?? { displayed: true },
  }
}

const userMessage: GuideUIMessage = {
  id: 'guide-user-message',
  role: 'user',
  content: 'I am new to AI tools. Please help me set up LVS.ChatBox.',
  parts: [{ type: 'text', text: 'I am new to AI tools. Please help me set up LVS.ChatBox.' }],
}

const assistantGreetingMessage: GuideUIMessage = {
  id: 'guide-assistant-greeting',
  role: 'assistant',
  content: 'Welcome to LVS.ChatBox. First, tell me about your AI experience.',
  parts: [
    {
      type: 'text',
      text: 'Welcome to LVS.ChatBox. First, tell me about your AI experience.',
    },
    toolPart('show_user_type_cards', 'guide-user-type-cards'),
  ],
}

const streamingMessage: GuideUIMessage = {
  id: 'guide-streaming',
  role: 'assistant',
  content: '',
  parts: [],
  isStreaming: true,
}

const toolMessage: GuideUIMessage = {
  id: 'guide-tool-message',
  role: 'assistant',
  content: 'Your setup is ready. You can open provider settings or start a fresh chat.',
  parts: [
    {
      type: 'text',
      text: 'Your setup is ready. You can open provider settings or start a fresh chat.',
    },
    toolPart('show_provider_settings_button', 'guide-provider-settings'),
    toolPart('show_new_chat_button', 'guide-new-chat', { label: 'Start chatting now' }),
    toolPart('show_new_chat_tip', 'guide-new-chat-tip'),
  ],
}

const storyRootRoute = createRootRoute({
  component: () => <StoryRouteSlot />,
})
const storyRoute = createRoute({
  getParentRoute: () => storyRootRoute,
  path: '/',
  component: () => <StoryRouteSlot />,
})
const storyRouter = createRouter({
  routeTree: storyRootRoute.addChildren([storyRoute]),
  history: createMemoryHistory({ initialEntries: ['/'] }),
})
const StoryRouteContext = createContext<ReactNode>(null)

function StoryRouter({ children }: { children: ReactNode }) {
  return (
    <StoryRouteContext.Provider value={children}>
      <RouterProvider router={storyRouter} />
    </StoryRouteContext.Provider>
  )
}

function StoryRouteSlot() {
  return <>{useContext(StoryRouteContext)}</>
}

function SurfaceLabel({ title, description }: { title: string; description: string }) {
  return (
    <Box>
      <Text fw={700}>{title}</Text>
      <Text size="sm" c="dimmed">
        {description}
      </Text>
    </Box>
  )
}
