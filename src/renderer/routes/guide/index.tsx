/**
 * Guide Session Page
 * A conversational onboarding experience for new users
 */

import {
  ActionIcon,
  Box,
  Button,
  Flex,
  Menu,
  ScrollArea,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core'
import type { Language } from '@shared/types'
import {
  IconBug,
  IconCheck,
  IconChevronRight,
  IconLanguage,
  IconRefresh,
  IconUserCheck,
} from '@tabler/icons-react'
import { createFileRoute, useBlocker } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ScalableIcon } from '@/components/common/ScalableIcon'
import { PageHeader } from '@/components/layout/Page'
import { getShowGuideDevButtonsFlag } from '@/dev/devToolsFlags'
import { useIsSmallScreen } from '@/hooks/useScreenChange'
import { languageNameMap, languages } from '@/i18n/locales'
import { useSettingsStore } from '@/stores/settingsStore'
import { GuideMessage } from './-components/GuideMessage'
import { useGuideSession } from './-hooks/useGuideSession'

export const Route = createFileRoute('/guide/')({
  component: GuidePage,
})

function GuidePage() {
  const { t } = useTranslation()
  const viewportRef = useRef<HTMLDivElement>(null)
  const [pendingLanguage, setPendingLanguage] = useState<Language | null>(null)

  const {
    messages,
    onboardingStep,
    selectUserType,
    handleConfigComplete,
    importConversations,
    skipImport,
    clearSession,
    debugResetGuide,
    debugSkipToLoginSuccess,
    hasValidConfig,
    isGuideInProgress,
  } = useGuideSession()

  const isSmallScreen = useIsSmallScreen()
  const showDebug = getShowGuideDevButtonsFlag()

  // Language switcher state
  const { i18n } = useTranslation()
  const currentLanguage = useSettingsStore((s) => s.language)
  const setSettings = useSettingsStore((s) => s.setSettings)

  // Check if any message is currently streaming
  const isStreaming = messages.some((m) => m.isStreaming)
  const canSwitchLanguage = !isStreaming

  const applyLanguageChange = useCallback(
    async (newLanguage: Language) => {
      setSettings({ language: newLanguage })
      // Wait for i18n to update before clearing session
      await i18n.changeLanguage(newLanguage)
      // Small delay to ensure React re-renders with new translations
      setTimeout(() => {
        clearSession()
      }, 50)
    },
    [setSettings, i18n, clearSession]
  )

  // Handle language change
  const handleLanguageChange = useCallback(
    async (newLanguage: Language) => {
      if (newLanguage === currentLanguage || !canSwitchLanguage) return
      // If guide already has user interaction/progress, require confirmation before reset.
      if (isGuideInProgress) {
        setPendingLanguage(newLanguage)
        return
      }

      await applyLanguageChange(newLanguage)
    },
    [currentLanguage, canSwitchLanguage, isGuideInProgress, applyLanguageChange]
  )

  const confirmLanguageChange = useCallback(async () => {
    if (!pendingLanguage) return
    const languageToApply = pendingLanguage
    setPendingLanguage(null)
    await applyLanguageChange(languageToApply)
  }, [pendingLanguage, applyLanguageChange])

  // Auto-scroll to bottom when messages change or during streaming
  // biome-ignore lint/correctness/useExhaustiveDependencies: messages.length triggers scroll on new messages
  useEffect(() => {
    const scrollToBottom = () => {
      if (viewportRef.current) {
        viewportRef.current.scrollTop = viewportRef.current.scrollHeight
      }
    }

    // Always scroll when messages change
    scrollToBottom()

    // During streaming, continuously scroll using animation frame
    if (isStreaming) {
      let animationFrameId: number
      const keepScrolling = () => {
        scrollToBottom()
        animationFrameId = requestAnimationFrame(keepScrolling)
      }
      animationFrameId = requestAnimationFrame(keepScrolling)
      return () => cancelAnimationFrame(animationFrameId)
    }
  }, [messages.length, isStreaming])

  // Check config when returning from settings
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleConfigComplete()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [handleConfigComplete])

  // Block navigation if guide is in progress, user hasn't completed config, and guide not completed
  const { proceed, reset, status } = useBlocker({
    condition: isGuideInProgress && !hasValidConfig && onboardingStep !== 'completed',
  })

  const languageSwitcher = (
    <Menu
      position="bottom-end"
      shadow="md"
      transitionProps={{ transition: 'fade-up', duration: 200 }}
      disabled={!canSwitchLanguage}
    >
      <Menu.Target>
        <UnstyledButton
          className={`flex items-center gap-1 rounded-lg px-2 py-1 transition-colors ${
            canSwitchLanguage ? 'hover:bg-[var(--chatbox-background-tertiary)]' : 'cursor-not-allowed opacity-50'
          }`}
          disabled={!canSwitchLanguage}
          aria-label={`${t('Switch language')}: ${languageNameMap[currentLanguage]}`}
          title={isSmallScreen ? `${t('Switch language')}: ${languageNameMap[currentLanguage]}` : undefined}
        >
          <ScalableIcon icon={IconLanguage} size={16} className="text-chatbox-tint-secondary" />
          {!isSmallScreen && (
            <Text size="sm" className="text-[var(--chatbox-tint-secondary)]">
              {languageNameMap[currentLanguage]}
            </Text>
          )}
          <ScalableIcon
            icon={IconChevronRight}
            size={14}
            className="text-chatbox-tint-tertiary rotate-90 flex-shrink-0"
          />
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{t('Select Language')}</Menu.Label>
        {languages.map((lang) => (
          <Menu.Item
            key={lang}
            onClick={() => handleLanguageChange(lang)}
            rightSection={
              lang === currentLanguage ? (
                <ScalableIcon icon={IconCheck} size={14} className="text-chatbox-tint-brand" />
              ) : null
            }
          >
            {languageNameMap[lang]}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  )

  return (
    <Stack h="100%" gap={0} className="bg-chatbox-background-primary">
      <PageHeader
        title={t('Getting Started')}
        right={
          <Flex align="center" gap="xs" className="controls">
            {languageSwitcher}
            {showDebug && (
              <Text size="xs" c="chatbox-tertiary">
                debug info: {onboardingStep}
              </Text>
            )}
            {showDebug && (
              <Menu position="bottom-end" shadow="md">
                <Menu.Target>
                  <ActionIcon variant="subtle" size="sm" aria-label="Guide debug actions">
                    <ScalableIcon icon={IconBug} size={16} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Label>Debug Actions</Menu.Label>
                  <Menu.Item
                    leftSection={<ScalableIcon icon={IconUserCheck} size={14} />}
                    onClick={debugSkipToLoginSuccess}
                  >
                    Skip to Login Success
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Item leftSection={<ScalableIcon icon={IconRefresh} size={14} />} onClick={debugResetGuide}>
                    Reset Guide
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            )}
          </Flex>
        }
      />

      {import.meta.env.MODE !== 'production' && (
        <Stack gap={4} px="md" py="xs">
          <Button variant="light" color="chatbox-brand" size="xs" onClick={debugResetGuide}>
            {t('Clear onboarding data')}
          </Button>
          <Text size="xs" c="chatbox-secondary" ta="center">
            {t('Clears login and API settings. Keeps chats.')}
          </Text>
        </Stack>
      )}

      {/* Messages */}
      <ScrollArea viewportRef={viewportRef} className="chatbox-scroll-top-fade flex-1" type="scroll">
        <Stack gap={0} pt="md" pb="md" maw={800} mx="auto">
          {messages.map((message, index) => (
            <GuideMessage
              key={message.id}
              message={message}
              onSelectUserType={selectUserType}
              onImportConversations={importConversations}
              onSkipImport={skipImport}
              isLastMessage={index === messages.length - 1}
            />
          ))}
        </Stack>
      </ScrollArea>

      {/* Leave Confirmation Dialog */}
      {status === 'blocked' && (
        <Box className="fixed inset-0 bg-black/50 flex items-center justify-center z-[3000]" onClick={() => reset()}>
          <Box
            className="bg-chatbox-background-primary rounded-lg p-6 max-w-sm mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <Stack gap="md">
              <Title order={4}>{t('Leave Guide?')}</Title>
              <Text size="sm" c="chatbox-secondary">
                {t("You haven't completed the setup yet. Your progress will be cleared if you leave now.")}
              </Text>
              <Flex gap="sm" justify="flex-end">
                <Button variant="subtle" onClick={() => reset()}>
                  {t('Stay')}
                </Button>
                <Button
                  color="red"
                  onClick={() => {
                    clearSession()
                    proceed()
                  }}
                >
                  {t('Leave')}
                </Button>
              </Flex>
            </Stack>
          </Box>
        </Box>
      )}

      {/* Language Change Confirmation Dialog */}
      {pendingLanguage && (
        <Box
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-[3000]"
          onClick={() => setPendingLanguage(null)}
        >
          <Box
            className="bg-chatbox-background-primary rounded-lg p-6 max-w-sm mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <Stack gap="md">
              <Title order={4}>Switch Language?</Title>
              <Text size="sm" c="chatbox-secondary">
                Switching language will restart the guide and clear your current progress.
              </Text>
              <Flex gap="sm" justify="flex-end">
                <Button variant="subtle" onClick={() => setPendingLanguage(null)}>
                  Cancel
                </Button>
                <Button color="red" onClick={confirmLanguageChange}>
                  Switch to {languageNameMap[pendingLanguage]}
                </Button>
              </Flex>
            </Stack>
          </Box>
        </Box>
      )}
    </Stack>
  )
}
