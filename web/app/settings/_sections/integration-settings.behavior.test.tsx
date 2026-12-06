// @vitest-environment jsdom

import React, { act, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Dataset } from '@/types/datasets'
import { MODEL_PROVIDERS } from '@/types/models'
import { waitForAssertion } from '@/test/hook-harness'

const boundary = vi.hoisted(() => ({ listAll: vi.fn(), copy: vi.fn(), toastError: vi.fn() }))
vi.mock('@/lib/api', () => ({ datasetApi: { listAll: boundary.listAll } }))
vi.mock('@/lib/api/datasets', () => ({ datasetApi: { listAll: boundary.listAll } }))
vi.mock('sonner', () => ({ toast: { error: boundary.toastError } }))

import { DifyIntegrationSection } from './dify-integration-section'
import { ParserServicesSection } from './parser-services-section'
import { ModelProvidersSection } from './model-providers-section'
import { IdentityToolsDialog } from '../rbac/members-dialogs'

type DifyConfig = React.ComponentProps<typeof DifyIntegrationSection>['difyExternalKnowledge']
type ParserProps = React.ComponentProps<typeof ParserServicesSection>

const cleanup: Array<() => void> = []
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
const DATASET: Dataset = { id: 'dataset-a', name: '资料 A', tenant_id: 'tenant-a', permission: 'only_me' }
const ADVANCED_BINDING = {
  dataset_ids: ['dataset-old'],
  query_routes: [{ terms: ['policy'], dataset_ids: ['dataset-route'], mode: 'replace' }],
  strict_query_routes: true,
  inherit_query_routes_from: ['shared-routes'],
  plugin_refs: ['policy-scope'],
}

function difyConfig(extra: Partial<DifyConfig> = {}): DifyConfig {
  return {
    enabled: false,
    api_keys: 'dify***mask',
    tenant_id: 'tenant-a',
    account_id: 'system:dify',
    knowledge_map_json: '',
    top_k_max: 50,
    endpoint_path: '/api/v1/integrations/dify/retrieval',
    ...extra,
  }
}

function parserProps(): ParserProps {
  return {
    mineru: {
      api_token: 'token***mask',
      api_base: 'https://mineru.net/api/v4',
      backend: 'pipeline',
      model_version: 'vlm',
      local_server_url: '',
      vl_server: '',
    },
    etl4llm: {
      api_url: '',
      timeout_sec: 120,
      mode: 'partition',
      force_ocr: false,
      enable_formula: true,
      extract_images: true,
      filter_page_header_footer: false,
    },
    marker: { api_url: '', timeout_sec: 600 },
    docling: {
      api_url: '',
      api_key: 'docling***mask',
      request_timeout_sec: 600,
      health_timeout_sec: 5,
      http_trust_env: false,
      ocr_enabled: true,
    },
    paddleVl: { api_url: '', timeout_sec: 600, pipeline_version: 'v1.5', mode: 'doc_parser' },
    textIn: {
      api_url: 'https://api.textin.com/ai/service/v1/pdf_to_markdown',
      app_id: '',
      secret_code: 'textin***mask',
      timeout_sec: 180,
      parse_mode: 'auto',
      table_flavor: 'html',
      apply_document_tree: true,
      markdown_details: true,
      get_image: 'none',
      dpi: 144,
      page_count: 0,
    },
    magicPdf: {
      api_url: '',
      request_timeout_sec: 600,
      max_concurrent_jobs: 1,
      cli: 'magic-pdf',
      method: 'auto',
      lang: '',
      debug: false,
      timeout_sec: 600,
      models_dir: '',
      device_mode: 'cpu',
      keep_artifacts: false,
    },
    updateMinerU: vi.fn(),
    updateEtl4Llm: vi.fn(),
    updateMarker: vi.fn(),
    updateDocling: vi.fn(),
    updatePaddleVL: vi.fn(),
    updateTextIn: vi.fn(),
    updateMagicPDF: vi.fn(),
  }
}

function mount(children: ReactNode) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  let mounted = true
  act(() => root.render(children))
  const unmount = () => {
    if (!mounted) return
    mounted = false
    act(() => root.unmount())
    container.remove()
  }
  cleanup.push(unmount)
  return { container, unmount }
}

function mountControlled<T extends object>(
  initial: T,
  render: (value: T, update: (patch: Partial<T>) => void) => ReactNode,
) {
  const onPatch = vi.fn<(patch: Partial<T>) => void>()
  function Harness() {
    const [value, setValue] = useState(initial)
    return render(value, (patch) => {
      onPatch(patch)
      setValue((previous) => ({ ...previous, ...patch }))
    })
  }
  return { ...mount(<Harness />), onPatch }
}

async function mountDify(extra: Partial<DifyConfig> = {}) {
  const client = new QueryClient()
  cleanup.push(() => client.clear())
  const view = mountControlled(difyConfig(extra), (value, update) => (
    <QueryClientProvider client={client}>
      <DifyIntegrationSection difyExternalKnowledge={value} updateDifyExternalKnowledge={update} />
    </QueryClientProvider>
  ))
  await act(async () => {})
  return view
}

function button(scope: ParentNode, text: string) {
  const match = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (item) => item.getAttribute('aria-label') === text || item.textContent?.trim() === text,
  )
  expect(match, `button ${text}`).toBeDefined()
  return match!
}

function input(scope: ParentNode, label: string) {
  const associated = [...scope.querySelectorAll<HTMLLabelElement>('label')].find(
    (item) => item.textContent?.replaceAll('*', '').trim() === label && item.control instanceof HTMLInputElement,
  )
  if (associated) return associated.control as HTMLInputElement
  const field = [...scope.querySelectorAll('div,span,label')].find(
    (item) => item.textContent?.trim() === label && item.parentElement?.querySelector('input'),
  )
  const target = field?.querySelector('input') ?? field?.parentElement?.querySelector('input')
  expect(target, `input ${label}`).toBeDefined()
  return target!
}

function fill(target: HTMLInputElement, value: string, numericValue?: number) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(target, value)
    if (numericValue !== undefined) {
      expect(target.valueAsNumber).toBe(numericValue)
    }
    target.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function generateBinding(view: Awaited<ReturnType<typeof mountDify>>, knowledgeId: string) {
  await waitForAssertion(() => expect(view.container.textContent).toContain('资料 A'))
  act(() => button(view.container, '资料 A').click())
  fill(view.container.querySelector<HTMLInputElement>('input[placeholder="knowledge_id"]')!, knowledgeId)
  act(() => button(view.container, '生成绑定').click())
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.resetAllMocks()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  boundary.listAll.mockResolvedValue([DATASET])
  boundary.copy.mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: boundary.copy } })
})

afterEach(() => {
  for (const dispose of cleanup.splice(0).reverse()) dispose()
  if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('Dify binding preservation', () => {
  it.each(['', '{}'])(
    'omits an empty binding section for %j and shows selection counts only after choosing',
    async (raw) => {
      const view = await mountDify({ knowledge_map_json: raw })
      await waitForAssertion(() => expect(view.container.textContent).toContain('资料 A'))
      expect(view.container.textContent).not.toContain('已有绑定')
      expect(view.container.textContent).not.toContain('尚未创建绑定')
      expect(view.container.textContent).not.toContain('已选 0 项')
      expect(button(view.container, '生成绑定').disabled).toBe(true)

      act(() => button(view.container, '资料 A').click())
      expect(view.container.textContent).toContain('已选 1 项')
      act(() => button(view.container, '生成绑定').click())
      expect(view.container.textContent).toContain('已有绑定')
      expect(button(view.container, '删除 kb_资料_a 绑定')).toBeDefined()
      act(() => button(view.container, '资料 A').click())
      expect(view.container.textContent).not.toContain('已选 0 项')
    },
  )

  it('aborts the dataset read when leaving the settings section', async () => {
    let requestSignal: AbortSignal | undefined
    boundary.listAll.mockImplementationOnce((_params: unknown, { signal }: { signal: AbortSignal }) => {
      requestSignal = signal
      return new Promise<Dataset[]>(() => {})
    })

    const view = await mountDify()
    expect(requestSignal?.aborted).toBe(false)
    view.unmount()
    expect(requestSignal?.aborted).toBe(true)
  })

  it('keeps existing advanced mappings when generating an unrelated binding', async () => {
    const view = await mountDify({
      knowledge_map_json: JSON.stringify({ existing: ADVANCED_BINDING, legacy: 'dataset-legacy' }),
    })
    await generateBinding(view, 'new-binding')

    expect(JSON.parse(view.onPatch.mock.lastCall![0].knowledge_map_json!)).toEqual({
      existing: ADVANCED_BINDING,
      legacy: 'dataset-legacy',
      'new-binding': ['dataset-a'],
    })
    expect(view.onPatch.mock.lastCall![0]).not.toHaveProperty('api_keys')
  })

  it.each(['dataset_ids', 'datasets', 'dataset_id'] as const)(
    'keeps advanced options when replacing the %s selection of one binding',
    async (selector) => {
      const existing = { ...ADVANCED_BINDING, [selector]: selector === 'dataset_id' ? 'dataset-old' : ['dataset-old'] }
      if (selector !== 'dataset_ids') Reflect.deleteProperty(existing, 'dataset_ids')
      const view = await mountDify({ knowledge_map_json: JSON.stringify({ existing }) })
      await generateBinding(view, 'existing')

      expect(JSON.parse(view.onPatch.mock.lastCall![0].knowledge_map_json!)).toEqual({
        existing: { ...existing, [selector]: ['dataset-a'] },
      })
    },
  )

  it('only removes the selected binding and leaves every other raw JSON value intact', async () => {
    const view = await mountDify({
      knowledge_map_json: JSON.stringify({
        keep: ADVANCED_BINDING,
        remove: ['dataset-remove'],
        unknown: { future_option: true },
      }),
    })
    act(() => button(view.container, '删除 remove 绑定').click())

    expect(JSON.parse(view.onPatch.mock.lastCall![0].knowledge_map_json!)).toEqual({
      keep: ADVANCED_BINDING,
      unknown: { future_option: true },
    })
  })

  it('keeps the empty-string setting when the last binding is removed', async () => {
    const view = await mountDify({ knowledge_map_json: '{"only":["dataset-a"]}' })
    act(() => button(view.container, '删除 only 绑定').click())
    expect(view.onPatch).toHaveBeenCalledWith({ knowledge_map_json: '' })
    expect(view.container.textContent).not.toContain('已有绑定')
    expect(view.container.textContent).not.toContain('尚未创建绑定')
  })

  it('shows invalid JSON object shape instead of silently presenting an empty map', async () => {
    const view = await mountDify({ knowledge_map_json: '[]' })
    expect(view.container.textContent).toContain('JSON')
    expect(view.container.textContent).toContain('重新生成')
    expect(view.container.textContent).toContain('已有绑定')
    expect(view.container.querySelector('[role="alert"]')).not.toBeNull()
  })

  it('shows a failed dataset load and leaves binding generation unavailable', async () => {
    boundary.listAll.mockRejectedValue(new Error('datasets unavailable'))
    const view = await mountDify()
    await waitForAssertion(() => expect(view.container.textContent).toContain('数据集加载失败'))
    expect(button(view.container, '生成绑定').disabled).toBe(true)
  })
})

describe('model provider configuration counts', () => {
  it.each([false, true])('only shows a category count when configured is %s', (configured) => {
    const provider = { ...MODEL_PROVIDERS[0], isConfigured: configured }
    const view = mount(
      <ModelProvidersSection
        groupedProviders={{
          model: [provider, { ...MODEL_PROVIDERS[1], isConfigured: false }],
          embedding: [{ ...provider, id: 'embedding', category: 'embedding' }],
        }}
        onConfigure={vi.fn()}
        onConfigureReranker={vi.fn()}
        retiredEmbeddingModel={null}
        reranker={{ enable_reranker: false, reranker_provider: 'llm' }}
      />,
    )
    expect(view.container.querySelectorAll('button[data-configured]')).toHaveLength(3)
    expect(view.container.textContent).not.toMatch(/0\s*\/\s*[12]/)
    if (configured) {
      expect(view.container.textContent).toContain('1 / 2')
      expect(view.container.textContent).toContain('1 / 1')
    }
  })
})

describe('Dify clipboard boundary', () => {
  it('reports clipboard rejection instead of leaving an unhandled event promise', async () => {
    boundary.copy.mockRejectedValue(new Error('clipboard denied'))
    const view = await mountDify()
    act(() => button(view.container, '复制检索地址').click())
    await waitForAssertion(() => expect(boundary.toastError).toHaveBeenCalledOnce())
    expect(boundary.copy).toHaveBeenCalledWith(`${window.location.origin}/api/v1/integrations/dify/retrieval`)
  })

  it('reports a missing clipboard capability', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    const view = await mountDify()
    act(() => button(view.container, '复制检索地址').click())
    await waitForAssertion(() => expect(boundary.toastError).toHaveBeenCalledOnce())
  })

  it('does not publish a late clipboard error after leaving the section', async () => {
    let rejectCopy!: (error: Error) => void
    boundary.copy.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectCopy = reject
        }),
    )
    const view = await mountDify()
    act(() => button(view.container, '复制检索地址').click())
    view.unmount()

    await act(async () => rejectCopy(new Error('late clipboard error')))

    expect(boundary.toastError).not.toHaveBeenCalled()
  })
})

function openParser(scope: ParentNode, name: string) {
  const opener = button(scope, name)
  act(() => {
    opener.focus()
    opener.click()
  })
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
  expect(dialog).not.toBeNull()
  return { dialog, opener }
}

function expectCredentialForm(key: HTMLInputElement, scope: HTMLElement) {
  const form = key.closest('form[autocomplete="off"]')!
  expect(form).not.toBeNull()
  expect(key.form).not.toBeNull()
  expect(scope.contains(form)).toBe(true)
  expect(form.querySelector('input[type="search"]')).toBeNull()
  expect(key.autocomplete).toBe('new-password')
  expect(key.getAttribute('spellcheck')).toBe('false')
  for (const attribute of ['data-lpignore', 'data-1p-ignore', 'data-bwignore']) {
    expect(key.getAttribute(attribute)).toBe('true')
  }
  const submit = new Event('submit', { bubbles: true, cancelable: true })
  act(() => form.dispatchEvent(submit))
  expect(submit.defaultPrevented).toBe(true)
}

describe('settings credential form scopes', () => {
  it('keeps SCIM credentials in their existing connection form with login autofill disabled', () => {
    mount(<IdentityToolsDialog tenantId="tenant-a" onClose={vi.fn()} />)
    const key = document.querySelector<HTMLInputElement>('#members-scim-token')!
    expect(key.closest('form[autocomplete="off"]')).not.toBeNull()
    expect(key.autocomplete).toBe('new-password')
    expect(key.getAttribute('spellcheck')).toBe('false')
    for (const attribute of ['data-lpignore', 'data-1p-ignore', 'data-bwignore']) {
      expect(key.getAttribute(attribute)).toBe('true')
    }
  })

  it('isolates the mounted Dify API key in its connection form', async () => {
    const view = await mountDify()
    const key = view.container.querySelector<HTMLInputElement>('input[type="password"]')!
    expectCredentialForm(key, view.container.querySelector('[aria-labelledby="dify-connection-title"]')!)
    expect(key.name).toBe('dify-api-key')
    expect(view.onPatch).not.toHaveBeenCalled()
  })

  it.each(['MinerU', 'Docling Serve', 'TextIn xParse'])(
    'isolates the %s credential in the parser dialog form',
    (parser) => {
      const view = mount(<ParserServicesSection {...parserProps()} />)
      const { dialog } = openParser(view.container, parser)
      const key = dialog.querySelector<HTMLInputElement>('input[type="password"]')!
      expectCredentialForm(key, dialog)
      if (parser === 'MinerU') {
        act(() => button(dialog, '显示在线 API 令牌').click())
        expect(key.type).toBe('text')
        expectCredentialForm(key, dialog)
      }
      expect(document.querySelector('[role="dialog"]')).toBe(dialog)
    },
  )
})

describe('parser directory and focused configuration', () => {
  it('shows the existing numeric constraint inline and focuses it before committing a parser draft', async () => {
    HTMLElement.prototype.scrollIntoView = vi.fn()
    const props = parserProps()
    const view = mount(<ParserServicesSection {...props} />)
    const { dialog } = openParser(view.container, 'Docling Serve')
    const timeout = input(dialog, '转换超时（秒）')
    act(() => timeout.focus())
    fill(timeout, '0')
    act(() => timeout.blur())
    act(() => button(dialog, '保存配置').click())
    expect(timeout.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(timeout.getAttribute('aria-describedby')!)?.getAttribute('role')).toBe('alert')
    await waitForAssertion(() => expect(document.activeElement).toBe(timeout))
    expect(props.updateDocling).not.toHaveBeenCalled()
    expect(document.querySelector('[role="dialog"]')).toBe(dialog)
  })

  it('shows quiet rows, saved endpoints and configuration dots without claiming connectivity', () => {
    const props = parserProps()
    props.mineru.local_server_url = ' http://mineru:30001 '
    props.docling.api_url = ' http://docling:5001 '
    props.marker.api_url = '   '
    const view = mount(<ParserServicesSection {...props} />)
    const rows = [...view.container.querySelectorAll<HTMLButtonElement>('button[data-parser]')]
    expect(rows).toHaveLength(7)
    expect(rows.map((row) => row.dataset.configured)).toEqual([
      'true',
      'false',
      'true',
      'false',
      'false',
      'false',
      'false',
    ])
    expect(rows[0].textContent).toContain('http://mineru:30001')
    expect(rows[2].textContent).toContain('http://docling:5001')
    for (const row of rows) {
      expect(row.querySelectorAll('[data-configuration-dot]')).toHaveLength(row.dataset.configured === 'true' ? 1 : 0)
      const visible = row.cloneNode(true) as HTMLElement
      visible.querySelectorAll('.sr-only').forEach((node) => node.remove())
      expect(visible.textContent).not.toMatch(/未配置|未设置|已连接|运行中/)
    }
    expect(view.container.querySelectorAll('input, details')).toHaveLength(0)
    expect(props.updateMinerU).not.toHaveBeenCalled()
  })

  it('requires an online token and both TextIn credentials', () => {
    const props = parserProps()
    props.textIn.app_id = 'app-fixture'
    const view = mount(<ParserServicesSection {...props} />)
    expect(view.container.querySelector('[data-parser="mineru"]')?.getAttribute('data-configured')).toBe('true')
    expect(view.container.querySelector('[data-parser="textIn"]')?.getAttribute('data-configured')).toBe('true')
  })

  it('keeps MinerU drafts across tabs and only shows the VLM address when used', async () => {
    HTMLElement.prototype.scrollIntoView = vi.fn()
    const props = parserProps()
    props.mineru.local_server_url = 'http://mineru:30001'
    const view = mount(<ParserServicesSection {...props} />)
    const { dialog } = openParser(view.container, 'MinerU')
    expect(dialog.textContent).toContain('MinerU 解析服务配置')
    expect(dialog.textContent).not.toContain('VLM 模型服务地址')
    fill(input(dialog, '本地 MinerU API 地址'), 'http://local:30001')
    const backend = [...dialog.querySelectorAll<HTMLButtonElement>('[role="combobox"]')].find((field) =>
      field.closest('label')?.textContent?.includes('本地后端模式'),
    )!
    await act(async () => backend.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
    const vlm = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (option) => option.textContent === 'VLM HTTP',
    )!
    expect(vlm).toBeDefined()
    await act(async () => {
      vlm.focus()
      vlm.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(backend.textContent).toContain('VLM HTTP')
    fill(input(dialog, 'VLM 模型服务地址'), 'http://vlm:30002')
    act(() => button(dialog, '在线 API').click())
    fill(input(dialog, '在线 API 令牌'), 'new-secret')
    act(() => button(dialog, '显示在线 API 令牌').click())
    expect(input(dialog, '在线 API 令牌').type).toBe('text')
    act(() => button(dialog, '本地服务').click())
    expect(input(dialog, '本地 MinerU API 地址').value).toBe('http://local:30001')
    expect(input(dialog, 'VLM 模型服务地址').value).toBe('http://vlm:30002')
    expect(props.updateMinerU).not.toHaveBeenCalled()
    act(() => button(dialog, '保存配置').click())
    expect(props.updateMinerU).toHaveBeenCalledExactlyOnceWith({
      local_server_url: 'http://local:30001',
      backend: 'vlm-http-client',
      vl_server: 'http://vlm:30002',
      api_token: 'new-secret',
    })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('saves only user edits when a settings readback arrives during an open dialog', () => {
    const props = parserProps()
    props.mineru.local_server_url = 'http://mineru:30001'
    let readback!: () => void
    function Harness() {
      const [mineru, setMineru] = useState(props.mineru)
      readback = () => setMineru({ ...props.mineru, api_base: 'https://new-api.example/v4' })
      return <ParserServicesSection {...props} mineru={mineru} />
    }
    const view = mount(<Harness />)
    const { dialog } = openParser(view.container, 'MinerU')
    fill(input(dialog, '本地 MinerU API 地址'), 'http://edited:30001')
    act(() => readback())
    act(() => button(dialog, '保存配置').click())
    expect(props.updateMinerU).toHaveBeenCalledExactlyOnceWith({ local_server_url: 'http://edited:30001' })
  })

  it('closes an unchanged configuration without submitting a patch', () => {
    const props = parserProps()
    const view = mount(<ParserServicesSection {...props} />)
    const { dialog } = openParser(view.container, 'Docling Serve')
    act(() => button(dialog, '保存配置').click())
    expect(props.updateDocling).not.toHaveBeenCalled()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it.each(['取消', 'Escape'])('discards edits on %s and restores the directory opener', async (action) => {
    const props = parserProps()
    props.mineru.local_server_url = 'http://mineru:30001'
    const view = mount(<ParserServicesSection {...props} />)
    const { dialog, opener } = openParser(view.container, 'MinerU')
    fill(input(dialog, '本地 MinerU API 地址'), 'http://discard:30001')
    await act(async () => {
      if (action === '取消') button(dialog, '取消').click()
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await waitForAssertion(() => expect(document.activeElement).toBe(opener))
    expect(props.updateMinerU).not.toHaveBeenCalled()
    const reopened = openParser(view.container, 'MinerU').dialog
    expect(input(reopened, '本地 MinerU API 地址').value).toBe('http://mineru:30001')
  })
})

describe('native numeric input values', () => {
  it('rejects a fractional result limit before autosave', async () => {
    const view = await mountDify()
    const field = input(view.container, '最大返回条数')
    act(() => field.focus())
    fill(field, '1.5', 1.5)
    expect(field.validity.stepMismatch).toBe(true)
    act(() => field.blur())
    expect(view.onPatch).not.toHaveBeenCalled()
    expect(field.value).toBe('50')
  })
  it('commits the full Dify result limit on Enter', async () => {
    const view = await mountDify()
    const field = input(view.container, '最大返回条数')
    act(() => field.focus())
    fill(field, '1e2', 100)
    expect(view.onPatch).not.toHaveBeenCalled()
    act(() => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(view.onPatch).toHaveBeenLastCalledWith({ top_k_max: 100 })
  })

  it.each([
    ['ETL4LLM 配置', '超时（秒）', 'updateEtl4Llm', 'timeout_sec'],
    ['Docling Serve 配置', '转换超时（秒）', 'updateDocling', 'request_timeout_sec'],
    ['Docling Serve 配置', '健康检查超时（秒）', 'updateDocling', 'health_timeout_sec'],
    ['Marker 配置', '超时（秒）', 'updateMarker', 'timeout_sec'],
    ['PaddleOCR-VL 配置', '超时（秒）', 'updatePaddleVL', 'timeout_sec'],
    ['TextIn xParse 配置', '超时（秒）', 'updateTextIn', 'timeout_sec'],
    ['TextIn xParse 配置', 'DPI', 'updateTextIn', 'dpi'],
    ['TextIn xParse 配置', '页数限制（0=全部）', 'updateTextIn', 'page_count'],
    ['MagicPDF 配置', '超时（秒）', 'updateMagicPDF', 'timeout_sec'],
  ] as const)('passes the full exponent to %s / %s', (title, label, callback, key) => {
    const props = parserProps()
    const view = mount(<ParserServicesSection {...props} />)
    const { dialog: section } = openParser(view.container, title.replace(' 配置', ''))
    const field = input(section, label)
    expect(field.labels?.[0]?.textContent?.replaceAll('*', '').trim()).toBe(label)
    act(() => field.focus())
    fill(field, '1e2', 100)
    act(() => field.blur())
    expect(props[callback]).not.toHaveBeenCalled()
    act(() => button(section, '保存配置').click())
    expect(props[callback]).toHaveBeenCalledExactlyOnceWith({ [key]: 100 })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps an empty timeout local and allows clearing optional secrets and paths', () => {
    const props = parserProps()
    props.etl4llm.timeout_sec = 90
    props.magicPdf.models_dir = '/models'
    const view = mount(<ParserServicesSection {...props} />)
    const etl = openParser(view.container, 'ETL4LLM').dialog
    const timeout = input(etl, '超时（秒）')
    act(() => timeout.focus())
    fill(timeout, '')
    expect(timeout.value).toBe('')
    act(() => timeout.blur())
    expect(props.updateEtl4Llm).not.toHaveBeenCalled()
    expect(timeout.value).toBe('90')
    act(() => button(etl, '取消').click())
    const docling = openParser(view.container, 'Docling Serve').dialog
    expect(input(docling, 'API Key（可选）').value).toBe('docling***mask')
    fill(input(docling, 'API Key（可选）'), '')
    act(() => button(docling, '保存配置').click())
    expect(props.updateDocling).toHaveBeenCalledExactlyOnceWith({ api_key: '' })
    const magic = openParser(view.container, 'MagicPDF').dialog
    fill(input(magic, '模型目录'), '')
    act(() => button(magic, '保存配置').click())
    expect(props.updateMagicPDF).toHaveBeenCalledExactlyOnceWith({ models_dir: '' })
  })
})
