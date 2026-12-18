import { Badge, Button, FileButton, Flex, Loader, Text } from '@mantine/core'
import type { LocalMemoryCandidate } from '@shared/agent-persona/memory-import'
import { estimateMemoryPromptChars } from '@shared/agent-persona/prompt'
import type { MemoryEntry } from '@shared/types/agent-persona'
import {
  compareMemoryEntriesByPriority,
  MEMORY_ENTRY_MAX_CHARS,
  MEMORY_MAX_ENTRIES,
  MEMORY_PROMPT_MAX_CHARS,
  MEMORY_PROMPT_MAX_ENTRIES,
} from '@shared/types/agent-persona'
import { IconDownload, IconRefresh, IconUpload } from '@tabler/icons-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SettingsListItem, SettingsSection } from '@/components/settings/SettingsLayout'
import platform from '@/platform'
import {
  addProjectMemory,
  deleteMemory,
  hasCompletedLocalMemoryAutoScan,
  importMemories,
  listAllProjectMemories,
  listMemories,
  listProjectMemories,
  markLocalMemoryAutoScanCompleted,
  setMemoryContent,
  setMemoryPinned,
} from '@/stores/agentPersonaStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { add as addToast } from '@/stores/toastActions'
import { MemoryEntryItem } from './MemoryEntryItem'
import { MemoryImportReviewModal } from './MemoryImportReviewModal'

export interface ParsedMemoriesExport {
  global: string[]
  projects: Record<string, string[]>
}

const MEMORIES_EXPORT_VERSION = 1
const MARKDOWN_PROJECT_HEADER = '## Project: '

const serializeEntry = (entry: MemoryEntry) => ({
  id: entry.id,
  content: entry.content,
  pinned: Boolean(entry.pinned),
  createdAt: entry.createdAt,
})

export function memoriesToJSON(memories: MemoryEntry[], projects?: Record<string, MemoryEntry[]>): string {
  const payload: Record<string, unknown> = {
    version: MEMORIES_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    memories: memories.map(serializeEntry),
  }
  if (projects) {
    const nonEmpty = Object.fromEntries(Object.entries(projects).filter(([, entries]) => entries.length > 0))
    if (Object.keys(nonEmpty).length > 0)
      payload.projects = Object.fromEntries(
        Object.entries(nonEmpty).map(([key, entries]) => [key, entries.map(serializeEntry)])
      )
  }
  return JSON.stringify(payload, null, 2)
}

export function memoriesToMarkdown(memories: MemoryEntry[], projects?: Record<string, MemoryEntry[]>): string {
  const lines = ['# LVS.ChatBox Memories', '']
  for (const entry of memories) {
    lines.push(`- [${entry.id}]${entry.pinned ? ' (pinned)' : ''} ${entry.content}`)
  }
  for (const [projectKey, entries] of Object.entries(projects ?? {})) {
    if (entries.length === 0) continue
    lines.push('', `${MARKDOWN_PROJECT_HEADER}${projectKey}`, '')
    for (const entry of entries) {
      lines.push(`- [${entry.id}]${entry.pinned ? ' (pinned)' : ''} ${entry.content}`)
    }
  }
  return `${lines.join('\n')}\n`
}

/** Parse a JSON or Markdown export back into memory contents, keeping project buckets separate. */
export function parseMemoriesExport(text: string): ParsedMemoriesExport {
  const extractContents = (list: unknown[]): string[] =>
    list
      .map((entry) =>
        typeof entry === 'string'
          ? entry
          : entry && typeof entry === 'object' && 'content' in entry && typeof entry.content === 'string'
            ? entry.content
            : ''
      )
      .filter((content: string) => content.trim().length > 0)
  const trimmed = text.trim()
  if (!trimmed) return { global: [], projects: {} }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const data = JSON.parse(trimmed)
      const list: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.memories) ? data.memories : []
      const projects: Record<string, string[]> = {}
      if (data && typeof data === 'object' && data.projects && typeof data.projects === 'object') {
        for (const [key, entries] of Object.entries(data.projects)) {
          if (Array.isArray(entries)) {
            const contents = extractContents(entries)
            if (contents.length > 0) projects[key] = contents
          }
        }
      }
      return { global: extractContents(list), projects }
    } catch {
      return { global: [], projects: {} }
    }
  }
  // Markdown: lines of the form "- [id] (pinned) content" or plain "- content";
  // a "## Project: <key>" header starts that project's section.
  const global: string[] = []
  const projects: Record<string, string[]> = {}
  let target = global
  for (const rawLine of trimmed.split('\n')) {
    const line = rawLine.trim()
    if (line.startsWith(MARKDOWN_PROJECT_HEADER)) {
      const key = line.slice(MARKDOWN_PROJECT_HEADER.length).trim()
      if (key.length > 0) target = projects[key] ??= []
      continue
    }
    if (!line.startsWith('- ')) continue
    const content = line
      .slice(2)
      .replace(/^\[[^\]]+\]\s*/, '')
      .replace(/^\(pinned\)\s*/, '')
    if (content.trim().length > 0) target.push(content)
  }
  return { global, projects }
}

export function MemoriesSection() {
  const { t } = useTranslation()
  const memoryPromptMaxChars = useSettingsStore((s) => s.memoryPromptMaxChars)
  const memoryPromptMaxEntries = useSettingsStore((s) => s.memoryPromptMaxEntries)
  const memoryEntryMaxChars = useSettingsStore((s) => s.memoryEntryMaxChars)
  const [memories, setMemories] = useState<MemoryEntry[]>([])
  const [projectMemories, setProjectMemories] = useState<Record<string, MemoryEntry[]>>({})
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [scanComplete, setScanComplete] = useState(false)
  const [candidates, setCandidates] = useState<LocalMemoryCandidate[]>([])
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([])
  const [reviewOpened, setReviewOpened] = useState(false)
  const [importing, setImporting] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const [entries, projects] = await Promise.all([listMemories(), listAllProjectMemories().catch(() => ({}))])
      setMemories(entries)
      setProjectMemories(projects)
    } catch {
      addToast(t('Failed to load memories.'))
    } finally {
      setLoading(false)
    }
  }, [t])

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
    void Promise.all([
      listMemories().catch(() => {
        if (mounted) addToast(t('Failed to load memories.'))
        return [] as MemoryEntry[]
      }),
      listAllProjectMemories().catch(() => ({})),
    ]).then(async ([entries, projects]) => {
      if (!mounted) return
      setMemories(entries)
      setProjectMemories(projects)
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
  }, [scanLocalMemories, t])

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
      const projectCount = Object.values(projectMemories).reduce((sum, entries) => sum + entries.length, 0)
      if (memories.length === 0 && projectCount === 0) return
      const content =
        format === 'json' ? memoriesToJSON(memories, projectMemories) : memoriesToMarkdown(memories, projectMemories)
      const filename = format === 'json' ? 'chatbox-memories.json' : 'chatbox-memories.md'
      try {
        await platform.exporter.exportTextFile(filename, content)
        addToast(t('Exported {{count}} memories.', { count: memories.length + projectCount }))
      } catch {
        addToast(t('Failed to export memories.'))
      }
    },
    [memories, projectMemories, t]
  )

  const handleImportFile = useCallback(
    async (file: File | null) => {
      if (!file) return
      setImporting(true)
      try {
        const text = await file.text()
        const parsed = parseMemoriesExport(text)
        const projectContents = Object.entries(parsed.projects).filter(([, contents]) => contents.length > 0)
        if (parsed.global.length === 0 && projectContents.length === 0) {
          addToast(t('No memories found in the file.'))
          return
        }
        const result = await importMemories(parsed.global)
        const entries = await listMemories()
        setMemories(entries)
        // Project entries go to their own bucket, deduped against that bucket only.
        const entryMaxChars = memoryEntryMaxChars ?? MEMORY_ENTRY_MAX_CHARS
        let projectImported = 0
        let projectSkipped = 0
        for (const [projectKey, contents] of projectContents) {
          const existing = await listProjectMemories(projectKey)
          const seen = new Set(existing.map((entry) => entry.content))
          for (const content of contents) {
            const trimmed = content.trim()
            if (!trimmed || trimmed.length > entryMaxChars || seen.has(trimmed)) {
              projectSkipped += 1
              continue
            }
            const added = await addProjectMemory(projectKey, trimmed)
            if (added.ok) {
              projectImported += 1
              seen.add(trimmed)
            } else {
              projectSkipped += 1
            }
          }
        }
        if (projectContents.length > 0) setProjectMemories(await listAllProjectMemories().catch(() => projectMemories))
        const skippedEntries =
          result.skippedDuplicate + result.skippedEmpty + result.skippedTooLong + result.skippedLimit + projectSkipped
        addToast(
          projectImported > 0
            ? t(
                'Imported {{imported}} memories, {{projectImported}} of them into project memories. {{skipped}} were skipped.',
                {
                  imported: result.imported + projectImported,
                  projectImported,
                  skipped: skippedEntries,
                }
              )
            : t(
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
    },
    [memoryEntryMaxChars, projectMemories, t]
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
                'Memories of local agents are scanned automatically only once; use the scan button to check for new ones. Nothing is imported until you review and confirm it.'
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
                  used: estimateMemoryPromptChars(memories, {
                    budget: memoryPromptMaxChars ?? MEMORY_PROMPT_MAX_CHARS,
                    maxEntries: memoryPromptMaxEntries ?? MEMORY_PROMPT_MAX_ENTRIES,
                  }),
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
              disabled={
                memories.length === 0 && Object.values(projectMemories).every((entries) => entries.length === 0)
              }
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
          .sort(compareMemoryEntriesByPriority)          .map((entry) => (
            <MemoryEntryItem
              key={entry.id}
              entry={entry}
              onDelete={() => void handleDelete(entry.id)}
              onTogglePin={() => void handleTogglePin(entry)}
              onEdit={(content) => handleEditContent(entry, content)}
              maxChars={memoryEntryMaxChars}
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
