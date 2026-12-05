import { ActionIcon, Badge, Button, Text, Textarea } from '@mantine/core'
import type { MemoryEntry } from '@shared/types/agent-persona'
import { MEMORY_ENTRY_MAX_CHARS } from '@shared/types/agent-persona'
import { IconEdit, IconPin, IconPinFilled, IconTrash } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SettingsListItem } from '@/components/settings/SettingsLayout'

export function MemoryEntryItem({
  entry,
  onDelete,
  onTogglePin,
  onEdit,
  maxChars = MEMORY_ENTRY_MAX_CHARS,
}: {
  entry: MemoryEntry
  onDelete: () => void
  onTogglePin?: () => void
  onEdit?: (content: string) => Promise<boolean> | boolean
  /** Configured per-user limit; the editor must validate against the same value the service enforces. */
  maxChars?: number
}) {
  const { t } = useTranslation()
  const pinned = Boolean(entry.pinned)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(entry.content)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setDraft(entry.content)
  }, [entry.content])

  const handleSave = useCallback(async () => {
    if (!onEdit || saving) return
    setSaving(true)
    try {
      const ok = await onEdit(draft)
      if (ok) setEditing(false)
    } finally {
      setSaving(false)
    }
  }, [draft, onEdit, saving])

  const overLimit = draft.trim().length > maxChars

  return (
    <SettingsListItem className="!items-start">
      {editing ? (
        <div className="flex flex-col gap-1 flex-1 min-w-0">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.currentTarget.value)}
            autosize
            minRows={1}
            maxRows={8}
            fz={14}
            aria-label={String(t('Edit fact'))}
          />
          <div className="flex items-center gap-2">
            {overLimit && (
              <Text fz={12} c="chatbox-error">
                {t('Too long (max {{max}} characters).', { max: maxChars })}
              </Text>
            )}
            <Button
              size="compact-xs"
              variant="filled"
              loading={saving}
              disabled={overLimit || !draft.trim()}
              onClick={() => void handleSave()}
            >
              {t('Save')}
            </Button>
            <Button
              size="compact-xs"
              variant="subtle"
              color="chatbox-gray"
              disabled={saving}
              onClick={() => {
                setDraft(entry.content)
                setEditing(false)
              }}
            >
              {t('Cancel')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-0.5 flex-1 min-w-0">
            <div className="flex items-start gap-1">
              {pinned && (
                <Badge size="xs" variant="light" color="chatbox-brand">
                  {t('Pinned')}
                </Badge>
              )}
              <Text fz={14} lh="20px" className="whitespace-pre-wrap break-words">
                {entry.content}
              </Text>
            </div>
            <Text fz={12} lh="18px" c="chatbox-tertiary">
              {new Date(entry.createdAt).toLocaleDateString()}
              {entry.sourceSessionId ? (
                <span title={entry.sourceSessionId}>
                  {' · '}
                  {t('saved in session')} {entry.sourceSessionId.slice(0, 8)}
                </span>
              ) : null}
            </Text>
          </div>
          <div className="flex items-center gap-0.5">
            {onEdit && (
              <ActionIcon
                variant="subtle"
                color="chatbox-secondary"
                size="sm"
                aria-label={t('Edit')}
                title={t('Edit')}
                onClick={() => setEditing(true)}
              >
                <IconEdit size={16} />
              </ActionIcon>
            )}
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
        </>
      )}
    </SettingsListItem>
  )
}
