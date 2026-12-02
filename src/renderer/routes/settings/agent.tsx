import { createFileRoute } from '@tanstack/react-router'
import { NumberInput } from '@mantine/core'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { CopilotMemoriesSection, MemoriesSection, SoulEditor } from '@/components/settings/agent-persona'
import { SettingRow, SettingSwitchRow, SettingsListItem, SettingsPage, SettingsSection } from '@/components/settings/SettingsLayout'
import { useSettingsStore } from '@/stores/settingsStore'
import { useUIStore } from '@/stores/uiStore'
import { featureFlags } from '@/utils/feature-flags'

export const Route = createFileRoute('/settings/agent')({
  component: RouteComponent,
})

export function RouteComponent() {
  const { t } = useTranslation()
  const smartSwitchingDefault = useUIStore((s) => s.agentModeSmartSwitchingDefault)
  const setAgentModeSmartSwitchingDefault = useUIStore((s) => s.setAgentModeSmartSwitchingDefault)
  const memoryEnabled = useSettingsStore((s) => s.memoryEnabled !== false)
  const memoryEntryMaxChars = useSettingsStore((s) => s.memoryEntryMaxChars)
  const memoryPromptMaxChars = useSettingsStore((s) => s.memoryPromptMaxChars)
  const setSettings = useSettingsStore((s) => s.setSettings)
  // Memory is global and platform-independent; Smart Switching and Soul only mean
  // something where agent mode runs, so the page narrows to memory elsewhere.
  const showAgentSettings = featureFlags.agentMode
  const memoryEntryMaxCharsId = useId()
  const memoryPromptMaxCharsId = useId()

  return (
    <SettingsPage
      title={showAgentSettings ? t('Agent') : t('Memory')}
      description={showAgentSettings ? t('Configure default agent behavior, its Soul, and its memories.') : undefined}
    >
      <SettingsSection title={t('Behavior')}>
        {showAgentSettings && (
          <SettingSwitchRow
            id="smart-switching"
            label={t('Smart Switching')}
            description={t('Suggest Work Mode on the first message.')}
            checked={smartSwitchingDefault}
            onChange={setAgentModeSmartSwitchingDefault}
          />
        )}
        <SettingSwitchRow
          id="memory"
          label={t('Memory')}
          description={t(
            'Save facts from conversations and recall them in new chats. Works in both Chat and Work Mode.'
          )}
          checked={memoryEnabled}
          onChange={(checked) => setSettings({ memoryEnabled: checked })}
        />
      </SettingsSection>

      <SettingsSection
        title={t('Memory limits')}
        description={t('Newer facts are kept first; oldest are dropped when the budget is exceeded. Pinned facts are exempt.')}
      >
        <SettingRow
          id={memoryEntryMaxCharsId}
          label={t('Max characters per fact')}
          control={
            <NumberInput
              value={memoryEntryMaxChars}
              onChange={(value) =>
                setSettings({ memoryEntryMaxChars: typeof value === 'number' ? value : undefined })
              }
              min={100}
              max={10_000}
              step={50}
              clampBehavior="strict"
              style={{ width: 140 }}
            />
          }
        />
        <SettingRow
          id={memoryPromptMaxCharsId}
          label={t('Max characters injected into the prompt')}
          control={
            <NumberInput
              value={memoryPromptMaxChars}
              onChange={(value) =>
                setSettings({ memoryPromptMaxChars: typeof value === 'number' ? value : undefined })
              }
              min={1_000}
              max={100_000}
              step={500}
              thousandSeparator=","
              clampBehavior="strict"
              style={{ width: 160 }}
            />
          }
        />
      </SettingsSection>

      {showAgentSettings && (
        <SettingsSection
          title="Soul"
          description={t(
            'Soul defines who your agent is — persona, tone, and boundaries. It replaces per-session system prompts in agent mode and is loaded when an agent session starts.'
          )}
        >
          <SettingsListItem className="!block">
            <SoulEditor />
          </SettingsListItem>
        </SettingsSection>
      )}

      <MemoriesSection />

      <CopilotMemoriesSection />
    </SettingsPage>
  )
}
