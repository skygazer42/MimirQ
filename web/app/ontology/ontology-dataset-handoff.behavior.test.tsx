// @vitest-environment happy-dom

import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import OntologyPage from './page'

const api = vi.hoisted(() => ({
  listWorkspaces: vi.fn(),
  listVersions: vi.fn(),
  listAssets: vi.fn(),
  suggestDefinition: vi.fn(),
  createWorkspace: vi.fn(),
  publishVersion: vi.fn(),
  bindDataset: vi.fn(),
}))
const route = vi.hoisted(() => ({ search: '' }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(route.search) }))
vi.mock('@/components/app-frame', () => ({ AppFrame: ({ children }: { children: ReactNode }) => children }))
vi.mock('@/lib/auth-storage', () => ({
  getAuthSessionKey: () => 'session',
  subscribeAuthSession: () => () => undefined,
}))
vi.mock('@/lib/api/enterprise-ontology', () => ({ enterpriseOntologyApi: api }))
vi.mock('@/lib/api/datasets', () => ({ datasetApi: { listAll: async () => [{ id: 'kb-a', name: 'equipment' }] } }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}))

const definition = {
  schema_version: 1,
  ontology: 'equipment',
  object_types: { equipment: { key: ['id'], properties: { id: 'string' } } },
  relations: {},
  bindings: [],
}
const workspace = { id: 'new-ontology', code: 'equipment', draft: definition, draft_revision: 1 }
const previous = {
  ...workspace,
  id: 'existing-ontology',
  code: 'previous',
  draft: { ...definition, ontology: 'previous' },
}
const version = { id: 'v1', ontology_id: workspace.id, number: 1, definition, draft_revision: 1 }

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let client: QueryClient

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  client.clear()
  host.remove()
  vi.unstubAllGlobals()
})

async function render(search: string) {
  route.search = search
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <OntologyPage />
      </QueryClientProvider>,
    ),
  )
}

function button(label: string) {
  return [...document.querySelectorAll('button')].find((item) => item.textContent === label && !item.disabled)
}

async function click(label: string) {
  await act(async () => vi.waitFor(() => expect(button(label)).toBeDefined()))
  await act(async () => button(label)!.click())
}

it('opens generation with the requested knowledge base and first eight assets, then binds only the new running version', async () => {
  const assets = Array.from({ length: 10 }, (_, index) => ({
    id: 'asset-' + index,
    label: '资产 ' + index,
    columns: [],
  }))
  api.listWorkspaces.mockResolvedValue([previous])
  api.listVersions.mockResolvedValue([])
  api.listAssets.mockResolvedValue(assets)
  api.suggestDefinition.mockResolvedValue({ definition, sources: [] })
  api.createWorkspace.mockResolvedValue(workspace)
  api.publishVersion.mockResolvedValue(version)
  api.bindDataset.mockResolvedValue({ dataset_id: 'kb-a', version_id: version.id })

  await render('?generateForDataset=kb-a&datasetName=equipment')
  const dialog = document.querySelector('[role="dialog"]')
  expect(dialog?.textContent).toContain('导入与生成')
  expect(dialog?.querySelector('input')?.value).toBe('equipment')
  expect(api.listAssets).toHaveBeenCalledWith({ dataset_id: 'kb-a' }, expect.any(Object))
  await act(async () => vi.waitFor(() => expect(dialog?.textContent).toContain('资产 7')))
  expect(dialog?.textContent).not.toContain('资产 8')
  const remove = dialog!.querySelector<HTMLButtonElement>('button[aria-label="移除参考资产 asset-0"]')!
  await act(async () => remove.click())
  await click('生成定义建议')
  expect(api.suggestDefinition).toHaveBeenCalledWith({
    ontology: 'equipment',
    dataset_id: 'kb-a',
    asset_ids: assets.slice(1, 8).map((asset) => asset.id),
    sample: '',
  })
  await click('应用到编辑区')
  expect(host.textContent).toContain('正在为知识库「equipment」构建本体')
  expect(button('绑定到知识库「equipment」')).toBeUndefined()
  await click('保存修改')
  expect(api.createWorkspace).toHaveBeenCalledWith(definition)
  await click('生成运行版本')
  expect(api.publishVersion).toHaveBeenCalledWith(workspace.id, { expected_revision: 1 }, { headers: undefined })
  await click('绑定到知识库「equipment」')
  expect(api.bindDataset).toHaveBeenCalledWith(workspace.id, version.id, 'kb-a', { headers: undefined })
  await act(async () => vi.waitFor(() => expect(host.textContent).toContain('已绑定到知识库「equipment」')))
  expect(button('绑定到知识库「equipment」')).toBeUndefined()
})

it('opens the runtime tab for the requested ontology even when another ontology is first', async () => {
  api.listWorkspaces.mockResolvedValue([previous, workspace])
  api.listVersions.mockResolvedValue([version])
  await render('?ontologyId=new-ontology&stage=runtime')
  await act(async () => vi.waitFor(() => expect(host.textContent).toContain('版本运行')))
  expect(host.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('运行应用')
  expect(api.listVersions).toHaveBeenCalledWith('new-ontology', expect.any(Object))
})
