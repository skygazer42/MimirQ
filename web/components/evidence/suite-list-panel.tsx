'use client'

import { AlertCircle, Plus, RefreshCw, ShieldCheck } from '@/components/icons'

import { Alert, AlertDescription } from '@/components/ui/alert'
import type { EvidenceSuite } from '@/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { LoadingButton } from '@/components/ui/loading-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Checkbox } from '@/components/ui/checkbox'
import { workspaceStyles as ws } from '@/components/ui/operational-workspace'
import { Panel } from '@/components/ui/panel'
import { SearchInput } from '@/components/ui/search-input'

type SuiteListPanelProps = {
  datasetLabel: string
  suiteQuery: string
  onSuiteQueryChange: (value: string) => void
  onRefresh: () => void
  suitesLoading: boolean
  includeArchivedSuites: boolean
  onIncludeArchivedSuitesChange: (value: boolean) => void
  suitesError: string | null
  filteredSuites: EvidenceSuite[]
  selectedSuiteId: string
  onCreateSuite: () => void
  onSelectSuite: (suiteId: string) => void
}

export function SuiteListPanel({
  datasetLabel,
  suiteQuery,
  onSuiteQueryChange,
  onRefresh,
  suitesLoading,
  includeArchivedSuites,
  onIncludeArchivedSuitesChange,
  suitesError,
  filteredSuites,
  selectedSuiteId,
  onCreateSuite,
  onSelectSuite,
}: Readonly<SuiteListPanelProps>) {
  let suitesContent: React.ReactNode
  if (suitesLoading && filteredSuites.length === 0) {
    suitesContent = (
      <div className="space-y-2" aria-label="正在读取证据集">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  } else if (filteredSuites.length) {
    suitesContent = (
      <>
        {filteredSuites.map((suite) => {
          const active = suite.id === selectedSuiteId
          const total = suite.item_counts?.total
          const approved = suite.item_counts?.approved
          const tags = suite.tags
          let tagContent: React.ReactNode = null
          if (tags !== undefined && tags.length > 0) {
            tagContent = (
              <div className="mt-2 flex flex-wrap gap-1">
                {tags.slice(0, 3).map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-xs font-normal">
                    {tag}
                  </Badge>
                ))}
                {tags.length > 3 ? (
                  <span className="text-xs font-normal text-muted-foreground">+{tags.length - 3}</span>
                ) : null}
              </div>
            )
          }

          return (
            <button
              key={suite.id}
              type="button"
              className={ws.directoryRow}
              data-selected={active}
              aria-pressed={active}
              onClick={() => onSelectSuite(suite.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-foreground">{suite.name}</div>
                  {suite.description ? (
                    <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground text-pretty">
                      {suite.description}
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-shrink-0 flex-col items-end gap-1">
                  <span className="text-xs tabular-nums text-muted-foreground">{total ?? '统计未提供'}</span>
                  {approved !== undefined ? (
                    <span className="text-xs tabular-nums text-muted-foreground">已通过 {approved}</span>
                  ) : null}
                </div>
              </div>
              {tagContent}
            </button>
          )
        })}
      </>
    )
  } else if (suitesError !== null) {
    suitesContent = null
  } else {
    suitesContent = (
      <div className="text-xs text-muted-foreground text-pretty">
        {suiteQuery.length > 0 ? '没有匹配的证据集' : '暂无证据集'}
      </div>
    )
  }

  return (
    <Panel variant="seamless" className="border-0 bg-transparent p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />
            证据集
          </div>
          <div className="mt-1 text-xs text-muted-foreground text-pretty">数据集：{datasetLabel}</div>
        </div>
        <Button size="sm" className="gap-2" onClick={onCreateSuite}>
          <Plus className="size-4" aria-hidden="true" />
          新建
        </Button>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <SearchInput value={suiteQuery} onValueChange={onSuiteQueryChange} placeholder="搜索证据集…" />
        <LoadingButton
          loading={suitesLoading}
          variant="outline"
          size="icon"
          aria-label="重新读取证据集"
          className="size-9"
          onClick={onRefresh}
          disabled={suitesLoading}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
        </LoadingButton>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="inline-flex select-none items-center gap-2">
          <Checkbox
            checked={includeArchivedSuites}
            onCheckedChange={(value) => onIncludeArchivedSuitesChange(value === true)}
            aria-label="包含已归档证据集"
          />
          包含已归档
        </div>
        <span className="font-normal tabular-nums">{filteredSuites.length}</span>
      </div>

      {suitesError ? (
        <Alert variant="destructive" className="mt-3">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs text-pretty">{suitesError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="mt-3" aria-busy={suitesLoading}>
        {suitesContent}
      </div>
    </Panel>
  )
}
