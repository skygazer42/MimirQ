'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EvidenceRetrieveRequest } from '@/types'
import type { OpenApiSchema } from '@/types/backend'
import { ragApi } from '@/lib/api'
import { formatApiError } from '@/lib/api-errors'
import { retrievalPreviewCitationsSchema, type RetrievePreviewCitation } from '@/lib/citations'

type ChatRAGConfig = OpenApiSchema<'ChatRAGConfig'>
export type RetrievalModeOverride = 'default' | 'hybrid' | 'vector' | 'keyword'
export type TriStateOverride = 'default' | 'on' | 'off'
export type RetrievalOverrides = {
  retrievalMode: RetrievalModeOverride
  topK: string
  scoreThreshold: string
  reranker: TriStateOverride
  useGraph: TriStateOverride
}

const DEFAULT_OVERRIDES: RetrievalOverrides = {
  retrievalMode: 'default',
  topK: '',
  scoreThreshold: '',
  reranker: 'default',
  useGraph: 'default',
}

export function buildRetrieveRagConfig(overrides: RetrievalOverrides): Partial<ChatRAGConfig> {
  const config: Partial<ChatRAGConfig> = {}
  if (overrides.retrievalMode !== 'default') config.retrieval_mode = overrides.retrievalMode
  const topK = Number(overrides.topK)
  if (overrides.topK !== '' && Number.isInteger(topK) && topK >= 1 && topK <= 50) config.top_k = topK
  const threshold = Number(overrides.scoreThreshold)
  if (overrides.scoreThreshold.trim() !== '' && threshold >= 0 && threshold <= 1) config.score_threshold = threshold
  if (overrides.reranker !== 'default') config.enable_reranker = overrides.reranker === 'on'
  if (overrides.useGraph !== 'default') config.use_graph = overrides.useGraph === 'on'
  return config
}

function summarizeOverrides(config: Partial<ChatRAGConfig>): string | null {
  const modes: Record<string, string> = { hybrid: '混合', vector: '向量', keyword: '全文' }
  return (
    [
      config.retrieval_mode === undefined ? null : modes[config.retrieval_mode],
      config.top_k === undefined ? null : `Top ${config.top_k}`,
      config.score_threshold === undefined ? null : `阈值 ${config.score_threshold}`,
      config.enable_reranker === undefined ? null : `重排${config.enable_reranker ? '开' : '关'}`,
      config.use_graph === undefined ? null : `图谱${config.use_graph ? '开' : '关'}`,
    ]
      .filter(Boolean)
      .join(' · ') || null
  )
}

export type RetrievalRun = {
  id: number
  scopeKey: string
  query: string
  queryForRetrieval: string
  hits: RetrievePreviewCitation[]
  timestamp: number
  durationMs: number
  appliedSummary: string | null
  overrides: RetrievalOverrides
}

export function buildRetrieveDatasetScope(
  selectedDatasetId: string | null | undefined,
  availableDatasetIds: readonly string[],
): Pick<EvidenceRetrieveRequest, 'dataset_id' | 'dataset_ids'> {
  const selected = selectedDatasetId?.trim()
  if (selected !== undefined && selected !== '') return { dataset_id: selected }
  const ids = [...new Set(availableDatasetIds.map((id) => id.trim()).filter((id) => id !== ''))]
  return ids.length > 0 ? { dataset_ids: ids } : {}
}

type PreviewState = { scopeKey: string; run: RetrievalRun | null; isSearching: boolean; error: string | null }
const EMPTY_DATASET_IDS: readonly string[] = []
const RETRIEVAL_SCOPE_MAX_DATASET_IDS = 80

export function useRetrievalPreview(
  selectedDatasetId: string | null | undefined,
  availableDatasetIds = EMPTY_DATASET_IDS,
) {
  const scope = useMemo(
    () => buildRetrieveDatasetScope(selectedDatasetId, availableDatasetIds),
    [selectedDatasetId, availableDatasetIds],
  )
  const scopeKey = JSON.stringify(scope.dataset_id ?? [...(scope.dataset_ids ?? [])].sort())
  const [draft, setDraft] = useState('')
  const [overrides, setOverrides] = useState<RetrievalOverrides>(DEFAULT_OVERRIDES)
  const ragConfig = useMemo(() => buildRetrieveRagConfig(overrides), [overrides])
  const overrideCount = Object.values(overrides).filter((value) => value !== 'default' && value !== '').length
  const overrideError =
    overrides.topK !== '' && ragConfig.top_k === undefined
      ? 'Top K 需为 1–50 的整数'
      : overrides.scoreThreshold !== '' && ragConfig.score_threshold === undefined
        ? '相似度阈值需在 0–1 之间'
        : null
  const [history, setHistory] = useState<RetrievalRun[]>([])
  const [state, setState] = useState<PreviewState>({ scopeKey, run: null, isSearching: false, error: null })
  const runSequenceRef = useRef(0)
  const activeRequestRef = useRef<AbortController | null>(null)
  const view = state.scopeKey === scopeKey ? state : { scopeKey, run: null, isSearching: false, error: null }
  const hasScope = scope.dataset_id !== undefined || scope.dataset_ids !== undefined
  const scopeError =
    scope.dataset_ids !== undefined && scope.dataset_ids.length > RETRIEVAL_SCOPE_MAX_DATASET_IDS
      ? `每次检索最多支持 ${RETRIEVAL_SCOPE_MAX_DATASET_IDS} 个数据集。请选择一个数据集。`
      : null

  useEffect(() => {
    setState((previous) =>
      previous.scopeKey === scopeKey ? previous : { scopeKey, run: null, isSearching: false, error: null },
    )
    return () => {
      activeRequestRef.current?.abort()
      activeRequestRef.current = null
    }
  }, [scopeKey])

  const search = useCallback(async () => {
    const query = draft.trim()
    if (query === '' || scopeError !== null || overrideError !== null || activeRequestRef.current !== null) return
    if (!hasScope) return
    const request = new AbortController()
    activeRequestRef.current = request
    const startedAt = Date.now()
    setState({ scopeKey, run: null, isSearching: true, error: null })
    try {
      const response = await ragApi.retrieveEvidence(
        {
          query,
          ...scope,
          // An explicit empty config inherits saved defaults instead of the omitted-field recall50 profile.
          rag_config: ragConfig,
        },
        { signal: request.signal },
      )
      if (activeRequestRef.current !== request) return
      const run: RetrievalRun = {
        id: ++runSequenceRef.current,
        scopeKey,
        query,
        queryForRetrieval: response.query_for_retrieval,
        hits: retrievalPreviewCitationsSchema.parse(response.citations),
        timestamp: Date.now(),
        durationMs: Date.now() - startedAt,
        appliedSummary: summarizeOverrides(ragConfig),
        overrides,
      }
      setState({ scopeKey, run, isSearching: false, error: null })
      setHistory((previous) =>
        [
          run,
          ...previous.filter(
            (item) => item.scopeKey !== scopeKey || item.query !== query || item.appliedSummary !== run.appliedSummary,
          ),
        ].slice(0, 30),
      )
    } catch (error) {
      if (activeRequestRef.current !== request) return
      setState({ scopeKey, run: null, isSearching: false, error: formatApiError(error, '检索失败，请重试。') })
    } finally {
      if (activeRequestRef.current === request) activeRequestRef.current = null
    }
  }, [draft, hasScope, scope, scopeError, scopeKey, overrideError, overrides, ragConfig])

  const restore = useCallback(
    (run: RetrievalRun) => {
      if (run.scopeKey !== scopeKey || activeRequestRef.current !== null) return
      setDraft(run.query)
      setOverrides(run.overrides)
      setState({ scopeKey, run, isSearching: false, error: null })
    },
    [scopeKey],
  )

  return {
    draft,
    setDraft,
    overrides,
    setOverrides,
    resetOverrides: () => setOverrides(DEFAULT_OVERRIDES),
    overrideCount,
    overrideError,
    search,
    restore,
    hasScope,
    scopeError,
    run: view.run,
    isSearching: view.isSearching,
    error: view.error,
    history: history.filter((item) => item.scopeKey === scopeKey),
    clearHistory: () => setHistory((previous) => previous.filter((item) => item.scopeKey !== scopeKey)),
  }
}
