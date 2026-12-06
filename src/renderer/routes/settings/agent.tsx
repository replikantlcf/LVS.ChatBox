import { Button, Input, NumberInput } from '@mantine/core'
import { IconDownload } from '@tabler/icons-react'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CopilotMemoriesSection,
  MemoriesSection,
  ProjectMemoriesSection,
  SoulEditor,
} from '@/components/settings/agent-persona'
import {
  SettingRow,
  SettingSwitchRow,
  SettingsListItem,
  SettingsPage,
  SettingsSection,
} from '@/components/settings/SettingsLayout'
import { useSettingsStore } from '@/stores/settingsStore'
import { add as addToast } from '@/stores/toastActions'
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
  const conversationHistorySearchEnabled = useSettingsStore((s) => s.conversationHistorySearchEnabled === true)
  const memoryEntryMaxChars = useSettingsStore((s) => s.memoryEntryMaxChars)
  const memoryPromptMaxChars = useSettingsStore((s) => s.memoryPromptMaxChars)
  const memoryPromptMaxEntries = useSettingsStore((s) => s.memoryPromptMaxEntries)
  const setSettings = useSettingsStore((s) => s.setSettings)
  // Memory is global and platform-independent; Smart Switching and Soul only mean
  // something where agent mode runs, so the page narrows to memory elsewhere.
  const showAgentSettings = featureFlags.agentMode
  const memoryEntryMaxCharsId = useId()
  const memoryPromptMaxCharsId = useId()
  const memoryPromptMaxEntriesId = useId()
  const localOnlyMode = useSettingsStore((s) => s.localOnlyMode === true)
  const localOnlyAllowedHosts = useSettingsStore((s) => s.localOnlyAllowedHosts ?? [])
  const localOnlyModeId = useId()
  const localOnlyHostsId = useId()
  const resetToLocalProfile = useCallback(() => {
    setSettings({ localOnlyMode: true, autoUpdate: false })
    addToast(t('Local profile applied: local-only mode on, auto-update off.'))
  }, [setSettings, t])

  return (
    <SettingsPage
      title={showAgentSettings ? t('Agent') : t('Memory')}
      description={showAgentSettings ? t('Configure default agent behavior, its Soul, and its memories.') : undefined}
    >
      <SettingsSection title={t('Behavior')}>
        {showAgentSettings && (
          <SettingSwitchRow
            settingId="smart-switching"
            label={t('Smart Switching')}
            description={t('Suggest Work Mode on the first message.')}
            checked={smartSwitchingDefault}
            onChange={setAgentModeSmartSwitchingDefault}
          />
        )}
        <SettingSwitchRow
          settingId="memory"
          label={t('Memory')}
          description={t(
            'Save facts from conversations and recall them in new chats. Works in both Chat and Work Mode.'
          )}
          checked={memoryEnabled}
          onChange={(checked) => setSettings({ memoryEnabled: checked })}
        />
        <SettingSwitchRow
          label={t('Conversation History Search')}
          description={t('Let the model search older messages in this conversation and receive matching excerpts.')}
          checked={conversationHistorySearchEnabled}
          onChange={(checked) => setSettings({ conversationHistorySearchEnabled: checked })}
        />
      </SettingsSection>

      <SettingsSection
        title={t('Memory limits')}
        description={t(
          'Newer facts are kept first; oldest are dropped when the budget is exceeded. Pinned facts are exempt.'
        )}
      >
        <SettingRow
          settingId={memoryEntryMaxCharsId}
          label={t('Max characters per fact')}
          control={
            <NumberInput
              value={memoryEntryMaxChars}
              onChange={(value) => setSettings({ memoryEntryMaxChars: typeof value === 'number' ? value : undefined })}
              min={100}
              max={10_000}
              step={50}
              clampBehavior="strict"
              style={{ width: 140 }}
            />
          }
        />
        <SettingRow
          settingId={memoryPromptMaxCharsId}
          label={t('Max characters injected into the prompt')}
          control={
            <NumberInput
              value={memoryPromptMaxChars}
              onChange={(value) => setSettings({ memoryPromptMaxChars: typeof value === 'number' ? value : undefined })}
              min={1_000}
              max={100_000}
              step={500}
              thousandSeparator=","
              clampBehavior="strict"
              style={{ width: 160 }}
            />
          }
        />
        <SettingRow
          settingId={memoryPromptMaxEntriesId}
          label={t('Max facts injected into the prompt')}
          control={
            <NumberInput
              value={memoryPromptMaxEntries}
              onChange={(value) =>
                setSettings({ memoryPromptMaxEntries: typeof value === 'number' ? value : undefined })
              }
              min={1}
              max={100}
              step={1}
              clampBehavior="strict"
              style={{ width: 120 }}
            />
          }
        />
      </SettingsSection>

      <SettingsSection
        title={t('Local-only mode')}
        description={t(
          'Block all network requests except local endpoints (localhost / LAN) and the hosts below. Useful for offline or air-gapped use.'
        )}
      >
        <SettingSwitchRow
          settingId={localOnlyModeId}
          label={t('Local-only mode')}
          description={t('Allow only local and allow-listed hosts.')}
          checked={localOnlyMode}
          onChange={(checked) => setSettings({ localOnlyMode: checked })}
        />
        <SettingRow
          settingId={localOnlyHostsId}
          label={t('Allowed hosts')}
          control={
            <Input
              value={localOnlyAllowedHosts.join(', ')}
              onChange={(e) => {
                const hosts = e.currentTarget.value
                  .split(',')
                  .map((h) => h.trim())
                  .filter(Boolean)
                setSettings({ localOnlyAllowedHosts: hosts })
              }}
              placeholder={t('example.com, api.internal')}
              style={{ width: 260 }}
            />
          }
        />
        <SettingsListItem>
          <Button
            size="compact-sm"
            variant="light"
            leftSection={<IconDownload size={14} />}
            onClick={resetToLocalProfile}
            disabled={localOnlyMode}
          >
            {t('Reset to local profile')}
          </Button>
        </SettingsListItem>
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

      <ProjectMemoriesSection />

      <CopilotMemoriesSection />
    </SettingsPage>
  )
}
