// @vitest-environment happy-dom
import React, { act, StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { usePanelLayoutPreference } from './use-panel-layout-preference'

const auth = vi.hoisted(() => ({ scope: 'tenant-a:user-a', listeners: new Set<() => void>() }))
vi.mock('@/lib/auth-storage', () => ({
  getAuthCacheScope: () => auth.scope,
  subscribeAuthSession: (listener: () => void) => {
    auth.listeners.add(listener)
    return () => auth.listeners.delete(listener)
  },
}))
function Panel() {
  const [open, setOpen] = usePanelLayoutPreference('knowledge', 'inspectorOpen')
  return (
    <button aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      Toggle
    </button>
  )
}
let root: ReturnType<typeof createRoot> | undefined
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  localStorage.clear()
  auth.scope = 'tenant-a:user-a'
})
afterEach(() => {
  if (root) act(() => root!.unmount())
  root = undefined
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

it('hydrates with the server default, then restores a saved preference without overwriting it in StrictMode', async () => {
  localStorage.setItem('ragvia.panel-layout:tenant-a:user-a:knowledge', '{"inspectorOpen":false}')
  const container = document.createElement('div')
  container.innerHTML = renderToString(
    <StrictMode>
      <Panel />
    </StrictMode>,
  )
  expect(container.querySelector('button')?.getAttribute('aria-expanded')).toBe('true')
  document.body.append(container)
  const error = vi.spyOn(console, 'error')
  await act(async () => {
    root = hydrateRoot(
      container,
      <StrictMode>
        <Panel />
      </StrictMode>,
    )
  })
  expect(container.querySelector('button')?.getAttribute('aria-expanded')).toBe('false')
  expect(localStorage.getItem('ragvia.panel-layout:tenant-a:user-a:knowledge')).toBe('{"inspectorOpen":false}')
  expect(error).not.toHaveBeenCalled()
  act(() => container.querySelector('button')!.click())
  expect(localStorage.getItem('ragvia.panel-layout:tenant-a:user-a:knowledge')).toBe('{"inspectorOpen":true}')
})

it('restores the next account preference when authentication changes on a mounted page', () => {
  localStorage.setItem('ragvia.panel-layout:tenant-a:user-a:knowledge', '{"inspectorOpen":false}')
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  act(() => root!.render(<Panel />))
  expect(container.querySelector('button')?.getAttribute('aria-expanded')).toBe('false')
  act(() => {
    auth.scope = 'tenant-a:user-b'
    auth.listeners.forEach((listener) => listener())
  })
  expect(container.querySelector('button')?.getAttribute('aria-expanded')).toBe('true')
  expect(localStorage.getItem('ragvia.panel-layout:tenant-a:user-b:knowledge')).toBeNull()
})
