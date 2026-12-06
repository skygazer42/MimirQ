// @vitest-environment happy-dom

import { act } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EnterpriseOntologySkillPackage, EnterpriseOntologyVersionView } from '@/types/enterprise-ontology'
import { OntologyImport } from './ontology-import'
import { OntologyRuntime } from './ontology-runtime'
import type { OntologyController } from './use-ontology-workspace'

const api = vi.hoisted(() => ({
  getVersionSkill: vi.fn(),
  getGenerationSkill: vi.fn(),
  downloadVersionSkill: vi.fn(),
  downloadGenerationSkill: vi.fn(),
}))
vi.mock('@/lib/api/enterprise-ontology', () => ({ enterpriseOntologyApi: api }))
vi.mock('@/lib/api/datasets', () => ({ datasetApi: { listAll: async () => [] } }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}))

const definition = {
  schema_version: 1 as const,
  ontology: 'equipment',
  object_types: { equipment: { key: ['id'], properties: { id: 'string' as const } } },
  relations: {},
  bindings: [],
}
const v1: EnterpriseOntologyVersionView = {
  id: 'v1',
  ontology_id: 'equipment-id',
  number: 1,
  draft_revision: 1,
  created_at: '2026-12-06T00:00:00Z',
  created_by: 'author',
  definition,
}
const v2 = { ...v1, id: 'v2', number: 2 }

function skill(version?: EnterpriseOntologyVersionView): EnterpriseOntologySkillPackage {
  return {
    skill_name: version ? 'ontology-question' : 'ontology-generation',
    title: version ? '问数 Skill' : '生成本体 Skill',
    kind: version ? 'question' : 'generation',
    ontology_id: version?.ontology_id ?? null,
    ontology: version?.definition.ontology ?? null,
    version_id: version?.id ?? null,
    version_number: version?.number ?? null,
    data_included: false,
    summary: { file_count: 2, object_count: 1, relation_count: 0, metric_count: 0, rule_count: 0, function_count: 0 },
    files: [
      { path: 'SKILL.md', content: version ? `说明 v${version.number}` : '生成指令' },
      { path: 'references/index.md', content: '索引内容' },
    ],
  }
}

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let queryClient: QueryClient

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.resetAllMocks()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  queryClient = new QueryClient()
  queryClient.setQueryData(['enterprise-ontology', 'datasets'], [])
})

afterEach(() => {
  act(() => root.unmount())
  queryClient.clear()
  container.remove()
  vi.restoreAllMocks()
})

function button(label: string, scope: ParentNode = document.body) {
  const item = [...scope.querySelectorAll<HTMLButtonElement>('button')].find((element) => element.textContent === label)
  expect(item).toBeDefined()
  return item!
}

function dialog(title: string) {
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find(
    (element) => element.querySelector('h2')?.textContent === title,
  )!
}

async function renderRuntime(version: EnterpriseOntologyVersionView) {
  const controller = {
    workspace: { id: version.ontology_id },
    publishedVersion: version,
    visitedRuntime: true,
    versionId: version.id,
    versions: { data: [v1, v2] },
  } as unknown as OntologyController
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <OntologyRuntime controller={controller} />
      </QueryClientProvider>,
    ),
  )
}

it('previews and copies a file and downloads the ZIP for the currently visible version', async () => {
  api.getVersionSkill.mockResolvedValueOnce(skill(v1)).mockResolvedValueOnce(skill(v2))
  const blob = new Blob(['archive'], { type: 'application/zip' })
  api.downloadVersionSkill.mockResolvedValue(blob)
  const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:skill')
  const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  await renderRuntime(v1)
  await act(async () => button('查看 Skill').click())
  expect(api.getVersionSkill).toHaveBeenLastCalledWith('equipment-id', 'v1', { signal: expect.any(AbortSignal) })
  expect(dialog('问数 Skill').querySelector('pre')?.textContent).toBe('说明 v1')
  await act(async () => button('references/index.md', dialog('问数 Skill')).click())
  expect(dialog('问数 Skill').querySelector('pre')?.textContent).toBe('索引内容')
  await act(async () => button('复制内容', dialog('问数 Skill')).click())
  expect(copy).toHaveBeenCalledWith('索引内容')

  await renderRuntime(v2)
  expect(api.getVersionSkill).toHaveBeenLastCalledWith('equipment-id', 'v2', { signal: expect.any(AbortSignal) })
  expect(dialog('问数 Skill').querySelector('pre')?.textContent).toBe('说明 v2')
  await act(async () => button('下载 ZIP', dialog('问数 Skill')).click())
  expect(api.downloadVersionSkill).toHaveBeenCalledExactlyOnceWith('equipment-id', 'v2', {
    signal: expect.any(AbortSignal),
  })
  expect(createUrl).toHaveBeenCalledWith(blob)
  expect(anchor.mock.instances[0]).toHaveProperty('download', 'equipment-v2-question-skill.zip')
})

it('aborts reads when the release changes or the drawer closes and ignores late responses', async () => {
  let resolveFirst!: (result: EnterpriseOntologySkillPackage) => void
  api.getVersionSkill
    .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
    .mockReturnValueOnce(new Promise(() => {}))
  await renderRuntime(v1)
  await act(async () => button('查看 Skill').click())
  const firstSignal = api.getVersionSkill.mock.calls[0][2].signal
  await renderRuntime(v2)
  const secondSignal = api.getVersionSkill.mock.calls[1][2].signal
  expect(firstSignal.aborted).toBe(true)
  await act(async () => resolveFirst(skill(v1)))
  expect(dialog('问数 Skill').textContent).not.toContain('说明 v1')
  expect(button('下载 ZIP', dialog('问数 Skill')).disabled).toBe(true)
  await act(async () => button('关闭', dialog('问数 Skill')).click())
  expect(secondSignal.aborted).toBe(true)
})

it('opens the generation Skill from the import dialog, retries and restores focus to its trigger', async () => {
  api.getGenerationSkill.mockRejectedValueOnce(new Error('failed')).mockResolvedValueOnce(skill())
  const setImportOpen = vi.fn()
  const controller = {
    importOpen: true,
    setImportOpen,
    importText: '',
    definition,
    datasets: {},
    assets: {},
    suggestionAssets: [],
    suggestionSample: '',
  } as unknown as OntologyController
  await act(async () => root.render(<OntologyImport controller={controller} />))
  const trigger = button('查看生成 Skill')
  await act(async () => trigger.click())
  expect(api.getGenerationSkill).toHaveBeenCalledTimes(1)
  expect(dialog('生成本体 Skill').querySelector('[role="alert"]')?.textContent).toContain('Skill 读取失败')
  await act(async () => button('重新加载', dialog('生成本体 Skill')).click())
  expect(dialog('生成本体 Skill').querySelector('pre')?.textContent).toBe('生成指令')
  await act(async () => button('关闭', dialog('生成本体 Skill')).click())
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger))
  expect(setImportOpen).not.toHaveBeenCalled()
  expect(dialog('导入与生成')).toBeDefined()
})
