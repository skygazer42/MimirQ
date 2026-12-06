// @vitest-environment jsdom

import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { normalizeRerankerProvider } from '@/lib/reranker-provider-options'
import { RagSection } from './rag-section'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ChunkStrategyInfo } from '@/types/processing'

const capabilities = vi.hoisted(() => ({ chunk_strategies: null as ChunkStrategyInfo[] | null }))
vi.mock('@/contexts/pipeline-capabilities-context', () => ({
  usePipelineCapabilities: () => ({ capabilities: capabilities.chunk_strategies === null ? null : capabilities }),
}))

type Rag = React.ComponentProps<typeof RagSection>['rag']
const cleanup: Array<() => void> = []

function ragConfig(extra: Partial<Rag> = {}): Rag {
  return {
    chunk_size: 1000,
    chunk_overlap: 200,
    chunk_min_chars: 30,
    retrieval_top_k: 5,
    similarity_threshold: 0.7,
    default_parser_backend: 'auto',
    default_chunk_strategy: 'recursive',
    bm25_index_enabled: true,
    enable_reranker: false,
    reranker_provider: 'llm',
    reranker_top_n: 20,
    show_image_in_answer: true,
    image_append_max: 3,
    ...extra,
  }
}

function mount(children: React.ReactNode) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const render = (content: React.ReactNode) => act(() => root.render(<TooltipProvider>{content}</TooltipProvider>))
  render(children)
  cleanup.push(() => {
    act(() => root.unmount())
    container.remove()
  })
  return { container, render }
}

function mountRag(extra: Partial<Rag> = {}) {
  const onPatch = vi.fn<(patch: Partial<Rag>) => void>()
  function Harness() {
    const [rag, setRag] = useState(ragConfig(extra))
    return (
      <RagSection
        rag={rag}
        updateRag={(patch) => {
          onPatch(patch)
          setRag((current) => ({ ...current, ...patch }))
        }}
      />
    )
  }
  return { ...mount(<Harness />), onPatch }
}

function field(container: ParentNode, label: string) {
  let node = [...container.querySelectorAll('div,span')].find((item) => item.textContent?.trim() === label)
  while (node && !node.querySelector('input')) node = node.parentElement ?? undefined
  const result = node?.querySelector('input')
  expect(result, label).toBeDefined()
  return result!
}

function fill(input: HTMLInputElement, value: string, parsed?: number) {
  if (input.type === 'number') act(() => input.focus())
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    if (parsed !== undefined) expect(input.valueAsNumber).toBe(parsed)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  if (input.type === 'number') act(() => input.blur())
}

beforeEach(() => {
  capabilities.chunk_strategies = null
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  for (const dispose of cleanup.splice(0).reverse()) dispose()
  document.body.innerHTML = ''
})

describe('persisted RAG settings', () => {
  it('uses token contracts and clamps overlap when lowering the chunk size', () => {
    const view = mountRag({ default_chunk_strategy: 'langchain_token', chunk_size: 400, chunk_overlap: 200 })
    const size = field(view.container, '分块大小')
    const overlap = field(view.container, '分块重叠')
    expect([size.min, size.max, overlap.max]).toEqual(['50', '4000', '399'])
    expect(view.container.textContent).toContain('Token')
    fill(size, '100', 100)
    expect(view.onPatch).toHaveBeenLastCalledWith({ chunk_size: 100, chunk_overlap: 99 })
    expect(overlap.max).toBe('99')
  })

  it('uses live bounds and notes and hides ignored controls without writing settings', () => {
    capabilities.chunk_strategies = [
      {
        name: 'custom',
        available: true,
        size_min: 300,
        size_max: 1200,
        overlap_max: 40,
        size_note: '按记录聚合',
        overlap_note: '仅回退时使用',
      },
    ]
    const view = mountRag({ default_chunk_strategy: 'custom' })
    expect([
      field(view.container, '分块大小').min,
      field(view.container, '分块大小').max,
      field(view.container, '分块重叠').max,
    ]).toEqual(['300', '1200', '40'])
    expect(view.container.textContent).toContain('按记录聚合')
    expect(view.container.textContent).toContain('仅回退时使用')
    const ignored = mountRag({ default_chunk_strategy: 'markdown_hierarchy' })
    capabilities.chunk_strategies = null
    ignored.render(
      <RagSection rag={ragConfig({ default_chunk_strategy: 'markdown_hierarchy' })} updateRag={ignored.onPatch} />,
    )
    expect(ignored.container.querySelector('[aria-label="分块大小"]')).toBeNull()
    expect(ignored.container.querySelector('[aria-label="分块重叠"]')).toBeNull()
    expect(ignored.onPatch).not.toHaveBeenCalled()
  })
  it.each(['ltr', 'xgboost_ltr', 'colbert', 'late_interaction'])(
    'keeps retired %s visible without silently changing the model',
    (provider) => {
      const view = mountRag({ reranker_provider: provider })
      expect(normalizeRerankerProvider(provider)).toBe(
        provider === 'colbert' || provider === 'late_interaction' ? 'colbert' : 'ltr',
      )
      expect(view.container.querySelector('[role="combobox"]')?.textContent).not.toContain('大模型重排')
      expect(view.onPatch).not.toHaveBeenCalled()
    },
  )

  it.each([['aliyun', 'dashscope', '通义千问重排']])(
    'represents the actual persisted %s backend alias',
    (alias, canonical, label) => {
      const view = mountRag({ reranker_provider: alias })
      expect(normalizeRerankerProvider(alias)).toBe(canonical)
      expect(view.container.querySelector('[role="combobox"]')?.textContent).toContain(label)
      expect(view.onPatch).not.toHaveBeenCalled()
    },
  )

  it('preserves unknown raw selection behavior while keeping evaluation fallback policy', () => {
    const view = mountRag({ reranker_provider: 'custom-unknown' })
    expect(normalizeRerankerProvider('custom-unknown')).toBe('llm')
    expect(view.container.querySelector('[role="combobox"]')?.textContent).not.toContain('大模型重排')
    expect(view.onPatch).not.toHaveBeenCalled()
  })

  it.each([
    ['最多附图', 'image_append_max', '1e1', 10],
    ['重排数量', 'reranker_top_n', '3e1', 30],
    ['最小分块长度', 'chunk_min_chars', '4e1', 40],
  ] as const)('reads the full numeric input for %s', (label, key, raw, expected) => {
    const view = mountRag()
    fill(field(view.container, label), raw, expected)
    expect(view.onPatch).toHaveBeenLastCalledWith({ [key]: expected })
  })

  it('keeps explicit false, zero and slider budgets unchanged', () => {
    const view = mountRag()
    const bm25 = view.container.querySelector<HTMLButtonElement>('[aria-label="切换 BM25 检索"]')!
    act(() => bm25.click())
    expect(view.onPatch).toHaveBeenLastCalledWith({ bm25_index_enabled: false })
    fill(field(view.container, '最多附图'), '0', 0)
    expect(view.onPatch).toHaveBeenLastCalledWith({ image_append_max: 0 })
    fill(field(view.container, '最小分块长度'), '0', 0)
    expect(view.onPatch).toHaveBeenLastCalledWith({ chunk_min_chars: 0 })
    const ranges = [...view.container.querySelectorAll<HTMLInputElement>('input[type="range"]')]
    expect(ranges.map((input) => [input.min, input.max, input.getAttribute('step')])).toEqual([
      ['1', '20', null],
      ['0', '1', '0.1'],
      ['100', '4000', '100'],
      ['0', '999', '50'],
    ])
    fill(ranges[1], '0', 0)
    expect(view.onPatch).toHaveBeenLastCalledWith({ similarity_threshold: 0 })
  })

  it('keeps slider fills synchronized with their complete numeric domains', () => {
    const view = mountRag({ retrieval_top_k: 1, similarity_threshold: 0, chunk_size: 100, chunk_overlap: 0 })
    const ranges = [...view.container.querySelectorAll<HTMLInputElement>('input[type="range"]')]
    for (const range of ranges) {
      expect(range.style.getPropertyValue('--range-pct')).toBe('0%')
      fill(range, range.max, Number(range.max))
      expect(range.style.getPropertyValue('--range-pct')).toBe('100%')
    }
  })
})
