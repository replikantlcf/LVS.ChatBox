import { ActionIcon, Box, Flex, ScrollArea, Text } from '@mantine/core'
import { TestId } from '@shared/automation/testids'
import { clearNetworkLog, getNetworkLog, onNetworkLogChange } from '@shared/request/network-log'
import { IconEraser, IconWorld } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const VISIBLE_ENTRIES = 50

export function NetworkInspectorRow() {
  const { t } = useTranslation()
  const [entries, setEntries] = useState(() => [...getNetworkLog()])

  const subscribe = useCallback((callback: () => void) => onNetworkLogChange(callback), [])
  useEffect(() => {
    setEntries([...getNetworkLog()])
    return subscribe(() => setEntries([...getNetworkLog()]))
  }, [subscribe])

  const visible = entries.slice(-VISIBLE_ENTRIES).reverse()

  return (
    <Box data-testid={TestId.settings.networkInspector}>
      <Flex justify="space-between" align="center" mb="xs">
        <Flex align="center" gap={6}>
          <IconWorld size={16} className="text-chatbox-tint-tertiary" />
          <Text size="sm" fw={500}>
            {t('Recent requests')}
          </Text>
        </Flex>
        <ActionIcon
          variant="subtle"
          size="sm"
          aria-label={t('Clear')}
          data-testid={TestId.settings.networkInspectorClear}
          onClick={() => clearNetworkLog()}
          disabled={entries.length === 0}
        >
          <IconEraser size={16} />
        </ActionIcon>
      </Flex>
      {visible.length === 0 ? (
        <Text size="xs" c="dimmed">
          {t('No requests recorded yet.')}
        </Text>
      ) : (
        <ScrollArea.Autosize type="always" style={{ maxHeight: 240 }}>
          <Box component="ul" style={{ listStyle: 'none', margin: 0, padding: 0 }} mb={0}>
            {visible.map((entry) => (
              <Box
                key={entry.id}
                component="li"
                py={4}
                style={{ borderBottom: '1px solid var(--mantine-color-default-border, rgba(128,128,128,0.15))' }}
              >
                <Flex align="center" gap={8}>
                  <Text size="xs" fw={600} style={{ minWidth: 44, color: entry.ok ? 'var(--mantine-color-chatbox-success, #16a34a)' : 'var(--mantine-color-chatbox-error, #dc2626)' }}>
                    {entry.method}
                  </Text>
                  <Text size="xs" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={entry.url}>
                    {entry.url}
                  </Text>
                  <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                    {entry.status ?? 'ERR'} · {entry.latencyMs}ms
                  </Text>
                </Flex>
                {entry.error && (
                  <Text size="xs" c="dimmed" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={entry.error}>
                    {entry.error}
                  </Text>
                )}
              </Box>
            ))}
          </Box>
        </ScrollArea.Autosize>
      )}
    </Box>
  )
}
