import { Box, Button, Stack, Text } from '@mantine/core'
import { TestId } from '@shared/automation/testids'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { testLocalConnection, type LocalConnectionTestResult } from './LocalProviderDiscovery'

interface ProviderConnectionTestProps {
  apiHost: string
}

export function ProviderConnectionTest({ apiHost }: ProviderConnectionTestProps) {
  const { t } = useTranslation()
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<LocalConnectionTestResult | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const handleTest = async () => {
    if (!apiHost) return
    setTesting(true)
    setResult(null)
    const testResult = await testLocalConnection(apiHost)
    if (!mountedRef.current) return
    setResult(testResult)
    setTesting(false)
  }

  return (
    <Stack gap="xs">
      <Button
        size="sm"
        variant="light"
        data-testid={TestId.settings.providerConnectionTest}
        onClick={handleTest}
        loading={testing}
        disabled={!apiHost}
      >
        {t('Test connection')}
      </Button>
      {result && (
        <Box data-testid={TestId.settings.providerConnectionTestResult}>
          {result.ok ? (
            <Stack gap={2}>
              <Text size="sm" c="chatbox-success">
                {t('Connected in {{ms}} ms', { ms: result.latencyMs })}
              </Text>
              <Text size="sm" c="dimmed">
                {t('Models: {{count}}', { count: result.models.length })}
              </Text>
              {result.models.slice(0, 8).map((model) => (
                <Text key={model.modelId} size="xs" c="dimmed">
                  - {model.nickname || model.modelId}
                  {model.contextWindow ? ` (${t('context')}: ${model.contextWindow.toLocaleString()})` : ''}
                </Text>
              ))}
            </Stack>
          ) : (
            <Text size="sm" c="chatbox-error">
              {t('Connection failed')}: {result.error}
            </Text>
          )}
        </Box>
      )}
    </Stack>
  )
}
