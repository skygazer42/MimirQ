// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { OntologyInspector } from './ontology-inspector'
import type { OntologyController } from './use-ontology-workspace'

const links = vi.hoisted(() => ({ functions: [] as unknown[], actions: [] as unknown[] }))
vi.mock('./ontology-model', () => ({
  objectLinks: () => ({ ...links, relations: [], metrics: [], rules: [] }),
  bindingCoverage: () => ({ percent: 0, total: 1, covered: 0 }),
  getAssets: () => [{ id: 'Equipment', label: '工业设备' }],
  assetCategories: [{ id: 'object_types', label: '对象' }],
}))

it('omits empty related sections while preserving readiness and populated navigation', () => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const chooseAsset = vi.fn()
  const controller = {
    definition: { bindings: [], ontology: 'IndustrialMaintenance' },
    selected: 'Equipment',
    category: 'object_types',
    active: null,
    versions: { data: [], isFetching: false, isError: false },
    chooseAsset,
  } as unknown as OntologyController
  try {
    act(() => root.render(<OntologyInspector controller={controller} />))
    expect(container.querySelector('[aria-label="关联函数"]')).toBeNull()
    expect(container.querySelector('[aria-label="关联动作"]')).toBeNull()
    expect(container.querySelector('[aria-label="建模与绑定就绪度"]')?.textContent).toContain('未配置')
    links.functions = [['compute', { label: '设备计算', metric: 'count' }]]
    links.actions = [['notify', { label: '发送通知', target: 'Equipment' }]]
    act(() => root.render(<OntologyInspector controller={controller} />))
    expect(container.querySelector('[aria-label="关联函数"]')?.textContent).toContain('设备计算')
    expect(container.querySelector('[aria-label="关联动作"]')?.textContent).toContain('发送通知')
    act(() => container.querySelector<HTMLButtonElement>('[data-asset="functions"]')!.click())
    expect(chooseAsset).toHaveBeenCalledWith('functions', 'compute')
  } finally {
    act(() => root.unmount())
    container.remove()
    links.functions = []
    links.actions = []
  }
})
