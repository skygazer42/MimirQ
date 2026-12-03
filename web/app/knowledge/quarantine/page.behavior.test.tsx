// @vitest-environment happy-dom

import React, { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAccessToken, setAuthSession } from '@/lib/auth-storage'
import type { Document } from '@/types'

vi.hoisted(() => vi.stubGlobal('BroadcastChannel', undefined))

const routerMock = vi.hoisted(() => ({
  replace: vi.fn(),
}))
const datasetsState = vi.hoisted(() => ({
  datasets: [{ id: 'ds-1', name: 'Dataset One' }],
  isLoading: false,
  isFetching: false,
  error: null,
  refreshDatasets: vi.fn(),
}))
const documentApiMock = vi.hoisted(() => ({
  list: vi.fn(),
  getParsedContent: vi.fn(),
  retry: vi.fn(),
  delete: vi.fn(),
  patchPipeline: vi.fn(),
  patchUserMetadata: vi.fn(),
}))
const documentViewMock = vi.hoisted(() => ({
  openDocument: vi.fn(),
}))
const notices = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const dialogState = vi.hoisted(() => ({ controlled: false }))
const routeState = vi.hoisted(() => ({ search: '' }))
const sessionInfo = {
  token: { access_token: 'token-a', token_type: 'bearer', expires_in: 3600 },
  user: { id: 'user-a', username: 'A', email: 'a@example.org', is_active: true, created_at: '2026-11-05T00:00:00Z' },
}

vi.mock('next/navigation', () => ({
  useSearchParams: () => {
    const search = routeState.search
    return React.useMemo(() => new URLSearchParams(search), [search])
  },
}))
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/knowledge/quarantine',
  useRouter: () => routerMock,
  Link: ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    React.createElement('a', props, children),
}))
vi.mock('@/hooks/use-datasets', () => ({
  useDatasets: () => datasetsState,
}))
vi.mock('@/hooks/use-media-query', () => ({
  useMediaQuery: () => false,
}))
vi.mock('@/lib/api', () => ({
  documentApi: documentApiMock,
}))
vi.mock('@/lib/api/documents', () => ({ documentApi: documentApiMock }))

vi.mock('@/store/document-view', () => ({
  useDocumentView: () => documentViewMock,
}))
vi.mock('sonner', () => ({
  toast: notices,
}))
vi.mock('next/image', () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => React.createElement('img', props),
}))

vi.mock('@/components/app-frame', () => ({
  AppFrame: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
}))
vi.mock('@/components/ui/page-scaffold', () => ({
  PageScaffold: ({ top, children }: { top?: React.ReactNode; children: React.ReactNode }) =>
    React.createElement('div', null, top, children),
}))
vi.mock('@/components/ui/page-title-icon', () => ({
  PageTitleIcon: () => React.createElement('div', null, 'icon'),
}))
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, asChild, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean }) =>
    asChild
      ? React.cloneElement(children as React.ReactElement, props)
      : React.createElement('button', props, children),
}))
vi.mock('@/components/ui/search-input', () => ({
  SearchInput: ({
    value,
    onValueChange,
    placeholder,
  }: {
    value: string
    onValueChange: (value: string) => void
    placeholder?: string
  }) =>
    React.createElement('input', {
      value,
      placeholder,
      onInput: (event: Event) => onValueChange((event.target as HTMLInputElement).value),
    }),
}))
vi.mock('@/components/ui/input', () => ({
  Input: ({ value, onChange, ...props }: React.InputHTMLAttributes<HTMLInputElement>) =>
    React.createElement('input', {
      value,
      onChange,
      ...props,
    }),
}))
vi.mock('@/components/ui/switch', () => ({
  Switch: ({ checked, onCheckedChange }: { checked: boolean; onCheckedChange: (checked: boolean) => void }) =>
    React.createElement('input', {
      type: 'checkbox',
      checked,
      onChange: (event: Event) => onCheckedChange((event.target as HTMLInputElement).checked),
    }),
}))
vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children }: { children: React.ReactNode }) => React.createElement('span', null, children),
}))
vi.mock('@/components/ui/label', () => ({
  Label: ({ children }: { children: React.ReactNode }) => React.createElement('label', null, children),
}))
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  SelectContent: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  SelectItem: ({ children, value }: { children: React.ReactNode; value: string }) =>
    React.createElement('div', { 'data-value': value }, children),
  SelectTrigger: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) =>
    React.createElement('div', props, children),
  SelectValue: () => null,
}))
vi.mock('@/components/document-viewer-panel', () => ({
  DocumentViewerPanel: () => React.createElement('div', null, 'viewer'),
}))
vi.mock('@/components/ingestion/ingestion-detail-dialog', () => ({
  IngestionDetailDialog: () => null,
}))

vi.mock('@/components/ingestion/monitor-utils', () => ({
  getDocumentKind: () => 'pdf',
}))
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({
    open,
    onOpenChange,
    children,
  }: {
    open: boolean
    onOpenChange: (value: boolean) => void
    children: React.ReactNode
  }) =>
    !dialogState.controlled ? (
      <>{children}</>
    ) : open ? (
      <div>
        <button onClick={() => onOpenChange(false)}>close tune</button>
        {children}
      </div>
    ) : null,
  DialogContent: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  DialogDescription: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  DialogFooter: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  DialogHeader: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
  DialogTitle: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
}))
vi.mock('@/components/ui/confirm-dialog', () => ({
  ConfirmDialog: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
}))

import QuarantineQueuePage from './page'

function createDocument(index: number) {
  return {
    id: `doc-${index}`,
    filename: `quarantine-${index}.pdf`,
    dataset_id: 'ds-1',
    status: 'quarantined',
    file_size: 1024 * index,
    updated_at: '2026-10-22T09:00:00Z',
    metadata: {},
    governance: { drop_reasons: { outline_only: 1 } },
  }
}

function pending() {
  let resolve!: (value?: unknown) => void
  const promise = new Promise<unknown>((yes) => {
    resolve = yes
  })
  return { promise, resolve }
}

const cleanups: (() => void)[] = []
function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <QuarantineQueuePage />
      </QueryClientProvider>,
    ),
  )
  cleanups.push(() => {
    act(() => root.unmount())
    queryClient.clear()
  })
  return Object.assign(container, {
    rerender() {
      act(() =>
        root.render(
          <QueryClientProvider client={queryClient}>
            <QuarantineQueuePage />
          </QueryClientProvider>,
        ),
      )
    },
  })
}
function button(container: HTMLElement, label: string) {
  const target = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
    (node) => node.getAttribute('aria-label') === label || node.textContent?.trim() === label,
  )
  expect(target, label).toBeDefined()
  return target!
}
async function click(target: HTMLElement) {
  await act(async () => target.dispatchEvent(new MouseEvent('click', { bubbles: true })))
}
async function loaded(container: HTMLElement) {
  await act(async () => {
    await vi.waitFor(() => expect(container.textContent).toContain('quarantine-1.pdf'))
  })
}

describe('QuarantineQueuePage behavior', () => {
  beforeEach(() => {
    ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.clearAllMocks()
    routeState.search = ''
    dialogState.controlled = false
    setAuthSession(sessionInfo)
    documentApiMock.list.mockImplementation(async (params: { status: string }) => ({
      items: params.status === 'quarantined' ? Array.from({ length: 21 }, (_, i) => createDocument(i + 1)) : [],
      total: params.status === 'quarantined' ? 21 : 0,
    }))
    documentApiMock.getParsedContent.mockResolvedValue({
      available: true,
      original_markdown_content: '原文内容 <script>普通文本</script>',
      markdown_content: '',
    })
    documentApiMock.retry.mockResolvedValue(undefined)
    documentApiMock.delete.mockResolvedValue(undefined)
    documentApiMock.patchPipeline.mockResolvedValue(undefined)
    documentApiMock.patchUserMetadata.mockResolvedValue(undefined)
  })
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup())
    document.body.innerHTML = ''
  })

  it('keeps zero-count filters available and omits pagination for a single page', async () => {
    documentApiMock.list.mockResolvedValue({ items: [createDocument(1)], total: 1 })
    const container = renderPage()
    await loaded(container)
    const riskFilters = container.querySelector('[aria-label="风险分布"]')!
    expect(riskFilters.querySelectorAll('button')).toHaveLength(3)
    expect([...riskFilters.querySelectorAll('strong')].every((node) => Number(node.textContent) > 0)).toBe(true)
    expect(container.querySelector('[aria-label="下一页"]')).toBeNull()
    expect(container.querySelector('[aria-label="上一页"]')).toBeNull()
    const reviewed = [...container.querySelectorAll('header button')].find((node) =>
      node.textContent?.startsWith('已复核'),
    )!
    expect(reviewed.textContent).toBe('已复核')
    expect((reviewed as HTMLButtonElement).disabled).toBe(false)
    await click(reviewed as HTMLElement)
    expect(reviewed.getAttribute('aria-pressed')).toBe('true')
  })

  it('reviews in the right review panel, keeps source text inert, and updates when changing pages', async () => {
    const container = renderPage()
    await loaded(container)
    expect(container.querySelectorAll('[data-quarantine-row]')).toHaveLength(20)
    const rail = container.querySelector('[data-quarantine-review-rail]')
    expect(rail).not.toBeNull()
    const source = button(container, '复核 quarantine-1.pdf')
    expect(source.getAttribute('aria-current')).toBe('true')
    await act(async () => {
      await vi.waitFor(() => expect(rail?.querySelector('pre')?.textContent).toContain('<script>普通文本</script>'))
    })
    expect(rail?.querySelector('pre script')).toBeNull()
    await click(button(container, '查看原文'))
    expect(documentViewMock.openDocument).toHaveBeenCalledWith('doc-1')
    await click(button(container, '下一页'))
    expect(container.querySelectorAll('[data-quarantine-row]')).toHaveLength(1)
    expect(container.textContent).toContain('quarantine-21.pdf')
    expect(rail?.textContent).toContain('quarantine-21.pdf')
    await click(button(container, '上一页'))
    expect(button(container, '复核 quarantine-1.pdf').getAttribute('aria-current')).toBe('true')
  })

  it('retains search text on no match and can restore the list', async () => {
    const container = renderPage()
    await loaded(container)
    const search = container.querySelector<HTMLInputElement>('input[placeholder="搜索文档、规则或原因"]')!
    await act(async () => {
      search.value = '不存在的文档'
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(container.textContent).toContain('没有符合条件的文档')
    expect(search.value).toBe('不存在的文档')
    await click(button(container, '清除筛选'))
    expect(search.value).toBe('')
    expect(container.querySelectorAll('[data-quarantine-row]')).toHaveLength(20)
  })

  it('does not claim an empty queue while the first requests are pending', async () => {
    documentApiMock.list.mockImplementation(() => new Promise(() => {}))
    const container = renderPage()
    expect(container.textContent).toContain('正在加载隔离队列')
    expect(container.textContent).not.toContain('当前没有待复核文档')
  })

  it('replaces a truly empty queue with guidance and omits empty controls', async () => {
    documentApiMock.list.mockResolvedValue({ items: [], total: 0 })
    const container = renderPage()
    await act(async () => vi.waitFor(() => expect(container.textContent).toContain('当前没有待复核文档')))
    expect(container.querySelector('table')).toBeNull()
    expect(container.querySelector('footer')).toBeNull()
    expect(container.querySelector('[data-page-scroll-container="true"]')).toBeTruthy()
    expect(container.querySelector('[aria-label="筛选数据集"]')).toBeNull()
    expect(container.querySelector('a[href="/knowledge"]')?.textContent).toContain('查看知识库')
    expect(button(container, '导出').disabled).toBe(true)
    expect(container.textContent).toContain('当前没有进入隔离或解析失败队列的文档。')
    expect(container.textContent).not.toContain('所有文档均已通过质量门禁')
  })

  it('keeps dataset scope and recovery controls for an empty scoped queue', async () => {
    documentApiMock.list.mockResolvedValue({ items: [], total: 0 })
    routeState.search = 'datasetId=ds-1'
    const container = renderPage()
    await act(async () => vi.waitFor(() => expect(container.textContent).toContain('没有符合条件的文档')))
    expect(container.querySelector('[aria-label="筛选数据集"]')).toBeTruthy()
    expect(button(container, '清除筛选')).toBeTruthy()
    expect(container.textContent).not.toContain('所有文档均已通过质量门禁')
  })

  it('keeps the selected document and error available after a retry fails', async () => {
    const { toast } = await import('sonner')
    documentApiMock.retry.mockRejectedValueOnce(new Error('重试服务暂时不可用'))
    const container = renderPage()
    await loaded(container)
    await click(button(container, '复核 quarantine-1.pdf'))
    await click(button(container, '重试'))
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('重试服务暂时不可用'))
    expect(button(container, '复核 quarantine-1.pdf').getAttribute('aria-current')).toBe('true')
    expect(documentApiMock.patchUserMetadata).not.toHaveBeenCalled()
    await click(button(container, '重试'))
    expect(documentApiMock.retry).toHaveBeenCalledTimes(2)
    expect(documentApiMock.patchUserMetadata).toHaveBeenCalledWith(
      'doc-1',
      expect.objectContaining({
        patch: expect.objectContaining({ quarantine_reviewed: true, quarantine_action: 'retry' }),
      }),
    )
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('opens the existing document tuning form from the right review panel', async () => {
    const container = renderPage()
    await loaded(container)
    await click(button(container, '复核 quarantine-1.pdf'))
    const rail = container.querySelector('[data-quarantine-review-rail]')
    expect(rail).not.toBeNull()
    expect(rail?.textContent).toContain('quarantine-1.pdf')
    expect(rail?.textContent).toContain('仅包含大纲')
    expect(rail?.textContent).toContain('中风险')
    await click(button(container, '调参'))
    expect(container.textContent).toContain('调参回放')
    expect(container.textContent).toContain('隔离原因：仅包含大纲 · 中风险')
    expect(container.textContent).toContain('保存并重试')
  })

  it('root unrelated quarantine document remains actionable while another document retry is pending', async () => {
    const first = pending()
    const second = pending()
    documentApiMock.retry.mockImplementation((id: string) => (id === 'doc-1' ? first.promise : second.promise))
    const container = renderPage()
    await loaded(container)
    try {
      await click(button(container, '复核 quarantine-1.pdf'))
      await click(button(container, '重试'))
      expect(documentApiMock.retry).toHaveBeenCalledWith('doc-1')
      await click(button(container, '复核 quarantine-2.pdf'))
      const retrySecond = button(container, '重试') as HTMLButtonElement
      expect(retrySecond.disabled).toBe(false)
      await act(async () => retrySecond.click())
      expect(documentApiMock.retry).toHaveBeenCalledWith('doc-2')
      await act(async () => first.resolve(createDocument(1)))
      expect(button(container, '正在重试…').disabled).toBe(true)
    } finally {
      await act(async () => {
        first.resolve(createDocument(1))
        second.resolve(createDocument(2))
      })
    }
  })

  it('submits only one retry for two synchronous clicks in the current inline review', async () => {
    const response = pending()
    documentApiMock.retry.mockReturnValueOnce(response.promise)
    const container = renderPage()
    await loaded(container)
    await click(button(container, '复核 quarantine-1.pdf'))
    await act(async () => {
      button(container, '重试').click()
      button(container, '重试').click()
    })
    expect(documentApiMock.retry).toHaveBeenCalledTimes(1)
    await act(async () => response.resolve())
  })

  it('preserves compound release order and original refresh across an ordinary token refresh', async () => {
    const response = pending()
    documentApiMock.patchPipeline.mockReturnValueOnce(response.promise)
    const container = renderPage()
    await loaded(container)
    await click(button(container, '复核 quarantine-1.pdf'))
    await act(async () => {
      button(container, '放行并重试').click()
      button(container, '放行并重试').click()
    })
    expect(documentApiMock.patchPipeline).toHaveBeenCalledTimes(1)
    expect(documentApiMock.retry).not.toHaveBeenCalled()
    setAccessToken({ access_token: 'refreshed', token_type: 'bearer', expires_in: 3600 })
    await act(async () => response.resolve())
    expect(documentApiMock.retry).toHaveBeenCalledWith('doc-1')
    expect(documentApiMock.patchUserMetadata).toHaveBeenCalledWith(
      'doc-1',
      expect.objectContaining({ patch: expect.objectContaining({ quarantine_action: 'release_retry' }) }),
    )
    expect(documentApiMock.list.mock.calls.filter(([params]) => params.status === 'quarantined')).toHaveLength(2)
  })

  it('retires chained writes and notifications when the same user explicitly logs in again', async () => {
    const response = pending()
    documentApiMock.retry.mockReturnValueOnce(response.promise)
    const container = renderPage()
    await loaded(container)
    await click(button(container, '复核 quarantine-1.pdf'))
    await click(button(container, '重试'))
    setAuthSession(sessionInfo)
    await act(async () => response.resolve())
    expect(documentApiMock.patchUserMetadata).not.toHaveBeenCalled()
    expect(notices.success).not.toHaveBeenCalled()
    expect(button(container, '重试').disabled).toBe(false)
  })

  it('keeps the newer B tune visit busy when an accepted A tune finishes', async () => {
    dialogState.controlled = true
    const first = pending(),
      second = pending()
    documentApiMock.patchPipeline.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const container = renderPage()
    await loaded(container)
    await click(button(container, '复核 quarantine-1.pdf'))
    await click(button(container, '调参'))
    await click(button(container, '保存配置'))
    await click(button(container, 'close tune'))
    await click(button(container, '复核 quarantine-2.pdf'))
    await click(button(container, '调参'))
    await click(button(container, '保存配置'))
    await act(async () => first.resolve())
    expect(button(container, '保存配置').disabled).toBe(true)
    expect(container.textContent).toContain('quarantine-2.pdf')
    await act(async () => second.resolve())
    expect(container.textContent).not.toContain('close tune')
  })

  it('refreshes an accepted mutation against its original dataset after the current scope changes', async () => {
    routeState.search = 'datasetId=ds-1'
    const response = pending()
    documentApiMock.retry.mockReturnValueOnce(response.promise)
    const container = renderPage()
    await loaded(container)
    await click(button(container, '复核 quarantine-1.pdf'))
    await click(button(container, '重试'))
    routeState.search = 'datasetId=ds-2'
    container.rerender()
    await act(async () =>
      vi.waitFor(() =>
        expect(documentApiMock.list.mock.calls.some(([params]) => params.dataset_id === 'ds-2')).toBe(true),
      ),
    )
    const countForB = documentApiMock.list.mock.calls.filter(([params]) => params.dataset_id === 'ds-2').length
    await act(async () => response.resolve())
    expect(
      documentApiMock.list.mock.calls.filter(
        ([params]) => params.dataset_id === 'ds-1' && params.status === 'quarantined',
      ),
    ).toHaveLength(2)
    expect(documentApiMock.list.mock.calls.filter(([params]) => params.dataset_id === 'ds-2')).toHaveLength(countForB)
  })
})
