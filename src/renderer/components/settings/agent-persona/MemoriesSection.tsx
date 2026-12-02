import { Badge, Button, FileButton, Flex, Loader, Text } from '@mantine/core'
import type { LocalMemoryCandidate } from '@shared/agent-persona/memory-import'
import type { MemoryEntry } from '@shared/types/agent-persona'
import { MEMORY_MAX_ENTRIES, MEMORY_PROMPT_MAX_CHARS, MEMORY_PROMPT_MAX_ENTRIES } from '@shared/types/agent-persona'
import { IconDownload, IconRefresh, IconUpload } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SettingsListItem, SettingsSection } from '@/components/settings/SettingsLayout'
import platform from '@/platform'
import {
  deleteMemory,
  hasCompletedLocalMemoryAutoScan,
  importMemories,
  listMemories,
  markLocalMemoryAutoScanCompleted,
  setMemoryContent,
  setMemoryPinned,
} from '@/stores/agentPersonaStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { add as addToast } from '@/stores/toastActions'
import { MemoryEntryItem } from './MemoryEntryItem'
import { MemoryImportReviewModal } from './MemoryImportReviewModal'

/** Approximate the prompt budget the memories would occupy (mirrors buildMemoriesSection). */
function estimateMemoryBudget(memories: MemoryEntry[], budget: number, maxEntries: number): number {
  const pinned = memories.filter((entry) => entry.pinned).sort((a, b) => b.createdAt - a.createdAt)
  const unpinned = memories.filter((entry) => !entry.pinned).sort((a, b) => b.createdAt - a.createdAt)
  let used = 0
  let acceptedCount = 0
  for (const entry of [...pinned, ...unpinned]) {
    if (acceptedCount >= maxEntries) break
    const line = `- [${entry.id}]${entry.pinned ? ' (pinned)' : ''} ${entry.content}`
    if (used + line.length > budget) continue
    used += line.length
    acceptedCount += 1
  }
  return used
}

const MEMORIES_EXPORT_VERSION = 1

export function memoriesToJSON(memories: MemoryEntry[]): string {
  return JSON.stringify(
    {
      version: MEMORIES_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      memories: memories.map((entry) => ({
        id: entry.id,
        content: entry.content,
        pinned: Boolean(entry.pinned),
        createdAt: entry.createdAt,
      })),
    },
    null,
    2
  )
}

export function memoriesToMarkdown(memories: MemoryEntry[]): string {
  const lines = ['# Chatbox Memories', '']
  for (const entry of memories) {
    lines.push(`- [${entry.id}]${entry.pinned ? ' (pinned)' : ''} ${entry.content}`)
  }
  return `${lines.join('\n')}\n`
}

/** Parse a JSON or Markdown export back into memory contents. */
export function parseMemoriesExport(text: string): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const data = JSON.parse(trimmed)
      const list: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.memories) ? data.memories : []
      return list
        .map((entry) =>
          typeof entry === 'string' ? entry : entry && typeof entry === 'object' && 'content' in entry && typeof entry.content === 'string' ? entry.content : ''
        )
        .filter((content: string) => content.trim().length > 0)
    } catch {
      return []
    }
  }
  // Markdown: lines of the form "- [id] (pinned) content" or plain "- content".
  return trimmed
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).replace(/^\[[^\]]+\]\s*/, '').replace(/^\(pinned\)\s*/, ''))
    .filter((content) => content.trim().length > 0)
}

export function MemoriesSection() {
  const { t } = useTranslation()
  const memoryPromptMaxChars = useSettingsStore((s) => s.memoryPromptMaxChars)
  const memoryPromptMaxEntries = useSettingsStore((s) => s.memoryPromptMaxEntries)
  const [memories, setMemories] = useState<MemoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [scanComplete, setScanComplete] = useState(false)
  const [candidates, setCandidates] = useState<LocalMemoryCandidate[]>([])
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([])
  const [reviewOpened, setReviewOpened] = useState(false)
  const [importing, setImporting] = useState(false)

  const refresh = useCallback(async () => {
    const entries = await listMemories()
    setMemories(entries)
    setLoading(false)
  }, [])

  const scanLocalMemories = useCallback(
    async (existingMemories: MemoryEntry[], openReview: boolean) => {
      if (!platform.scanLocalAgentMemories) return
      setScanning(true)
      try {
        const result = await platform.scanLocalAgentMemories()
        const existing = new Set(existingMemories.map((entry) => entry.content))
        const newCandidates = result.candidates.filter((candidate) => !existing.has(candidate.content))
        setCandidates(newCandidates)
        setSelectedCandidateIds(newCandidates.map((candidate) => candidate.id))
        if (openReview && newCandidates.length > 0) setReviewOpened(true)
      } catch {
        addToast(t('Failed to scan local memories.'))
      } finally {
        setScanning(false)
        setScanComplete(true)
      }
    },
    [t]
  )

  useEffect(() => {
    let mounted = true
    void listMemories().then(async (entries) => {
      if (!mounted) return
      setMemories(entries)
      setLoading(false)
      // The scan auto-runs only on its first opportunity per device; afterwards
      // it is triggered manually via the "Scan again" button.
      if (!platform.scanLocalAgentMemories) return
      if (await hasCompletedLocalMemoryAutoScan()) return
      if (!mounted) return
      await markLocalMemoryAutoScanCompleted()
      await scanLocalMemories(entries, true)
    })
    return () => {
      mounted = false
    }
  }, [scanLocalMemories])

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteMemory(id)
      await refresh()
    },
    [refresh]
  )

  const handleTogglePin = useCallback(
    async (entry: MemoryEntry) => {
      await setMemoryPinned(entry.id, !entry.pinned)
      await refresh()
    },
    [refresh]
  )

  const handleEditContent = useCallback(
    async (entry: MemoryEntry, content: string) => {
      const ok = await setMemoryContent(entry.id, content)
      if (ok) await refresh()
      return ok
    },
    [refresh]
  )

  const handleImport = useCallback(async () => {
    const selected = candidates.filter((candidate) => selectedCandidateIds.includes(candidate.id))
    if (selected.length === 0) return
    setImporting(true)
    try {
      const result = await importMemories(selected.map((candidate) => candidate.content))
      const entries = await listMemories()
      setMemories(entries)
      setReviewOpened(false)
      await scanLocalMemories(entries, false)
      const skippedEntries = result.skippedDuplicate + result.skippedEmpty + result.skippedTooLong + result.skippedLimit
      addToast(
        t(
          'Imported {{imported}} memories. {{skipped}} duplicate, invalid, oversized, or over-limit entries were skipped.',
          {
            imported: result.imported,
            skipped: skippedEntries,
          }
        )
      )
    } catch {
      addToast(t('Failed to import memories.'))
    } finally {
      setImporting(false)
    }
  }, [candidates, scanLocalMemories, selectedCandidateIds, t])

  const handleRescan = useCallback(async () => {
    const entries = await listMemories()
    setMemories(entries)
    await scanLocalMemories(entries, true)
  }, [scanLocalMemories])

  const handleExport = useCallback(
    async (format: 'json' | 'markdown') => {
      if (memories.length === 0) return
      const content = format === 'json' ? memoriesToJSON(memories) : memoriesToMarkdown(memories)
      const filename = format === 'json' ? 'chatbox-memories.json' : 'chatbox-memories.md'
      try {
        await platform.exporter.exportTextFile(filename, content)
        addToast(t('Exported {{count}} memories.', { count: memories.length }))
      } catch {
        addToast(t('Failed to export memories.'))
      }
    },
    [memories, t]
  )

  const handleImportFile = useCallback(
    async (file: File | null) => {
      if (!file) return
      setImporting(true)
      try {
        const text = await file.text()
        const contents = parseMemoriesExport(text)
        if (contents.length === 0) {
          addToast(t('No memories found in the file.'))
          return
        }
        const result = await importMemories(contents)
        const entries = await listMemories()
        setMemories(entries)
        const skippedEntries = result.skippedDuplicate + result.skippedEmpty + result.skippedTooLong + result.skippedLimit
        addToast(
          t(
            'Imported {{imported}} memories. {{skipped}} duplicate, invalid, oversized, or over-limit entries were skipped.',
            { imported: result.imported, skipped: skippedEntries }
          )
        )
      } catch {
        addToast(t('Failed to import memories.'))
      } finally {
        setImporting(false)
      }
    },
    [t]
  )

  return (
    <>
      <SettingsSection
        title={t('Memories')}
        description={
          platform.scanLocalAgentMemories
            ? `${t(
                'Facts saved from your conversations. They are loaded into new conversations; deleting one only affects future ones.'
              )} ${t(
                'Local Claude and Codex memories are scanned automatically only once; use the scan button to check for new ones. Nothing is imported until you review and confirm it.'
              )}`
            : t(
                'Facts saved from your conversations. They are loaded into new conversations; deleting one only affects future ones.'
              )
        }
        action={
          <Flex align="center" gap="xs">
            <Badge size="sm" variant="light" color="chatbox-secondary">
              {memories.length}/{MEMORY_MAX_ENTRIES}
            </Badge>
            {memories.length > 0 && (
              <Text fz={12} c="chatbox-tertiary">
                {t('{{used}} / {{budget}} chars · {{pinned}} pinned', {
                  used: estimateMemoryBudget(
                    memories,
                    memoryPromptMaxChars ?? MEMORY_PROMPT_MAX_CHARS,
                    memoryPromptMaxEntries ?? MEMORY_PROMPT_MAX_ENTRIES
                  ),
                  budget: memoryPromptMaxChars ?? MEMORY_PROMPT_MAX_CHARS,
                  pinned: memories.filter((entry) => entry.pinned).length,
                })}
              </Text>
            )}
            {platform.scanLocalAgentMemories && (
              <Button
                size="compact-sm"
                variant="subtle"
                color="chatbox-gray"
                leftSection={<IconRefresh size={14} />}
                loading={scanning}
                onClick={() => void handleRescan()}
              >
                {t('Scan again')}
              </Button>
            )}
            <Button
              size="compact-sm"
              variant="subtle"
              color="chatbox-gray"
              leftSection={<IconDownload size={14} />}
              disabled={memories.length === 0}
              onClick={() => void handleExport('json')}
            >
              {t('Export')}
            </Button>
            <FileButton
              accept=".json,.md,.markdown,application/json,text/markdown,text/plain"
              onChange={(file) => void handleImportFile(file)}
            >
              {(props) => (
                <Button
                  {...props}
                  size="compact-sm"
                  variant="subtle"
                  color="chatbox-gray"
                  leftSection={<IconUpload size={14} />}
                  loading={importing}
                >
                  {t('Import')}
                </Button>
              )}
            </FileButton>
          </Flex>
        }
      >
        {(loading || scanning) && (
          <SettingsListItem>
            <Loader size="xs" />
            {scanning && (
              <Text fz={14} c="chatbox-tertiary">
                {t('Scanning local memories…')}
              </Text>
            )}
          </SettingsListItem>
        )}
        {!scanning && candidates.length > 0 && (
          <SettingsListItem tint="brand">
            <Text fz={14} flex={1}>
              {t('Found {{count}} new local memories.', { count: candidates.length })}
            </Text>
            <Button size="compact-sm" variant="light" onClick={() => setReviewOpened(true)}>
              {t('Review')}
            </Button>
          </SettingsListItem>
        )}
        {!scanning && scanComplete && candidates.length === 0 && (
          <SettingsListItem>
            <Text fz={14} c="chatbox-tertiary">
              {t('No new local memories were found.')}
            </Text>
          </SettingsListItem>
        )}
        {!loading && memories.length === 0 && (
          <SettingsListItem>
            <Text fz={14} c="chatbox-tertiary">
              {t('No memories yet. The agent saves durable facts here as you work together.')}
            </Text>
          </SettingsListItem>
        )}
        {[...memories]
          .sort((a, b) => {
            const ap = a.pinned ? 1 : 0
            const bp = b.pinned ? 1 : 0
            if (ap !== bp) return bp - ap
            return b.createdAt - a.createdAt
          })
          .map((entry) => (
            <MemoryEntryItem
              key={entry.id}
              entry={entry}
              onDelete={() => void handleDelete(entry.id)}
              onTogglePin={() => void handleTogglePin(entry)}
              onEdit={(content) => handleEditContent(entry, content)}
            />
          ))}
      </SettingsSection>
      <MemoryImportReviewModal
        opened={reviewOpened}
        candidates={candidates}
        selectedIds={selectedCandidateIds}
        importing={importing}
        onClose={() => setReviewOpened(false)}
        onSelectedIdsChange={setSelectedCandidateIds}
        onImport={() => void handleImport()}
      />
    </>
  )
}
