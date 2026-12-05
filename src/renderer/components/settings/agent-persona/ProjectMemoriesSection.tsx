import { Badge, Box, Button, Flex, Loader, Text } from '@mantine/core'
import { estimateMemoryPromptChars } from '@shared/agent-persona/prompt'
import type { MemoryEntry } from '@shared/types/agent-persona'
import { compareMemoryEntriesByPriority, MEMORY_PROMPT_MAX_CHARS, MEMORY_PROMPT_MAX_ENTRIES } from '@shared/types/agent-persona'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import PopoverConfirm from '@/components/common/PopoverConfirm'
import { SettingsListItem, SettingsSection } from '@/components/settings/SettingsLayout'
import {
  clearProjectMemories,
  deleteProjectMemory,
  listAllProjectMemories,
  listMemories,
  setMemoryContentForScope,
  setMemoryPinnedForScope,
} from '@/stores/agentPersonaStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { add as addToast } from '@/stores/toastActions'
import { MemoryEntryItem } from './MemoryEntryItem'

interface ProjectMemoryGroup {
  projectKey: string
  entries: MemoryEntry[]
}

/**
 * Every project (working directory) that has its own memories, grouped by the
 * stored buckets. Project facts load alongside global memories only in sessions
 * that use the same folder, so they are managed here rather than in the global
 * list above.
 */
export function ProjectMemoriesSection() {
  const { t } = useTranslation()
  const memoryPromptMaxChars = useSettingsStore((s) => s.memoryPromptMaxChars)
  const memoryPromptMaxEntries = useSettingsStore((s) => s.memoryPromptMaxEntries)
  const memoryEntryMaxChars = useSettingsStore((s) => s.memoryEntryMaxChars)
  const [record, setRecord] = useState<Record<string, MemoryEntry[]> | null>(null)
  const [globalMemories, setGlobalMemories] = useState<MemoryEntry[]>([])

  const refresh = useCallback(() => {
    listAllProjectMemories()
      .catch(() => ({}))
      .then(setRecord)
    listMemories()
      .catch(() => [])
      .then(setGlobalMemories)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const groups = useMemo<ProjectMemoryGroup[]>(() => {
    if (!record) return []
    return Object.entries(record)
      .filter(([, entries]) => entries.length > 0)
      .map(([projectKey, entries]) => ({ projectKey, entries }))
      .sort((a, b) => a.projectKey.localeCompare(b.projectKey))
  }, [record])

  const handleDelete = useCallback(
    async (projectKey: string, id: string) => {
      try {
        await deleteProjectMemory(projectKey, id)
        setRecord((current) => ({
          ...current,
          [projectKey]: (current?.[projectKey] ?? []).filter((entry) => entry.id !== id),
        }))
      } catch {
        addToast(t('Failed to load memories.'))
      }
    },
    [t]
  )

  const handleClear = useCallback(
    async (projectKey: string) => {
      try {
        await clearProjectMemories(projectKey)
        setRecord((current) => ({ ...current, [projectKey]: [] }))
      } catch {
        addToast(t('Failed to load memories.'))
      }
    },
    [t]
  )

  const handleTogglePin = useCallback(
    async (projectKey: string, entry: MemoryEntry) => {
      try {
        await setMemoryPinnedForScope({ type: 'project', projectKey }, entry.id, !entry.pinned)
        setRecord((current) => ({
          ...current,
          [projectKey]: (current?.[projectKey] ?? []).map((item) =>
            item.id === entry.id ? { ...item, pinned: !entry.pinned } : item
          ),
        }))
      } catch {
        addToast(t('Failed to load memories.'))
      }
    },
    [t]
  )

  const handleEdit = useCallback(
    (projectKey: string, entry: MemoryEntry) => (content: string) =>
      setMemoryContentForScope({ type: 'project', projectKey }, entry.id, content),
    []
  )

  if (record === null) {
    return (
      <Flex justify="center" py="sm">
        <Loader size="sm" />
      </Flex>
    )
  }

  if (groups.length === 0) return null

  const budget = memoryPromptMaxChars ?? MEMORY_PROMPT_MAX_CHARS
  const maxEntries = memoryPromptMaxEntries ?? MEMORY_PROMPT_MAX_ENTRIES

  return (
    <SettingsSection
      title={t('Project Memories')}
      description={t(
        'Facts saved while working in a specific folder. They load alongside global memories only in sessions that use the same folder.'
      )}
    >
      {groups.map((group) => (
        <Fragment key={group.projectKey}>
          <SettingsListItem tint="secondary">
            <Text fz={14} fw={600} truncate title={group.projectKey}>
              {group.projectKey}
            </Text>
            <Badge size="sm" variant="light" color="chatbox-secondary">
              {group.entries.length}
            </Badge>
            <Box flex={1} />
            <Text fz={12} c="chatbox-tertiary">
              {t('{{used}} / {{budget}} chars with global', {
                used: estimateMemoryPromptChars([...group.entries, ...globalMemories], {
                  budget,
                  maxEntries,
                }),
                budget,
              })}
            </Text>
            <PopoverConfirm
              title={t('Clear all memories for this project? This cannot be undone.')}
              confirmButtonText={t('Clear all') ?? undefined}
              confirmButtonColor="chatbox-error"
              onConfirm={() => void handleClear(group.projectKey)}
            >
              <Button size="compact-sm" variant="subtle" color="chatbox-error">
                {t('Clear all')}
              </Button>
            </PopoverConfirm>
          </SettingsListItem>
          {[...group.entries].sort(compareMemoryEntriesByPriority)
            .map((entry) => (
              <MemoryEntryItem
                key={entry.id}
                entry={entry}
                onDelete={() => void handleDelete(group.projectKey, entry.id)}
                onTogglePin={() => void handleTogglePin(group.projectKey, entry)}
                onEdit={handleEdit(group.projectKey, entry)}
                maxChars={memoryEntryMaxChars}
              />
            ))}
        </Fragment>
      ))}
    </SettingsSection>
  )
}
