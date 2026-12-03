'use client'

import { useCallback, useEffect, useState, useSyncExternalStore, type SetStateAction } from 'react'
import { getAuthCacheScope, subscribeAuthSession } from '@/lib/auth-storage'
import { readPanelLayoutPrefs, writePanelLayoutPrefs } from '@/lib/panel-layout-prefs'

export function usePanelLayoutPreference(workspace: string, panel: string, defaultOpen = true) {
  const scope = useSyncExternalStore(subscribeAuthSession, getAuthCacheScope, () => '')
  const [open, setOpen] = useState(defaultOpen)
  useEffect(() => {
    setOpen(readPanelLayoutPrefs(workspace)[panel] ?? defaultOpen)
  }, [defaultOpen, panel, scope, workspace])
  const changeOpen = useCallback(
    (next: SetStateAction<boolean>) => {
      const value = typeof next === 'function' ? next(open) : next
      setOpen(value)
      writePanelLayoutPrefs(workspace, { [panel]: value })
    },
    [open, panel, workspace],
  )
  return [open, changeOpen] as const
}
