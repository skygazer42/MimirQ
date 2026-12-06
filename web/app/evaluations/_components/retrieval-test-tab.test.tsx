// @vitest-environment happy-dom

import React, { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const routeState = vi.hoisted(() => ({ search: 'tab=retrieval' }))
const router = vi.hoisted(() => ({ push: vi.fn() }))
const stats = vi.hoisted(() => vi.fn())
const retrievalApi = vi.hoisted(() => ({ retrieve: vi.fn(), openDocument: vi.fn() }))

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(routeState.search),
}))
vi.mock('@/hooks/use-datasets', () => ({
  useDatasets: () => ({
    datasets: [
      { id: 'team', name: '团队资料' },
      { id: 'manual', name: '产品手册' },
    ],
    isLoading: false,
    error: null,
    refreshDatasets: vi.fn(),
  }),
}))
vi.mock('@/lib/api/documents', () => ({ documentApi: { stats } }))
vi.mock('@/lib/api', () => ({ ragApi: { retrieveEvidence: retrievalApi.retrieve } }))
vi.mock('@/store/document-view', () => ({ useDocumentView: () => ({ openDocument: retrievalApi.openDocument }) }))
vi.mock('@/lib/document-view-prefetch', () => ({ prefetchDocumentView: vi.fn() }))
vi.mock('@/components/knowledge/knowledge-retrieval-panel', () => ({
  KnowledgeRetrievalPanel: ({ selectedDatasetId }: { selectedDatasetId?: string }) => (
    <div data-audit-scope={selectedDatasetId ?? 'all'}>当前索引检查</div>
  ),
}))
vi.mock('@/i18n/navigation', () => ({
  Link: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props} />,
}))
vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value: string
    onValueChange: (value: string) => void
    children: React.ReactNode
  }) => (
    <select value={value} onChange={(event) => onValueChange(event.target.value)}>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}))
vi.mock('@/components/document-viewer-panel', () => ({
  DocumentViewerPanel: () => <aside aria-label="文档查看器" />,
}))

import { RetrievalTestTab } from './retrieval-test-tab'

const cleanups: (() => void)[] = []

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const render = () =>
    root.render(
      <QueryClientProvider client={client}>
        <RetrievalTestTab />
      </QueryClientProvider>,
    )
  act(render)
  cleanups.push(() => {
    act(() => root.unmount())
    client.clear()
    container.remove()
  })
  return { container, rerender: () => act(render) }
}

async function expectSummary(container: HTMLElement, text: string) {
  await act(async () => vi.waitFor(() => expect(container.textContent).toContain(text)))
}

describe('retrieval testing scope', () => {
  beforeEach(() => {
    ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.clearAllMocks()
    routeState.search = 'tab=retrieval'
    window.history.replaceState(null, '', '/evaluations?tab=retrieval')
    stats.mockImplementation(async ({ dataset_id }: { dataset_id?: string }) => ({
      total: dataset_id ? 2 : 3,
      total_chunks: dataset_id ? 5 : 8,
    }))
    retrievalApi.retrieve.mockResolvedValue({
      query_for_retrieval: '实际检索问题',
      citations: [
        {
          document_id: 'doc-1',
          document_name: '权限管理.pdf',
          chunk_id: 'chunk-1',
          chunk_content: '权限管理的发布验收说明',
          score: 0.892,
          matched_terms: ['权限'],
        },
      ],
    })
  })
  afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()))

  it('defaults to every available dataset, shows totals and mounts the citation viewer', async () => {
    const { container } = renderTab()
    await expectSummary(container, '3 份文档 · 8 个分块')
    expect(container.querySelector('select')?.value).toBe('all')
    expect(container.textContent).toContain('当前范围：全部数据集（3 份文档 · 8 个分块）')
    expect(container.querySelector('[data-retrieval-console]')).not.toBeNull()
    expect(container.querySelector('[aria-label="最近检索"]')?.textContent).toContain('本次会话的检索记录会保留在这里')
    expect(container.querySelector('[aria-label="检索参数"]')?.textContent).toContain('跟随系统默认')
    expect(container.querySelector('[aria-label="文档查看器"]')).not.toBeNull()
    expect(container.querySelector('a[href="/knowledge"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="检索数据集范围"] a[href="/settings#sec-rag"]')).not.toBeNull()
    expect(button(container, '索引检查').closest('[aria-label="检索数据集范围"]')).not.toBeNull()
    expect(container.querySelector('footer')).toBeNull()
  })

  it('carries a dataset deep link into retrieval and documents, and preserves tab parameters when clearing scope', async () => {
    routeState.search = 'tab=retrieval&dataset=team&focus=scope'
    window.history.replaceState(null, '', `/evaluations?${routeState.search}`)
    const { container, rerender } = renderTab()
    await expectSummary(container, '2 份文档 · 5 个分块')
    expect(container.textContent).toContain('当前范围：团队资料')
    expect(container.querySelector('a[href="/knowledge?dataset=team"]')).not.toBeNull()

    const select = container.querySelector('select')!
    await act(async () => {
      select.value = 'all'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(window.location.search).toBe('?tab=retrieval&focus=scope')
    routeState.search = window.location.search
    rerender()
    await expectSummary(container, '3 份文档 · 8 个分块')
    expect(container.querySelector('a[href="/knowledge"]')).not.toBeNull()

    await act(async () => {
      select.value = 'manual'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(window.location.search).toBe('?tab=retrieval&focus=scope&dataset=manual')
  })

  it('omits zero metadata and keeps an unknown selected dataset identifiable', async () => {
    stats.mockResolvedValue({ total: 0, total_chunks: 0 })
    routeState.search = 'tab=retrieval&dataset=external'
    const { container } = renderTab()
    await act(async () => vi.waitFor(() => expect(stats).toHaveBeenCalled()))
    expect(container.querySelector('select')?.value).toBe('external')
    expect(container.textContent).toContain('external')
    expect(container.textContent).not.toMatch(/0 份文档|0 个分块/)
  })

  it('shows a failed stats request and retries it without resetting dataset scope', async () => {
    stats.mockRejectedValueOnce(new Error('统计服务不可用'))
    routeState.search = 'tab=retrieval&dataset=team'
    const { container } = renderTab()
    await expectSummary(container, '重新读取文档统计')
    expect(container.querySelector('select')?.value).toBe('team')
    expect(container.textContent).not.toMatch(/0 份文档|0 个分块/)
    const retry = [...container.querySelectorAll('button')].find((button) => button.textContent === '重新读取文档统计')!
    await act(async () => retry.click())
    await expectSummary(container, '2 份文档 · 5 个分块')
    expect(container.querySelector('select')?.value).toBe('team')
    expect(container.textContent).not.toContain('重新读取文档统计')
  })

  it('opens the scoped index audit from the ribbon', async () => {
    routeState.search = 'tab=retrieval&dataset=team'
    const { container } = renderTab()
    await expectSummary(container, '2 份文档')
    await act(async () => button(container, '索引检查').click())
    expect(document.querySelector('[role="dialog"] [data-audit-scope="team"]')).not.toBeNull()
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('索引检查')
  })

  it('uses the selected scope when sending an empty library to documents', async () => {
    stats.mockResolvedValue({ total: 0, total_chunks: 0 })
    routeState.search = 'tab=retrieval&dataset=manual'
    const { container } = renderTab()
    await expectSummary(container, '当前范围还没有文档')
    expect(button(container, '开始检索').disabled).toBe(true)
    await act(async () => button(container, '前往文档').click())
    expect(router.push).toHaveBeenCalledWith('/knowledge?dataset=manual')
  })

  it('validates live parameters, sends only real overrides, and keeps applied telemetry after reset', async () => {
    const { container } = renderTab()
    await expectSummary(container, '3 份文档')
    fill(container.querySelector('textarea')!, '权限')
    fill(container.querySelector<HTMLInputElement>('#retrieval-top-k')!, '51')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('1–50')
    expect(button(container, '开始检索').disabled).toBe(true)
    fill(container.querySelector<HTMLInputElement>('#retrieval-top-k')!, '8')
    fill(container.querySelector<HTMLInputElement>('#retrieval-threshold')!, '0.65')
    act(() => container.querySelector<HTMLInputElement>('input[name="retrieval-检索模式"][value="hybrid"]')!.click())
    act(() => container.querySelector<HTMLInputElement>('input[name="retrieval-重排"][value="on"]')!.click())
    act(() => container.querySelector<HTMLInputElement>('input[name="retrieval-图谱增强"][value="off"]')!.click())
    expect(container.textContent).toContain('已覆盖 5 项')
    await act(async () => button(container, '开始检索').click())
    expect(retrievalApi.retrieve).toHaveBeenCalledWith(
      {
        query: '权限',
        dataset_ids: ['team', 'manual'],
        rag_config: {
          retrieval_mode: 'hybrid',
          top_k: 8,
          score_threshold: 0.65,
          enable_reranker: true,
          use_graph: false,
        },
      },
      { signal: expect.any(AbortSignal) },
    )
    expect(container.querySelector('[aria-label="最近检索"]')?.textContent).toContain(
      '混合 · Top 8 · 阈值 0.65 · 重排开 · 图谱关',
    )
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Top 8')
    act(() => button(container, '恢复默认').click())
    expect(container.querySelector<HTMLInputElement>('#retrieval-top-k')?.value).toBe('')
    expect(container.querySelector('[aria-label="检索参数"]')?.textContent).toContain('跟随系统默认')
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Top 8')
    act(() =>
      container.querySelector<HTMLButtonElement>('[aria-label="最近检索"] button[aria-current="true"]')!.click(),
    )
    expect(container.querySelector<HTMLInputElement>('#retrieval-top-k')?.value).toBe('8')
  })

  it('keeps the default request, highlights evidence and restores focus after reading a hit', async () => {
    routeState.search = 'tab=retrieval&dataset=team'
    const { container } = renderTab()
    await expectSummary(container, '2 份文档')
    fill(container.querySelector('textarea')!, '权限')
    await act(async () => button(container, '开始检索').click())
    expect(retrievalApi.retrieve.mock.calls[0][0]).toEqual({ query: '权限', dataset_id: 'team', rag_config: {} })
    expect(container.querySelector('ol[aria-label="命中片段"]')?.textContent).toContain('0.892')
    const hit = container.querySelector<HTMLButtonElement>('ol button')!
    await act(async () => hit.click())
    await act(async () => vi.waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('片段详情')))
    expect(container.querySelector('[data-retrieval-console]')?.getAttribute('data-mobile-detail')).toBe('true')
    expect(container.querySelector('[aria-label="片段详情"] mark')?.textContent).toBe('权限')
    expect(container.querySelector('[aria-label="片段详情"]')?.textContent).toContain('实际检索问题')
    await act(async () => button(container, '查看原文').click())
    expect(retrievalApi.openDocument).toHaveBeenCalledWith('doc-1', 'chunk-1', undefined, {
      previewAnchor: { searchText: '权限管理的发布验收说明' },
    })
    await act(async () => button(container, '返回结果').click())
    await act(async () => vi.waitFor(() => expect(document.activeElement).toBe(hit)))
    expect(container.querySelector('[data-retrieval-console]')?.getAttribute('data-mobile-detail')).toBe('false')
  })

  it('shows matching skeletons during search, blocks duplicate submits and preserves IME / multiline input', async () => {
    const { container } = renderTab()
    await expectSummary(container, '3 份文档')
    const input = container.querySelector('textarea')!
    fill(input, '权限')
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true })))
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })))
    expect(retrievalApi.retrieve).not.toHaveBeenCalled()
    let release!: (value: { query_for_retrieval: string; citations: [] }) => void
    retrievalApi.retrieve.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve
      }),
    )
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(container.querySelector('[data-skeleton-region="true"] > [aria-hidden="true"]')?.children).toHaveLength(3)
    expect(container.querySelector('[data-skeleton-region="true"]')?.getAttribute('aria-label')).toBe('正在检索…')
    expect(button(container, '检索中…').disabled).toBe(true)
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(retrievalApi.retrieve).toHaveBeenCalledTimes(1)
    await act(async () => release({ query_for_retrieval: '权限', citations: [] }))
    expect(container.textContent).toContain('没有找到相关片段')
    act(() => button(container, '修改问题').click())
    expect(document.activeElement).toBe(input)
  })

  it('preserves the question on failure and exposes an explicit retry', async () => {
    retrievalApi.retrieve.mockRejectedValueOnce(new Error('索引服务不可用'))
    const { container } = renderTab()
    await expectSummary(container, '3 份文档')
    fill(container.querySelector('textarea')!, '权限')
    await act(async () => button(container, '开始检索').click())
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('索引服务不可用')
    expect(container.querySelector('textarea')?.value).toBe('权限')
    await act(async () => button(container, '重试').click())
    expect(container.querySelector('ol[aria-label="命中片段"]')).not.toBeNull()
  })
})

function button(container: HTMLElement, name: string) {
  const match = [...container.querySelectorAll('button')].find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent?.trim()) === name,
  )
  expect(match, `button ${name}`).toBeDefined()
  return match!
}

function fill(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
