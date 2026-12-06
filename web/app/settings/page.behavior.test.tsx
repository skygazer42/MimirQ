// @vitest-environment happy-dom

import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const boundary = vi.hoisted(() => ({
  admin: true,
  state: {} as Record<string, unknown>,
  retry: vi.fn(),
  reload: vi.fn(),
}))
vi.mock('./use-settings-page-state', () => ({ useSettingsPageState: () => boundary.state }))
vi.mock('@/hooks/use-tenant-access', () => ({
  useTenantAccess: () => ({ data: { is_active: true, role: boundary.admin ? 'owner' : 'member', permissions: [] } }),
}))
vi.mock('@/contexts/parser-backend-context', () => ({
  useParserBackendPreference: () => ({ parserBackend: 'auto', setParserBackend: vi.fn() }),
}))
vi.mock('@/contexts/chunk-strategy-context', () => ({
  useChunkStrategyPreference: () => ({ chunkStrategy: 'recursive', setChunkStrategy: vi.fn() }),
}))
vi.mock('@/components/auth/tenant-permission-gate', () => ({
  TenantPermissionGate: ({ children }: React.PropsWithChildren) => <>{children}</>,
}))
vi.mock('@/components/app-frame', () => ({
  AppFrame: ({ children }: React.PropsWithChildren) => <main>{children}</main>,
}))
vi.mock('@/components/model-config-dialog', () => ({ ModelConfigDialog: () => null }))
vi.mock('@/components/feedback-toast', () => ({
  FeedbackToast: ({ message }: { message: string | null }) => (message ? <p role="alert">{message}</p> : null),
}))
vi.mock('./_sections/system-status-section', () => ({ SystemStatusSection: () => null }))
vi.mock('./_sections/feature-flags-section', () => ({ FeatureFlagsSection: () => null }))
vi.mock('./_sections/frontend-preferences-section', () => ({
  FrontendPreferencesSection: function Preferences() {
    const [value, setValue] = useState('')
    return <input aria-label="处理草稿" value={value} onChange={(event) => setValue(event.target.value)} />
  },
}))
vi.mock('./_sections/navigation-visibility-section', () => ({ NavigationVisibilitySection: () => null }))
vi.mock('./_sections/parser-services-section', () => ({ ParserServicesSection: () => null }))
vi.mock('./_sections/rag-section', () => ({ RagSection: () => null }))
vi.mock('./_sections/dify-integration-section', () => ({ DifyIntegrationSection: () => null }))
vi.mock('./_sections/governance-section', () => ({ GovernanceSection: () => null }))
vi.mock('./_sections/industry-rules-section', () => ({
  IndustryRulesSection: function IndustryRules() {
    const [value, setValue] = useState('')
    return <input aria-label="行业草稿" value={value} onChange={(event) => setValue(event.target.value)} />
  },
}))
vi.mock('./_sections/observability-section', () => ({ ObservabilitySection: () => null }))
vi.mock('./_sections/runtime-controls-section', () => ({ RuntimeControlsSection: () => null }))

import SettingsPage from './page'

const cleanup: Array<() => void> = []
const frames = new Map<number, FrameRequestCallback>()
let nextFrame = 0
function mount() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const render = () => act(() => root.render(<SettingsPage />))
  render()
  cleanup.push(() => {
    act(() => root.unmount())
    container.remove()
  })
  return { container, render }
}
function select(container: HTMLElement, label: string) {
  const button = [
    ...container.querySelectorAll<HTMLButtonElement>('[role="tablist"][aria-label="设置分组"] button'),
  ].find((item) => item.textContent === label)
  expect(button).toBeDefined()
  act(() => button!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })))
}
function fill(field: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
function shownSections(container: HTMLElement) {
  return [...container.querySelectorAll('[data-settings-section]:not([hidden])')].map((item) => item.id)
}
function changeHash(hash: string) {
  act(() => {
    window.history.replaceState({}, '', `/settings#${hash}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}
function flushFrames() {
  act(() => {
    const pending = [...frames.values()]
    frames.clear()
    for (const frame of pending) frame(0)
  })
}
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.clearAllMocks()
  frames.clear()
  nextFrame = 0
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback)
    return nextFrame
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  window.history.replaceState({}, '', '/settings')
  boundary.admin = true
  boundary.state = {
    loading: false,
    hasLoadedSettings: true,
    loadError: null,
    saving: false,
    saveError: null,
    hasChanges: false,
    status: null,
    groupedProviders: { model: [], embedding: [] },
    retiredEmbeddingModel: null,
    ragMerged: { bm25_index_enabled: false, enable_reranker: false, reranker_provider: 'llm' },
    getFeatureValue: () => false,
    retrySave: boundary.retry,
    loadSettings: boundary.reload,
  }
})
afterEach(() => {
  for (const dispose of cleanup.splice(0)) dispose()
  vi.unstubAllGlobals()
})

it('isolates settings search in a non-submitting search form with autofill disabled', () => {
  const view = mount()
  const search = view.container.querySelector<HTMLInputElement>('[aria-label="搜索设置项"]')!
  const form = search.closest('form[role="search"][autocomplete="off"]')!
  expect(form).not.toBeNull()
  expect(search.form).not.toBeNull()
  expect(search.name).toBe('settings-search-query')
  expect(search.autocomplete).toBe('off')
  expect(search.getAttribute('autocorrect')).toBe('off')
  expect(search.getAttribute('autocapitalize')).toBe('none')
  expect(search.getAttribute('spellcheck')).toBe('false')
  for (const attribute of ['data-lpignore', 'data-1p-ignore', 'data-bwignore']) {
    expect(search.getAttribute(attribute)).toBe('true')
  }
  expect(form.querySelector('input[type="password"]')).toBeNull()
  fill(search, 'OpenAI')
  const submit = new Event('submit', { bubbles: true, cancelable: true })
  act(() => form.dispatchEvent(submit))
  expect(submit.defaultPrevented).toBe(true)
  expect(search.value).toBe('OpenAI')
  expect(shownSections(view.container)).toEqual(['sec-models'])
})

it('groups related settings into four categories and preserves inactive editor drafts', () => {
  const view = mount()
  expect([...view.container.querySelectorAll('[role="tab"]')].map((item) => item.textContent)).toEqual([
    '通用与状态',
    '内容与检索',
    '治理与规则',
    '集成与运行',
  ])
  expect(shownSections(view.container)).toEqual(['sec-status', 'sec-models', 'sec-flags', 'sec-navigation'])
  const field = view.container.querySelector<HTMLInputElement>('[aria-label="处理草稿"]')!
  const industry = view.container.querySelector<HTMLInputElement>('[aria-label="行业草稿"]')!
  select(view.container, '内容与检索')
  expect(view.container.querySelector('#sec-frontend')?.hasAttribute('hidden')).toBe(false)
  expect(shownSections(view.container)).toEqual(['sec-frontend', 'sec-rag', 'sec-parsers'])
  fill(field, 'retained')
  select(view.container, '治理与规则')
  expect(shownSections(view.container)).toEqual(['sec-governance', 'sec-industry-rules'])
  fill(industry, 'retained rules')
  select(view.container, '集成与运行')
  expect(shownSections(view.container)).toEqual(['sec-dify', 'sec-runtime', 'sec-observability'])
  select(view.container, '内容与检索')
  expect(view.container.querySelector('[aria-label="处理草稿"]')).toBe(field)
  expect(field.value).toBe('retained')
  expect(view.container.querySelector('[aria-label="行业草稿"]')).toBe(industry)
  expect(industry.value).toBe('retained rules')
})
it('removes administrator modules on permission changes and gives members a single operations column', () => {
  const view = mount()
  boundary.admin = false
  view.render()
  expect(view.container.querySelector('#sec-navigation')).toBeNull()
  expect(view.container.querySelector('#sec-dify')).toBeNull()
  expect(view.container.querySelector('#sec-observability')).toBeNull()
  select(view.container, '集成与运行')
  expect(shownSections(view.container)).toEqual(['sec-runtime'])
  expect(view.container.querySelector('#settings-panel-operations')?.children).toHaveLength(1)
  fill(view.container.querySelector<HTMLInputElement>('[aria-label="搜索设置项"]')!, 'Dify')
  expect(shownSections(view.container)).toEqual([])
  expect(view.container.textContent).toContain('未找到匹配的设置项')
  changeHash('sec-dify')
  expect(view.container.querySelector('#tab-general')?.getAttribute('aria-selected')).toBe('true')
  expect(view.container.querySelector('#sec-dify')).toBeNull()
})
it('resets category scrolling and restores an explicit section hash without replacing it', () => {
  const view = mount()
  const scroll = view.container.querySelector<HTMLElement>('[data-page-scroll-container]')!
  const scrollTo = vi.fn()
  scroll.scrollTo = scrollTo
  select(view.container, '内容与检索')
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
  expect(window.location.hash).toBe('#tab-pipeline')
  const section = view.container.querySelector<HTMLElement>('#sec-frontend')!
  section.scrollIntoView = vi.fn()
  changeHash('sec-frontend')
  flushFrames()
  expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
  expect(window.location.hash).toBe('#sec-frontend')
  expect(view.container.querySelector('#sec-frontend')?.hasAttribute('hidden')).toBe(false)
})

it('resolves every section and category hash, including the initial deep link', () => {
  window.history.replaceState({}, '', '/settings#sec-industry-rules')
  const view = mount()
  expect(view.container.querySelector('#tab-governance')?.getAttribute('aria-selected')).toBe('true')
  const initialSection = view.container.querySelector<HTMLElement>('#sec-industry-rules')!
  initialSection.scrollIntoView = vi.fn()
  flushFrames()
  expect(initialSection.scrollIntoView).toHaveBeenCalledOnce()
  expect(document.activeElement?.id).toBe('sec-industry-rules-title')
  expect(window.location.hash).toBe('#sec-industry-rules')
  const groups = [
    ['general', ['sec-status', 'sec-models', 'sec-flags', 'sec-navigation']],
    ['pipeline', ['sec-frontend', 'sec-rag', 'sec-parsers']],
    ['governance', ['sec-governance', 'sec-industry-rules']],
    ['operations', ['sec-dify', 'sec-runtime', 'sec-observability']],
  ] as const
  for (const [group, sections] of groups) {
    changeHash(`tab-${group}`)
    expect(shownSections(view.container)).toEqual([...sections])
    for (const id of sections) {
      const section = view.container.querySelector<HTMLElement>(`#${id}`)!
      section.scrollIntoView = vi.fn()
      changeHash(id)
      flushFrames()
      expect(view.container.querySelector(`#tab-${group}`)?.getAttribute('aria-selected')).toBe('true')
      expect(section.hasAttribute('hidden')).toBe(false)
      expect(section.scrollIntoView).toHaveBeenCalledOnce()
      expect(window.location.hash).toBe(`#${id}`)
    }
  }
})

it('filters across categories, clears empty searches, and keeps editor instances and drafts', () => {
  const view = mount()
  const search = view.container.querySelector<HTMLInputElement>('[aria-label="搜索设置项"]')!
  const field = view.container.querySelector<HTMLInputElement>('[aria-label="处理草稿"]')!
  fill(field, 'unsaved preference')
  fill(search, '重排')
  expect(shownSections(view.container)).toEqual(['sec-models', 'sec-rag'])
  expect(view.container.querySelector('#tab-general')?.getAttribute('aria-selected')).toBe('true')
  fill(search, '术语')
  expect(shownSections(view.container)).toEqual(['sec-industry-rules'])
  const industry = view.container.querySelector<HTMLInputElement>('[aria-label="行业草稿"]')!
  fill(industry, 'unsaved term')
  fill(search, 'not a setting')
  expect(shownSections(view.container)).toEqual([])
  expect(view.container.textContent).toContain('未找到匹配的设置项')
  const clear = [...view.container.querySelectorAll<HTMLButtonElement>('[data-page-scroll-container] button')].find(
    (button) => button.textContent === '清空搜索',
  )!
  act(() => clear.click())
  expect(search.value).toBe('')
  expect(shownSections(view.container)).toContain('sec-status')
  expect(view.container.querySelector('[aria-label="处理草稿"]')).toBe(field)
  expect(field.value).toBe('unsaved preference')
  fill(search, 'llm')
  expect(shownSections(view.container)).toEqual(['sec-status', 'sec-models'])
  act(() => view.container.querySelector<HTMLButtonElement>('button[aria-label="清空搜索"]')!.click())
  expect(search.value).toBe('')
  select(view.container, '治理与规则')
  expect(view.container.querySelector('[aria-label="行业草稿"]')).toBe(industry)
  expect(industry.value).toBe('unsaved term')
})

it('clears cross-category filtering when selecting a tab or following a section hash', () => {
  const view = mount()
  const search = view.container.querySelector<HTMLInputElement>('[aria-label="搜索设置项"]')!
  fill(search, 'OpenAI')
  select(view.container, '集成与运行')
  expect(search.value).toBe('')
  expect(shownSections(view.container)).toEqual(['sec-dify', 'sec-runtime', 'sec-observability'])
  fill(search, 'Dify')
  changeHash('sec-rag')
  expect(search.value).toBe('')
  expect(shownSections(view.container)).toEqual(['sec-frontend', 'sec-rag', 'sec-parsers'])
  expect(window.location.hash).toBe('#sec-rag')
})

it('supports arrow and endpoint keyboard navigation between category tabs', async () => {
  const view = mount()
  const general = view.container.querySelector<HTMLButtonElement>('#tab-general')!
  act(() => {
    general.focus()
    general.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  })
  await act(async () => vi.waitFor(() => expect(document.activeElement?.id).toBe('tab-pipeline')))
  expect(shownSections(view.container)).toEqual(['sec-frontend', 'sec-rag', 'sec-parsers'])
  act(() => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })))
  await act(async () => vi.waitFor(() => expect(document.activeElement?.id).toBe('tab-operations')))
  act(() => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })))
  await act(async () => vi.waitFor(() => expect(document.activeElement?.id).toBe('tab-general')))
})

it('opens retrieval settings from model settings without creating a save error', () => {
  const view = mount()
  const configure = [...view.container.querySelectorAll<HTMLButtonElement>('#sec-models button')].find(
    (button) => button.textContent === '配置重排服务',
  )
  expect(configure).toBeDefined()
  const section = view.container.querySelector<HTMLElement>('#sec-rag')!
  section.scrollIntoView = vi.fn()
  act(() => configure!.click())
  flushFrames()
  expect(window.location.hash).toBe('#sec-rag')
  expect(view.container.querySelector('#sec-rag')?.hasAttribute('hidden')).toBe(false)
  expect(view.container.querySelector('#tab-pipeline')?.getAttribute('aria-selected')).toBe('true')
  expect(document.activeElement?.id).toBe('sec-rag-title')
  expect(view.container.querySelector('[role="alert"]')).toBeNull()
})
it('keeps save feedback local, retains the mounted editor and retries the failed draft', () => {
  const view = mount()
  const field = view.container.querySelector('[aria-label="处理草稿"]')
  boundary.state = { ...boundary.state, saving: true, hasChanges: true }
  view.render()
  expect(view.container.textContent).toContain('正在保存')
  expect(view.container.querySelector('[aria-label="处理草稿"]')).toBe(field)
  boundary.state = { ...boundary.state, saving: false, saveError: 'write denied' }
  view.render()
  expect(view.container.textContent).toContain('设置未保存，修改已保留。')
  expect(
    [...view.container.querySelectorAll('[role="alert"]')].some((item) => item.textContent?.includes('write denied')),
  ).toBe(true)
  const retry = [...view.container.querySelectorAll('button')].find((item) => item.textContent === '重试保存')!
  act(() => retry.click())
  expect(boundary.retry).toHaveBeenCalledOnce()
  expect([...view.container.querySelectorAll('button')].some((item) => item.textContent === '保存配置')).toBe(false)
})

it('retains the editor when reading saved settings fails and while retrying the read', () => {
  const view = mount()
  const field = view.container.querySelector<HTMLInputElement>('[aria-label="处理草稿"]')!
  const scroll = view.container.querySelector<HTMLElement>('[data-page-scroll-container]')!
  const scrollTo = vi.fn()
  scroll.scrollTo = scrollTo
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'retained draft')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  boundary.state = {
    ...boundary.state,
    loadError: '配置已保存，读取最新配置失败。服务暂不可用 (request_id=read-failed)',
  }
  view.render()
  expect(view.container.querySelector('[aria-label="处理草稿"]')).toBe(field)
  expect(field.value).toBe('retained draft')
  const alert = view.container.querySelector('[role="alert"]')!
  expect(alert.querySelector('h5')?.textContent).toBe('设置同步异常')
  expect(alert.textContent).toContain('配置已保存，读取最新配置失败。服务暂不可用')
  expect(alert.querySelector('details')?.textContent).toContain('request_id=read-failed')
  const retry = [...view.container.querySelectorAll('button')].find((button) => button.textContent === '重新读取设置')!
  act(() => retry.click())
  expect(boundary.reload).toHaveBeenCalledOnce()
  boundary.state = { ...boundary.state, loading: true, loadError: null }
  view.render()
  expect(view.container.querySelector('[aria-label="处理草稿"]')).toBe(field)
  expect(field.value).toBe('retained draft')
  expect(scrollTo).not.toHaveBeenCalled()
  expect(view.container.textContent).toContain('正在读取…')
  boundary.state = { ...boundary.state, loading: false }
  view.render()
  expect(view.container.querySelector('[role="alert"]')).toBeNull()
  expect(view.container.querySelector('[aria-label="处理草稿"]')).toBe(field)
  expect(field.value).toBe('retained draft')
})

it('shows reading feedback and waits for loaded settings before exposing editable modules', () => {
  boundary.state = { ...boundary.state, loading: true, hasLoadedSettings: false }
  window.history.replaceState({}, '', '/settings#sec-rag')
  const view = mount()
  expect(view.container.textContent).toContain('正在读取…')
  expect(view.container.querySelector('[aria-label="正在加载设置"]')).not.toBeNull()
  expect(view.container.querySelector('[data-settings-section]')).toBeNull()
  expect(frames.size).toBe(0)
  boundary.state = { ...boundary.state, loading: false, hasLoadedSettings: true }
  view.render()
  const section = view.container.querySelector<HTMLElement>('#sec-rag')!
  section.scrollIntoView = vi.fn()
  flushFrames()
  expect(section.scrollIntoView).toHaveBeenCalledOnce()
  expect(document.activeElement?.id).toBe('sec-rag-title')
})

it('keeps the blocking error for an initial settings read failure', () => {
  boundary.state = { ...boundary.state, hasLoadedSettings: false, loadError: '无法读取设置' }
  const view = mount()
  expect(view.container.querySelector('[aria-label="处理草稿"]')).toBeNull()
  expect(view.container.querySelector('[role="alert"] h5')?.textContent).toBe('首次读取设置失败')
  expect(view.container.textContent).toContain('无法读取设置')
  const retry = [...view.container.querySelectorAll('button')].find((button) => button.textContent === '重新读取设置')!
  act(() => retry.click())
  expect(boundary.reload).toHaveBeenCalledOnce()
})
