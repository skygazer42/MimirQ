'use client'

import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Remote } from 'comlink'
import { useParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  Activity,
  FileText,
  Ingestion,
  Loader2,
  MoreHorizontal,
  Network,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
} from '@/components/icons'

import { getGraphLinkEndpointId } from '@/app/graph/graph-page-utils'
import { AppFrame } from '@/components/app-frame'
import { GraphViewer, type GraphViewerRef } from '@/components/graph/graph-viewer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageLoading } from '@/components/ui/page-loading'
import {
  OperationalWorkspace,
  DirectoryWorkspace,
  WorkspaceNotice,
  workspaceStyles as ws,
} from '@/components/ui/operational-workspace'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Panel } from '@/components/ui/panel'
import { Skeleton } from '@/components/ui/skeleton'
import { SplitEmptyStudio } from '@/components/ui/split-empty-studio'
import { useRouter } from '@/i18n/navigation'

import { datasetApi, documentApi, kgApi } from '@/lib/api'
import { formatApiError } from '@/lib/api-errors'
import { getAuthSessionKey, subscribeAuthSession } from '@/lib/auth-storage'
import { reportClientError, reportClientWarning } from '@/lib/client-logging'
import { applyClusterPalette } from '@/lib/graph-cluster-palette'
import type { GraphClusterResult } from '@/lib/graph-clustering'
import type { GraphData } from '@/lib/graph-types'
import { queryKeys } from '@/lib/query-keys'
import { cn, detachPromise } from '@/lib/utils'
import { fetchInitialGraph } from '@/lib/graph-service'
import type { GraphClusteringWorkerApi } from '@/workers/graph-clustering.worker'

import type { Document, KGGraphNode, KGStatsResponse } from '@/types'

type KGExtractionResult = Awaited<ReturnType<typeof kgApi.extract>>

const DOCUMENT_STATUS_LABELS: Record<Document['status'], string> = {
  pending: '等待入库',
  processing: '入库处理中',
  completed: '文档已就绪',
  failed: '入库失败',
  quarantined: '已隔离',
  cancelled: '已取消',
  deleting: '删除中',
}

function limitPositiveInt(raw: unknown, fallback: number, opts?: { min?: number; max?: number }): number {
  const n = Math.floor(Number(raw))
  if (!Number.isFinite(n)) return fallback
  const min = opts?.min ?? 1
  const max = opts?.max ?? 10_000
  return Math.min(max, Math.max(min, n))
}

function primitiveText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return fallback
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const resolvedConcurrency = Math.max(1, Math.floor(concurrency))
  let nextIndex = 0

  async function runOne() {
    for (;;) {
      const current = nextIndex
      nextIndex += 1
      if (current >= items.length) return
      await worker(items[current], current)
    }
  }

  await Promise.all(Array.from({ length: Math.min(resolvedConcurrency, items.length) }, () => runOne()))
}

const DOCS_LOADING_SKELETON_KEYS = ['docs-loading-1', 'docs-loading-2', 'docs-loading-3', 'docs-loading-4']
const SEARCH_RESULTS_SKELETON_KEYS = ['search-loading-1', 'search-loading-2', 'search-loading-3']
const GRAPH_STATS_SKELETON_KEYS = [
  'graph-stat-loading-1',
  'graph-stat-loading-2',
  'graph-stat-loading-3',
  'graph-stat-loading-4',
]
const KG_WORKBENCH_DOCUMENT_PARAMS = {
  skip: 0,
  limit: 100,
  order_by: 'created_at' as const,
  order_dir: 'desc' as const,
}
const EMPTY_DOCS: Document[] = []

function DocsLoadingSkeleton() {
  return (
    <div className="rounded-xl border border-border/60 bg-muted/10 p-3">
      <div className="rounded-lg border border-dashed border-border/60 bg-background/80 p-3">
        <PageLoading
          className="min-h-0 flex-none justify-start"
          message="正在加载文档范围..."
          srMessage="Loading dataset documents"
        />
      </div>
      <div className="mt-3 space-y-2">
        {DOCS_LOADING_SKELETON_KEYS.map((key) => (
          <div
            key={key}
            className="flex items-start gap-3 rounded-lg border border-border/60 bg-background/70 px-3 py-3"
          >
            <Skeleton className="mt-0.5 h-4 w-4 rounded-sm" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
            <Skeleton className="h-7 w-16 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  )
}

function SearchResultsSkeleton() {
  return (
    <div className="rounded-xl border border-border/60 bg-muted/10 p-3">
      <div className="space-y-2">
        {SEARCH_RESULTS_SKELETON_KEYS.map((key) => (
          <div key={key} className="rounded-lg border border-border/60 bg-background/70 px-3 py-3">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="mt-2 h-3 w-2/5" />
          </div>
        ))}
      </div>
    </div>
  )
}

function GraphPreviewSkeleton() {
  return (
    <div className="flex h-full min-h-[520px] items-center justify-center p-6">
      <div className="w-full max-w-3xl p-6">
        <PageLoading
          className="min-h-0 flex-none justify-start"
          message="正在构建图谱预览..."
          srMessage="Loading dataset graph preview"
        />
        <div className="mt-5 flex flex-wrap gap-2">
          {GRAPH_STATS_SKELETON_KEYS.map((key) => (
            <Skeleton key={key} className="h-6 w-24 rounded-full" />
          ))}
        </div>
        <div className="mt-6 grid gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(260px,0.85fr)]">
          <Skeleton className="h-[320px] w-full rounded-xl" />
          <div className="space-y-3">
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-10 w-40 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  )
}

export default function DatasetKGWorkbenchPage() {
  const { id: datasetId } = useParams<{ id: string }>()
  const sessionKey = useSyncExternalStore(subscribeAuthSession, getAuthSessionKey, getAuthSessionKey)
  return <DatasetKGWorkbench key={JSON.stringify([datasetId, sessionKey])} datasetId={datasetId} />
}

function DatasetKGWorkbench({ datasetId }: Readonly<{ datasetId: string }>) {
  const router = useRouter()

  const [pane, setPane] = useState<'directory' | 'detail'>('directory')
  const [extractOpen, setExtractOpen] = useState(false)
  const [graphOptionsOpen, setGraphOptionsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const graphRef = useRef<GraphViewerRef>(null)
  const graphClusteringWorkerRef = useRef<Worker | null>(null)
  const graphClusteringApiRef = useRef<Remote<GraphClusteringWorkerApi> | null>(null)
  const graphClusteringDisabledRef = useRef(false)

  const [activeDocQuery, setActiveDocQuery] = useState('')
  const [docQuery, setDocQuery] = useState('')

  const [selectedDocIds, setSelectedDocIds] = useState<Set<string>>(() => new Set())

  // Step 2: Extract controls
  const [pipelineHash, setPipelineHash] = useState('')
  const [replaceExisting, setReplaceExisting] = useState(true)
  const [pruneOrphans, setPruneOrphans] = useState(false)
  const [bulkMaxDocs, setBulkMaxDocs] = useState(20)
  const [bulkConcurrency, setBulkConcurrency] = useState(3)
  const [extractRunning, setExtractRunning] = useState(false)
  const [singleExtractingDocId, setSingleExtractingDocId] = useState<string | null>(null)
  const extractionRequest = useRef<symbol | null>(null)
  const [extractProgress, setExtractProgress] = useState<{ done: number; total: number } | null>(null)
  const [extractResults, setExtractResults] = useState<
    Record<string, { ok: true; res: KGExtractionResult } | { ok: false; error: string }>
  >({})
  const extractionBusy = extractRunning || singleExtractingDocId !== null
  const extractionActionLabel =
    extractRunning && extractProgress ? `抽取 ${extractProgress.done}/${extractProgress.total}` : '抽取配置'

  useLayoutEffect(
    () => () => {
      extractionRequest.current = null
    },
    [],
  )

  // Step 3: Graph preview
  const [graphLoading, setGraphLoading] = useState(false)
  const [graphData, setGraphData] = useState<GraphData | null>(null)
  const [graphClusters, setGraphClusters] = useState<{ graph: GraphData; result: GraphClusterResult } | null>(null)
  const graphClusterResult = graphClusters !== null && graphClusters.graph === graphData ? graphClusters.result : null
  const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(null)
  const [graphStats, setGraphStats] = useState<KGStatsResponse | null>(null)
  const [graphError, setGraphError] = useState<string | null>(null)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [includeEntityLinks, setIncludeEntityLinks] = useState(true)
  const [includeRelationLinks, setIncludeRelationLinks] = useState(false)
  const [minSharedEvents, setMinSharedEvents] = useState(2)
  const [graphMaxDocs, setGraphMaxDocs] = useState(50)

  // Step 4: Quick search
  const [searchQuery, setSearchQuery] = useState('')
  const [searchKind, setSearchKind] = useState<'all' | 'entity' | 'event'>('entity')
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchResults, setSearchResults] = useState<KGGraphNode[]>([])

  const datasetQuery = useQuery({
    queryKey: queryKeys.datasets.detail(datasetId),
    queryFn: ({ signal }) => datasetApi.get(datasetId, { signal }),
  })
  const documentParams = {
    ...KG_WORKBENCH_DOCUMENT_PARAMS,
    dataset_id: datasetId,
    q: activeDocQuery === '' ? null : activeDocQuery,
  }
  const docsQuery = useQuery({
    queryKey: queryKeys.documents.list(documentParams),
    queryFn: ({ signal }) => documentApi.list(documentParams, { signal }),
  })

  const dataset = datasetQuery.data ?? null
  const docs = docsQuery.data?.items ?? EMPTY_DOCS
  const docsLoading = docsQuery.isLoading || docsQuery.isFetching

  const scopedDocIds = useMemo(() => Array.from(selectedDocIds), [selectedDocIds])
  const trimmedPipelineHash = pipelineHash.trim()
  const effectivePipelineHash = trimmedPipelineHash === '' ? undefined : trimmedPipelineHash
  const previewScope = useMemo(
    () => ({
      datasetId,
      selectedDocIds,
      effectivePipelineHash,
      includeEntityLinks,
      includeRelationLinks,
      minSharedEvents,
      graphMaxDocs,
    }),
    [
      datasetId,
      selectedDocIds,
      effectivePipelineHash,
      includeEntityLinks,
      includeRelationLinks,
      minSharedEvents,
      graphMaxDocs,
    ],
  )
  const previewScopeRef = useRef<typeof previewScope | null>(previewScope)
  useLayoutEffect(() => {
    previewScopeRef.current = previewScope
    setGraphData(null)
    setGraphStats(null)
    setGraphError(null)
    setStatsError(null)
    setGraphLoading(false)
    setSearchResults([])
    setSearchLoading(false)
    return () => {
      previewScopeRef.current = null
    }
  }, [previewScope])

  const graphPreviewData = useMemo(() => {
    if (!graphData) return null
    return applyClusterPalette({
      graphRenderData: graphData,
      paletteSeed: datasetId,
      clusterResult: graphClusterResult,
    })
  }, [datasetId, graphClusterResult, graphData])
  const hasGraphPreview = graphData !== null && graphData.nodes.length > 0

  const selectedNodeDetail = useMemo(() => {
    if (!graphData || !selectedGraphNodeId) return null

    const selectedNode = graphData.nodes.find((node) => node.id === selectedGraphNodeId)
    if (!selectedNode) return null

    const label = selectedNode.label.trim() || selectedGraphNodeId
    const type = primitiveText(selectedNode.meta?.type ?? selectedNode.type).trim() || 'unknown'
    const kind = primitiveText(selectedNode.meta?.kind ?? selectedNode.kind).trim() || 'entity'

    let degree = 0
    for (const link of graphData.links) {
      const source = getGraphLinkEndpointId(link.source)
      const target = getGraphLinkEndpointId(link.target)
      if (source === selectedGraphNodeId || target === selectedGraphNodeId) {
        degree += 1
      }
    }

    const nodeId = selectedNode.id.trim()
    const nodeToCluster = graphClusterResult?.nodeToCluster
    const cluster =
      nodeToCluster !== undefined && Object.hasOwn(nodeToCluster, nodeId) ? nodeToCluster[nodeId] : undefined
    return {
      id: selectedGraphNodeId,
      label,
      type,
      kind,
      degree,
      cluster,
    }
  }, [graphClusterResult, graphData, selectedGraphNodeId])

  useEffect(() => {
    const error = datasetQuery.error || docsQuery.error
    if (!error) return
    reportClientError('Failed to load dataset KG workbench', error)
  }, [datasetQuery.error, docsQuery.error])

  useEffect(() => {
    let cancelled = false

    if (!graphData?.nodes.length) {
      setGraphClusters(null)
      return
    }

    const nodes = graphData.nodes.map((node) => ({ id: node.id, label: node.label }))
    const links = graphData.links.map((link) => ({ source: link.source, target: link.target, label: link.label }))

    const computeOnMainThread = async () => {
      try {
        const { computeConnectedComponents } = await import('@/lib/graph-clustering')
        if (cancelled) return
        const result = computeConnectedComponents({ nodes, links })
        setGraphClusters({ graph: graphData, result })
      } catch (e) {
        if (cancelled) return
        reportClientWarning('Failed to compute dataset graph clusters', e)
        setGraphClusters(null)
      }
    }

    if (graphClusteringDisabledRef.current || typeof Worker === 'undefined') {
      detachPromise(computeOnMainThread())
      return () => {
        cancelled = true
      }
    }

    detachPromise(
      (async () => {
        try {
          let api = graphClusteringApiRef.current
          if (!graphClusteringWorkerRef.current || !api) {
            const { wrap } = await import('comlink')
            if (cancelled) return
            graphClusteringWorkerRef.current = new Worker(
              new URL('../../workers/graph-clustering.worker.ts', import.meta.url),
              { type: 'module' },
            )
            api = wrap<GraphClusteringWorkerApi>(graphClusteringWorkerRef.current)
            graphClusteringApiRef.current = api
          }

          const result = await api.computeConnectedComponents({ nodes, links })
          if (cancelled) return
          setGraphClusters({ graph: graphData, result })
        } catch (e) {
          if (cancelled) return
          reportClientWarning('Dataset graph clustering worker failed; falling back to main thread', e)
          graphClusteringDisabledRef.current = true
          graphClusteringWorkerRef.current?.terminate()
          graphClusteringWorkerRef.current = null
          graphClusteringApiRef.current = null
          detachPromise(computeOnMainThread())
        }
      })(),
    )

    return () => {
      cancelled = true
    }
  }, [graphData])

  useEffect(() => {
    return () => {
      graphClusteringApiRef.current = null
      graphClusteringWorkerRef.current?.terminate()
      graphClusteringWorkerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!graphData?.nodes.length) {
      setSelectedGraphNodeId(null)
      return
    }

    setSelectedGraphNodeId((prev) => {
      if (!prev) return null
      const stillExists = graphData.nodes.some((node) => node.id === prev)
      return stillExists ? prev : null
    })
  }, [graphData])

  const toggleDoc = useCallback((docId: string, checked: boolean) => {
    setSelectedDocIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(docId)
      else next.delete(docId)
      return next
    })
  }, [])

  const selectAllLoaded = useCallback(() => {
    setSelectedDocIds((prev) => {
      const next = new Set(prev)
      docs.forEach((document) => {
        if (document.id) next.add(document.id)
      })
      return next
    })
  }, [docs])

  const clearSelection = useCallback(() => setSelectedDocIds(new Set()), [])

  const extractDocument = useCallback(
    (documentId: string) =>
      kgApi.extract(documentId, {
        pipeline_hash: effectivePipelineHash,
        replace_existing: replaceExisting,
        prune_orphan_entities: pruneOrphans,
      }),
    [effectivePipelineHash, pruneOrphans, replaceExisting],
  )

  const extractOneDoc = useCallback(
    async (docId: string) => {
      const id = docId.trim()
      if (id === '' || extractionRequest.current !== null) return

      const request = Symbol()
      extractionRequest.current = request
      setSingleExtractingDocId(id)
      try {
        const res = await extractDocument(id)
        if (extractionRequest.current !== request) return
        setExtractResults((prev) => ({ ...prev, [id]: { ok: true, res } }))
        toast.success(res.queued ? '已提交图谱抽取任务' : `图谱抽取完成，共 ${res.event_count} 个事件`)
      } catch (e: unknown) {
        if (extractionRequest.current !== request) return
        const msg = formatApiError(e, 'KG 抽取失败')
        setExtractResults((prev) => ({ ...prev, [id]: { ok: false, error: msg } }))
        toast.error(msg)
      } finally {
        if (extractionRequest.current === request) {
          extractionRequest.current = null
          setSingleExtractingDocId(null)
        }
      }
    },
    [extractDocument],
  )

  const extractSelected = useCallback(async () => {
    if (extractionRequest.current !== null) return
    if (scopedDocIds.length === 0) {
      toast.error('请先选择要抽取 KG 的文档')
      return
    }

    const maxDocs = limitPositiveInt(bulkMaxDocs, 20, { min: 1, max: 200 })
    const concurrency = limitPositiveInt(bulkConcurrency, 3, { min: 1, max: 8 })
    const docIds = scopedDocIds.slice(0, maxDocs)

    if (scopedDocIds.length > docIds.length) {
      toast.message(`已限制批量抽取数量：${docIds.length}/${scopedDocIds.length}`)
    }

    const request = Symbol()
    const sessionKey = getAuthSessionKey()
    const isCurrent = () => extractionRequest.current === request && getAuthSessionKey() === sessionKey
    extractionRequest.current = request
    setExtractRunning(true)
    setExtractProgress({ done: 0, total: docIds.length })
    setExtractResults({})

    const nextResults: Record<string, { ok: true; res: KGExtractionResult } | { ok: false; error: string }> = {}

    try {
      await runWithConcurrency(docIds, concurrency, async (docId) => {
        if (!isCurrent()) return
        try {
          const res = await extractDocument(docId)
          nextResults[docId] = { ok: true, res }
        } catch (e: unknown) {
          const msg = formatApiError(e, 'KG 抽取失败')
          nextResults[docId] = { ok: false, error: msg }
        } finally {
          if (isCurrent()) {
            setExtractProgress((prev) => (prev ? { ...prev, done: prev.done + 1 } : prev))
            setExtractResults({ ...nextResults })
          }
        }
      })

      if (!isCurrent()) return
      const results = Object.values(nextResults)
      const okCount = results.filter((result) => result.ok).length
      const queuedCount = results.filter((result) => result.ok && result.res.queued).length
      const failCount = docIds.length - okCount
      const resultLabel = [
        queuedCount > 0 && `已提交 ${queuedCount} 份`,
        okCount > queuedCount && `已完成 ${okCount - queuedCount} 份`,
        failCount > 0 && `${failCount} 份失败`,
      ]
        .filter(Boolean)
        .join('，')
      if (failCount) toast.error(resultLabel)
      else toast.success(resultLabel)
    } finally {
      if (extractionRequest.current === request) {
        extractionRequest.current = null
        setExtractRunning(false)
      }
    }
  }, [bulkConcurrency, bulkMaxDocs, extractDocument, scopedDocIds])

  const loadGraphPreview = useCallback(async () => {
    if (graphLoading) return
    if (scopedDocIds.length === 0) {
      toast.error('请先选择要预览的文档范围')
      return
    }

    const maxDocs = limitPositiveInt(graphMaxDocs, 50, { min: 1, max: 200 })
    const docIds = scopedDocIds.slice(0, maxDocs)
    if (scopedDocIds.length > docIds.length) {
      toast.message(`已限制图预览文档数：${docIds.length}/${scopedDocIds.length}`)
    }

    setGraphLoading(true)
    const requestScope = previewScope
    setGraphError(null)
    setStatsError(null)
    setGraphClusters(null)
    setSelectedGraphNodeId(null)
    try {
      const [graph, stats] = await Promise.all([
        fetchInitialGraph({
          includeEntityLinks,
          includeRelationLinks,
          minSharedEvents: includeRelationLinks ? minSharedEvents : undefined,
          maxEntityLinks: 1000,
          documentIds: docIds,
          pipelineHash: effectivePipelineHash,
        }),
        kgApi.getStats({ document_ids: docIds, pipeline_hash: effectivePipelineHash }).catch((error) => {
          if (previewScopeRef.current === requestScope) setStatsError(formatApiError(error, '图谱统计暂不可用'))
          return null
        }),
      ])

      if (previewScopeRef.current !== requestScope) return
      setGraphData(graph)
      setGraphStats(stats)
    } catch (e: unknown) {
      reportClientError('Failed to load dataset KG graph preview', e)
      if (previewScopeRef.current !== requestScope) return
      setGraphError(formatApiError(e, '加载图预览失败'))
      setGraphData(null)
      setGraphClusters(null)
      setSelectedGraphNodeId(null)
      setGraphStats(null)
    } finally {
      if (previewScopeRef.current === requestScope) setGraphLoading(false)
    }
  }, [
    effectivePipelineHash,
    graphLoading,
    graphMaxDocs,
    includeEntityLinks,
    includeRelationLinks,
    minSharedEvents,
    scopedDocIds,
    previewScope,
  ])

  const scopedGraphUrl = useMemo(() => {
    const maxDocs = limitPositiveInt(graphMaxDocs, 50, { min: 1, max: 200 })
    const docIds = scopedDocIds.slice(0, maxDocs)
    const qs = new URLSearchParams()
    if (docIds.length) qs.set('document_ids', docIds.join(','))
    if (effectivePipelineHash) qs.set('pipeline_hash', effectivePipelineHash)
    const query = qs.toString()
    return query ? `/graph?${query}` : '/graph'
  }, [effectivePipelineHash, graphMaxDocs, scopedDocIds])

  const runQuickSearch = useCallback(async () => {
    const q = searchQuery.trim()
    if (!q) return
    if (searchLoading) return
    if (scopedDocIds.length === 0) {
      toast.error('请先选择文档范围（Scope）')
      return
    }

    const maxDocs = limitPositiveInt(graphMaxDocs, 50, { min: 1, max: 200 })
    const docIds = scopedDocIds.slice(0, maxDocs)

    setSearchLoading(true)
    const requestScope = previewScope
    try {
      const nodes = await kgApi.searchGraphNodes({
        q,
        kind: searchKind,
        limit: 20,
        document_ids: docIds,
        pipeline_hash: effectivePipelineHash,
      })
      if (previewScopeRef.current !== requestScope) return
      setSearchResults(nodes)
      if (nodes.length === 0) {
        toast.message('未找到匹配节点')
      }
    } catch (e: unknown) {
      if (previewScopeRef.current !== requestScope) return
      reportClientError('Dataset KG quick search failed', e)
      toast.error(formatApiError(e, 'KG 搜索失败'))
      setSearchResults([])
    } finally {
      if (previewScopeRef.current === requestScope) setSearchLoading(false)
    }
  }, [effectivePipelineHash, graphMaxDocs, scopedDocIds, searchKind, searchLoading, searchQuery, previewScope])

  const quietEmpty = !docsLoading && !docsQuery.isError && docs.length === 0 && activeDocQuery === ''

  return (
    <AppFrame>
      <OperationalWorkspace
        title="数据集图谱"
        icon="knowledge-graph"
        mode="canvas"
        context={dataset?.name ?? '正在读取数据集…'}
        back={() => router.push('/datasets')}
        actions={
          <>
            {!quietEmpty ? (
              <Button variant="outline" onClick={() => setSearchOpen(true)}>
                <Search />
                搜索节点
              </Button>
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="图谱工具">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setGraphOptionsOpen(true)}>预览参数</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push(`/datasets/${datasetId}/ingestion`)}>
                  入库策略
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => router.push(`/graph/diagnostics?dataset_id=${encodeURIComponent(datasetId)}`)}
                >
                  图谱诊断
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => router.push(`/graph/snapshots?dataset_id=${encodeURIComponent(datasetId)}`)}
                >
                  图谱快照
                </DropdownMenuItem>
                <DropdownMenuItem disabled={docsQuery.isFetching} onSelect={() => detachPromise(docsQuery.refetch())}>
                  重新读取文档
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {!quietEmpty ? (
              <Button
                variant={hasGraphPreview ? 'default' : 'outline'}
                className={cn(!hasGraphPreview && scopedDocIds.length > 0 && 'lg:hidden')}
                onClick={() => setExtractOpen(true)}
              >
                <Sparkles />
                {extractionActionLabel}
              </Button>
            ) : null}
          </>
        }
      >
        {quietEmpty ? (
          <SplitEmptyStudio
            ariaLabel="数据集图谱空状态"
            illustration={<Network />}
            title="当前数据集还没有文档"
            description="先导入并完成文档解析，再选择文档范围执行图谱抽取与预览。"
            actions={
              <>
                <Button
                  className="bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => router.push(`/knowledge/ingestion?datasetId=${datasetId}`)}
                >
                  <Upload className="size-3.5" aria-hidden="true" />
                  去入库操作
                </Button>
                <Button variant="outline" onClick={() => router.push(`/knowledge?dataset=${datasetId}`)}>
                  <FileText className="size-3.5" aria-hidden="true" />
                  前往文档管理
                </Button>
              </>
            }
            stepsHeading="图谱构建步骤"
            steps={[
              {
                index: '01',
                title: '导入并解析文档',
                description: '在入库管理或文档管理上传文件，等待文档达到就绪状态',
              },
              {
                index: '02',
                title: '选择范围并抽取',
                description: '勾选已就绪文档，按需调整抽取配置后提交实体与关系抽取',
              },
              {
                index: '03',
                title: '预览与检索图谱',
                description: '在当前数据集范围预览局部图谱、搜索节点或打开全图探索',
              },
            ]}
            shortcutsHeading="常用入口"
            shortcuts={[
              {
                key: 'ingestion-policy',
                icon: <Ingestion />,
                title: '入库策略',
                description: '查看并配置当前数据集的解析、清洗与图谱抽取规则',
                href: `/datasets/${datasetId}/ingestion`,
              },
              {
                key: 'graph-diagnostics',
                icon: <Activity />,
                title: '图谱诊断',
                description: '检查知识图谱的节点健康度、孤立实体与抽取统计',
                href: `/graph/diagnostics?dataset_id=${encodeURIComponent(datasetId)}`,
              },
            ]}
          />
        ) : (
          <DirectoryWorkspace
            pane={pane}
            onPaneChange={setPane}
            directoryLabel="文档范围"
            detailLabel="图谱预览"
            directory={
              <div className="p-4">
                <Panel variant="seamless" className="space-y-3 border-0 bg-transparent p-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className={ws.sectionTitle}>文档范围</div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:text-foreground"
                        onClick={selectAllLoaded}
                        disabled={docs.length === 0}
                      >
                        全选已加载
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 rounded-md px-2 text-xs text-muted-foreground hover:text-foreground"
                        onClick={clearSelection}
                        disabled={selectedDocIds.size === 0}
                      >
                        清空
                      </Button>
                    </div>
                  </div>

                  <form
                    className="flex items-center gap-1.5"
                    onSubmit={(event) => {
                      event.preventDefault()
                      setActiveDocQuery(docQuery.trim())
                    }}
                  >
                    <div className="relative min-w-0 flex-1">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        aria-label="文档搜索"
                        value={docQuery}
                        onChange={(e) => setDocQuery(e.target.value)}
                        placeholder="按文件名搜索"
                        className="h-9 rounded-md pl-8 pr-2 text-xs sm:h-8"
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      className="h-9 shrink-0 rounded-md px-2.5 text-xs sm:h-8"
                      disabled={docsLoading}
                    >
                      {docsLoading ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" /> : '搜索'}
                    </Button>
                  </form>

                  <div className="max-h-[420px] overflow-y-auto overscroll-contain pr-1 space-y-1">
                    {docsLoading ? (
                      <DocsLoadingSkeleton />
                    ) : docsQuery.isError ? (
                      <WorkspaceNotice
                        placement="floating"
                        tone="warning"
                        title="文档目录读取失败"
                        error={docsQuery.error}
                        fallbackMessage="文档目录读取失败"
                        retry={() => {
                          void docsQuery.refetch()
                        }}
                      />
                    ) : docs.length === 0 ? (
                      <div className="space-y-3 py-5 text-sm text-muted-foreground">
                        <p>没有匹配的文档</p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-md text-xs"
                          onClick={() => {
                            setDocQuery('')
                            setActiveDocQuery('')
                          }}
                        >
                          清除搜索
                        </Button>
                      </div>
                    ) : (
                      docs.map((doc) => {
                        const { id, status } = doc
                        const filename = doc.filename === '' ? id : doc.filename
                        const checked = selectedDocIds.has(id)
                        const isExtracting = singleExtractingDocId === id

                        return (
                          <div
                            key={id}
                            className={cn(
                              'flex flex-col gap-1 border-b border-border/60 px-2 py-2.5 transition-colors',
                              checked ? 'bg-muted' : 'hover:bg-muted/40',
                            )}
                          >
                            <label className="flex min-w-0 cursor-pointer items-center gap-2">
                              <Checkbox
                                aria-label={`选择文档 ${filename}`}
                                checked={checked}
                                onCheckedChange={(value) => toggleDoc(id, value === true)}
                              />
                              <span className="min-w-0 flex-1 truncate text-sm" title={filename}>
                                {filename}
                              </span>
                            </label>
                            <div className="ml-6 flex min-w-0 items-center justify-between gap-2">
                              <span className="text-xs text-muted-foreground">{DOCUMENT_STATUS_LABELS[status]}</span>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-11 rounded-md px-2 gap-1 text-sm sm:h-7 sm:text-xs"
                                disabled={extractionBusy}
                                onClick={() => detachPromise(extractOneDoc(id))}
                              >
                                {isExtracting ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
                                ) : (
                                  <Sparkles className="w-3.5 h-3.5" />
                                )}
                                抽取
                              </Button>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </Panel>
              </div>
            }
          >
            <div className="flex min-h-full flex-col">
              <div className={ws.sectionHeading}>
                <h2 className={ws.sectionTitle}>图谱预览</h2>
                <div className="flex gap-2">
                  {hasGraphPreview ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-md text-xs"
                      disabled={graphLoading}
                      onClick={() => {
                        void loadGraphPreview()
                      }}
                    >
                      {graphLoading ? (
                        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <RefreshCw className="size-3.5" />
                      )}
                      加载图谱
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 rounded-md text-xs"
                    disabled={!scopedDocIds.length}
                    onClick={() => router.push(scopedGraphUrl)}
                  >
                    打开全图
                  </Button>
                </div>
              </div>
              {statsError ? (
                <p role="status" className={ws.muted}>
                  {statsError}
                </p>
              ) : null}
              {selectedNodeDetail ? (
                <Panel variant="seamless" className={ws.section}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold">选中节点</div>
                    {selectedNodeDetail.cluster !== undefined && (
                      <Badge variant="secondary" className="font-mono text-xs">
                        cluster={selectedNodeDetail.cluster}
                      </Badge>
                    )}
                  </div>
                  <div className="grid gap-1 text-xs text-muted-foreground md:grid-cols-2">
                    <div className="truncate">
                      label=<span className="font-medium text-foreground">{selectedNodeDetail.label}</span>
                    </div>
                    <div className="font-mono truncate">id={selectedNodeDetail.id}</div>
                    <div className="font-mono truncate">type={selectedNodeDetail.type}</div>
                    <div className="font-mono truncate">kind={selectedNodeDetail.kind}</div>
                    <div className="font-mono truncate">degree={selectedNodeDetail.degree}</div>
                  </div>
                </Panel>
              ) : null}
              <Panel
                padding="none"
                variant="seamless"
                className="relative min-h-[360px] flex-1 overflow-hidden border-0 bg-transparent"
              >
                {graphData && graphPreviewData && graphData.nodes.length > 0 ? (
                  <GraphViewer
                    ref={graphRef}
                    data={graphPreviewData}
                    onNodeClick={(node) => {
                      const nodeId = node.id.trim()
                      if (!nodeId) return
                      setSelectedGraphNodeId(nodeId)
                    }}
                    selectedNodeId={selectedGraphNodeId}
                    onBackgroundClick={() => setSelectedGraphNodeId(null)}
                  />
                ) : graphLoading ? null : (
                  <div className="flex min-h-[360px] flex-col items-center justify-center px-5 py-10 text-center text-sm">
                    <div className="flex w-full max-w-md flex-col items-center gap-3">
                      {scopedDocIds.length > 0 ? (
                        <p className="text-[13px] text-muted-foreground">当前范围 · {scopedDocIds.length} 份文档</p>
                      ) : null}
                      {graphError ? (
                        <>
                          <h3 className="text-base">图谱读取失败</h3>
                          <div className="w-full text-left">
                            <WorkspaceNotice>{graphError}</WorkspaceNotice>
                          </div>
                        </>
                      ) : graphData ? (
                        <>
                          <h3 className="text-base">当前范围暂无图谱数据</h3>
                          <p className="max-w-sm text-[13px] leading-6 text-muted-foreground">
                            文档就绪后，执行图谱抽取，再重新加载图谱。
                          </p>
                        </>
                      ) : (
                        <p className="leading-6 text-muted-foreground">
                          {docsQuery.isError
                            ? '文档读取失败，请先重试。'
                            : !docsQuery.isLoading && !docs.length
                              ? '当前筛选下没有文档。'
                              : scopedDocIds.length
                                ? '当前文档范围尚未加载图谱。'
                                : '先从目录选择文档，再加载图谱。'}
                        </p>
                      )}
                      {scopedDocIds.length > 0 ? (
                        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                          {graphData ? (
                            <Button className="h-9 rounded-md" onClick={() => setExtractOpen(true)}>
                              <Sparkles className="size-3.5" />
                              {extractRunning ? extractionActionLabel : '执行图谱抽取'}
                            </Button>
                          ) : null}
                          <Button
                            variant={graphData ? 'outline' : 'default'}
                            className="h-9 rounded-md"
                            onClick={() => {
                              void loadGraphPreview()
                            }}
                          >
                            <RefreshCw className="size-3.5" />
                            {graphError ? '重试加载图谱' : graphData ? '重新加载图谱' : '加载图谱'}
                          </Button>
                          {!graphData ? (
                            <Button variant="ghost" className="h-9 rounded-md" onClick={() => setExtractOpen(true)}>
                              {extractionActionLabel}
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}
                {graphLoading ? (
                  <div className="absolute inset-0 z-10 bg-background/80 backdrop-blur-sm">
                    <GraphPreviewSkeleton />
                  </div>
                ) : null}
              </Panel>
            </div>
          </DirectoryWorkspace>
        )}
        <Dialog open={extractOpen} onOpenChange={setExtractOpen}>
          <DialogContent className={ws.dialog}>
            <DialogHeader className={ws.dialogHeader}>
              <DialogTitle>抽取配置</DialogTitle>
              <DialogDescription>当前范围 {scopedDocIds.length} 份文档，结果写入这些文档的图谱。</DialogDescription>
            </DialogHeader>
            <div className={ws.dialogBody}>
              <Panel variant="seamless" className="space-y-3 border-0 bg-transparent p-0">
                <div className="font-semibold">抽取选中文档</div>
                <div className="grid gap-3 grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">流程版本（选填）</Label>
                    <Input
                      aria-label="流程版本"
                      value={pipelineHash}
                      onChange={(e) => setPipelineHash(e.target.value)}
                      placeholder="e.g. 9f8a…"
                      className="h-11 font-mono text-base sm:h-9 sm:text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">最大文档数</Label>
                    <Input
                      aria-label="最大抽取文档数"
                      value={String(bulkMaxDocs)}
                      onChange={(e) => setBulkMaxDocs(limitPositiveInt(e.target.value, 20, { min: 1, max: 200 }))}
                      className="h-11 font-mono text-base sm:h-9 sm:text-xs"
                      inputMode="numeric"
                    />
                  </div>
                  <div className="flex items-center gap-2 col-span-2">
                    <Checkbox
                      aria-label="覆盖已有图谱"
                      checked={replaceExisting}
                      onCheckedChange={(v) => setReplaceExisting(Boolean(v))}
                    />
                    <span className="text-xs">覆盖已有图谱</span>
                    <Checkbox
                      aria-label="清理孤立节点"
                      checked={pruneOrphans}
                      onCheckedChange={(v) => setPruneOrphans(Boolean(v))}
                      className="ml-4"
                    />
                    <span className="text-xs">清理孤立节点</span>
                  </div>
                  <div className="space-y-1 col-span-2">
                    <Label className="text-xs text-muted-foreground">并发数</Label>
                    <Input
                      aria-label="并发数"
                      value={String(bulkConcurrency)}
                      onChange={(e) => setBulkConcurrency(limitPositiveInt(e.target.value, 3, { min: 1, max: 8 }))}
                      className="h-11 font-mono text-base sm:h-9 sm:text-xs"
                      inputMode="numeric"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Button
                    className="gap-2"
                    onClick={() => detachPromise(extractSelected())}
                    disabled={extractionBusy || scopedDocIds.length === 0}
                  >
                    {extractRunning ? (
                      <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    抽取选中文档
                  </Button>
                  {extractProgress ? (
                    <div className="text-xs text-muted-foreground font-mono">
                      {extractProgress.done}/{extractProgress.total}
                    </div>
                  ) : null}
                </div>

                {Object.keys(extractResults).length > 0 ? (
                  <div className="text-xs text-muted-foreground space-y-1">
                    <div className="font-medium text-foreground">最近结果</div>
                    <div className="max-h-[160px] overflow-y-auto overscroll-contain pr-1 space-y-1">
                      {Object.entries(extractResults)
                        .slice(0, 50)
                        .map(([docId, r]) => (
                          <div
                            key={docId}
                            className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2 py-1"
                          >
                            <span className="font-mono text-xs truncate">{docId}</span>
                            {r.ok ? (
                              <Badge variant="outline" className="font-mono text-xs">
                                {r.res.queued ? '已提交' : `${r.res.event_count} 个事件`}
                              </Badge>
                            ) : (
                              <Badge variant="soft" className="font-mono text-xs">
                                fail
                              </Badge>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                ) : null}
              </Panel>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={graphOptionsOpen} onOpenChange={setGraphOptionsOpen}>
          <DialogContent className={ws.dialog}>
            <DialogHeader className={ws.dialogHeader}>
              <DialogTitle>图谱参数</DialogTitle>
              <DialogDescription>调整预览范围和连线。</DialogDescription>
            </DialogHeader>
            <div className={ws.dialogBody}>
              <Panel variant="seamless" className="space-y-3 border-0 bg-transparent p-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold">图谱预览参数</div>
                    <div className="text-xs text-muted-foreground">
                      预览当前范围的知识图谱，按文档上限抽样展示。
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={() => detachPromise(loadGraphPreview())}
                      disabled={graphLoading}
                    >
                      {graphLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                      加载预览
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={() => router.push(scopedGraphUrl)}
                      disabled={scopedDocIds.length === 0}
                    >
                      <Network className="w-4 h-4" />
                      全屏
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-4">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">最大预览文档数</Label>
                    <Input
                      aria-label="最大预览文档数"
                      value={String(graphMaxDocs)}
                      onChange={(e) => setGraphMaxDocs(limitPositiveInt(e.target.value, 50, { min: 1, max: 200 }))}
                      className="h-11 font-mono text-base sm:h-9 sm:text-xs"
                      inputMode="numeric"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-5">
                    <Checkbox
                      aria-label="实体连线"
                      checked={includeEntityLinks}
                      onCheckedChange={(v) => setIncludeEntityLinks(Boolean(v))}
                    />
                    <span className="text-xs">实体连线</span>
                  </div>
                  <div className="flex items-center gap-2 pt-5">
                    <Checkbox
                      aria-label="关系连线"
                      checked={includeRelationLinks}
                      onCheckedChange={(v) => setIncludeRelationLinks(Boolean(v))}
                    />
                    <span className="text-xs">关系连线</span>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">最小共享事件数</Label>
                    <Input
                      aria-label="最小共享事件数"
                      value={String(minSharedEvents)}
                      onChange={(e) => setMinSharedEvents(limitPositiveInt(e.target.value, 2, { min: 1, max: 10 }))}
                      className="h-11 font-mono text-base sm:h-9 sm:text-xs"
                      inputMode="numeric"
                    />
                  </div>
                </div>

                {graphLoading ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {GRAPH_STATS_SKELETON_KEYS.map((key) => (
                      <Skeleton key={key} className="h-6 w-24 rounded-full" />
                    ))}
                  </div>
                ) : graphStats || graphClusterResult ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {graphStats ? (
                      <>
                        <Badge variant="outline" className="font-mono text-xs">
                          entities={graphStats.entities}
                        </Badge>
                        <Badge variant="outline" className="font-mono text-xs">
                          events={graphStats.events}
                        </Badge>
                        <Badge variant="outline" className="font-mono text-xs">
                          links={graphStats.links}
                        </Badge>
                      </>
                    ) : null}
                    {graphClusterResult ? (
                      <>
                        <Badge variant="secondary" className="font-mono text-xs">
                          clusters={graphClusterResult.clusterCount}
                        </Badge>
                        <Badge variant="secondary" className="font-mono text-xs">
                          maxCluster={graphClusterResult.clusterSizes[0] ?? 0}
                        </Badge>
                      </>
                    ) : null}
                  </div>
                ) : null}
              </Panel>
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogContent className={ws.dialog}>
            <DialogHeader className={ws.dialogHeader}>
              <DialogTitle>搜索节点</DialogTitle>
              <DialogDescription>在当前文档范围搜索实体或事件。</DialogDescription>
            </DialogHeader>
            <div className={ws.dialogBody}>
              <Panel variant="seamless" className="space-y-3 border-0 bg-transparent p-0">
                <div className="font-semibold">搜索图谱节点</div>
                <div className="grid gap-2 grid-cols-[1fr_110px]">
                  <Input
                    value={searchQuery}
                    aria-label="搜索图谱节点"
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索实体或事件"
                    className="h-11 sm:h-9"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') detachPromise(runQuickSearch())
                    }}
                  />
                  <Button
                    variant="outline"
                    className="gap-2"
                    onClick={() => detachPromise(runQuickSearch())}
                    disabled={searchLoading}
                  >
                    {searchLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    搜索
                  </Button>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>kind:</span>
                  <Button
                    variant={searchKind === 'entity' ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={() => setSearchKind('entity')}
                  >
                    entity
                  </Button>
                  <Button
                    variant={searchKind === 'event' ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={() => setSearchKind('event')}
                  >
                    event
                  </Button>
                  <Button
                    variant={searchKind === 'all' ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={() => setSearchKind('all')}
                  >
                    all
                  </Button>
                </div>

                {searchLoading ? (
                  <SearchResultsSkeleton />
                ) : searchResults.length > 0 ? (
                  <div className="max-h-[220px] overflow-y-auto overscroll-contain pr-1 space-y-1">
                    {searchResults.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className="w-full text-left rounded-lg border border-border/60 px-2 py-2 hover:bg-muted/40 transition-colors"
                        onClick={() => {
                          const nodeId = n.id
                          if (graphPreviewData?.nodes.some((node) => node.id === nodeId) !== true) {
                            toast.info('当前图谱没有载入此节点。扩大预览范围后可定位。')
                            return
                          }
                          setSearchOpen(false)
                          setPane('detail')
                          setSelectedGraphNodeId(nodeId)
                          graphRef.current?.focusNode(nodeId)
                        }}
                      >
                        <div className="text-xs font-medium truncate">{n.label === '' ? n.id : n.label}</div>
                        <div className="text-xs text-muted-foreground font-mono truncate">{n.id}</div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground">输入关键词后点击搜索。</div>
                )}
              </Panel>
            </div>
          </DialogContent>
        </Dialog>
      </OperationalWorkspace>
    </AppFrame>
  )
}
