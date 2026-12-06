'use client'

import { useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Dataset } from '@/components/icons'
import { DocumentViewerPanel } from '@/components/document-viewer-panel'
import { RetrievePreviewPanel } from '@/components/rag/retrieve-preview-panel'
import { Button } from '@/components/ui/button'
import { WorkspaceNotice } from '@/components/ui/operational-workspace'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useDatasets } from '@/hooks/use-datasets'
import { Link } from '@/i18n/navigation'
import { documentApi } from '@/lib/api/documents'
import styles from '../evaluations.module.css'

export function RetrievalTestTab() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const datasetScope = searchParams.get('dataset')?.trim() || 'all'
  const selectedDatasetId = datasetScope === 'all' ? undefined : datasetScope
  const { datasets, isLoading: datasetsLoading, error: datasetsError, refreshDatasets } = useDatasets()
  const availableDatasetIds = useMemo(() => datasets.map((dataset) => dataset.id), [datasets])
  const statsParams = { dataset_id: selectedDatasetId, lifecycle: 'active' as const, q: undefined }
  const {
    data: stats,
    isLoading: statsLoading,
    error: statsError,
    refetch: refreshStats,
  } = useQuery({
    queryKey: ['documents', 'stats', statsParams],
    queryFn: () => documentApi.stats(statsParams),
  })
  const knowledgeHref = selectedDatasetId
    ? `/knowledge?${new URLSearchParams({ dataset: selectedDatasetId })}`
    : '/knowledge'
  const summary = [
    stats && stats.total > 0 ? `${stats.total.toLocaleString('zh-CN')} 份文档` : null,
    stats && stats.total_chunks > 0 ? `${stats.total_chunks.toLocaleString('zh-CN')} 个分块` : null,
  ].filter(Boolean)
  const selectedDataset = datasets.find((dataset) => dataset.id === selectedDatasetId)
  const scopeLabel = selectedDatasetId ? selectedDataset?.name || selectedDatasetId : '全部数据集'

  function changeDataset(value: string) {
    const url = new URL(window.location.href)
    if (value === 'all') url.searchParams.delete('dataset')
    else url.searchParams.set('dataset', value)
    window.history.replaceState(window.history.state, '', url)
  }

  return (
    <div className={styles.retrievalTab}>
      <div className={styles.retrievalWorkspace}>
        <RetrievePreviewPanel
          selectedDatasetId={selectedDatasetId}
          availableDatasetIds={availableDatasetIds}
          aggregateDocuments={stats?.total}
          aggregateChunks={stats?.total_chunks}
          scopeLoading={datasetsLoading || statsLoading}
          scopeLabel={scopeLabel}
          onGoToDocuments={() => router.push(knowledgeHref)}
          renderScopeBar={(utilities) => (
            <>
              <div className={styles.retrievalScopeBar} aria-label="检索数据集范围">
                <Select value={datasetScope} onValueChange={changeDataset} disabled={datasetsLoading}>
                  <SelectTrigger className={styles.retrievalDatasetTrigger} aria-label="检索数据集">
                    <Dataset aria-hidden="true" />
                    <SelectValue placeholder="全部数据集" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部数据集</SelectItem>
                    {selectedDatasetId && !datasets.some((dataset) => dataset.id === selectedDatasetId) ? (
                      <SelectItem value={selectedDatasetId}>{selectedDatasetId}</SelectItem>
                    ) : null}
                    {datasets.map((dataset) => (
                      <SelectItem key={dataset.id} value={dataset.id}>
                        {dataset.name === '' ? dataset.id : dataset.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {summary.length > 0 ? <p className={styles.retrievalScopeSummary}>{summary.join(' · ')}</p> : null}
                <div className={styles.retrievalUtilities}>
                  {utilities}
                  <Button asChild variant="ghost" className={styles.retrievalDocumentsLink}>
                    <Link href={knowledgeHref}>
                      文档管理
                      <ArrowUpRight aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </div>
              {datasetsError !== null ? (
                <WorkspaceNotice
                  tone="warning"
                  error={datasetsError}
                  fallbackMessage="数据集目录读取失败，当前选择已保留"
                  retry={() => void refreshDatasets()}
                  retryLabel="重新读取数据集目录"
                />
              ) : null}
              {statsError !== null ? (
                <WorkspaceNotice
                  tone="warning"
                  error={statsError}
                  fallbackMessage="文档统计读取失败"
                  retry={() => void refreshStats()}
                  retryLabel="重新读取文档统计"
                />
              ) : null}
            </>
          )}
        />
      </div>
      <DocumentViewerPanel />
    </div>
  )
}
