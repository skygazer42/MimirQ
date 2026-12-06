// @vitest-environment happy-dom

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EnterpriseOntologyAnswerView, EnterpriseOntologyVersionView } from '@/types/enterprise-ontology'
import { queryKeys } from '@/lib/query-keys'
import { PublishedOntologyWorkspace } from './enterprise-ontology-published'
import { getPublishedCapabilities } from './enterprise-ontology-skills'
import { OntologyMetadataReview } from './enterprise-ontology-metadata'
import styles from './enterprise-ontology-published.module.css'

const api = vi.hoisted(() => ({
  askVersion: vi.fn(),
  askKnowledgeVersion: vi.fn(),
  datasets: vi.fn(),
  getDocumentMetadata: vi.fn(),
  reviewDocumentMetadata: vi.fn(),
  getActiveDataset: vi.fn(),
  bindDataset: vi.fn(),
  unbindDataset: vi.fn(),
  documents: vi.fn(),
}))
vi.mock('@/lib/api/enterprise-ontology', () => ({ enterpriseOntologyApi: api }))
vi.mock('@/lib/api/datasets', () => ({ datasetApi: { listAll: api.datasets } }))
vi.mock('@/lib/api/documents', () => ({ documentApi: { list: api.documents } }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}))

const version: EnterpriseOntologyVersionView = {
  id: 'published-v1',
  ontology_id: 'maintenance',
  number: 1,
  draft_revision: 4,
  created_at: '2026-12-06T00:00:00Z',
  created_by: 'author',
  definition: {
    schema_version: 1,
    ontology: 'maintenance',
    object_types: { equipment: { label: '设备', key: ['id'], properties: { id: 'string', status: 'string' } } },
    relations: {},
    bindings: [
      {
        object_type: 'equipment',
        role: 'primary',
        asset_id: 'ops.equipment',
        columns: { id: 'id' },
        identity_columns: ['id'],
        edo_binding: {
          endpoint: 'https://edo.example.org',
          ontology_id: 'plant',
          working_revision: 7,
          table: '设备台账',
        },
      },
    ],
    metrics: {
      total: {
        label: '设备总量',
        object_type: 'equipment',
        property: 'id',
        aggregate: 'count',
        unit: '台',
        timezone: 'UTC',
        before_observation: false,
      },
    },
    functions: { count: { label: '计算设备数', metric: 'total', executor: 'metric', returns: 'number' } },
    rules: {
      active: {
        label: '在用规则',
        object_type: 'equipment',
        conditions: [{ property: 'status', operator: 'eq', operand: 'literal', value: 'active' }],
      },
    },
  },
}
const answer: EnterpriseOntologyAnswerView = {
  ontology_version_id: version.id,
  plan: { include_object: false, include_documents: false },
  answer: '设备总量为 12 台',
  citations: [],
  conflicts: [],
  unavailable: [],
}

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let client: QueryClient
const run = vi.fn(async (_label: string, task: () => Promise<void>) => await task())

function render(selected = version, busy = false) {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <PublishedOntologyWorkspace
          key={selected.id}
          version={selected}
          ontologyId="maintenance"
          sessionKey="session"
          busy={busy}
          run={run}
        />
      </QueryClientProvider>,
    ),
  )
}

function tab(label: string) {
  const trigger = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
    (item) => item.textContent === label,
  )!
  act(() => trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })))
}

function fill(value: string) {
  const input = container.querySelector('textarea')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return input
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.clearAllMocks()
  api.datasets.mockResolvedValue([])
  api.askVersion.mockResolvedValue(answer)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(['enterprise-ontology', 'datasets'], [])
})

afterEach(() => {
  act(() => root.unmount())
  client.clear()
  container.remove()
})

it('strictly hides the mounted execution panel on both question tabs, even with its grid display', () => {
  render()
  const sheet = document.createElement('style')
  sheet.textContent = readFileSync(resolve('components/enterprise-ontology-published.module.css'), 'utf8')
  document.head.append(sheet)
  const application = container.querySelector<HTMLElement>(`.${styles.application}`)!
  application.classList.add('application')
  const execution = container.querySelector<HTMLElement>(`.${styles.execution}`)!
  execution.classList.add('execution')
  try {
    expect(execution.textContent).toContain('该版本没有可运行的业务动作')
    expect(getComputedStyle(execution).display).toBe('none')
    tab('本体＋知识库问答')
    expect(getComputedStyle(execution).display).toBe('none')
    tab('执行')
    expect(getComputedStyle(execution).display).toBe('grid')
    expect(
      getComputedStyle(application.querySelector<HTMLElement>('[role="tabpanel"][data-state="inactive"]')!).display,
    ).toBe('none')
  } finally {
    sheet.remove()
  }
})

it.each([
  ['设备总量', '查询设备的设备总量'],
  ['计算设备数', '查询设备的计算设备数'],
  ['在用规则', '有哪些设备满足在用规则？'],
  ['设备', '查询设备的数据'],
  ['EDO · 设备台账', '查询设备台账中的设备数据'],
])('uses the published %s capability to fill and focus a concrete question', (label, prompt) => {
  render()
  const skills = container.querySelector<HTMLElement>(`.${styles.skills}`)!
  const button = [...skills.querySelectorAll('button')].find(
    (item) => item.querySelector(`.${styles.skillLabel}`)?.textContent === label,
  )!
  act(() => button.click())
  expect(container.querySelector('textarea')!.value).toBe(prompt)
  expect(document.activeElement).toBe(container.querySelector('textarea'))
  expect(api.askVersion).not.toHaveBeenCalled()
  expect(skills.textContent).toContain('计数 · 台')
  expect(skills.textContent).toContain('1 个条件')
  expect(skills.textContent).toContain('EDO 版本 7')
})

it('omits raw local doc UUID bindings from skill cards and summarizes them quietly in the header', () => {
  const withRawBindings: EnterpriseOntologyVersionView = {
    ...version,
    id: 'published-v-raw',
    definition: {
      ...version.definition,
      bindings: [
        {
          object_type: 'equipment',
          role: 'primary',
          asset_id: 'doc:9f143fc9-c0ab-58c1-a27d-fcda6fe1dc32:sheet:0',
          columns: { id: 'id' },
          identity_columns: ['id'],
        },
      ],
    },
  }
  render(withRawBindings)
  const skills = container.querySelector<HTMLElement>(`.${styles.skills}`)!
  expect(skills.textContent).not.toContain('doc:9f143fc9')
  expect(skills.textContent).toContain('已绑定 1 个数据源')
  expect(skills.querySelector('button[aria-label="已绑定数据源说明"]')).not.toBeNull()
})

it('queries the selected published version with Ctrl+Enter and keeps a collapsed capability summary beside results', async () => {
  render()
  const input = fill('  设备有多少台？  ')
  expect(input.placeholder).toContain('设备总量')
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true })),
  )
  expect(api.askVersion).toHaveBeenCalledExactlyOnceWith(
    'maintenance',
    version.id,
    { question: '设备有多少台？', dataset_ids: [] },
    { headers: undefined },
  )
  const skills = container.querySelector<HTMLDetailsElement>(`.${styles.skills}`)!
  expect(skills.open).toBe(false)
  expect(skills.querySelector('summary')!.textContent).toContain('快捷提问')
  expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain(answer.answer)
  expect(container.querySelector('[aria-label="运行检查器"] [aria-label="文档证据与知识库"]')).not.toBeNull()
  expect(container.querySelector('[aria-label="运行检查器"] [aria-label="文书"]')).not.toBeNull()
})

it('does not run keyboard queries while busy, without a question, or without a knowledge scope', () => {
  render()
  const input = container.querySelector('textarea')!
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })))
  fill('查询设备')
  render(version, true)
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })))
  render()
  tab('本体＋知识库问答')
  act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })))
  expect(run).not.toHaveBeenCalled()
})

it('renders quiet empty groups and never carries capabilities over to a different published definition', () => {
  render()
  const empty = {
    ...version,
    id: 'published-v2',
    definition: { schema_version: 1 as const, ontology: 'empty', object_types: {}, relations: {}, bindings: [] },
  }
  render(empty)
  expect(getPublishedCapabilities(empty.definition).flatMap((group) => group.items)).toEqual([])
  const skills = container.querySelector<HTMLElement>(`.${styles.skills}`)!
  expect(skills.querySelectorAll('button')).toHaveLength(0)
  expect(skills.textContent).toContain('暂无可用指标或函数')
  expect(skills.textContent).toContain('暂无可用规则或数据对象')
  expect(skills.textContent).not.toContain('设备')
})

it('shows the selected knowledge base coverage and can bind this running version, then unbind it', async () => {
  const other = {
    dataset_id: 'kb',
    version_id: 'v-other',
    ontology_id: 'other',
    ontology: 'inspection',
    version_number: 4,
    published_document_count: 2,
    prepared_document_count: 1,
  }
  client.setQueryData(['enterprise-ontology', 'datasets'], [{ id: 'kb', name: '设备知识库' }])
  client.setQueryData(queryKeys.ontology.datasetBinding('session', 'kb'), other)
  api.documents.mockResolvedValue({ items: [], total: 0 })
  api.bindDataset.mockResolvedValue({
    ...other,
    version_id: version.id,
    ontology_id: version.ontology_id,
    ontology: version.definition.ontology,
    version_number: version.number,
    prepared_document_count: 2,
  })
  api.unbindDataset.mockResolvedValue({ ...other, version_id: null, prepared_document_count: 0 })
  render()
  const scope = container.querySelector<HTMLButtonElement>('button[aria-label="选择要绑定的知识库"]')!
  await act(async () => scope.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (item) => item.textContent === '设备知识库',
  )
  expect(option).toBeDefined()
  await act(async () => option!.click())
  expect(container.textContent).toContain('已绑定其他版本 · inspection 版本 4')
  expect(container.textContent).toContain('已覆盖 1 / 2 份文档')
  const button = (label: string) =>
    [...container.querySelectorAll('button')].find((item) => item.textContent === label)!
  await act(async () => button('一键准备并绑定').click())
  expect(api.bindDataset).toHaveBeenCalledWith('maintenance', version.id, 'kb', { headers: undefined })
  await act(async () => vi.waitFor(() => expect(container.textContent).toContain('已绑定当前版本 · 版本 1')))
  expect(container.textContent).toContain('已覆盖 2 / 2 份文档')

  await act(async () => button('解除绑定').click())
  expect(api.unbindDataset).toHaveBeenCalledWith('kb')
  await act(async () => vi.waitFor(() => expect(container.textContent).toContain('尚未绑定本体版本')))
})

it.each([true, false])(
  'preserves metadata evidence selection with multiple=%s and confirms the exact candidate IDs',
  async (multiple) => {
    const candidates = ['a', 'b'].map((id) => ({
      id,
      field: 'title',
      value: '设备 ' + id,
      value_type: 'string' as const,
      chunk_id: 'chunk-' + id,
      page: 1,
      origin: 'extracted' as const,
      evidence: { chunk_id: 'chunk-' + id, start_char: 0, end_char: 2, quote: '设备' },
    }))
    const pending = { title: { state: 'pending', candidates, confirmed: [] } }
    client.setQueryData(
      ['enterprise-ontology', 'metadata', '/kg/ontologies/maintenance/versions/' + version.id, 'document', undefined],
      pending,
    )
    api.reviewDocumentMetadata.mockResolvedValue({
      title: { ...pending.title, state: 'confirmed', confirmed: candidates },
    })
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <OntologyMetadataReview
            ontologyId="maintenance"
            versionId={version.id}
            documentId="document"
            fields={{ title: { label: '标题', multiple } }}
            run={run}
          />
        </QueryClientProvider>,
      ),
    )
    const checkboxes = container.querySelectorAll<HTMLButtonElement>('[role="checkbox"]')
    expect(checkboxes).toHaveLength(2)
    for (const checkbox of checkboxes) {
      act(() => checkbox.click())
      expect(checkbox.getAttribute('aria-checked')).toBe('true')
    }
    expect([...checkboxes].map((checkbox) => checkbox.getAttribute('aria-checked'))).toEqual(
      multiple ? ['true', 'true'] : ['false', 'true'],
    )
    const confirm = [...container.querySelectorAll('button')].find((item) => item.textContent === '确认选中证据')!
    await act(async () => confirm.click())
    expect(api.reviewDocumentMetadata).toHaveBeenCalledExactlyOnceWith(
      'maintenance',
      version.id,
      'document',
      { field: 'title', candidate_ids: multiple ? ['a', 'b'] : ['b'] },
      undefined,
    )
    await act(async () => {
      await vi.waitFor(() => expect(container.textContent).toContain('已确认'))
    })
  },
)
