import os from 'node:os'
import { ipcMain } from 'electron'
import { getSettings } from '../store-node'
import { scanLocalMemoryCandidates } from './local-memory-scanner'

export function registerAgentPersonaHandlers() {
  ipcMain.handle('agent-persona:scan-local-memories', () =>
    scanLocalMemoryCandidates(os.homedir(), getSettings().memoryEntryMaxChars)
  )
}
