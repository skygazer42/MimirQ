// @vitest-environment happy-dom

import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { queryKeys } from '@/lib/query-keys'
import { KnowledgeOntologyDrawer } from './knowledge-ontology-drawer'

const api = vi.hoisted(() => ({
  getActiveDataset: vi.fn(),
  listWorkspaces: vi.fn(),
  listVersions: vi.fn(),
  bindDataset: vi.fn(),
  unbindDataset: vi.fn(),
}))
vi.mock('@/lib/api/enterprise-ontology', () => ({ enterpriseOntologyApi: api }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
}))
vi.mock('@/components/ui/select', async () => {
  const { createContext, useContext } = await import('react')
  const Choice = createContext<(value: string) => void>(() => undefined)
  return {
    Select: ({ children, onValueChange }: { children: ReactNode; onValueChange: (value: string) => void }) => (
      <Choice.Provider value={onValueChange}>{children}</Choice.Provider>
    ),
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: ReactNode }) => children,
    SelectItem: function Item({ value, children }: { value: string; children: ReactNode }) {
      const choose = useContext(Choice)
      return <button onClick={() => choose(value)}>{children}</button>
    },
  }
})

it('binds the latest running version, catches up new documents and offers the generation handoff after unbinding', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const unbound = {
    dataset_id: 'kb',
    version_id: null,
    ontology_id: null,
    ontology: null,
    version_number: null,
    published_document_count: 2,
    prepared_document_count: 0,
    updated_at: null,
  }
  const bound = {
    ...unbound,
    version_id: 'v2',
    ontology_id: 'ontology-id',
    ontology: 'equipment',
    version_number: 2,
    prepared_document_count: 2,
    newly_prepared_count: 1,
    already_prepared_count: 1,
  }
  api.getActiveDataset.mockResolvedValue(unbound)
  api.listWorkspaces.mockResolvedValue([{ id: 'ontology-id', code: 'equipment' }])
  api.listVersions.mockResolvedValue([
    { id: 'v1', number: 1 },
    { id: 'v2', number: 2 },
  ])
  api.bindDataset.mockResolvedValueOnce(bound).mockResolvedValueOnce({
    ...bound,
    published_document_count: 3,
    prepared_document_count: 3,
    already_prepared_count: 2,
  })
  api.unbindDataset.mockResolvedValue({ ...unbound, published_document_count: 3 })
  async function click(label: string) {
    await act(async () => {
      const button = [...document.querySelectorAll('button')].find((item) => item.textContent === label)
      expect(button).toBeDefined()
      button!.click()
    })
  }
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <KnowledgeOntologyDrawer datasetId="kb" datasetName="设备 & 维修" sessionKey="session" />
        </QueryClientProvider>,
      ),
    )
    await click('企业本体')
    await act(async () => vi.waitFor(() => expect(document.body.textContent).toContain('尚未绑定')))
    await act(async () => vi.waitFor(() => expect(document.body.textContent).toContain('equipment')))
    await click('equipment')
    await act(async () => vi.waitFor(() => expect(document.body.textContent).toContain('版本 2')))
    await click('绑定到当前知识库')
    await act(async () => vi.waitFor(() => expect(document.body.textContent).toContain('已覆盖 2 / 2 份文档')))
    expect(api.bindDataset.mock.calls[0]?.slice(0, 3)).toEqual(['ontology-id', 'v2', 'kb'])
    expect(document.body.textContent).toContain('新准备 1 份，复用 1 份')
    expect(document.querySelector('a[href="/ontology?ontologyId=ontology-id&stage=runtime"]')).not.toBeNull()

    const activeKey = queryKeys.ontology.datasetBinding('session', 'kb')
    await act(async () => client.setQueryData(activeKey, { ...bound, published_document_count: 3 }))
    await act(async () => vi.waitFor(() => expect(document.body.textContent).toContain('已覆盖 2 / 3 份文档')))
    await click('补抽新增文档')
    await act(async () => vi.waitFor(() => expect(document.body.textContent).toContain('已覆盖 3 / 3 份文档')))
    expect(api.bindDataset.mock.calls[1]?.slice(0, 3)).toEqual(['ontology-id', 'v2', 'kb'])

    await click('解除绑定')
    await act(async () => vi.waitFor(() => expect(document.body.textContent).toContain('尚未绑定')))
    expect(api.unbindDataset).toHaveBeenCalledWith('kb')
    const generate = [...document.querySelectorAll('a')].find((item) => item.textContent === '基于本知识库生成本体')
    const navigate = vi.fn((event: Event) => event.preventDefault())
    generate!.addEventListener('click', navigate)
    act(() => generate!.click())
    expect(navigate).toHaveBeenCalledOnce()
    expect(generate!.getAttribute('href')).toBe(
      '/ontology?generateForDataset=kb&datasetName=' + encodeURIComponent('设备 & 维修'),
    )
  } finally {
    act(() => root.unmount())
    client.clear()
    host.remove()
    vi.unstubAllGlobals()
  }
})
