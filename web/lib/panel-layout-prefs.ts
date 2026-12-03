import { getAuthCacheScope } from '@/lib/auth-storage'
import { readClientStorage, writeClientStorage } from '@/lib/client-storage'

function storageKey(workspace: string) {
  return `ragvia.panel-layout:${getAuthCacheScope()}:${workspace}`
}

export function readPanelLayoutPrefs(workspace: string): Record<string, boolean> {
  const raw = readClientStorage(storageKey(workspace))
  if (raw === null) return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return {}
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter(([, open]) => typeof open === 'boolean'))
}

export function writePanelLayoutPrefs(workspace: string, prefs: Record<string, boolean>): void {
  writeClientStorage(storageKey(workspace), JSON.stringify({ ...readPanelLayoutPrefs(workspace), ...prefs }))
}
