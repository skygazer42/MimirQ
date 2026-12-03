'use client'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { AlertCircle } from '@/components/icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toTrimmedPrimitiveString } from '@/lib/primitive-text'
import { cn } from '@/lib/utils'
import type { KGEntityAliasItem, KGEntityDetailResponse, KGEntityMergePreviewResponse, KGGraphNode } from '@/types'

import type { GraphNodeLike } from '../graph-page-utils'

type GraphDeleteNodeTarget = {
  id: string
  label: string
}

type GraphActionDialogsProps = Readonly<{
  deleteNodeOpen: boolean
  deleteNodeTarget: GraphDeleteNodeTarget | null
  onDeleteNodeOpenChange: (open: boolean) => void
  onConfirmDeleteNode: () => void

  aliasDeleteTarget: KGEntityAliasItem | null
  aliasSaving: boolean
  onAliasDeleteOpenChange: (open: boolean) => void
  onConfirmDeleteAlias: () => void

  mergeOpen: boolean
  onMergeOpenChange: (open: boolean) => void
  mergeSearch: string
  onMergeSearchChange: (value: string) => void
  mergeSearchLoading: boolean
  mergeSearchError: string | null
  mergeSearchResults: KGGraphNode[]
  mergeTarget: KGGraphNode | null
  mergePreview: KGEntityMergePreviewResponse | null
  mergePreviewLoading: boolean
  mergeError: string | null
  mergeConfirmOpen: boolean
  onMergeConfirmOpenChange: (open: boolean) => void
  mergeSubmitting: boolean
  onSelectMergeTarget: (node: KGGraphNode) => void
  onContinueMerge: () => void
  onSubmitMerge: () => void

  splitOpen: boolean
  onSplitOpenChange: (open: boolean) => void
  splitNameDraft: string
  onSplitNameDraftChange: (value: string) => void
  splitSelectedEventIds: Set<string>
  splitSubmitting: boolean
  splitError: string | null
  splitEvents: KGEntityDetailResponse['events']
  onToggleSplitEvent: (eventId: string, checked: boolean) => void
  onSubmitSplit: () => void

  connectLabelOpen: boolean
  onConnectLabelOpenChange: (open: boolean) => void
  connectSourceNode: GraphNodeLike | null
  connectTargetNode: GraphNodeLike | null
  connectLabelDraft: string
  onConnectLabelDraftChange: (value: string) => void
  onConfirmConnectionLabel: () => void
}>

export function GraphActionDialogs({
  deleteNodeOpen,
  deleteNodeTarget,
  onDeleteNodeOpenChange,
  onConfirmDeleteNode,
  aliasDeleteTarget,
  aliasSaving,
  onAliasDeleteOpenChange,
  onConfirmDeleteAlias,
  mergeOpen,
  onMergeOpenChange,
  mergeSearch,
  onMergeSearchChange,
  mergeSearchLoading,
  mergeSearchError,
  mergeSearchResults,
  mergeTarget,
  mergePreview,
  mergePreviewLoading,
  mergeError,
  mergeConfirmOpen,
  onMergeConfirmOpenChange,
  mergeSubmitting,
  onSelectMergeTarget,
  onContinueMerge,
  onSubmitMerge,
  splitOpen,
  onSplitOpenChange,
  splitNameDraft,
  onSplitNameDraftChange,
  splitSelectedEventIds,
  splitSubmitting,
  splitError,
  splitEvents,
  onToggleSplitEvent,
  onSubmitSplit,
  connectLabelOpen,
  onConnectLabelOpenChange,
  connectSourceNode,
  connectTargetNode,
  connectLabelDraft,
  onConnectLabelDraftChange,
  onConfirmConnectionLabel,
}: GraphActionDialogsProps) {
  let mergeSearchContent: React.ReactNode
  if (mergeSearchLoading) {
    mergeSearchContent = <div className="text-xs text-muted-foreground">Searching…</div>
  } else if (mergeSearchError !== null) {
    mergeSearchContent = (
      <Alert variant="destructive">
        <AlertCircle className="size-4" />
        <AlertDescription className="text-xs break-words">{mergeSearchError}</AlertDescription>
      </Alert>
    )
  } else if (mergeSearch.trim().length < 2) {
    mergeSearchContent = <div className="text-xs text-muted-foreground">输入至少 2 个字符开始搜索</div>
  } else if (mergeSearchResults.length === 0) {
    mergeSearchContent = <div className="text-xs text-muted-foreground">未找到匹配实体</div>
  } else {
    mergeSearchContent = (
      <div className="space-y-1">
        {mergeSearchResults.map((node) => (
          <button
            key={node.id}
            type="button"
            onClick={() => onSelectMergeTarget(node)}
            className={cn(
              'w-full text-left rounded-lg border border-border bg-background/60 px-3 py-2 text-xs hover:bg-background transition-colors',
              mergeTarget?.id === node.id && 'ring-2 ring-primary/20 border-primary/30',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">{node.label === '' ? node.id : node.label}</span>
              <span className="text-muted-foreground font-mono">{node.id.slice(0, 8)}</span>
            </div>
          </button>
        ))}
      </div>
    )
  }

  let mergePreviewContent: React.ReactNode = null
  if (mergeTarget) {
    let mergePreviewDetails: React.ReactNode = null
    if (mergePreviewLoading) {
      mergePreviewDetails = <div className="text-xs text-muted-foreground">Loading preview…</div>
    } else if (mergePreview) {
      mergePreviewDetails = (
        <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
          <div>source edges: {toTrimmedPrimitiveString(mergePreview.stats?.source_event_entity_edges, '—')}</div>
          <div>overlap: {toTrimmedPrimitiveString(mergePreview.stats?.overlap_events, '—')}</div>
          <div>relations: {toTrimmedPrimitiveString(mergePreview.stats?.source_relations, '—')}</div>
          <div>self removed: {toTrimmedPrimitiveString(mergePreview.stats?.self_relations_removed, '—')}</div>
        </div>
      )
    }

    mergePreviewContent = (
      <div className="rounded-xl border border-border bg-muted p-3 space-y-2">
        <div className="text-[11px] font-medium text-muted-foreground">Preview</div>
        <div className="text-xs text-foreground truncate" title={mergeTarget.label}>
          Target: {mergeTarget.label === '' ? mergeTarget.id : mergeTarget.label}
        </div>
        {mergePreviewDetails}
      </div>
    )
  }

  return (
    <>
      <AlertDialog open={deleteNodeOpen && deleteNodeTarget !== null} onOpenChange={onDeleteNodeOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除节点？</AlertDialogTitle>
            <AlertDialogDescription>
              你将删除节点 <span className="font-mono">{deleteNodeTarget?.label}</span> 及其所有连线。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirmDeleteNode}>删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={aliasDeleteTarget !== null} onOpenChange={onAliasDeleteOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除 alias？</AlertDialogTitle>
            <AlertDialogDescription>
              你将删除 alias <span className="font-mono">{aliasDeleteTarget?.alias}</span>
              。此操作可通过重新添加恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={aliasSaving}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                onConfirmDeleteAlias()
              }}
              disabled={aliasSaving}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={mergeOpen} onOpenChange={onMergeOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>合并实体</DialogTitle>
            <DialogDescription>将当前实体合并到另一个实体（可撤销）。建议先查看 Preview。</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="kg-merge-search">搜索目标实体</Label>
              <Input
                id="kg-merge-search"
                value={mergeSearch}
                onChange={(event) => onMergeSearchChange(event.target.value)}
                placeholder="输入名称关键词…"
              />

              {mergeSearchContent}
            </div>

            {mergePreviewContent}

            {mergeError ? (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertDescription className="text-xs break-words">{mergeError}</AlertDescription>
              </Alert>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onMergeOpenChange(false)}>
              取消
            </Button>
            <Button
              type="button"
              onClick={onContinueMerge}
              disabled={!mergeTarget || mergeSubmitting || mergePreviewLoading}
            >
              继续
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={mergeConfirmOpen && mergeTarget !== null}
        onOpenChange={(open) => {
          if (!mergeSubmitting) onMergeConfirmOpenChange(open)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认合并？</AlertDialogTitle>
            <AlertDialogDescription>
              你将把当前实体合并到{' '}
              <span className="font-mono">{mergeTarget?.label === '' ? mergeTarget.id : mergeTarget?.label}</span>
              。合并会重写事件边与关系边，但可通过“撤销上次变更”恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mergeSubmitting}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                onSubmitMerge()
              }}
              disabled={mergeSubmitting || !mergeTarget}
            >
              {mergeSubmitting ? '合并中…' : '确认合并'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={splitOpen} onOpenChange={onSplitOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>拆分实体</DialogTitle>
            <DialogDescription>选择需要移动到新实体的事件（可撤销）。</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="kg-split-name">新实体名称</Label>
              <Input
                id="kg-split-name"
                value={splitNameDraft}
                disabled={splitSubmitting}
                onChange={(event) => onSplitNameDraftChange(event.target.value)}
                placeholder="例如：Python (language)"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground">选择事件</div>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-border bg-background/60 p-2 space-y-2">
                {splitEvents.slice(0, 30).map((event) => {
                  const checked = splitSelectedEventIds.has(event.id)
                  const eventLabel = event.title === '' ? event.id : event.title
                  return (
                    <label key={event.id} className="flex items-start gap-2 text-xs text-foreground">
                      <Checkbox
                        checked={checked}
                        disabled={splitSubmitting}
                        onCheckedChange={(value) => onToggleSplitEvent(event.id, value === true)}
                        aria-label={`选择事件 ${eventLabel}`}
                      />
                      <span className="flex-1 truncate" title={eventLabel}>
                        {eventLabel}
                      </span>
                    </label>
                  )
                })}

                {splitEvents.length > 0 ? null : (
                  <div className="text-xs text-muted-foreground p-2">No events available</div>
                )}
              </div>
              <div className="text-[11px] text-muted-foreground">
                已选择 {splitSelectedEventIds.size} 个事件（最多显示 30 条）
              </div>
            </div>

            {splitError ? (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertDescription className="text-xs break-words">{splitError}</AlertDescription>
              </Alert>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onSplitOpenChange(false)} disabled={splitSubmitting}>
              取消
            </Button>
            <Button type="button" onClick={onSubmitSplit} disabled={splitSubmitting}>
              {splitSubmitting ? '拆分中…' : '确认拆分'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={connectLabelOpen} onOpenChange={onConnectLabelOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>关系名称</DialogTitle>
            <DialogDescription>
              {connectSourceNode?.label && connectTargetNode?.label ? (
                <>
                  将创建连线：<span className="font-mono">{connectSourceNode.label}</span> →{' '}
                  <span className="font-mono">{connectTargetNode.label}</span>
                </>
              ) : (
                '输入关系名称'
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="graph-connect-label">关系名称</Label>
            <Input
              id="graph-connect-label"
              value={connectLabelDraft}
              onChange={(event) => onConnectLabelDraftChange(event.target.value)}
              placeholder="related_to"
              className="font-mono"
            />
            <div className="text-xs text-muted-foreground">
              留空将使用默认值：<span className="font-mono">related_to</span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onConnectLabelOpenChange(false)}>
              取消
            </Button>
            <Button type="button" onClick={onConfirmConnectionLabel}>
              创建连线
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
