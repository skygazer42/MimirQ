// @vitest-environment happy-dom

import React, { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConnectorRunOut } from '@/types/connectors'
import { queryKeys } from '@/lib/query-keys'
import { readStoredDatasetScope, writeStoredDatasetScope } from '@/lib/dataset-scope'
import { waitForAssertion } from '@/test/hook-harness'

const routeState = vi.hoisted(() => ({
  search: 'datasetId=ds-1',
}))

const routerMock = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}))

const openDocumentMock = vi.hoisted(() => vi.fn())
vi.mock('@/store/document-view', () => ({
  useDocumentView: (selector: (state: { openDocument: typeof openDocumentMock }) => unknown) =>
    selector({ openDocument: openDocumentMock }),
}))

const settingsState = vi.hoisted(() => ({
  urlIngestEnabled: false,
}))

const clientStorageState = vi.hoisted(() => ({
  raw: '',
}))

const toastMock = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
}))

const datasetApiMock = vi.hoisted(() => ({
  listAll: vi.fn(),
  getIngestionStats: vi.fn(),
}))

const documentApiMock = vi.hoisted(() => ({
  list: vi.fn(),
  folders: vi.fn(),
  uploadBatch: vi.fn(),
  createFromChunks: vi.fn(),
}))

const connectorApiMock = vi.hoisted(() => ({
  createRun: vi.fn(),
}))

const settingsApiMock = vi.hoisted(() => ({
  get: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => routerMock,
  useSearchParams: () => new URLSearchParams(routeState.search),
}))

vi.mock('sonner', () => ({
  toast: toastMock,
}))

vi.mock('@/lib/client-storage', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/client-storage')>()
  return {
    ...original,
    readClientStorage: vi.fn((key: string, kind?: 'local' | 'session') =>
      key === 'mimirq.knowledge.ingestion.operation.draft'
        ? clientStorageState.raw
        : original.readClientStorage(key, kind),
    ),
  }
})

vi.mock('@/lib/api-errors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-errors')>()),
  formatApiError: (_error: unknown, fallback: string) => fallback,
}))

vi.mock('@/lib/utils', () => ({
  cn: (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' '),
  detachPromise: (promise: Promise<unknown>) => {
    promise.catch(() => undefined)
  },
  formatFileSize: (size: number) => `${size} B`,
}))

vi.mock('@/lib/api', () => ({
  datasetApi: datasetApiMock,
  documentApi: documentApiMock,
  connectorApi: connectorApiMock,
  settingsApi: settingsApiMock,
}))
vi.mock('@/lib/api/datasets', () => ({ datasetApi: datasetApiMock }))
vi.mock('@/lib/api/documents', () => ({ documentApi: documentApiMock }))
vi.mock('@/lib/api/connectors', () => ({ connectorApi: connectorApiMock }))
vi.mock('@/lib/api/settings', () => ({ settingsApi: settingsApiMock }))

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) =>
    React.createElement('button', { type: 'button', ...props }, children),
}))

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? React.createElement(React.Fragment, null, children) : null,
  DialogContent: ({
    children,
    showCloseButton: _showCloseButton,
    ...props
  }: React.HTMLAttributes<HTMLDivElement> & { showCloseButton?: boolean }) =>
    React.createElement('div', { ...props, role: 'dialog' }, children),
  DialogHeader: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) =>
    React.createElement('div', props, children),
  DialogTitle: ({ children }: { children: React.ReactNode }) => React.createElement('h2', null, children),
  DialogDescription: ({ children, ...props }: React.HTMLAttributes<HTMLParagraphElement>) =>
    React.createElement('p', props, children),
}))

vi.mock('@/components/ui/input', () => ({
  Input: React.forwardRef(function Input(
    props: React.InputHTMLAttributes<HTMLInputElement>,
    ref: React.ForwardedRef<HTMLInputElement>,
  ) {
    return React.createElement('input', { ref, ...props })
  }),
}))

vi.mock('@/components/ui/textarea', () => ({
  Textarea: ({ ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => React.createElement('textarea', props),
}))

vi.mock('@/components/ui/tooltip', () => ({
  TooltipProvider: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  Tooltip: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  TooltipTrigger: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children),
  TooltipContent: ({ children }: { children: React.ReactNode }) =>
    React.createElement('span', { role: 'tooltip', hidden: true }, children),
}))

vi.mock('@/components/ui/page-title-icon', () => ({
  PageTitleIcon: () => React.createElement('div', { 'data-page-title-icon': 'true' }),
}))

vi.mock('@/components/ui/select', async () => {
  const React = await import('react')

  const SelectContext = React.createContext<{
    value?: string
    onValueChange?: (value: string) => void
  } | null>(null)

  function Select({
    children,
    value,
    onValueChange,
  }: {
    children: React.ReactNode
    value?: string
    onValueChange?: (value: string) => void
  }) {
    return React.createElement(SelectContext.Provider, { value: { value, onValueChange } }, children)
  }

  function SelectTrigger({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return React.createElement('div', props, children)
  }

  function SelectContent({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return React.createElement('div', props, children)
  }

  function SelectItem({
    children,
    value,
    textValue: _textValue,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
    value: string
    textValue?: string
  }) {
    const context = React.useContext(SelectContext)
    return React.createElement(
      'button',
      {
        ...props,
        type: 'button',
        'data-select-item': value,
        'data-selected': context?.value === value ? 'true' : 'false',
        onClick: () => context?.onValueChange?.(value),
      },
      children,
    )
  }

  return {
    Select,
    SelectTrigger,
    SelectContent,
    SelectItem,
  }
})

vi.mock('@/components/ui/tabs', async () => {
  const React = await import('react')

  const TabsContext = React.createContext<{
    value?: string
    onValueChange?: (value: string) => void
  } | null>(null)

  function Tabs({
    children,
    value,
    onValueChange,
  }: {
    children: React.ReactNode
    value?: string
    onValueChange?: (value: string) => void
  }) {
    return React.createElement(TabsContext.Provider, { value: { value, onValueChange } }, children)
  }

  function TabsContent({ children, value }: { children: React.ReactNode; value: string }) {
    const context = React.useContext(TabsContext)
    if (context?.value !== value) return null
    return React.createElement('div', { 'data-tabs-content': value }, children)
  }

  return {
    Tabs,
    TabsContent,
  }
})

vi.mock('./view-switch', () => ({
  IngestionViewSwitch: () => React.createElement('div', { 'data-view-switch': 'true' }),
}))

import KnowledgeIngestionOperationPage from './operation-page-client'

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })

  function Wrapper({ children }: Readonly<{ children: React.ReactNode }>) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children)
  }

  return { Wrapper, queryClient }
}

function renderPage() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const { Wrapper, queryClient } = createWrapper()

  act(() => {
    root.render(React.createElement(Wrapper, null, React.createElement(KnowledgeIngestionOperationPage)))
  })

  return { container, root, queryClient }
}

function findButtonByText(container: HTMLElement, text: string) {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
    button.textContent?.includes(text),
  )
}

function getSubmitButton(container: HTMLElement) {
  const button = container.querySelector<HTMLButtonElement>('[data-ingestion-submit="true"]')
  if (!button) throw new Error('submit button not found')
  return button
}

async function chooseSource(container: HTMLElement, label: string) {
  const button = findButtonByText(container, label)
  if (!button) throw new Error(`source option not found: ${label}`)
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}

async function chooseExecutionMode(container: HTMLElement, value: string) {
  const input = container.querySelector<HTMLInputElement>(`input[name="ingestion-execution-mode"][value="${value}"]`)
  if (!input) throw new Error(`execution mode not found: ${value}`)
  await act(async () => {
    input.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function setFileInputFiles(container: HTMLElement, files: File[], options?: { folder?: boolean }) {
  const input = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="file"]')).find((candidate) =>
    options?.folder ? candidate.hasAttribute('webkitdirectory') : !candidate.hasAttribute('webkitdirectory'),
  )
  if (!input) throw new Error('file input not found')
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: files,
  })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function setTextareaValue(container: HTMLElement, placeholder: string, value: string) {
  const input = Array.from(container.querySelectorAll<HTMLTextAreaElement>('textarea')).find(
    (node) => node.getAttribute('placeholder') === placeholder,
  )
  if (!input) throw new Error(`textarea not found: ${placeholder}`)
  const descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')
  if (!descriptor?.set) throw new Error('textarea value setter not found')
  await act(async () => {
    descriptor.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function openImportDialog(container: HTMLElement) {
  if (container.querySelector('[role="dialog"]')) return
  await act(async () => container.querySelector<HTMLButtonElement>('[data-ingestion-import-trigger]')!.click())
}

async function waitForDatasetBootstrap(container: HTMLElement, openImport = true) {
  await act(async () => {
    await vi.waitFor(() => expect(container.textContent).toContain('Dataset One'))
  })
  if (openImport) await openImportDialog(container)
}

async function setInputValue(container: HTMLElement, placeholder: string, value: string) {
  const input = Array.from(container.querySelectorAll<HTMLInputElement>('input')).find(
    (node) => node.getAttribute('placeholder') === placeholder,
  )
  if (!input) throw new Error(`input not found: ${placeholder}`)
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
  if (!descriptor?.set) throw new Error('input value setter not found')
  await act(async () => {
    descriptor.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

  routeState.search = 'datasetId=ds-1'
  writeStoredDatasetScope(null)
  settingsState.urlIngestEnabled = false
  clientStorageState.raw = ''

  routerMock.push.mockReset()
  routerMock.replace.mockReset()
  openDocumentMock.mockReset()

  toastMock.success.mockReset()
  toastMock.error.mockReset()
  toastMock.warning.mockReset()

  datasetApiMock.listAll.mockResolvedValue([{ id: 'ds-1', name: 'Dataset One' }])
  datasetApiMock.getIngestionStats.mockResolvedValue({
    total_documents: 4,
    total_chunks: 12,
    total_size: 4096,
  })

  documentApiMock.list.mockResolvedValue({ items: [] })
  documentApiMock.folders.mockResolvedValue({ root: null })
  documentApiMock.uploadBatch.mockResolvedValue({
    total: 1,
    successful_count: 1,
    failed_count: 0,
    successful: [{ document_id: 'doc-1', filename: 'manual.pdf', status: 'queued' }],
    failed: [],
  })
  documentApiMock.createFromChunks.mockResolvedValue({
    id: 'doc-api-1',
    status: 'completed',
  })

  connectorApiMock.createRun.mockResolvedValue({
    id: 'run-1',
    status: 'queued',
  })
  settingsApiMock.get.mockImplementation(async () => ({
    url_ingest: { enabled: settingsState.urlIngestEnabled },
  }))

  globalThis.window.matchMedia =
    globalThis.window.matchMedia ||
    ((query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as MediaQueryList)

  globalThis.ResizeObserver =
    globalThis.ResizeObserver ||
    class ResizeObserver {
      disconnect() {}
      observe() {}
      unobserve() {}
    }
})

afterEach(() => {
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

describe('knowledge ingestion operation page behavior', () => {
  it.each([
    { search: '', stored: null, expected: 'core' },
    { search: '', stored: 'ds-1', expected: 'ds-1' },
    { search: 'dataset_id=empty', stored: 'ds-1', expected: 'empty' },
  ])('restores the dataset scope before loading documents: %j', async ({ search, stored, expected }) => {
    routeState.search = search
    writeStoredDatasetScope(stored)
    clientStorageState.raw = JSON.stringify({ datasetId: 'old-account-draft' })
    datasetApiMock.listAll.mockResolvedValue([
      { id: 'empty', name: 'Empty', document_count: 0 },
      { id: 'core', name: 'Core', document_count: 1000 },
      { id: 'ds-1', name: 'Dataset One', document_count: 7 },
    ])
    const { root } = renderPage()
    try {
      await waitForAssertion(() =>
        expect(documentApiMock.list).toHaveBeenCalledWith(expect.objectContaining({ dataset_id: expected })),
      )
      expect(documentApiMock.list).not.toHaveBeenCalledWith(
        expect.objectContaining({ dataset_id: 'old-account-draft' }),
      )
    } finally {
      act(() => root.unmount())
    }
  })

  it('shows the dataset document table with search, status filtering and client pagination before importing', async () => {
    const items = Array.from({ length: 23 }, (_, index) => ({
      id: `doc-${index}`,
      filename: `manual-${index}.pdf`,
      file_type: 'pdf',
      file_size: 1024,
      status: index === 22 ? 'failed' : 'completed',
      created_at: '2026-11-25T12:00:00Z',
      metadata: index === 21 ? { ingest_stage: 'uploaded_only' } : {},
    }))
    documentApiMock.list.mockResolvedValueOnce({ items })
    datasetApiMock.getIngestionStats.mockResolvedValueOnce({ total_documents: 23 })
    const { container, root } = renderPage()
    try {
      await waitForDatasetBootstrap(container, false)
      await act(async () => vi.waitFor(() => expect(container.textContent).toContain('共 23 条文档')))
      expect(container.querySelector('[role="dialog"]')).toBeNull()
      expect(container.querySelector('nav[aria-label="文件来源"]')).toBeNull()
      expect(container.querySelector('[data-ingestion-context-panel]')).toBeNull()
      expect(container.textContent).toContain('共 23 条文档')
      expect(container.querySelectorAll('table[aria-label="数据集文档"] tbody tr')).toHaveLength(20)
      const table = container.querySelector('table[aria-label="数据集文档"]')!
      expect(Array.from(table.querySelectorAll('thead th'), (cell) => cell.textContent?.trim())).toEqual([
        '文档名称',
        '大小',
        '处理状态',
        '入库时间',
        '操作',
      ])
      expect(table.querySelector('thead th:last-child .sr-only')).toBeNull()
      expect(table.querySelector('tbody tr')?.children).toHaveLength(5)
      expect(table.querySelector('tbody [data-icon-appearance="color"]')).not.toBeNull()
      await act(async () => findButtonByText(container, '下一页')!.click())
      expect(container.querySelectorAll('table[aria-label="数据集文档"] tbody tr')).toHaveLength(3)
      expect(container.querySelector('table')?.textContent).toContain('已登记')
      await setInputValue(container, '搜索文档名称', 'manual-22')
      expect(container.querySelectorAll('table[aria-label="数据集文档"] tbody tr')).toHaveLength(1)
      expect(container.querySelector('table')?.textContent).toContain('失败')
      await act(async () => container.querySelector<HTMLButtonElement>('tbody button')!.click())
      expect(openDocumentMock).toHaveBeenCalledWith('doc-22')
      await act(async () => container.querySelector<HTMLButtonElement>('[data-select-item="registered"]')!.click())
      expect(container.textContent).toContain('没有匹配的文档')
      await setInputValue(container, '搜索文档名称', '')
      expect(container.querySelector('table')?.textContent).toContain('manual-21.pdf')
      expect(container.querySelectorAll('tbody tr')).toHaveLength(1)
    } finally {
      act(() => root.unmount())
    }
  })

  it('opens the import dialog on a page file drag and stages the drop in the current dataset', async () => {
    const { container, root } = renderPage()
    try {
      await waitForDatasetBootstrap(container, false)
      const file = new File(['# guide'], 'dropped.md', { type: 'text/markdown' })
      const transfer = { types: ['Files'], files: [file] }
      const drag = new Event('dragover', { bubbles: true, cancelable: true })
      Object.defineProperty(drag, 'dataTransfer', { value: transfer })
      await act(async () => {
        window.dispatchEvent(drag)
      })
      expect(container.querySelector('[role="dialog"]')).not.toBeNull()
      const drop = new Event('drop', { bubbles: true, cancelable: true })
      Object.defineProperty(drop, 'dataTransfer', { value: transfer })
      await act(async () => {
        window.dispatchEvent(drop)
      })
      expect(container.querySelector('[data-ingestion-file-staging-workspace]')?.textContent).toContain('dropped.md')
      expect(getSubmitButton(container).disabled).toBe(false)
      await act(async () => findButtonByText(container, '取消')!.click())
      expect(container.querySelector('[role="dialog"]')).toBeNull()
      await openImportDialog(container)
      expect(container.querySelector('[data-ingestion-file-staging-workspace]')?.textContent).toContain('dropped.md')
    } finally {
      act(() => root.unmount())
    }
  })

  it('refreshes registered documents and shows the upload-only receipt without losing the dialog', async () => {
    const { container, root } = renderPage()
    try {
      await waitForDatasetBootstrap(container)
      await setFileInputFiles(container, [new File(['pdf'], 'manual.pdf', { type: 'application/pdf' })])
      documentApiMock.list.mockResolvedValueOnce({
        items: [
          {
            id: 'new-doc',
            filename: 'manual.pdf',
            file_type: 'pdf',
            file_size: 3,
            status: 'pending',
            metadata: { ingest_stage: 'uploaded_only' },
            created_at: '2026-11-25T12:00:00Z',
          },
        ],
      })
      expect(getSubmitButton(container).textContent).toContain('上传原件')
      await act(async () => getSubmitButton(container).click())
      await act(async () =>
        vi.waitFor(() =>
          expect(container.querySelector('table[aria-label="数据集文档"]')?.textContent).toContain('manual.pdf'),
        ),
      )
      expect(documentApiMock.uploadBatch).toHaveBeenCalledWith(
        expect.any(Array),
        expect.objectContaining({ upload_only: true }),
      )
      expect(container.querySelector('[role="dialog"]')?.textContent).toContain('上次提交：成功 1 · 失败 0')
      expect(container.querySelector('table[aria-label="数据集文档"]')?.textContent).toContain('已登记')
      expect(routerMock.push).not.toHaveBeenCalled()
    } finally {
      act(() => root.unmount())
    }
  })

  it.each(['pending', 'running'] as const)(
    'releases submission after the connector accepts a %s run',
    async (status) => {
      settingsState.urlIngestEnabled = true
      const run: ConnectorRunOut = {
        id: 'accepted-run',
        tenant_id: 'tenant-1',
        dataset_id: 'ds-1',
        connector_id: 'url_batch',
        status,
        created_at: '2026-11-05T00:00:00Z',
      }
      connectorApiMock.createRun.mockResolvedValueOnce(run)
      const { container, root } = renderPage()
      try {
        await waitForDatasetBootstrap(container)
        await chooseSource(container, 'URL列表')
        await chooseExecutionMode(container, 'full_index')
        await setTextareaValue(
          container,
          'https://example.com/manual.pdf\nhttps://example.com/guide.md',
          'https://example.com/manual.pdf',
        )
        await act(async () => {
          getSubmitButton(container).click()
          await vi.waitFor(() => expect(toastMock.success).toHaveBeenCalled())
        })
        expect(getSubmitButton(container).disabled).toBe(false)
        expect(container.textContent).not.toContain('正在提交…')
        expect(routerMock.push).not.toHaveBeenCalled()
      } finally {
        act(() => root.unmount())
      }
    },
  )

  it('reports a failed dataset reload from the current configuration retry action', async () => {
    datasetApiMock.listAll.mockRejectedValueOnce(new Error('dataset unavailable'))
    const { container, root } = renderPage()
    try {
      await act(async () => vi.waitFor(() => expect(container.textContent).toContain('数据集加载失败')))
      datasetApiMock.listAll.mockRejectedValueOnce(new Error('status unavailable'))
      await act(async () => {
        Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
          .find((button) => button.textContent?.trim() === '重试')!
          .click()
        await vi.waitFor(() => expect(toastMock.error).toHaveBeenCalled())
      })
      expect(toastMock.success).not.toHaveBeenCalled()
      expect(toastMock.error).toHaveBeenCalled()
    } finally {
      act(() => root.unmount())
    }
  })

  it('keeps a manually selected dataset when dataset metadata refreshes', async () => {
    datasetApiMock.listAll.mockResolvedValueOnce([
      { id: 'ds-1', name: 'Dataset One' },
      { id: 'ds-2', name: 'Dataset Two' },
    ])
    const { container, root, queryClient } = renderPage()
    try {
      await waitForDatasetBootstrap(container)
      await act(async () => container.querySelector<HTMLButtonElement>('[data-select-item="ds-2"]')!.click())
      expect(container.querySelector('[data-select-item="ds-2"]')?.getAttribute('data-selected')).toBe('true')
      expect(readStoredDatasetScope()).toBe('ds-2')
      await act(async () => {
        queryClient.setQueryData(queryKeys.datasets.exhaustive(), [
          { id: 'ds-1', name: 'Dataset One refreshed' },
          { id: 'ds-2', name: 'Dataset Two refreshed' },
        ])
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(container.querySelector('[data-select-item="ds-2"]')?.getAttribute('data-selected')).toBe('true')
    } finally {
      act(() => root.unmount())
    }
  })

  it.each([false, true])(
    'keeps accepted upload results with their original dataset visit (revisit=%s)',
    async (revisit) => {
      datasetApiMock.listAll.mockResolvedValueOnce([
        { id: 'ds-1', name: 'Dataset One' },
        { id: 'ds-2', name: 'Dataset Two' },
      ])
      let finish!: (value: Awaited<ReturnType<typeof documentApiMock.uploadBatch>>) => void
      documentApiMock.uploadBatch.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve
          }),
      )
      const { container, root } = renderPage()
      try {
        await waitForDatasetBootstrap(container)
        await chooseExecutionMode(container, 'parse_only')
        const original = new File(['old'], 'manual.pdf', { type: 'application/pdf', lastModified: 1724630400000 })
        const replacement = new File(['new'], 'manual.pdf', { type: 'application/pdf', lastModified: 1724630400000 })
        await setFileInputFiles(container, [original])
        await act(async () => getSubmitButton(container).click())
        await act(async () => container.querySelector<HTMLButtonElement>('[data-select-item="ds-2"]')!.click())
        if (revisit)
          await act(async () => container.querySelector<HTMLButtonElement>('[data-select-item="ds-1"]')!.click())
        await setFileInputFiles(container, [replacement])
        const readsBefore = documentApiMock.list.mock.calls.filter(([args]) => args.dataset_id === 'ds-1').length
        await act(async () => {
          finish({
            total: 1,
            successful_count: 1,
            failed_count: 0,
            successful: [{ document_id: 'old-doc', filename: 'manual.pdf', status: 'pending' }],
            failed: [],
          })
          await vi.waitFor(() =>
            expect(documentApiMock.list.mock.calls.filter(([args]) => args.dataset_id === 'ds-1').length).toBe(
              readsBefore + 1,
            ),
          )
        })
        expect(documentApiMock.uploadBatch.mock.calls[0]?.[0]?.[0]).toBe(original)
        expect(await original.text()).toBe('old')
        expect(await replacement.text()).toBe('new')
        expect(container.textContent).not.toContain('上次提交：成功 1')
        expect(getSubmitButton(container).disabled).toBe(false)
        expect(routerMock.push).not.toHaveBeenCalled()
        expect(toastMock.success).not.toHaveBeenCalled()
        await act(async () => getSubmitButton(container).click())
        expect(documentApiMock.uploadBatch.mock.calls.at(-1)?.[0]?.[0]).toBe(replacement)
      } finally {
        act(() => root.unmount())
      }
    },
  )

  it('keeps all five source options reachable', async () => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    const { container, root } = renderPage()
    await waitForDatasetBootstrap(container)
    expect(container.textContent).toContain('拖入或选择文件，添加到本次导入')

    await chooseSource(container, '文件夹')
    expect(container.textContent).toContain('选择本地文件夹')

    await chooseSource(container, 'URL列表')
    expect(container.textContent).toContain('URL 列表')
    expect(container.querySelector<HTMLTextAreaElement>('textarea')?.placeholder).toBe(
      'https://example.com/manual.pdf\nhttps://example.com/guide.md',
    )
    expect(container.textContent).not.toContain('填写文件链接，选好处理方式后提交。')

    await chooseSource(container, '对象存储')
    expect(container.textContent).toContain('Bucket（可选）')
    expect(container.textContent).not.toContain('按上方的前缀和扩展名选择待导入对象。')

    await chooseSource(container, 'API导入')
    expect(scrollIntoView).toHaveBeenLastCalledWith({ inline: 'nearest', block: 'nearest' })
    scrollIntoView.mockClear()
    await act(async () => container.querySelector<HTMLButtonElement>('nav[aria-label="文件来源"] button')!.focus())
    expect(scrollIntoView).toHaveBeenCalledWith({ inline: 'nearest', block: 'nearest' })
    expect(container.textContent).toContain('API Payload')
    expect(container.textContent).not.toContain('提交后会在目标数据集中创建一份文档。')

    await chooseSource(container, '本地文件')
    expect(container.textContent).toContain('拖入或选择文件，添加到本次导入')

    act(() => root.unmount())
    scrollIntoView.mockRestore()
  })

  it('shows the current import mode before upload and focuses the existing mode choices for switching', async () => {
    const { container, root } = renderPage()
    try {
      await waitForDatasetBootstrap(container, false)
      await act(async () => vi.waitFor(() => expect(container.textContent).toContain('当前模式：仅传原件')))
      const summary = findButtonByText(container, '当前模式：仅传原件')!
      expect(summary).toBeTruthy()
      await act(async () => summary.click())
      const choices = container.querySelector<HTMLElement>('[aria-label="默认处理模式"]')!
      expect(document.activeElement).toBe(choices.querySelector('[aria-pressed="true"]'))
      await act(async () => choices.querySelectorAll<HTMLButtonElement>('button')[1].click())
      expect(summary.textContent).toContain(choices.querySelector('[aria-pressed="true"]')!.textContent)
    } finally {
      act(() => root.unmount())
    }
  })

  it('enables the CTA after selecting a local file', async () => {
    const { container, root } = renderPage()

    await waitForDatasetBootstrap(container)

    expect(getSubmitButton(container).disabled).toBe(true)

    expect(container.querySelector('[data-ingestion-empty-file-drop="true"]')).not.toBeNull()
    expect(container.querySelector('[data-ingestion-file-staging-workspace="true"]')).toBeNull()
    expect(container.textContent).toContain('尚未添加文件')
    expect(container.querySelector('[data-ingestion-action-bar]')?.textContent).not.toContain('请添加待入库文件')

    const file = new File(['pdf'], 'manual.pdf', {
      type: 'application/pdf',
      lastModified: 1724630400000,
    })
    await setFileInputFiles(container, [file])

    await act(async () => {
      await vi.waitFor(() => expect(getSubmitButton(container).disabled).toBe(false))
    })

    const stagingWorkspace = container.querySelector('[data-ingestion-file-staging-workspace="true"]')
    expect(stagingWorkspace?.textContent).toContain('已添加的文件 (1)')
    expect(stagingWorkspace?.textContent).toContain('1')
    expect(container.textContent).toContain('manual.pdf')
    expect(container.querySelector('[data-ingestion-empty-file-drop="true"]')).not.toBeNull()
    expect(container.textContent).toContain('已选择 1 个文件')

    act(() => root.unmount())
  })

  it('submits parse-only local ingestion through uploadBatch and opens the execution monitor', async () => {
    clientStorageState.raw = JSON.stringify({
      executionMode: 'upload_only',
      chunkStrategy: 'semantic',
      chunkSize: 600,
      chunkOverlap: 100,
    })
    const { container, root } = renderPage()

    await waitForDatasetBootstrap(container)

    await chooseExecutionMode(container, 'parse_only')

    const file = new File(['pdf'], 'manual.pdf', {
      type: 'application/pdf',
      lastModified: 1724630400000,
    })
    await setFileInputFiles(container, [file])

    expect(getSubmitButton(container).textContent).toContain('上传并解析')

    await act(async () => {
      getSubmitButton(container).dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await vi.waitFor(() => expect(documentApiMock.uploadBatch).toHaveBeenCalledTimes(1))
    })

    expect(documentApiMock.uploadBatch).toHaveBeenCalledWith(
      [file],
      expect.objectContaining({
        dataset_id: 'ds-1',
        upload_only: false,
        pipeline: expect.objectContaining({
          persist_parsed_content: true,
          chunk_vector_enabled: false,
          bm25_index_enabled: false,
        }),
      }),
    )
    expect(routerMock.push).toHaveBeenCalledWith('/knowledge/ingestion?mode=execution-monitor&datasetId=ds-1')

    const uploadOptions = documentApiMock.uploadBatch.mock.lastCall?.[1]
    expect(uploadOptions).not.toHaveProperty('chunk_strategy')
    expect(uploadOptions.pipeline).not.toHaveProperty('chunk_size')
    expect(uploadOptions.pipeline).not.toHaveProperty('chunk_overlap')

    act(() => root.unmount())
  })

  it('keeps disabled URL ingestion blocked even with valid URLs entered', async () => {
    const { container, root } = renderPage()

    await waitForDatasetBootstrap(container)
    await chooseSource(container, 'URL列表')
    await setTextareaValue(
      container,
      'https://example.com/manual.pdf\nhttps://example.com/guide.md',
      'https://example.com/manual.pdf',
    )

    await act(async () => {
      await vi.waitFor(() => expect(container.textContent).toContain('当前环境未启用 URL/对象存储导入'))
    })

    expect(getSubmitButton(container).disabled).toBe(true)
    expect(connectorApiMock.createRun).not.toHaveBeenCalled()

    act(() => root.unmount())
  })

  it('creates a url_batch connector run when URL ingestion is enabled', async () => {
    settingsState.urlIngestEnabled = true

    const { container, root } = renderPage()

    await waitForDatasetBootstrap(container)
    await chooseSource(container, 'URL列表')
    await chooseExecutionMode(container, 'parse_only')
    await setTextareaValue(
      container,
      'https://example.com/manual.pdf\nhttps://example.com/guide.md',
      'https://example.com/manual.pdf',
    )
    await setInputValue(container, 'remote-documents.md', 'remote-documents.md')

    await act(async () => {
      await vi.waitFor(() => expect(getSubmitButton(container).disabled).toBe(false))
    })

    await act(async () => {
      getSubmitButton(container).dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await vi.waitFor(() => expect(connectorApiMock.createRun).toHaveBeenCalledTimes(1))
    })

    expect(connectorApiMock.createRun).toHaveBeenCalledWith(
      expect.objectContaining({
        connector_id: 'url_batch',
        dataset_id: 'ds-1',
        config: expect.objectContaining({
          urls: ['https://example.com/manual.pdf'],
          filename: 'remote-documents.md',
          pipeline: expect.objectContaining({
            persist_parsed_content: true,
            chunk_vector_enabled: false,
          }),
        }),
      }),
    )
    const connectorConfig = connectorApiMock.createRun.mock.lastCall?.[0].config
    expect(connectorConfig).not.toHaveProperty('chunk_strategy')
    expect(connectorConfig.pipeline).not.toHaveProperty('chunk_size')
    expect(connectorConfig.pipeline).not.toHaveProperty('chunk_overlap')
    expect(routerMock.push).toHaveBeenCalledWith('/knowledge/ingestion?mode=execution-monitor&datasetId=ds-1')

    act(() => root.unmount())
  })

  it('writes API payload ingestion through createFromChunks in full-index mode', async () => {
    const { container, root } = renderPage()

    await waitForDatasetBootstrap(container)
    await chooseSource(container, 'API导入')
    await chooseExecutionMode(container, 'full_index')
    await setInputValue(container, 'api-payload.json', 'faq.json')
    await setTextareaValue(
      container,
      '{"title":"产品说明","content":"这里粘贴接口推送内容"}',
      '{"title":"FAQ","content":"answer"}',
    )

    await act(async () => {
      await vi.waitFor(() => expect(getSubmitButton(container).disabled).toBe(false))
    })

    await act(async () => {
      getSubmitButton(container).dispatchEvent(new MouseEvent('click', { bubbles: true }))
      await vi.waitFor(() => expect(documentApiMock.createFromChunks).toHaveBeenCalledTimes(1))
    })

    expect(documentApiMock.createFromChunks).toHaveBeenCalledWith(
      expect.objectContaining({
        dataset_id: 'ds-1',
        filename: 'faq.json',
        metadata: expect.objectContaining({
          source: 'api',
        }),
        pipeline: expect.objectContaining({
          persist_parsed_content: true,
          chunk_vector_enabled: true,
          bm25_index_enabled: true,
        }),
      }),
    )

    act(() => root.unmount())
  })

  it('renders the advanced settings section', async () => {
    const { container, root } = renderPage()
    await waitForDatasetBootstrap(container)

    await act(async () => {
      await vi.waitFor(() =>
        expect(container.querySelector('[data-ingestion-advanced-settings="true"]')).not.toBeNull(),
      )
    })

    const advanced = container.querySelector('[data-ingestion-advanced-settings="true"]')
    expect(advanced?.querySelector('summary')?.textContent).toContain('高级设置')
    expect(advanced?.textContent).toContain('目标目录')
    expect(advanced?.textContent).toContain('标签')
    expect(Array.from(container.querySelectorAll('legend'), (legend) => legend.textContent)).toContain('处理方式')
    expect(container.textContent).toContain('近重复检测')

    act(() => root.unmount())
  })

  it('applies the chosen parser and duplicate policy to the submitted files', async () => {
    const { container, root } = renderPage()
    await waitForDatasetBootstrap(container)
    await chooseExecutionMode(container, 'parse_only')

    const parserOption = container.querySelector<HTMLButtonElement>('[data-select-item="markitdown"]')
    expect(parserOption).not.toBeNull()
    await act(async () => parserOption?.click())
    const dedupOption = container.querySelector<HTMLButtonElement>('[data-select-item="none"]')
    await act(async () => dedupOption?.click())
    await setFileInputFiles(container, [new File(['guide'], 'guide.md', { type: 'text/markdown' })])
    await act(async () => getSubmitButton(container).click())

    expect(documentApiMock.uploadBatch).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({
        parser_backend: 'markitdown',
        pipeline: expect.objectContaining({ near_dedup_enabled: false, chunk_vector_enabled: false }),
      }),
    )
    act(() => root.unmount())
  })

  it('keeps the staged file and chosen mode visible after submission fails', async () => {
    documentApiMock.uploadBatch.mockRejectedValueOnce(new Error('unavailable'))
    const { container, root } = renderPage()
    await waitForDatasetBootstrap(container)
    await chooseExecutionMode(container, 'parse_only')
    await setFileInputFiles(container, [new File(['guide'], 'guide.md', { type: 'text/markdown' })])
    await act(async () => getSubmitButton(container).click())

    expect(container.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain(
      '入库任务提交失败。文件和配置已保留',
    )
    expect(container.textContent).toContain('guide.md')
    expect(container.querySelector<HTMLInputElement>('input[value="parse_only"]')?.checked).toBe(true)
    expect(getSubmitButton(container).disabled).toBe(false)
    act(() => root.unmount())
  })
})

it('root explicit dataset route revisits after an unavailable route apply the new route', async () => {
  const firstId = '11111111-1111-4111-8111-111111111111'
  const secondId = '22222222-2222-4222-8222-222222222222'
  const unavailableId = '33333333-3333-4333-8333-333333333333'
  routeState.search = 'datasetId=' + firstId
  datasetApiMock.listAll.mockResolvedValue([
    { id: firstId, name: 'Dataset One' },
    { id: secondId, name: 'Dataset Two' },
  ])
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const { Wrapper, queryClient } = createWrapper()
  const renderVisit = async () => {
    await act(async () =>
      root.render(React.createElement(Wrapper, null, React.createElement(KnowledgeIngestionOperationPage))),
    )
  }
  const selected = (id: string) =>
    container.querySelector('[data-select-item="' + id + '"]')?.getAttribute('data-selected')
  try {
    await renderVisit()
    await waitForDatasetBootstrap(container)
    expect(selected(firstId)).toBe('true')
    await act(async () => container.querySelector<HTMLButtonElement>('[data-select-item="' + secondId + '"]')!.click())
    expect(selected(secondId)).toBe('true')
    routeState.search = 'datasetId=' + unavailableId
    await renderVisit()
    expect(selected(secondId)).toBe('true')
    routeState.search = 'datasetId=' + firstId
    await renderVisit()
    expect(selected(firstId)).toBe('true')
  } finally {
    act(() => root.unmount())
    queryClient.clear()
  }
})

it.each(['pending request', 'list missing target'] as const)(
  'applies an initial route seed when datasets arrive after a %s',
  async (initialState) => {
    const firstId = '11111111-1111-4111-8111-111111111111'
    const secondId = '22222222-2222-4222-8222-222222222222'
    const routeId = '33333333-3333-4333-8333-333333333333'
    const initialDatasets = [
      { id: firstId, name: 'Dataset One' },
      { id: secondId, name: 'Dataset Two' },
    ]
    const arrivedDatasets = [...initialDatasets, { id: routeId, name: 'Dataset Three' }]
    let finishLoading!: (value: typeof arrivedDatasets) => void
    routeState.search = 'datasetId=' + routeId
    if (initialState === 'pending request') {
      datasetApiMock.listAll.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishLoading = resolve
          }),
      )
    } else datasetApiMock.listAll.mockResolvedValueOnce(initialDatasets)
    const { container, root, queryClient } = renderPage()
    const selected = (id: string) =>
      container.querySelector('[data-select-item="' + id + '"]')?.getAttribute('data-selected')
    try {
      if (initialState === 'pending request') {
        expect(container.querySelector('[data-select-item="' + routeId + '"]')).toBeNull()
        await act(async () => finishLoading(arrivedDatasets))
      } else {
        await waitForDatasetBootstrap(container)
        await act(async () =>
          container.querySelector<HTMLButtonElement>('[data-select-item="' + secondId + '"]')!.click(),
        )
        expect(selected(secondId)).toBe('true')
        await act(async () => {
          queryClient.setQueryData(queryKeys.datasets.exhaustive(), arrivedDatasets)
        })
      }
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(selected(routeId)).toBe('true')
    } finally {
      act(() => root.unmount())
      queryClient.clear()
    }
  },
)
