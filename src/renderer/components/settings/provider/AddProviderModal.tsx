import { Badge, Button, Flex, Stack, Text, TextInput } from '@mantine/core'
import { TestId } from '@shared/automation/testids'
import { ModelProviderType } from '@shared/types'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { v4 as uuidv4 } from 'uuid'
import { AdaptiveSelect } from '@/components/AdaptiveSelect'
import { AdaptiveModal } from '@/components/common/AdaptiveModal'
import { useSettingsStore } from '@/stores/settingsStore'
import { discoverLocalProviders, type DiscoveredLocalProvider } from './LocalProviderDiscovery'

interface AddProviderModalProps {
  opened: boolean
  onClose: () => void
}

export function AddProviderModal({ opened, onClose }: AddProviderModalProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setSettings = useSettingsStore((s) => s.setSettings)
  const customProviders = useSettingsStore((s) => s.customProviders)
  const providers = useSettingsStore((s) => s.providers)
  const [newProviderName, setNewProviderName] = useState('')
  const [newProviderMode, setNewProviderMode] = useState<ModelProviderType>(ModelProviderType.OpenAI)
  const [discovered, setDiscovered] = useState<DiscoveredLocalProvider[]>([])
  const [scanning, setScanning] = useState(false)

  useEffect(() => {
    if (!opened) return
    let cancelled = false
    setScanning(true)
    setDiscovered([])
    void discoverLocalProviders()
      .then((result) => {
        if (!cancelled) setDiscovered(result)
      })
      .finally(() => {
        if (!cancelled) setScanning(false)
      })
    return () => {
      cancelled = true
    }
  }, [opened])

  const handleAddProvider = () => {
    const pid = `custom-provider-${uuidv4()}`
    setSettings({
      customProviders: [
        ...(customProviders || []),
        {
          id: pid,
          name: newProviderName,
          type: newProviderMode,
          isCustom: true,
        },
      ],
    })
    onClose()
    navigate({
      to: '/settings/provider/$providerId',
      params: {
        providerId: pid,
      },
    })
  }

  const handleUseLocalProvider = (item: DiscoveredLocalProvider) => {
    // The same endpoint can be discovered repeatedly (and re-clicked); adopt the
    // existing custom provider for it instead of stacking duplicates.
    const normalizedHost = (host: string | undefined) =>
      (host ?? '')
        .replace(/^https?:\/\//, '')
        .replace(/\/+$/, '')
        .toLowerCase()
    const existing = (customProviders || []).find(
      (provider) => normalizedHost(providers?.[provider.id]?.apiHost) === normalizedHost(item.apiHost)
    )
    if (existing) {
      onClose()
      navigate({
        to: '/settings/provider/$providerId',
        params: { providerId: existing.id },
      })
      return
    }
    const pid = `custom-provider-${uuidv4()}`
    const hostLabel = item.apiHost.replace(/^https?:\/\//, '').replace(/\/+$/, '')
    const providerSettings = {
      apiHost: item.apiHost,
      apiKey: '',
      models: item.models,
    }
    setSettings({
      customProviders: [
        ...(customProviders || []),
        {
          id: pid,
          name: `${item.label} (${hostLabel})`,
          type: ModelProviderType.OpenAI,
          isCustom: true,
          defaultSettings: providerSettings,
        },
      ],
      providers: {
        ...(providers || {}),
        [pid]: providerSettings,
      },
    })
    onClose()
    navigate({
      to: '/settings/provider/$providerId',
      params: {
        providerId: pid,
      },
    })
  }

  return (
    <AdaptiveModal size="sm" opened={opened} onClose={onClose} centered title={t('Add provider')}>
      <Stack gap="xs">
        <Text fw={600} data-testid={TestId.settings.addProviderLocalSection}>
          {t('Local endpoints')}
        </Text>
        {scanning ? (
          <Text size="sm" c="dimmed">
            {t('Scanning local endpoints…')}
          </Text>
        ) : discovered.length === 0 ? (
          <Text size="sm" c="dimmed">
            {t('No local endpoints found')}
          </Text>
        ) : (
          <Stack gap="xs">
            {discovered.map((item) => (
              <Flex
                key={item.apiHost}
                justify="space-between"
                align="center"
                data-testid={TestId.settings.addProviderLocalEndpoint}
              >
                <Flex direction="column">
                  <Text size="sm" fw={500}>
                    {item.label}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {item.apiHost}
                  </Text>
                </Flex>
                <Flex gap="xs" align="center">
                  <Badge variant="light">{item.models.length}</Badge>
                  <Button
                    size="xs"
                    data-testid={TestId.settings.addProviderLocalUse}
                    onClick={() => handleUseLocalProvider(item)}
                  >
                    {t('Use')}
                  </Button>
                </Flex>
              </Flex>
            ))}
          </Stack>
        )}
        <Text>{t('Name')}</Text>
        <TextInput
          data-testid={TestId.settings.addProviderName}
          value={newProviderName}
          onChange={(e) => setNewProviderName(e.currentTarget.value)}
          required
          error={!newProviderName.trim() ? t('Name is required') : ''}
        />
        <Text>{t('API Mode')}</Text>
        <AdaptiveSelect
          data-testid={TestId.settings.addProviderApiMode}
          value={newProviderMode}
          classNames={{ dropdown: 'pointer-events-auto' }}
          onChange={(value) => setNewProviderMode(value as ModelProviderType)}
          data={[
            {
              value: ModelProviderType.OpenAI,
              label: t('OpenAI API Compatible'),
            },
            {
              value: ModelProviderType.OpenAIResponses,
              label: t('OpenAI Responses API Compatible'),
            },
            {
              value: ModelProviderType.Claude,
              label: t('Claude API Compatible'),
            },
            {
              value: ModelProviderType.Gemini,
              label: t('Google Gemini API Compatible'),
            },
          ]}
        />
        <AdaptiveModal.Actions>
          <AdaptiveModal.CloseButton onClick={onClose} />
          <Button
            data-testid={TestId.settings.addProviderSubmit}
            onClick={handleAddProvider}
            disabled={!newProviderName.trim()}
          >
            {t('Add')}
          </Button>
        </AdaptiveModal.Actions>
      </Stack>
    </AdaptiveModal>
  )
}
