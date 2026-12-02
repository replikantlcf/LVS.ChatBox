export interface NetworkLogEntry {
  id: number
  timestamp: number
  method: string
  url: string
  origin: string
  status?: number
  ok: boolean
  latencyMs: number
  error?: string
}

export interface NewNetworkLogEntry {
  method: string
  url: string
  origin: string
  status?: number
  ok: boolean
  latencyMs: number
  error?: string
}

const MAX_ENTRIES = 200

let entries: NetworkLogEntry[] = []
let nextId = 1
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function recordNetworkRequest(entry: NewNetworkLogEntry): void {
  entries = [...entries, { id: nextId++, timestamp: Date.now(), ...entry }].slice(-MAX_ENTRIES)
  notify()
}

export function getNetworkLog(): readonly NetworkLogEntry[] {
  return entries
}

export function clearNetworkLog(): void {
  if (entries.length === 0) return
  entries = []
  notify()
}

export function onNetworkLogChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
