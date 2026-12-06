// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChunkPreviewContextType } from '@/components/chunk-preview/types'
import type { ChunkStrategyInfo } from '@/types/processing'

const mocks = vi.hoisted(() => ({
  context: {} as Partial<ChunkPreviewContextType>,
  strategies: null as ChunkStrategyInfo[] | null,
}))

vi.mock('@/components/chunk-preview/context', () => ({ useChunkPreview: () => mocks.context }))
vi.mock('@/contexts/pipeline-capabilities-context', () => ({
  usePipelineCapabilities: () => ({
    capabilities: mocks.strategies === null ? null : { chunk_strategies: mocks.strategies },
    loading: false,
    error: null,
    refresh: vi.fn(),
    parserBackendAvailable: vi.fn(),
    chunkStrategyAvailable: vi.fn(),
  }),
}))

import { CompareParameters } from './compare-controls'

const roots: Root[] = []

function mount(variant: 'toolbar' | 'form' = 'toolbar') {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  roots.push(root)
  const render = () => root.render(<CompareParameters variant={variant} />)
  act(render)
  return { container, rerender: () => act(render) }
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  mocks.context = {
    chunkStrategy: 'langchain_recursive',
    chunkSize: 1000,
    chunkOverlap: 200,
    currentFile: null,
    isLoading: false,
    isSubmitting: false,
    updateSettings: vi.fn(),
    runPreview: vi.fn(),
    cancelPreview: vi.fn(),
    toggleSettingsPanel: vi.fn(),
  }
  mocks.strategies = null
})

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount())
  document.body.replaceChildren()
})

describe('strategy-aware overlap controls', () => {
  it.each(['toolbar', 'form'] as const)('shows primary overlap in the %s variant', (variant) => {
    const { container } = mount(variant)

    expect(container.querySelector('input[aria-label="目标长度（字符）"]')).not.toBeNull()
    const overlap = container.querySelector<HTMLInputElement>('input[aria-label="重叠长度（字符）"]')
    expect(overlap?.value).toBe('200')
    expect(overlap?.disabled).toBe(false)
    expect(overlap?.closest('label')?.textContent).toContain('重叠长度')
  })

  it('hides structural fallback overlap from the toolbar', () => {
    mocks.context.chunkStrategy = 'laws_structured'
    const { container } = mount()

    expect(container.querySelector('input[aria-label="目标长度（字符）"]')).not.toBeNull()
    expect(container.querySelector('input[aria-label="重叠长度（字符）"]')).toBeNull()
  })

  it('explains structural fallback overlap in the advanced form', () => {
    mocks.context.chunkStrategy = 'laws_structured'
    const { container } = mount('form')
    const overlap = container.querySelector<HTMLInputElement>('input[aria-label="重叠长度（字符）"]')

    expect(overlap?.value).toBe('200')
    expect(overlap?.disabled).toBe(false)
    expect(overlap?.closest('label')?.textContent).toContain('超长细分重叠')
    expect(overlap?.closest('label')?.textContent).toContain('单段超出目标长度细分时生效')
  })

  it.each(['qa_pairs', 'pdf_layout'])('shows record overlap for %s in the toolbar', (strategy) => {
    mocks.context.chunkStrategy = strategy
    const { container } = mount()

    expect(container.querySelector('input[aria-label="重叠长度（字符）"]')).not.toBeNull()
  })

  it('describes the JSON threshold without exposing fallback overlap in the toolbar', () => {
    mocks.context.chunkStrategy = 'json'
    const { container } = mount()
    const size = container.querySelector('input[aria-label="目标长度（字符）"]')

    expect(size).not.toBeNull()
    expect(size?.closest('label')?.title).toBe('结构拆分阈值，完整字段允许超限')
    expect(container.querySelector('input[aria-label="重叠长度（字符）"]')).toBeNull()
  })

  it('explains the JSON threshold and text fallback overlap in the form', () => {
    mocks.context.chunkStrategy = 'json'
    const { container } = mount('form')

    expect(container.querySelector('input[aria-label="目标长度（字符）"]')?.closest('label')?.textContent).toContain(
      '结构拆分阈值，完整字段允许超限',
    )
    const overlap = container.querySelector('input[aria-label="重叠长度（字符）"]')
    expect(overlap?.closest('label')?.textContent).toContain('回退重叠')
    expect(overlap?.closest('label')?.textContent).toContain('合法 JSON 不使用重叠，仅文本回退时生效')
  })

  describe.each(['markdown_hierarchy', 'text_hierarchy', 'proposition', 'integrated_naive'])(
    '%s with built-in boundaries',
    (strategy) => {
      it.each(['toolbar', 'form'] as const)('hides both length inputs in the %s variant', (variant) => {
        mocks.context.chunkStrategy = strategy
        const { container } = mount(variant)

        expect(container.querySelector('input[type="number"]')).toBeNull()
        expect(container.textContent).toContain(strategy === 'integrated_naive' ? '内部切块配置' : '不使用目标长度')
        if (variant === 'toolbar') {
          expect(container.querySelector('[data-compare-parameters] > button')?.textContent).toContain('内置规则')
        }
      })
    },
  )

  it('uses backend roles, unit, limits and notes ahead of local defaults', () => {
    mocks.strategies = [
      {
        name: 'langchain_recursive',
        available: true,
        size_role: 'threshold',
        overlap_role: 'fallback',
        unit: 'tokens',
        size_min: 75,
        size_max: 3000,
        overlap_max: 42,
        supports_by_sha: true,
        supports_auto_tune: true,
        size_note: '服务端长度说明',
        overlap_note: '服务端重叠说明',
      },
    ]
    const { container } = mount('form')
    const size = container.querySelector<HTMLInputElement>('input[aria-label="目标长度（Token）"]')
    const overlap = container.querySelector<HTMLInputElement>('input[aria-label="重叠长度（Token）"]')

    expect(size?.min).toBe('75')
    expect(size?.max).toBe('3000')
    expect(size?.closest('label')?.textContent).toContain('服务端长度说明')
    expect(overlap?.max).toBe('42')
    expect(overlap?.closest('label')?.textContent).toContain('超长细分重叠')
    expect(overlap?.closest('label')?.textContent).toContain('服务端重叠说明')
  })

  it('uses a backend ignored size role even for a normally tunable strategy', () => {
    mocks.strategies = [
      {
        name: 'langchain_recursive',
        available: true,
        size_role: 'ignored',
        overlap_role: 'primary',
        size_note: '服务端内置边界',
      },
    ]
    const { container } = mount()

    expect(container.querySelector('input[type="number"]')).toBeNull()
    expect(container.textContent).toContain('服务端内置边界')
  })

  it('shows dynamic overlap and its backend explanation in the toolbar', () => {
    mocks.strategies = [
      {
        name: 'langchain_recursive',
        available: true,
        overlap_role: 'dynamic',
        overlap_note: '由实际策略决定',
      },
    ]
    const { container } = mount()
    const overlap = container.querySelector('input[aria-label="重叠长度（字符）"]')

    expect(overlap).not.toBeNull()
    expect(overlap?.closest('label')?.title).toBe('由实际策略决定')
  })

  it('allows the backend token size and strict overlap boundaries', () => {
    mocks.context.chunkStrategy = 'langchain_token'
    mocks.context.chunkSize = 50
    const { container, rerender } = mount()
    const size = container.querySelector<HTMLInputElement>('input[aria-label="目标长度（Token）"]')

    expect(size?.min).toBe('50')
    expect(size?.max).toBe('4000')
    expect(container.querySelector<HTMLInputElement>('input[aria-label="重叠长度（Token）"]')?.max).toBe('49')
    mocks.context.chunkSize = 4000
    rerender()
    expect(container.querySelector<HTMLInputElement>('input[aria-label="重叠长度（Token）"]')?.max).toBe('1000')
  })

  it('commits token lengths up to 4000 without truncating to the old frontend limit', () => {
    mocks.context.chunkStrategy = 'langchain_token'
    const { container } = mount()
    const size = container.querySelector<HTMLInputElement>('input[aria-label="目标长度（Token）"]')!

    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(size, '4000')
    act(() => size.dispatchEvent(new Event('input', { bubbles: true })))

    expect(mocks.context.updateSettings).toHaveBeenLastCalledWith({ chunkSize: 4000, chunkOverlap: 200 })
  })

  it('keeps valid overlap when reducing the target size to its minimum', () => {
    mocks.context.chunkStrategy = 'langchain_token'
    const { container } = mount()
    const size = container.querySelector<HTMLInputElement>('input[aria-label="目标长度（Token）"]')!

    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(size, '50')
    act(() => size.dispatchEvent(new Event('input', { bubbles: true })))

    expect(mocks.context.updateSettings).toHaveBeenLastCalledWith({ chunkSize: 50, chunkOverlap: 49 })
  })

  it.each(['toolbar', 'form'] as const)('omits ignored overlap from the %s variant', (variant) => {
    mocks.context.chunkStrategy = 'separator'
    const { container } = mount(variant)

    expect(container.querySelector('input[aria-label="目标长度（字符）"]')).not.toBeNull()
    expect(container.querySelector('input[aria-label="重叠长度（字符）"]')).toBeNull()
    expect(container.textContent).not.toContain('重叠')
  })

  it.each([
    { strategy: 'langchain_recursive', summary: '1000 / 200 字符' },
    { strategy: 'laws_structured', summary: '1000 字符' },
    { strategy: 'separator', summary: '1000 字符' },
    { strategy: 'langchain_token', summary: '1000 / 200 Token' },
  ])('summarizes effective parameters for $strategy', ({ strategy, summary }) => {
    mocks.context.chunkStrategy = strategy
    const { container } = mount()

    expect(container.querySelector('[data-compare-parameters] > button')?.textContent).toContain(summary)
  })

  it('restores the existing overlap draft when switching back to a primary strategy', () => {
    const { container, rerender } = mount()
    mocks.context.chunkStrategy = 'laws_structured'
    rerender()
    expect(container.querySelector('input[aria-label="重叠长度（字符）"]')).toBeNull()

    mocks.context.chunkStrategy = 'langchain_recursive'
    rerender()
    expect(container.querySelector<HTMLInputElement>('input[aria-label="重叠长度（字符）"]')?.value).toBe('200')
  })

  it('keeps the full strategy name available and focuses its selected menu option with ArrowDown', async () => {
    mocks.context.chunkStrategy = 'laws_structured'
    const { container } = mount()
    const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!

    expect(trigger.getAttribute('aria-label')).toBe('选择切块策略，法律/合同/制度（预设）')
    expect(trigger.title).toBe('法律/合同/制度（预设）')
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })

    const menu = document.querySelector('[role="menu"][aria-label="切块策略"]')!
    const selected = menu.querySelector('[role="menuitemradio"][data-strategy="laws_structured"]')
    expect(selected?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(selected)
  })
})
