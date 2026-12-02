import { ActionIcon, Badge, Text } from '@mantine/core'
import type { MemoryEntry } from '@shared/types/agent-persona'
import { IconPin, IconPinFilled, IconTrash } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { SettingsListItem } from '@/components/settings/SettingsLayout'

export function MemoryEntryItem({
  entry,
  onDelete,
  onTogglePin,
}: {
  entry: MemoryEntry
  onDelete: () => void
  onTogglePin?: () => void
}) {
  const { t } = useTranslation()
  const pinned = Boolean(entry.pinned)
  return (
    <SettingsListItem className="!items-start">
      <div className="flex flex-col gap-0.5 flex-1 min-w-0">
        <div className="flex items-start gap-1">
          {pinned && <Badge size="xs" variant="light" color="chatbox-brand">
            {t('Pinned')}
          </Badge>}
          <Text fz={14} lh="20px" className="whitespace-pre-wrap break-words">
            {entry.content}
          </Text>
        </div>
        <Text fz={12} lh="18px" c="chatbox-tertiary">
          {new Date(entry.createdAt).toLocaleDateString()}
        </Text>
      </div>
      <div className="flex items-center gap-0.5">
        {onTogglePin && (
          <ActionIcon
            variant="subtle"
            color={pinned ? 'chatbox-brand' : 'chatbox-tertiary'}
            size="sm"
            aria-label={pinned ? t('Unpin') : t('Pin')}
            title={pinned ? t('Unpin') : t('Pin')}
            onClick={onTogglePin}
          >
            {pinned ? <IconPinFilled size={16} /> : <IconPin size={16} />}
          </ActionIcon>
        )}
        <ActionIcon variant="subtle" color="chatbox-error" size="sm" aria-label={t('Delete')} onClick={onDelete}>
          <IconTrash size={16} />
        </ActionIcon>
      </div>
    </SettingsListItem>
  )
}
