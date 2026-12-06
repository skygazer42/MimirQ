// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@/test/hook-harness'
import type { EvidenceRetrieveResponse } from '@/types'

const api = vi.hoisted(() => ({ retrieve: vi.fn() }))
vi.mock('@/lib/api', () => ({ ragApi: { retrieveEvidence: api.retrieve } }))
import {
  buildRetrieveDatasetScope,
  buildRetrieveRagConfig,
  useRetrievalPreview,
  type RetrievalOverrides,
} from './use-retrieval-preview'

const defaults: RetrievalOverrides = {
  retrievalMode: 'default',
  topK: '',
  scoreThreshold: '',
  reranker: 'default',
  useGraph: 'default',
}

describe('retrieval parameter overrides', () => {
  it('leaves every runtime default untouched', () => {
    expect(buildRetrieveRagConfig(defaults)).toEqual({})
  })

  it('maps explicit controls to real ChatRAGConfig fields, including false and zero', () => {
    expect(
      buildRetrieveRagConfig({
        retrievalMode: 'hybrid',
        topK: '8',
        scoreThreshold: '0.65',
        reranker: 'on',
        useGraph: 'off',
      }),
    ).toEqual({
      retrieval_mode: 'hybrid',
      top_k: 8,
      score_threshold: 0.65,
      enable_reranker: true,
      use_graph: false,
    })
    expect(
      buildRetrieveRagConfig({
        ...defaults,
        retrievalMode: 'keyword',
        scoreThreshold: '0',
        reranker: 'off',
        useGraph: 'on',
      }),
    ).toEqual({
      retrieval_mode: 'keyword',
      score_threshold: 0,
      enable_reranker: false,
      use_graph: true,
    })
    expect(buildRetrieveRagConfig({ ...defaults, retrievalMode: 'vector' })).toEqual({ retrieval_mode: 'vector' })
  })

  it.each(['0', '51', '-1', '1.5', 'NaN', 'Infinity', 'not a number'])('does not send invalid Top K %s', (topK) => {
    expect(buildRetrieveRagConfig({ ...defaults, topK })).toEqual({})
  })

  it.each(['-0.1', '1.01', 'NaN', 'Infinity', ' ', 'not a number'])(
    'does not send invalid threshold %s',
    (scoreThreshold) => {
      expect(buildRetrieveRagConfig({ ...defaults, scoreThreshold })).toEqual({})
    },
  )

  it.each([
    ['1', '0'],
    ['50', '1'],
  ])('accepts numeric boundaries %s / %s', (topK, scoreThreshold) => {
    expect(buildRetrieveRagConfig({ ...defaults, topK, scoreThreshold })).toEqual({
      top_k: Number(topK),
      score_threshold: Number(scoreThreshold),
    })
  })
})

const response = (text = '文档正文'): EvidenceRetrieveResponse => ({
  schema: 'mimirq.evidence.v1',
  query_for_retrieval: '实际检索问题',
  has_evidence: true,
  abstain_triggered: false,
  citations: [{ document_id: 'doc-1', chunk_id: 'chunk-1', chunk_content: text }],
})
const hooks: Array<{ unmount: () => void }> = []
function open(scope: () => string | undefined = () => 'team-a', ids: readonly string[] = ['team-a']) {
  const hook = renderHook(() => useRetrievalPreview(scope(), ids))
  hooks.push(hook)
  return hook
}

describe('retrieval console requests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.retrieve.mockResolvedValue(response())
  })
  afterEach(() => {
    hooks.splice(0).forEach((hook) => hook.unmount())
  })

  it('uses the chosen dataset or deduplicated accessible scope', () => {
    expect(buildRetrieveDatasetScope(' team-a ', ['team-b'])).toEqual({ dataset_id: 'team-a' })
    expect(buildRetrieveDatasetScope(null, [' team-a ', '', 'team-a', 'team-b'])).toEqual({
      dataset_ids: ['team-a', 'team-b'],
    })
    expect(buildRetrieveDatasetScope(undefined, [])).toEqual({})
  })

  it('keeps an unavailable dataset scope as guidance rather than a retrieval failure', async () => {
    const hook = open(() => undefined, [])
    act(() => hook.result.current.setDraft('权限'))

    await act(async () => {
      await hook.result.current.search()
    })

    expect(hook.result.current.hasScope).toBe(false)
    expect(hook.result.current.error).toBeNull()
    expect(hook.result.current.isSearching).toBe(false)
    expect(api.retrieve).not.toHaveBeenCalled()
  })

  it('inherits saved settings without diagnostic profile or frontend parameter overrides', async () => {
    const hook = open(() => undefined, ['team-a', 'team-b'])
    act(() => hook.result.current.setDraft('  如何管理权限？  '))
    await act(async () => {
      await hook.result.current.search()
    })
    expect(api.retrieve).toHaveBeenCalledExactlyOnceWith(
      { query: '如何管理权限？', dataset_ids: ['team-a', 'team-b'], rag_config: {} },
      { signal: expect.any(AbortSignal) },
    )
    expect(hook.result.current.run?.hits).toHaveLength(1)
    expect(hook.result.current.history).toHaveLength(1)
    expect(hook.result.current.run?.queryForRetrieval).toBe('实际检索问题')
    expect(hook.result.current.run?.appliedSummary).toBeNull()
    expect(hook.result.current.overrideCount).toBe(0)
  })

  it('submits explicit overrides and preserves a run snapshot while controls change', async () => {
    const hook = open()
    const overrides: RetrievalOverrides = {
      retrievalMode: 'hybrid',
      topK: '8',
      scoreThreshold: '0.65',
      reranker: 'on',
      useGraph: 'off',
    }
    act(() => {
      hook.result.current.setDraft('权限')
      hook.result.current.setOverrides(overrides)
    })
    expect(hook.result.current.overrideCount).toBe(5)
    await act(async () => {
      await hook.result.current.search()
    })
    expect(api.retrieve.mock.calls[0][0].rag_config).toEqual(buildRetrieveRagConfig(overrides))
    const first = hook.result.current.run!
    expect(first.appliedSummary).toBe('混合 · Top 8 · 阈值 0.65 · 重排开 · 图谱关')
    act(() => hook.result.current.resetOverrides())
    expect(hook.result.current.overrides).toEqual(defaults)
    expect(hook.result.current.run?.appliedSummary).toBe(first.appliedSummary)
    await act(async () => {
      await hook.result.current.search()
    })
    expect(hook.result.current.history).toHaveLength(2)
    act(() => hook.result.current.restore(first))
    expect(hook.result.current.overrides).toEqual(overrides)
    expect(hook.result.current.run).toEqual(first)
  })

  it.each([{ topK: '51' }, { topK: '1.5' }, { scoreThreshold: '1.1' }, { scoreThreshold: ' ' }])(
    'blocks an invalid override %o and recovers after reset',
    async (invalid) => {
      const hook = open()
      act(() => {
        hook.result.current.setDraft('权限')
        hook.result.current.setOverrides({ ...defaults, ...invalid })
      })
      expect(hook.result.current.overrideError).not.toBeNull()
      expect(hook.result.current.overrideCount).toBe(1)
      await act(async () => {
        await hook.result.current.search()
      })
      expect(api.retrieve).not.toHaveBeenCalled()
      expect(hook.result.current.history).toHaveLength(0)
      act(() => hook.result.current.resetOverrides())
      expect(hook.result.current.overrideError).toBeNull()
      await act(async () => {
        await hook.result.current.search()
      })
      expect(api.retrieve).toHaveBeenCalledTimes(1)
    },
  )

  it('keeps the submitted parameter summary when controls change during a request', async () => {
    const hook = open()
    let release!: (value: EvidenceRetrieveResponse) => void
    api.retrieve.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve
      }),
    )
    act(() => {
      hook.result.current.setDraft('权限')
      hook.result.current.setOverrides({ ...defaults, topK: '8' })
    })
    let pending!: Promise<void>
    act(() => {
      pending = hook.result.current.search()
    })
    act(() => hook.result.current.setOverrides({ ...defaults, topK: '10' }))
    await act(async () => {
      release(response())
      await pending
    })
    expect(hook.result.current.run?.appliedSummary).toBe('Top 8')
    expect(api.retrieve.mock.calls[0][0].rag_config).toEqual({ top_k: 8 })
  })

  it('blocks empty and duplicate submissions while keeping an editable draft', async () => {
    const hook = open()
    await act(async () => {
      await hook.result.current.search()
    })
    expect(api.retrieve).not.toHaveBeenCalled()
    let release!: (value: EvidenceRetrieveResponse) => void
    api.retrieve.mockReturnValue(
      new Promise((resolve) => {
        release = resolve
      }),
    )
    act(() => hook.result.current.setDraft('权限'))
    let pending!: Promise<void>
    act(() => {
      pending = hook.result.current.search()
      void hook.result.current.search()
    })
    expect(api.retrieve).toHaveBeenCalledTimes(1)
    expect(hook.result.current.isSearching).toBe(true)
    act(() => hook.result.current.setDraft('新的问题'))
    await act(async () => {
      release(response())
      await pending
    })
    expect(hook.result.current.draft).toBe('新的问题')
    expect(hook.result.current.run?.query).toBe('权限')
  })

  it('ignores late responses after scope changes and preserves the question', async () => {
    let scope = 'team-a'
    const hook = open(() => scope)
    let release!: (value: EvidenceRetrieveResponse) => void
    api.retrieve.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve
      }),
    )
    act(() => hook.result.current.setDraft('权限'))
    let pending!: Promise<void>
    act(() => {
      pending = hook.result.current.search()
    })
    const request = api.retrieve.mock.calls[0][1]
    scope = 'team-b'
    hook.rerender()
    expect(request.signal.aborted).toBe(true)
    expect(hook.result.current.isSearching).toBe(false)
    expect(hook.result.current.run).toBeNull()
    await act(async () => {
      release(response('旧范围'))
      await pending
    })
    expect(hook.result.current.run).toBeNull()
    expect(hook.result.current.history).toHaveLength(0)
    expect(hook.result.current.draft).toBe('权限')
    await act(async () => {
      await hook.result.current.search()
    })
    expect(api.retrieve).toHaveBeenLastCalledWith(
      { query: '权限', dataset_id: 'team-b', rag_config: {} },
      { signal: expect.any(AbortSignal) },
    )
  })

  it('retains the failed question for retry and does not fabricate history', async () => {
    const hook = open()
    api.retrieve.mockRejectedValueOnce(new Error('temporarily unavailable'))
    act(() => hook.result.current.setDraft('权限'))
    await act(async () => {
      await hook.result.current.search()
    })
    expect(hook.result.current.error).toContain('temporarily unavailable')
    expect(hook.result.current.draft).toBe('权限')
    expect(hook.result.current.history).toHaveLength(0)
    await act(async () => {
      await hook.result.current.search()
    })
    expect(hook.result.current.error).toBeNull()
    expect(hook.result.current.history).toHaveLength(1)
  })

  it('restores real runs without a new request and can clear history while reading', async () => {
    const hook = open()
    act(() => hook.result.current.setDraft('第一个问题'))
    await act(async () => {
      await hook.result.current.search()
    })
    const first = hook.result.current.run!
    act(() => hook.result.current.setDraft('第二个问题'))
    await act(async () => {
      await hook.result.current.search()
    })
    act(() => hook.result.current.restore(first))
    expect(api.retrieve).toHaveBeenCalledTimes(2)
    expect(hook.result.current.draft).toBe('第一个问题')
    expect(hook.result.current.run).toEqual(first)
    act(() => hook.result.current.clearHistory())
    expect(hook.result.current.history).toHaveLength(0)
    expect(hook.result.current.run).toEqual(first)
  })
})
