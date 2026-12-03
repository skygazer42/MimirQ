// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest'
import { readPanelLayoutPrefs, writePanelLayoutPrefs } from './panel-layout-prefs'

const auth = vi.hoisted(() => ({ scope: 'tenant-a:user-a' }))
vi.mock('@/lib/auth-storage', () => ({ getAuthCacheScope: () => auth.scope }))
beforeEach(() => {
  localStorage.clear()
  auth.scope = 'tenant-a:user-a'
})

it('merges panel preferences without changing sibling panels or other workspaces', () => {
  writePanelLayoutPrefs('knowledge', { directoryOpen: false, inspectorOpen: true })
  writePanelLayoutPrefs('knowledge', { inspectorOpen: false })
  expect(readPanelLayoutPrefs('knowledge')).toEqual({ directoryOpen: false, inspectorOpen: false })
  expect(readPanelLayoutPrefs('quarantine')).toEqual({})
})

it('isolates accounts and tenants', () => {
  writePanelLayoutPrefs('knowledge', { inspectorOpen: false })
  auth.scope = 'tenant-a:user-b'
  expect(readPanelLayoutPrefs('knowledge')).toEqual({})
  auth.scope = 'tenant-b:user-a'
  expect(readPanelLayoutPrefs('knowledge')).toEqual({})
  auth.scope = 'tenant-a:user-a'
  expect(readPanelLayoutPrefs('knowledge')).toEqual({ inspectorOpen: false })
})

it.each(['invalid', 'null', '[]', 'false', '"false"'])('ignores invalid preferences %s', (raw) => {
  localStorage.setItem('ragvia.panel-layout:tenant-a:user-a:knowledge', raw)
  expect(readPanelLayoutPrefs('knowledge')).toEqual({})
})

it('only reads boolean preferences', () => {
  localStorage.setItem(
    'ragvia.panel-layout:tenant-a:user-a:knowledge',
    '{"inspectorOpen":false,"directoryOpen":"false"}',
  )
  expect(readPanelLayoutPrefs('knowledge')).toEqual({ inspectorOpen: false })
})

it('is SSR safe', () => {
  vi.stubGlobal('window', undefined)
  expect(readPanelLayoutPrefs('knowledge')).toEqual({})
  expect(() => writePanelLayoutPrefs('knowledge', { inspectorOpen: false })).not.toThrow()
  vi.unstubAllGlobals()
})
