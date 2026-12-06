// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Document } from '@/types/backend'
import type { CleanPreviewResponse, GovernanceAnalyzeResponse } from '@/types/processing'
import type { DocContentCacheRecord } from '@/lib/doc-content-cache'
import { PipelineOptionsProvider } from '@/contexts/pipeline-options-context'
import { ROOT_FOLDER_ID, useParsedFiles, type ParsedFileData } from '@/store/use-parsed-files-store'
import { waitForAssertion } from '@/test/hook-harness'

const boundary = vi.hoisted(() => ({
  search: 'tab=classify',
  router: { push: vi.fn(), replace: vi.fn() },
  listDatasets: vi.fn(),
  listParsing: vi.fn(),
  listKnowledge: vi.fn(),
  parsingContent: vi.fn(),
  knowledgeContent: vi.fn(),
  deleteParsing: vi.fn(),
  preview: vi.fn(),
  extractZip: vi.fn(),
  governanceAnalyze: vi.fn(),
  autoAnnotations: vi.fn(),
  cleanPreview: vi.fn(),
  llmCleanPreview: vi.fn(),
  listPrompts: vi.fn(),
  cachedContent: vi.fn(),
  updateContent: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  reportWarning: vi.fn(),
}))

vi.hoisted(() => vi.stubGlobal('BroadcastChannel', undefined))
vi.mock('@/lib/api', () => ({
  datasetApi: { listAll: boundary.listDatasets },
  documentApi: { list: boundary.listKnowledge, getParsedContent: boundary.knowledgeContent, preview: boundary.preview },
  parsingApi: {
    listDocuments: boundary.listParsing,
    getContent: boundary.parsingContent,
    delete: boundary.deleteParsing,
  },
}))
vi.mock('@/lib/api/datasets', () => ({ datasetApi: { listAll: boundary.listDatasets } }))
vi.mock('@/lib/api/documents', () => ({
  documentApi: { list: boundary.listKnowledge, getParsedContent: boundary.knowledgeContent, preview: boundary.preview },
}))
vi.mock('@/lib/api/parsing', () => ({
  parsingApi: {
    listDocuments: boundary.listParsing,
    getContent: boundary.parsingContent,
    delete: boundary.deleteParsing,
  },
}))
vi.mock('@/lib/api/pipeline', () => ({ pipelineApi: boundary }))
vi.mock('@/lib/api/prompts', () => ({ promptTemplateApi: { list: boundary.listPrompts } }))
vi.mock('@/lib/auth-storage', () => ({
  AUTH_SCOPE_CHANGED_EVENT: 'mimirq:auth-scope-changed',
  getAuthCacheScope: () => 'tenant-a:user-a',
  subscribeAuthSession: () => () => {},
}))
vi.mock('@/lib/doc-content-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/doc-content-cache')>()),
  getDocContentFromCache: boundary.cachedContent,
  updateDocContentInCache: boundary.updateContent,
  clearDocCachesForScope: vi.fn(),
  deleteDocContentFromCache: vi.fn(),
  deleteDocSourceFromCache: vi.fn(),
  invalidateDocCacheScopeWrites: vi.fn(),
}))
vi.mock('@/lib/zip', () => ({
  isZipFile: (file: File) => file.name.endsWith('.zip'),
  extractZipFiles: boundary.extractZip,
}))
vi.mock('@/lib/client-logging', () => ({ reportClientError: vi.fn(), reportClientWarning: boundary.reportWarning }))
vi.mock('sonner', () => ({
  toast: { success: boundary.success, warning: boundary.warning, error: boundary.error, info: boundary.info },
}))
vi.mock('next/navigation', () => {
  const params = new Map<string, URLSearchParams>()
  return {
    useSearchParams: () => {
      if (!params.has(boundary.search)) params.set(boundary.search, new URLSearchParams(boundary.search))
      return params.get(boundary.search)
    },
  }
})
vi.mock('@/i18n/navigation', () => ({ useRouter: () => boundary.router }))
vi.mock('@/contexts/parser-backend-context', () => ({ useParserBackendPreference: () => ({ parserBackend: 'auto' }) }))
vi.mock('next-intl', () => {
  const translations = new Map<string, ReturnType<typeof makeTranslation>>()
  function makeTranslation(namespace: string) {
    return Object.assign(
      (key: string, values?: Record<string, string | number>) =>
        `${namespace}.${key}${values ? ` ${JSON.stringify(values)}` : ''}`,
      { raw: () => ['Preset tag'] },
    )
  }
  return {
    useTranslations: (namespace: string) => {
      if (!translations.has(namespace)) translations.set(namespace, makeTranslation(namespace))
      return translations.get(namespace)
    },
  }
})
vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element -- Image transport is outside the workflow owner.
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))
vi.mock('@/components/markdown/markdown-renderer', () => ({
  MarkdownRenderer: ({ markdown }: { markdown: string }) => <pre data-displayed-content>{markdown}</pre>,
}))
vi.mock('@/components/pipeline-options-panel', () => ({ PipelineOptionsPanel: () => null }))
vi.mock('@/components/governance-profile-selector', () => ({ GovernanceProfileSelector: () => null }))

import { DataGovernancePanel } from './data-governance-panel'

const ORIGINAL = 'Alpha original source text with enough content for governance workflows.'
const cleanups: Array<() => void> = []

function localFile(id = 'file-a', overrides: Partial<ParsedFileData> = {}): ParsedFileData {
  return {
    id,
    filename: `${id}.md`,
    fileType: 'md',
    fileSize: 80,
    markdownContent: ORIGINAL,
    originalMarkdownContent: ORIGINAL,
    parser: 'auto',
    parsedAt: '2026-11-05T00:00:00Z',
    folderId: ROOT_FOLDER_ID,
    status: 'parsed',
    ...overrides,
  }
}

function remoteDocument(id: string, overrides: Partial<Document> = {}): Document {
  return {
    id,
    filename: `${id}.md`,
    file_type: 'md',
    file_size: 80,
    status: 'completed',
    processing_progress: 100,
    processing_attempts: 0,
    publication_status: 'published',
    chunk_count: 0,
    total_characters: ORIGINAL.length,
    created_at: '2026-11-05T00:00:00Z',
    updated_at: '2026-11-05T00:00:00Z',
    ...overrides,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((accept, fail) => {
    resolve = accept
    reject = fail
  })
  return { promise, resolve, reject }
}

async function mount(files = [localFile()]) {
  useParsedFiles.setState({ files, folders: [], activeFolderId: ROOT_FOLDER_ID, isLoaded: true, loadError: undefined })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  let mounted = true
  const unmount = () => {
    if (!mounted) return
    mounted = false
    act(() => root.unmount())
    client.clear()
    container.remove()
  }
  cleanups.push(unmount)
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <PipelineOptionsProvider>
          <DataGovernancePanel />
        </PipelineOptionsProvider>
      </QueryClientProvider>,
    )
  })
  return { container: document.body, client, unmount }
}

function button(container: ParentNode, text: string) {
  const labels: Record<string, string> = {
    'DataGovernancePanel.actions.reset': '恢复原文',
    'DataGovernancePanel.actions.save': '保存',
    'DataGovernancePanel.canvas.viewModes.edit': '编辑',
    'DataGovernancePanel.emptyUpload.cancelParsing': '取消解析',
    'DataCleaner.llm.enable': '模型二次清洗',
    'DataCleaner.actions.apply': '运行清洗',
    'DataCleaner.actions.applying': '正在清洗…',
    'QualityChecker.actions.scan': '开始检测',
  }
  const filename = text.startsWith('DataGovernancePanel.a11y.openFile ')
    ? (JSON.parse(text.slice(text.indexOf('{'))) as { filename: string }).filename
    : null
  text = labels[text] ?? text
  const match =
    [...container.querySelectorAll('button')].find((item) =>
      filename
        ? item.hasAttribute('data-governance-file') && item.textContent?.includes(filename)
        : item.textContent?.trim() === text || item.getAttribute('aria-label') === text,
    ) ??
    [...container.querySelectorAll('label')]
      .find((item) => item.textContent?.includes(text))
      ?.querySelector<HTMLInputElement>('input')
  expect(match, `button ${text}`).toBeDefined()
  return match!
}

async function click(container: ParentNode, text: string) {
  if (
    (text.startsWith('DataGovernancePanel.a11y.openFile ') || text === '批量选择切块文档') &&
    !container.querySelector('[data-governance-queue]')
  ) {
    await act(async () => button(container, '选择文档').click())
  }
  await act(async () => button(container, text).click())
  if (text === 'DataGovernancePanel.actions.reset') await act(async () => button(document.body, '重置').click())
}

async function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function upload(container: HTMLElement, files: File[]) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
  await act(async () => {
    Object.defineProperty(input, 'files', { configurable: true, value: files })
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

async function markMetadataModified(container: HTMLElement) {
  const select = container.querySelector<HTMLButtonElement>('#governance-category')!
  await act(async () => select.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (item) => item.textContent === 'DataClassifier.categories.technical.label',
  )!
  expect(option).toBeDefined()
  await act(async () => {
    option.focus()
    option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  expect(button(container, 'DataGovernancePanel.actions.reset').disabled).toBe(false)
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  boundary.search = 'tab=classify'
  boundary.listDatasets.mockResolvedValue([])
  boundary.listParsing.mockResolvedValue({ total: 0, items: [] })
  boundary.listKnowledge.mockResolvedValue({ total: 0, items: [] })
  boundary.cachedContent.mockResolvedValue(null)
  boundary.updateContent.mockResolvedValue(undefined)
  boundary.listPrompts.mockResolvedValue({ total: 0, items: [] })
  boundary.governanceAnalyze.mockResolvedValue({ issues: [] })
  boundary.cleanPreview.mockResolvedValue({ markdown: 'Cleaned content', applied_rules: 1, changed: true })
  boundary.llmCleanPreview.mockResolvedValue({ markdown: 'LLM content', changed: true, warnings: [] })
})

afterEach(() => {
  vi.restoreAllMocks()
  cleanups
    .splice(0)
    .reverse()
    .forEach((dispose) => dispose())
  useParsedFiles.setState({
    files: [],
    folders: [],
    activeFolderId: ROOT_FOLDER_ID,
    isLoaded: false,
    loadError: undefined,
  })
  document.body.replaceChildren()
})

describe('parent reset intent', () => {
  it.each([
    [{ governanceStatus: 'submitted', chunkStatus: 'ready' }, '治理结果已保存'],
    [{ status: 'parsing' }, ''],
  ] satisfies [Partial<ParsedFileData>, string][])(
    'distinguishes a saved chunk handoff from a parsing handoff: %s',
    async (overrides, message) => {
      const view = await mount([localFile('ready', overrides)])
      await waitForAssertion(() =>
        expect(view.container.querySelector('footer [role="status"]')?.textContent).toBe(message),
      )
    },
  )

  it('locates the requested document and retains it on the return link', async () => {
    boundary.search = 'dataset_id=dataset-a&document_id=target'
    const view = await mount([
      localFile('first', { datasetId: 'dataset-a' }),
      localFile('target', { datasetId: 'dataset-a' }),
    ])
    await waitForAssertion(() => expect(button(view.container, '选择文档').textContent).toContain('target.md'))
    await click(view.container, '返回知识库')
    expect(boundary.router.push).toHaveBeenCalledWith('/knowledge?dataset_id=dataset-a&document_id=target')
  })

  it('restores and persists the existing tools toggle without adding another toggle', async () => {
    localStorage.setItem('ragvia.panel-layout:tenant-a:user-a:data-governance', '{"toolsOpen":false}')
    const view = await mount([localFile('first')])
    const toggle = view.container.querySelector<HTMLButtonElement>('[aria-label="展开治理工具"]')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await act(async () => toggle.click())
    expect(localStorage.getItem('ragvia.panel-layout:tenant-a:user-a:data-governance')).toBe('{"toolsOpen":true}')
  })

  it('keeps document selection available when empty and closes the directory after choosing a file', async () => {
    const view = await mount([])
    expect(button(view.container, '选择文档').disabled).toBe(false)
    await click(view.container, '选择文档')
    expect(view.container.querySelector('[role="dialog"]')?.textContent).toContain('文档目录')
    expect(view.container.querySelector('[data-governance-queue]')?.textContent).toContain('当前范围没有文档')
    await act(async () => useParsedFiles.setState({ files: [localFile('first'), localFile('second')] }))
    await click(view.container, 'DataGovernancePanel.a11y.openFile {"filename":"second.md"}')
    expect(view.container.querySelector('[role="dialog"]')).toBeNull()
    await waitForAssertion(() => expect(document.activeElement).toBe(button(view.container, '选择文档')))
    expect(button(view.container, '选择文档').textContent).toContain('second.md')
    await click(view.container, '上一份文档')
    expect(button(view.container, '选择文档').textContent).toContain('first.md')
    await click(view.container, '下一份文档')
    expect(button(view.container, '选择文档').textContent).toContain('second.md')
  })

  it('ignores an issue through its inline action and saves the changed review', async () => {
    boundary.search = 'tab=quality'
    const view = await mount([
      localFile('file-a', {
        governanceReview: {
          qualityScore: 95,
          issues: [{ id: 'review-me', type: 'warning', message: '待复核内容' }],
          annotations: [],
          category: null,
          tags: [],
        },
      }),
    ])
    await click(view.container, '忽略此项')
    expect(view.container.querySelector('[aria-label="检测问题"]')).toBeNull()
    expect(view.container.querySelector('footer [role="status"]')?.textContent).toBe('修改尚未保存')
    await click(view.container, '保存')
    expect(useParsedFiles.getState().files[0].governanceReview?.issues).toEqual([])
  })

  it('runs the footer recheck through the same scan and disables it until completion', async () => {
    boundary.search = 'tab=quality'
    const pending = deferred<GovernanceAnalyzeResponse>()
    boundary.governanceAnalyze.mockReturnValue(pending.promise)
    const view = await mount([
      localFile('file-a', {
        governanceReview: { qualityScore: 95, issues: [], annotations: [], category: null, tags: [] },
      }),
    ])
    await click(view.container, '重新检测当前文档')
    expect(boundary.governanceAnalyze).toHaveBeenCalledOnce()
    expect(button(view.container, '重新检测当前文档').disabled).toBe(true)
    await act(async () => pending.resolve({ issues: [] }))
    expect(button(view.container, '重新检测当前文档').disabled).toBe(false)
  })

  it('keeps the current document identity and save state together through edits and saving', async () => {
    const view = await mount([localFile('file-a', { filename: '当前维护记录与操作说明.md' })])
    const identity = view.container.querySelector('[aria-label="选择文档"]')!
    const status = view.container.querySelector('footer [role="status"]')!
    expect(identity.textContent).toContain('当前维护记录与操作说明.md')
    expect(status.textContent).toBe('')
    expect(status.querySelector('svg')).toBeNull()
    expect(view.container.textContent).not.toContain('等待检查文档')

    await markMetadataModified(view.container)
    expect(identity.textContent).toContain('当前维护记录与操作说明.md')
    expect(status.textContent).toBe('修改尚未保存')

    await click(view.container, '保存')
    expect(identity.textContent).toContain('当前维护记录与操作说明.md')
    expect(status.textContent).toBe('治理结果已保存')
    await click(view.container, '选择文档')
    expect(view.container.querySelector('[data-governance-queue]')?.textContent).toContain('1 / 1 份')
  })

  it('shows a failed local restoration, retains the current document and retries through the visible control', async () => {
    const view = await mount()
    const key = 'mimirq_parsed_files:tenant-a:user-a'
    const malformed = '{invalid document index'
    localStorage.setItem(key, malformed)
    await act(async () => useParsedFiles.persist.rehydrate())

    expect(view.container.querySelector('[role="alert"]')?.textContent).toContain('本地文档记录读取失败')
    expect(view.container.textContent).not.toContain('正在加载文档')
    expect(view.container.querySelector('[data-governance-document]')?.textContent).toContain(ORIGINAL)
    expect(localStorage.getItem(key)).toBe(malformed)

    await click(view.container, '编辑')
    const draft = 'Unsaved text retained while the document index is unavailable'
    await type(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')!, draft)
    await click(view.container, '保存并继续切块')

    expect(boundary.success).not.toHaveBeenCalled()
    expect(boundary.router.push).not.toHaveBeenCalled()
    expect(boundary.error).toHaveBeenCalledWith(expect.stringContaining('保存失败'), expect.anything())
    expect(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')?.value).toBe(draft)
    expect(localStorage.getItem(key)).toBe(malformed)

    localStorage.setItem(
      key,
      JSON.stringify({ version: 0, state: { files: [localFile()], folders: [], activeFolderId: ROOT_FOLDER_ID } }),
    )
    await click(view.container, '重试读取文档')

    expect(view.container.textContent).not.toContain('本地文档记录读取失败')
    expect(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')?.value).toBe(draft)
    expect(view.container.textContent).toContain('修改尚未保存')
    expect(useParsedFiles.getState().isLoaded).toBe(true)
  })

  it.each(['resolve', 'reject'] as const)(
    'retires a cleaner %s when global reset keeps the same text',
    async (settlement) => {
      const old = deferred<CleanPreviewResponse>()
      boundary.cleanPreview.mockReturnValueOnce(old.promise)
      const view = await mount()
      await markMetadataModified(view.container)
      await click(view.container, 'DataGovernancePanel.tabs.clean.label')
      await click(view.container, 'DataCleaner.llm.enable')
      await click(view.container, 'DataCleaner.actions.apply')
      expect(boundary.cleanPreview).toHaveBeenCalledOnce()

      await click(view.container, 'DataGovernancePanel.actions.reset')
      expect(view.container.querySelector('[data-displayed-content]')?.textContent).toBe(ORIGINAL)
      await act(async () => {
        if (settlement === 'resolve')
          old.resolve({ markdown: 'Discarded stale clean', changed: true, applied_rules: 1 })
        else old.reject(new Error('Discarded stale error'))
      })

      expect(view.container.querySelector('[data-displayed-content]')?.textContent).toBe(ORIGINAL)
      expect(view.container.textContent).not.toContain('Discarded stale')
      expect(boundary.llmCleanPreview).not.toHaveBeenCalled()
      expect(button(view.container, 'DataCleaner.actions.apply').disabled).toBe(false)
      expect(view.container.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true)
    },
  )

  it('retires a quality scan when global reset changes metadata but not content or zero score', async () => {
    const old = deferred<GovernanceAnalyzeResponse>()
    boundary.governanceAnalyze.mockReturnValue(old.promise)
    const view = await mount()
    await markMetadataModified(view.container)
    await click(view.container, 'DataGovernancePanel.tabs.quality.label')
    await click(view.container, 'QualityChecker.actions.scan')
    expect(boundary.governanceAnalyze).toHaveBeenCalledOnce()

    await click(view.container, 'DataGovernancePanel.actions.reset')
    await act(async () =>
      old.resolve({ issues: [{ code: 'stale', severity: 'error', message: 'Discarded stale quality' }] }),
    )

    expect(view.container.textContent).not.toContain('Discarded stale quality')
    expect(view.container.textContent).not.toContain('QualityChecker.score.title')
    expect(button(view.container, 'QualityChecker.actions.scan').disabled).toBe(false)
    expect(boundary.governanceAnalyze).toHaveBeenCalledOnce()
  })

  it('lets a new clean finish after reset without an older completion clearing its busy state', async () => {
    const old = deferred<CleanPreviewResponse>()
    const current = deferred<CleanPreviewResponse>()
    boundary.cleanPreview.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const view = await mount()
    await markMetadataModified(view.container)
    await click(view.container, 'DataGovernancePanel.tabs.clean.label')
    await click(view.container, 'DataCleaner.actions.apply')
    await click(view.container, 'DataGovernancePanel.actions.reset')
    await click(view.container, 'DataCleaner.actions.apply')
    expect(boundary.cleanPreview).toHaveBeenCalledTimes(2)

    await act(async () => old.resolve({ markdown: 'Stale', changed: true, applied_rules: 1 }))
    expect(button(view.container, 'DataCleaner.actions.applying').disabled).toBe(true)
    expect(view.container.querySelector('[data-displayed-content]')?.textContent).toBe(ORIGINAL)

    await act(async () => current.resolve({ markdown: 'Current', changed: true, applied_rules: 1 }))
    expect(view.container.querySelector('[data-displayed-content]')?.textContent).toBe('Current')
    expect(button(view.container, 'DataCleaner.actions.apply').disabled).toBe(false)
  })
})

describe('library synchronization', () => {
  it.each(['parsing', 'knowledge'] as const)('includes page two of the %s library', async (source) => {
    const request = source === 'parsing' ? boundary.listParsing : boundary.listKnowledge
    request.mockResolvedValueOnce({
      total: 201,
      items: Array.from({ length: 200 }, (_, i) => remoteDocument(`page-one-${i}`)),
    })
    request.mockResolvedValueOnce({ total: 201, items: [remoteDocument('page-two')] })
    const view = await mount()

    await waitForAssertion(() =>
      expect(useParsedFiles.getState().files.some((file) => file.id === 'page-two')).toBe(true),
    )
    await click(view.container, '选择文档')
    expect(button(view.container, 'DataGovernancePanel.a11y.openFile {"filename":"page-two.md"}')).toBeDefined()
    expect(request.mock.calls.map(([params]) => params.skip)).toEqual([0, 200])
  })

  it('keeps known non-success lifecycle states out of the parsed bucket', async () => {
    const statuses = [
      'pending',
      'processing',
      'completed',
      'failed',
      'cancelled',
      'quarantined',
      'deleting',
      'future-state',
    ]
    boundary.listKnowledge.mockResolvedValue({
      total: 8,
      items: statuses.map((status) => ({ ...remoteDocument(status), status })),
    })
    await mount()

    await waitForAssertion(() => expect(useParsedFiles.getState().files).toHaveLength(9))
    expect(
      Object.fromEntries(
        useParsedFiles
          .getState()
          .files.filter((file) => file.source)
          .map((file) => [file.id, file.status]),
      ),
    ).toEqual({
      pending: 'pending',
      processing: 'parsing',
      completed: 'parsed',
      failed: 'error',
      cancelled: 'error',
      quarantined: 'error',
      deleting: 'pending',
      'future-state': 'pending',
    })
  })

  it('keeps a successful source when the other source fails', async () => {
    const failure = new Error('Parsing source unavailable')
    boundary.listParsing.mockRejectedValue(failure)
    boundary.listKnowledge.mockResolvedValue({ total: 1, items: [remoteDocument('available')] })
    const view = await mount()

    await waitForAssertion(() =>
      expect(useParsedFiles.getState().files.some((file) => file.id === 'available')).toBe(true),
    )
    await click(view.container, '选择文档')
    expect(button(view.container, 'DataGovernancePanel.a11y.openFile {"filename":"available.md"}')).toBeDefined()
    expect(view.container.querySelector('[role="alert"]')?.textContent).toContain('队列加载失败')
    expect(button(view.container, '重试')).toBeDefined()
    boundary.listParsing.mockResolvedValue({ total: 0, items: [] })
    await click(view.container, '重试')
    await waitForAssertion(() => expect(view.container.textContent).not.toContain('队列加载失败'))
  })

  it('does not revive a file deleted after the directory read started', async () => {
    const listing = deferred<{ total: number; items: Document[] }>()
    boundary.listParsing.mockReturnValue(listing.promise)
    const view = await mount([localFile('removed', { source: 'parsing_workspace' })])
    await act(async () => useParsedFiles.getState().removeFile('removed'))
    await act(async () => listing.resolve({ total: 1, items: [remoteDocument('removed')] }))
    await waitForAssertion(() => expect(view.client.isFetching()).toBe(0))

    expect(useParsedFiles.getState().files).toEqual([])
    expect(view.container.querySelector('[data-governance-file="removed"]')).toBeNull()
  })

  it('keeps both source snapshots on failure instead of showing a normal empty queue', async () => {
    boundary.listParsing.mockRejectedValue(new Error('Parsing unavailable'))
    boundary.listKnowledge.mockRejectedValue(new Error('Knowledge unavailable'))
    const files = [
      localFile('parsing', { source: 'parsing_workspace' }),
      localFile('knowledge', { source: 'knowledge_base' }),
    ]
    const view = await mount(files)
    await waitForAssertion(() =>
      expect(view.container.querySelector('[role="alert"]')?.textContent).toContain('队列加载失败'),
    )

    expect(useParsedFiles.getState().files).toEqual(files)
    expect(view.container.textContent).not.toContain('当前范围没有文档')
  })

  it('rejects an incomplete terminal page and retains the current index with retry feedback', async () => {
    boundary.listParsing.mockResolvedValueOnce({
      total: 201,
      items: Array.from({ length: 200 }, (_, i) => remoteDocument(`row-${i}`)),
    })
    boundary.listParsing.mockResolvedValue({ total: 201, items: [] })
    const view = await mount()

    await waitForAssertion(() => {
      expect(view.container.querySelector('[role="alert"]')?.textContent).toContain('队列加载失败')
      expect(view.client.isFetching()).toBe(0)
    })
    expect(useParsedFiles.getState().files.map((file) => file.id)).toEqual(['file-a'])
    expect(boundary.listParsing.mock.calls.map(([params]) => params.skip)).toEqual([0, 200])
  })

  it('does not start another page after the parent unmounts', async () => {
    const first = deferred<{ total: number; items: Document[] }>()
    boundary.listParsing.mockReturnValue(first.promise)
    const view = await mount()
    view.unmount()
    await act(async () =>
      first.resolve({ total: 201, items: Array.from({ length: 200 }, (_, i) => remoteDocument(`row-${i}`)) }),
    )

    expect(boundary.listParsing).toHaveBeenCalledOnce()
    expect(useParsedFiles.getState().files).toHaveLength(1)
  })

  it('deduplicates workspace documents and preserves local draft, folder and readiness fields', async () => {
    boundary.listParsing.mockResolvedValue({
      total: 1,
      items: [remoteDocument('workspace', { metadata: { workspace: 'parsing' } })],
    })
    boundary.listKnowledge.mockResolvedValue({
      total: 2,
      items: [
        remoteDocument('workspace', { metadata: { workspace: 'parsing' } }),
        remoteDocument('file-a', { status: 'processing', dataset_id: 'dataset-a' }),
      ],
    })
    await mount([
      localFile('file-a', {
        markdownContent: 'Local draft',
        folderId: 'folder-a',
        chunkStatus: 'ready',
        governanceStatus: 'ready',
      }),
    ])

    await waitForAssertion(() =>
      expect(useParsedFiles.getState().files.find((file) => file.id === 'file-a')?.source).toBe('knowledge_base'),
    )
    expect(useParsedFiles.getState().files).toHaveLength(2)
    expect(useParsedFiles.getState().files.find((file) => file.id === 'workspace')?.source).toBe('parsing_workspace')
    expect(useParsedFiles.getState().files.find((file) => file.id === 'file-a')).toMatchObject({
      markdownContent: 'Local draft',
      originalMarkdownContent: ORIGINAL,
      folderId: 'folder-a',
      chunkStatus: 'ready',
      governanceStatus: 'ready',
      status: 'parsing',
      datasetId: 'dataset-a',
    })
  })
})

describe('edit and save workflow', () => {
  it('waits for a saved body before batch submission instead of persisting its loading placeholder', async () => {
    const pending = deferred<DocContentCacheRecord>()
    const cached: DocContentCacheRecord = {
      id: 'file-a',
      markdownContent: 'Previously saved body',
      originalMarkdownContent: 'Previously saved original',
      updatedAt: 1,
    }
    boundary.cachedContent.mockReturnValue(pending.promise)
    const view = await mount([
      localFile('file-a', { markdownContent: '', originalMarkdownContent: '', chunkStatus: 'ready' }),
    ])
    await click(view.container, '批量选择切块文档')
    await act(async () =>
      view.container
        .querySelector<HTMLButtonElement>('[role="checkbox"][aria-label="选择切块文档 file-a.md"]')!
        .click(),
    )
    await click(view.container, '切块')
    try {
      expect(boundary.updateContent).not.toHaveBeenCalled()
      expect(boundary.router.push).not.toHaveBeenCalled()
    } finally {
      await act(async () => pending.resolve(cached))
    }

    await waitForAssertion(() => expect(boundary.router.push).toHaveBeenCalledWith('/chunk-preview?document_id=file-a'))
    expect(boundary.updateContent).toHaveBeenCalledWith(
      {
        id: 'file-a',
        markdownContent: 'Previously saved body',
        originalMarkdownContent: 'Previously saved original',
      },
      'tenant-a:user-a',
      expect.any(AbortSignal),
    )
  })

  it('shows a saved body read failure without replacing it with an older server body', async () => {
    boundary.listParsing.mockResolvedValue({ total: 1, items: [remoteDocument('file-a')] })
    boundary.cachedContent.mockRejectedValue(new Error('Saved content could not be read'))
    boundary.parsingContent.mockResolvedValue({ markdown_content: 'Older server body' })
    const view = await mount([
      localFile('file-a', {
        markdownContent: '',
        originalMarkdownContent: '',
        source: 'parsing_workspace',
        governanceStatus: 'ready',
        chunkStatus: 'ready',
      }),
    ])

    await waitForAssertion(() => expect(view.container.textContent).toContain('正文加载失败'))
    expect(boundary.parsingContent).not.toHaveBeenCalled()
    await click(view.container, '批量选择切块文档')
    await act(async () =>
      view.container
        .querySelector<HTMLButtonElement>('[role="checkbox"][aria-label="选择切块文档 file-a.md"]')!
        .click(),
    )
    await click(view.container, '切块')

    expect(boundary.updateContent).not.toHaveBeenCalled()
    expect(boundary.router.push).not.toHaveBeenCalled()
    expect(boundary.error).toHaveBeenCalledWith(expect.stringContaining('保存失败'), expect.anything())
  })

  it('keeps a real empty edit instead of restoring the previous cached text', async () => {
    const view = await mount()
    await click(view.container, '编辑')
    await type(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')!, '')

    await click(view.container, '保存')

    expect(boundary.updateContent).toHaveBeenCalledWith(
      { id: 'file-a', markdownContent: '', originalMarkdownContent: ORIGINAL },
      'tenant-a:user-a',
      expect.any(AbortSignal),
    )
    expect(useParsedFiles.getState().files[0].markdownContent).toBe('')
    expect(boundary.success).toHaveBeenCalled()
  })

  it('does not call an unavailable knowledge result a loaded empty document', async () => {
    boundary.listKnowledge.mockResolvedValue({ total: 1, items: [remoteDocument('file-a')] })
    boundary.knowledgeContent.mockResolvedValue({
      available: false,
      markdown_content: '',
      original_markdown_content: '',
    })
    const view = await mount([
      localFile('file-a', { markdownContent: '', originalMarkdownContent: '', source: 'knowledge_base' }),
    ])

    await waitForAssertion(() => expect(view.container.textContent).toContain('正文加载失败'))
    expect(button(view.container, '保存').disabled).toBe(true)
    expect(boundary.updateContent).not.toHaveBeenCalled()
  })

  it.each(['保存', '保存并继续切块'])(
    'keeps the draft when local metadata storage is unavailable during %s',
    async (action) => {
      const view = await mount()
      await waitForAssertion(() => expect(view.client.isFetching()).toBe(0))
      await click(view.container, '编辑')
      const draft = 'Draft retained without local document storage'
      await type(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')!, draft)
      vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('Browser storage is unavailable', 'SecurityError')
      })

      await click(view.container, action)

      expect(boundary.success).not.toHaveBeenCalled()
      expect(boundary.router.push).not.toHaveBeenCalled()
      expect(boundary.error).toHaveBeenCalledWith(expect.stringContaining('保存失败'), expect.anything())
      expect(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')?.value).toBe(draft)
      expect(view.container.textContent).toContain('修改尚未保存')
      expect(button(view.container, '保存').disabled).toBe(false)
    },
  )

  it('keeps the draft when the local document index rejects the actual write', async () => {
    const view = await mount()
    await waitForAssertion(() => expect(view.client.isFetching()).toBe(0))
    await click(view.container, '编辑')
    const draft = 'Draft retained after a failed local index write'
    await type(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')!, draft)
    // This Store supplies its JSON storage adapter unconditionally.
    const storage = useParsedFiles.persist.getOptions().storage!
    useParsedFiles.persist.setOptions({
      storage: {
        ...storage,
        setItem: () => {
          throw new DOMException('Index quota exceeded', 'QuotaExceededError')
        },
      },
    })
    try {
      await click(view.container, '保存并继续切块')

      expect(boundary.success).not.toHaveBeenCalled()
      expect(boundary.router.push).not.toHaveBeenCalled()
      expect(boundary.error).toHaveBeenCalledWith(expect.stringContaining('保存失败'), expect.anything())
      expect(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')?.value).toBe(draft)
      expect(view.container.textContent).toContain('修改尚未保存')
    } finally {
      useParsedFiles.persist.setOptions({ storage })
    }
  })

  it('keeps the draft when the actual content store rejects saving', async () => {
    const view = await mount()
    await click(view.container, '编辑')
    const draft = 'Draft retained after a failed content write'
    await type(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')!, draft)
    const failure = new Error('Content storage unavailable')
    boundary.updateContent.mockRejectedValue(failure)

    await click(view.container, '保存并继续切块')

    expect(boundary.success).not.toHaveBeenCalled()
    expect(boundary.router.push).not.toHaveBeenCalled()
    expect(boundary.error).toHaveBeenCalledWith(expect.stringContaining('保存失败'), expect.anything())
    expect(view.container.querySelector<HTMLTextAreaElement>('[aria-label="编辑文档正文"]')?.value).toBe(draft)
    expect(view.container.textContent).toContain('修改尚未保存')
  })

  it('preserves original text in the shared content cache when saving an edited file', async () => {
    const view = await mount([localFile('file-a', { markdownContent: 'Already edited draft' })])
    await click(view.container, 'DataGovernancePanel.actions.save')

    expect(useParsedFiles.getState().files[0]).toMatchObject({
      markdownContent: 'Already edited draft',
      originalMarkdownContent: ORIGINAL,
      chunkStatus: 'ready',
    })
    // Edit through the actual parent canvas before another save.
    await click(view.container, 'DataGovernancePanel.canvas.viewModes.edit')
    await type(view.container.querySelector('textarea')!, 'New saved draft')
    await click(view.container, 'DataGovernancePanel.actions.save')

    expect(boundary.updateContent).toHaveBeenLastCalledWith(
      { id: 'file-a', markdownContent: 'New saved draft', originalMarkdownContent: ORIGINAL },
      'tenant-a:user-a',
      expect.any(AbortSignal),
    )
    expect(boundary.updateContent).toHaveBeenCalledTimes(2)
  })

  it('groups knowledge documents by their actual dataset and searches dataset names', async () => {
    boundary.listDatasets.mockResolvedValue([
      { id: 'purchase', name: '采购合规库' },
      { id: 'airport', name: '机场运行库' },
    ])
    boundary.listKnowledge.mockResolvedValue({
      total: 2,
      items: [
        remoteDocument('contract', { dataset_id: 'purchase' }),
        remoteDocument('operations', { dataset_id: 'airport' }),
      ],
    })
    const view = await mount([])
    await waitForAssertion(() => expect(useParsedFiles.getState().files).toHaveLength(2))
    await click(view.container, '选择文档')
    expect(view.container.querySelectorAll('[data-document-dataset-group]')).toHaveLength(2)
    expect(view.container.querySelector('[data-governance-queue]')?.textContent).not.toContain('根目录')
    await type(view.container.querySelector<HTMLInputElement>('[aria-label="搜索文件名或知识库"]')!, '机场')
    expect(view.container.querySelectorAll('[data-document-dataset-group]')).toHaveLength(1)
    expect(view.container.querySelector('[data-governance-file="contract"]')).toBeNull()
    expect(view.container.querySelector('[data-governance-file="operations"]')?.textContent).toContain('机场运行库')
  })

  it('filters the file list through the visible filename search', async () => {
    const view = await mount([localFile('alpha'), localFile('beta')])
    await click(view.container, '选择文档')
    await type(view.container.querySelector<HTMLInputElement>('input[type="search"]')!, 'BETA')

    expect(view.container.querySelector('[data-governance-file="alpha"]')).toBeNull()
    expect(button(view.container, 'DataGovernancePanel.a11y.openFile {"filename":"beta.md"}')).toBeDefined()
  })

  it('saves the selected file, submits its checked ready entry and preserves the dataset route', async () => {
    boundary.search = 'tab=clean&dataset_id=dataset%2Fa'
    boundary.listDatasets.mockResolvedValue([{ id: 'dataset/a', name: 'Dataset A' }])
    const view = await mount([
      localFile('file-a', { datasetId: 'dataset/a' }),
      localFile('file-b', { datasetId: 'dataset-b' }),
    ])
    await click(view.container, 'DataCleaner.actions.apply')
    await click(view.container, 'DataGovernancePanel.actions.save')
    expect(useParsedFiles.getState().files[0]).toMatchObject({
      markdownContent: 'Cleaned content',
      originalMarkdownContent: ORIGINAL,
      chunkStatus: 'ready',
    })
    expect(view.container.querySelector('[data-governance-file="file-b"]')).toBeNull()
    await click(view.container, '批量选择切块文档')
    const selected = view.container.querySelector<HTMLButtonElement>(
      '[role="checkbox"][aria-label="选择切块文档 file-a.md"]',
    )!
    await act(async () => selected.click())
    expect(selected.getAttribute('aria-checked')).toBe('true')
    await click(view.container, '切块')

    expect(useParsedFiles.getState().files[0].chunkStatus).toBe('submitted')
    expect(useParsedFiles.getState().files[1].chunkStatus).toBeUndefined()
    expect(boundary.router.push).toHaveBeenCalledWith('/chunk-preview?dataset_id=dataset%2Fa&document_id=file-a')
    expect(boundary.listKnowledge).toHaveBeenCalledWith({ skip: 0, limit: 200 }, { signal: expect.any(AbortSignal) })
  })

  it('combines folder descendants and file selection without mixing equal-text drafts', async () => {
    const view = await mount([
      localFile('file-a', { folderId: 'parent' }),
      localFile('file-b', { folderId: 'child' }),
      localFile('outside'),
    ])
    await act(async () =>
      useParsedFiles.setState({
        folders: [
          { id: 'parent', name: 'Parent', parentId: ROOT_FOLDER_ID, createdAt: '2026-11-05' },
          { id: 'child', name: 'Child', parentId: 'parent', createdAt: '2026-11-05' },
        ],
        activeFolderId: 'parent',
      }),
    )
    expect(view.container.querySelector("[aria-label*='outside.md']")).toBeNull()
    await click(view.container, '选择文档')
    await click(view.container, 'Child1')
    await click(view.container, 'DataGovernancePanel.a11y.openFile {"filename":"file-b.md"}')
    await click(view.container, 'DataGovernancePanel.canvas.viewModes.edit')
    await type(view.container.querySelector('textarea')!, 'Only file B changed')
    await click(view.container, 'DataGovernancePanel.actions.save')

    expect(useParsedFiles.getState().files[0].markdownContent).toBe(ORIGINAL)
    expect(useParsedFiles.getState().files[1].markdownContent).toBe('Only file B changed')
  })
})

describe('upload and content boundaries', () => {
  it('adds preview segments through the existing upload contract', async () => {
    boundary.preview.mockResolvedValue({
      segments: [{ content: 'First' }, { content: 'Second' }],
      parser_backend: 'auto',
    })
    const view = await mount([])
    const file = new File(['source'], 'upload.md', { type: 'text/markdown' })
    await upload(view.container, [file])

    expect(useParsedFiles.getState().files).toHaveLength(1)
    expect(useParsedFiles.getState().files[0]).toMatchObject({
      filename: 'upload.md',
      markdownContent: 'First\n\nSecond',
      status: 'parsed',
    })
    expect(boundary.preview).toHaveBeenCalledWith(
      file,
      'auto',
      { governance_enabled: false },
      {
        signal: expect.any(AbortSignal),
        dataset_id: undefined,
      },
    )
    expect(boundary.updateContent).toHaveBeenCalledWith(
      expect.objectContaining({ markdownContent: 'First\n\nSecond', originalMarkdownContent: 'First\n\nSecond' }),
      'tenant-a:user-a',
      expect.any(AbortSignal),
    )
  })

  it('keeps the imported file unpublished and reports a required content cache failure', async () => {
    boundary.preview.mockResolvedValue({ segments: [{ content: 'Preview body' }], parser_backend: 'auto' })
    boundary.updateContent.mockRejectedValue(new Error('Preview cache unavailable'))
    const view = await mount([])
    await upload(view.container, [new File(['source'], 'failed-import.md')])
    expect(useParsedFiles.getState().files).toHaveLength(0)
    expect(boundary.success).not.toHaveBeenCalled()
    expect(boundary.error).toHaveBeenCalled()
  })

  it('discards a preview after cancelling the upload', async () => {
    const pending = deferred<{ segments: Array<{ content: string }>; parser_backend: string }>()
    boundary.preview.mockReturnValue(pending.promise)
    const view = await mount([])
    await upload(view.container, [new File(['source'], 'upload.md')])
    const signal = boundary.preview.mock.calls[0][3].signal as AbortSignal
    await click(view.container, 'DataGovernancePanel.emptyUpload.cancelParsing')
    expect(signal.aborted).toBe(true)
    await act(async () => pending.resolve({ segments: [{ content: 'Discarded' }], parser_backend: 'auto' }))

    expect(useParsedFiles.getState().files).toHaveLength(0)
    expect(boundary.success).not.toHaveBeenCalled()
  })

  it('does not create ZIP folders or publish success after upload cancellation', async () => {
    const pending = deferred<Array<{ file: File; path: string }>>()
    boundary.extractZip.mockReturnValue(pending.promise)
    const view = await mount([])
    await upload(view.container, [new File(['zip'], 'upload.zip')])
    await click(view.container, 'DataGovernancePanel.emptyUpload.cancelParsing')
    await act(async () =>
      pending.resolve([{ file: new File(['source'], 'upload.md'), path: 'Discarded folder/upload.md' }]),
    )

    expect(useParsedFiles.getState().folders).toHaveLength(0)
    expect(boundary.preview).not.toHaveBeenCalled()
    expect(boundary.success).not.toHaveBeenCalled()
  })

  it('loads cached text before trying a remote content request', async () => {
    boundary.listKnowledge.mockResolvedValue({ total: 1, items: [remoteDocument('file-a')] })
    boundary.cachedContent.mockResolvedValue({
      markdownContent: 'Cached draft',
      originalMarkdownContent: 'Cached original',
    })
    const view = await mount([
      localFile('file-a', { markdownContent: '', originalMarkdownContent: '', source: 'knowledge_base' }),
    ])

    await waitForAssertion(() =>
      expect(view.container.querySelector('[data-displayed-content]')?.textContent).toBe('Cached draft'),
    )
    expect(boundary.knowledgeContent).not.toHaveBeenCalled()
    await click(view.container, 'DataGovernancePanel.actions.save')
    expect(useParsedFiles.getState().files[0].originalMarkdownContent).toBe('Cached original')
  })

  it('loads available knowledge content when there is no cached record', async () => {
    boundary.listKnowledge.mockResolvedValue({ total: 1, items: [remoteDocument('file-a')] })
    boundary.knowledgeContent.mockResolvedValue({
      available: true,
      markdown_content: 'Remote draft',
      original_markdown_content: 'Remote original',
    })
    const view = await mount([
      localFile('file-a', { markdownContent: '', originalMarkdownContent: '', source: 'knowledge_base' }),
    ])

    await waitForAssertion(() =>
      expect(view.container.querySelector('[data-displayed-content]')?.textContent).toBe('Remote draft'),
    )
    expect(boundary.knowledgeContent).toHaveBeenCalledWith('file-a', { max_chars: 2_000_000 })
    await click(view.container, 'DataGovernancePanel.actions.save')
    expect(useParsedFiles.getState().files[0].originalMarkdownContent).toBe('Remote original')
  })

  it.each(['markdown_truncated', 'original_markdown_truncated'] as const)(
    'rejects incomplete knowledge content before it can be saved or handed to chunking: %s',
    async (truncatedField) => {
      boundary.listKnowledge.mockResolvedValue({ total: 1, items: [remoteDocument('file-a')] })
      boundary.knowledgeContent.mockResolvedValue({
        available: true,
        markdown_content: 'Incomplete body',
        original_markdown_content: 'Incomplete source',
        [truncatedField]: true,
      })
      const view = await mount([
        localFile('file-a', { markdownContent: '', originalMarkdownContent: '', source: 'knowledge_base' }),
      ])
      await waitForAssertion(() => expect(view.container.textContent).toContain('解析正文超过读取范围'))
      expect(view.container.querySelector('[data-displayed-content]')?.textContent).not.toBe('Incomplete body')
      expect(boundary.updateContent).not.toHaveBeenCalled()
      expect(boundary.router.push).not.toHaveBeenCalled()
      for (const button of view.container.querySelectorAll<HTMLButtonElement>('button')) {
        if (button.textContent === '保存' || button.textContent?.includes('保存并继续切块'))
          expect(button.disabled).toBe(true)
      }
    },
  )
})
