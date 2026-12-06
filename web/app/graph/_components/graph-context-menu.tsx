'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import {
  Copy,
  FileText,
  Info,
  Layers,
  Maximize,
  MessageSquare,
  Route,
  Trash2,
  Type,
  X,
  Link as LinkIcon,
} from '@/components/icons'

import { Button } from '@/components/ui/button'

import {
  type GraphContextMenuState,
  type GraphLinkLike,
  type GraphNodeLike,
  coerceTrimmedString,
  getGraphLinkPredicate,
} from '../graph-page-utils'

type GraphContextMenuProps = Readonly<{
  contextMenu: GraphContextMenuState | null
  boundaryRef?: RefObject<HTMLDivElement | null>
  viewMode: '2d' | '3d'
  showEdgeLabels: boolean
  onClose: () => void
  onExpandNode?: (nodeId: string) => void
  onStartPathFromNode: (node: GraphNodeLike) => void
  onStartConnectFromNode?: (node: GraphNodeLike) => void
  onChatWithNode: (node: GraphNodeLike) => void
  onViewSourceForNode: (node: GraphNodeLike) => void
  onCopyNodeId: (nodeId: string) => void
  onDeleteNode?: (node: GraphNodeLike) => void
  onOpenLinkDetail: (link: GraphLinkLike) => void
  onCopyLinkPredicate: (predicate: string) => void
  onZoomToFit: () => void
  onClearHighlights: () => void
  onToggleShowEdgeLabels: () => void
}>

function getGraphContextLinkId(link: GraphLinkLike): string {
  const id = link.id ?? link.meta?.id
  return typeof id === 'string' || typeof id === 'number' ? String(id) : ''
}

export function GraphContextMenu(props: GraphContextMenuProps) {
  if (!props.contextMenu) return null
  return <GraphContextMenuSurface {...props} contextMenu={props.contextMenu} />
}

function GraphContextMenuSurface({
  contextMenu,
  boundaryRef,
  viewMode,
  showEdgeLabels,
  onClose,
  onExpandNode,
  onStartPathFromNode,
  onStartConnectFromNode,
  onChatWithNode,
  onViewSourceForNode,
  onCopyNodeId,
  onDeleteNode,
  onOpenLinkDetail,
  onCopyLinkPredicate,
  onZoomToFit,
  onClearHighlights,
  onToggleShowEdgeLabels,
}: GraphContextMenuProps & { contextMenu: GraphContextMenuState }) {
  const menuRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    const visualViewport = window.visualViewport

    const updatePosition = () => {
      const viewportLeft = visualViewport?.offsetLeft ?? 0
      const viewportTop = visualViewport?.offsetTop ?? 0
      const viewportRight = viewportLeft + (visualViewport?.width ?? window.innerWidth)
      const viewportBottom = viewportTop + (visualViewport?.height ?? window.innerHeight)
      const boundary = boundaryRef?.current?.getBoundingClientRect()
      const left = Math.max(viewportLeft + 16, (boundary?.left ?? viewportLeft) + 16)
      const top = Math.max(viewportTop + 16, (boundary?.top ?? viewportTop) + 16)
      const right = Math.min(viewportRight - 16, (boundary?.right ?? viewportRight) - 16)
      const bottom = Math.min(viewportBottom - 16, (boundary?.bottom ?? viewportBottom) - 16)

      menu.style.width = `${Math.max(1, Math.min(256, right - left))}px`
      menu.style.maxHeight = `${Math.max(1, bottom - top)}px`
      const rect = menu.getBoundingClientRect()
      const preferredLeft = contextMenu.x + 8
      const preferredTop = contextMenu.y + 8
      const flippedLeft = contextMenu.x - rect.width - 8
      const flippedTop = contextMenu.y - rect.height - 8
      const nextLeft = preferredLeft + rect.width <= right ? preferredLeft : flippedLeft
      const nextTop = preferredTop + rect.height <= bottom ? preferredTop : flippedTop
      menu.style.left = `${Math.max(left, Math.min(nextLeft, right - rect.width))}px`
      menu.style.top = `${Math.max(top, Math.min(nextTop, bottom - rect.height))}px`
      menu.style.visibility = 'visible'
    }

    updatePosition()
    const observer = new ResizeObserver(updatePosition)
    observer.observe(menu)
    window.addEventListener('resize', updatePosition)
    visualViewport?.addEventListener('resize', updatePosition)
    visualViewport?.addEventListener('scroll', updatePosition)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updatePosition)
      visualViewport?.removeEventListener('resize', updatePosition)
      visualViewport?.removeEventListener('scroll', updatePosition)
    }
  }, [boundaryRef, contextMenu])

  let menuContent: React.ReactNode
  if (contextMenu.target.type === 'node') {
    const node = contextMenu.target.node
    const nodeId = coerceTrimmedString(node.id)
    const nodeLabel = coerceTrimmedString(node.label)
    menuContent = (
      <div>
        <div className="border-b border-border/60 bg-muted/30 px-3 py-2">
          <div className="text-[11px] font-medium uppercase text-muted-foreground">Node</div>
          <div className="truncate text-sm font-semibold text-foreground">{nodeLabel === '' ? nodeId : nodeLabel}</div>
          <div className="truncate font-mono text-[11px] text-muted-foreground">{nodeId}</div>
        </div>
        <div className="p-1">
          {onExpandNode && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-full justify-start"
              onClick={() => {
                onClose()
                onExpandNode(nodeId)
              }}
            >
              <Layers className="w-4 h-4 mr-2" />
              展开邻居
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onStartPathFromNode(node)
            }}
          >
            <Route className="w-4 h-4 mr-2" />
            查找路径
          </Button>
          {onStartConnectFromNode && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-full justify-start"
              onClick={() => {
                onClose()
                onStartConnectFromNode(node)
              }}
            >
              <LinkIcon className="w-4 h-4 mr-2" />
              连线
            </Button>
          )}
          <div className="my-1 h-px bg-border/60" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onChatWithNode(node)
            }}
          >
            <MessageSquare className="w-4 h-4 mr-2" />
            对话
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onViewSourceForNode(node)
            }}
          >
            <FileText className="w-4 h-4 mr-2" />
            来源
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onCopyNodeId(nodeId)
            }}
          >
            <Copy className="w-4 h-4 mr-2" />
            复制 ID
          </Button>
          {onDeleteNode && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-full justify-start text-destructive hover:text-destructive"
              onClick={() => {
                onClose()
                onDeleteNode(node)
              }}
            >
              <Trash2 className="w-4 h-4 mr-2" />
              删除
            </Button>
          )}
        </div>
      </div>
    )
  } else if (contextMenu.target.type === 'link') {
    const link = contextMenu.target.link
    const predicate = getGraphLinkPredicate(link)
    menuContent = (
      <div>
        <div className="border-b border-border/60 bg-muted/30 px-3 py-2">
          <div className="text-[11px] font-medium uppercase text-muted-foreground">Link</div>
          <div className="truncate text-sm font-semibold text-foreground">{predicate || 'Relationship'}</div>
          <div className="truncate font-mono text-[11px] text-muted-foreground">{getGraphContextLinkId(link)}</div>
        </div>
        <div className="p-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onOpenLinkDetail(link)
            }}
          >
            <Info className="w-4 h-4 mr-2" />
            查看详情
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onCopyLinkPredicate(predicate)
            }}
          >
            <Copy className="w-4 h-4 mr-2" />
            复制 Predicate
          </Button>
        </div>
      </div>
    )
  } else {
    menuContent = (
      <div>
        <div className="border-b border-border/60 bg-muted/30 px-3 py-2">
          <div className="text-[11px] font-medium uppercase text-muted-foreground">Graph</div>
          <div className="truncate text-sm font-semibold text-foreground">
            {viewMode === '3d' ? '3D View' : '2D View'}
          </div>
        </div>
        <div className="p-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onZoomToFit()
            }}
          >
            <Maximize className="w-4 h-4 mr-2" />
            适应屏幕
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onClearHighlights()
            }}
          >
            <X className="w-4 h-4 mr-2" />
            清除高亮
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start"
            onClick={() => {
              onClose()
              onToggleShowEdgeLabels()
            }}
          >
            <Type className="w-4 h-4 mr-2" />
            {showEdgeLabels ? '隐藏连线标签' : '显示连线标签'}
          </Button>
        </div>
      </div>
    )
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label="图谱上下文菜单"
      data-graph-context-menu
      tabIndex={-1}
      className="fixed z-50"
      style={{ left: 0, top: 0, visibility: 'hidden' }}
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="max-h-[inherit] w-full overflow-y-auto overscroll-contain rounded-xl border border-border/60 bg-card shadow-none">
        {menuContent}
      </div>
    </div>,
    document.body,
  )
}
