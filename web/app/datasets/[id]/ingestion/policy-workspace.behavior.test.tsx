// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { queryKeys } from '@/lib/query-keys'
import PolicyWorkspace from './policy-workspace'
import type { ChunkStrategyInfo } from '@/types/processing'

const strategyCapabilities = vi.hoisted(() => ({ items: null as ChunkStrategyInfo[] | null }))

vi.mock('@/components/app-frame', () => ({
  AppFrame: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/contexts/pipeline-capabilities-context', () => ({
  usePipelineCapabilities: () => ({
    capabilities: strategyCapabilities.items === null ? null : { chunk_strategies: strategyCapabilities.items },
  }),
}))
vi.mock('@/lib/api/datasets', () => ({ datasetApi: {} }))
vi.mock('@/lib/api/pipeline', () => ({ pipelineApi: {} }))

const cleanup: Array<() => void> = []
afterEach(() => {
  strategyCapabilities.items = null
  cleanup
    .splice(0)
    .reverse()
    .forEach((dispose) => dispose())
})

function mount(empty: boolean) {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(queryKeys.datasets.detail('dataset-a'), { id: 'dataset-a', name: '资料' })
  client.setQueryData(queryKeys.datasets.ingestionPolicy('dataset-a'), {
    version: '1',
    rules: empty ? [] : [{ id: 'rule-a', name: 'PDF', enabled: true, match: { extensions: ['.pdf'] } }],
  })
  client.setQueryData(queryKeys.datasets.ingestionStats('dataset-a'), {})
  client.setQueryData(queryKeys.governance.profiles({ include_builtin: true, limit: 200 }), { items: [], total: 0 })
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <PolicyWorkspace datasetId="dataset-a" />
      </QueryClientProvider>,
    ),
  )
  cleanup.push(() => {
    act(() => root.unmount())
    client.clear()
    container.remove()
  })
  return container
}

describe('policy saved and empty states', () => {
  it('keeps unavailable strategies visible and disabled in the rule picker', async () => {
    strategyCapabilities.items = [
      { name: 'langchain_recursive', available: true },
      { name: 'llama_index', available: false, notes: 'Optional dependency is disabled' },
    ]
    const container = mount(true)
    const add = [...container.querySelectorAll('button')].find((button) => button.textContent?.includes('新增规则'))!
    await act(async () => add.click())
    const trigger = document.querySelector<HTMLElement>('#policy-rule-chunk')!
    await act(async () => trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
    const options = [...document.querySelectorAll('[role="option"]')]
    const unavailable = options.find((option) => option.textContent?.includes('llama_index'))!
    expect(unavailable).toBeDefined()
    expect(unavailable.getAttribute('aria-disabled')).toBe('true')
    expect(unavailable.textContent).toContain('未启用')
    expect(
      options.find((option) => option.textContent?.includes('langchain_recursive'))?.getAttribute('aria-disabled'),
    ).not.toBe('true')
  })

  it('keeps a saved policy disabled until a real rule change', () => {
    const container = mount(false)
    const save = container.querySelector<HTMLButtonElement>('[aria-label="保存策略"]')!
    expect(save.disabled).toBe(true)
    expect(container.textContent).toContain('已保存')
    act(() => container.querySelector<HTMLButtonElement>('[role="switch"]')!.click())
    expect(save.disabled).toBe(false)
    expect(container.textContent).toContain('有未保存的修改')
  })

  it('omits a zero rule badge without hiding the empty state', () => {
    const container = mount(true)
    expect(container.textContent).toContain('还没有匹配规则')
    expect(container.textContent).not.toContain('0 条')
    expect(container.querySelector<HTMLButtonElement>('[aria-label="保存策略"]')!.disabled).toBe(true)
  })
})
