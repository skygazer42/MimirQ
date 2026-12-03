'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, DragEvent as ReactDragEvent, ReactNode } from 'react'
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  Dataset,
  Folder,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Paperclip,
  FolderUp,
  RotateCcw,
  Loader2,
  Play,
  Search,
  X,
} from '@/components/icons'
import { getFileTypeMeta } from '@/components/knowledge/file-type'
import { FileTypeBadge } from '@/components/ui/file-type-icon'
import {
  buildDocumentDatasetGroups,
  isKnowledgeTreeFile,
  matchesDocumentTreeSearch,
  type DocumentPathNode,
  type DocumentTreeFileItem,
} from './document-tree-model'
import { toast } from 'sonner'
import { collectFolderDescendantIds } from '@/lib/folder-tree-index'
import { formatApiError } from '@/lib/api-errors'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { type FolderNode, ROOT_FOLDER_ID, useParsedFiles } from '@/store/use-parsed-files-store'

type FolderDialogState =
  | { open: false }
  | { open: true; mode: 'create'; parentId: string }
  | { open: true; mode: 'rename'; folderId: string }
  | { open: true; mode: 'move'; folderId: string }

type FolderFileVisibility = 'none' | 'active' | 'all' | 'expanded'

export type { DocumentTreeFileItem } from './document-tree-model'

const TREE_INDENT_STEP = 14
const TREE_ROW_BASE_PADDING = 8

export function getFileIcon(filename: string, className?: string) {
  return <FileTypeBadge filename={filename} className={className} />
}

function getFolderIconElement(isOpen: boolean) {
  const className = 'w-4 h-4 flex-shrink-0'

  return isOpen ? (
    <FolderOpen appearance="color" className={className} />
  ) : (
    <Folder appearance="color" className={className} />
  )
}

function getGovernanceStatusLabel(governanceStatus?: DocumentTreeFileItem['governanceStatus']): string {
  if (governanceStatus === 'ready') return '待提交'
  if (governanceStatus === 'submitted') return '已提交'
  return ''
}

function getGovernanceStatusBadgeClass(governanceStatus?: DocumentTreeFileItem['governanceStatus']): string {
  if (governanceStatus === 'ready') {
    return 'border-warning/25 bg-warning/[0.10] text-warning'
  }
  return 'border-success/25 bg-success/[0.08] text-success'
}

function getFileRowShellClass(isActive: boolean, isError: boolean): string {
  if (isActive) {
    return 'bg-card text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)),0_1px_2px_hsl(var(--foreground)/0.04)] before:bg-accent'
  }
  if (isError) return 'bg-destructive/7 text-destructive/90 hover:bg-destructive/8'
  return 'text-foreground hover:bg-muted/40'
}

function getSelectableFileClass(isSelected: boolean): string {
  if (isSelected) {
    return 'border-primary bg-primary text-primary-foreground'
  }
  return 'border-border/70 bg-background text-transparent group-hover/file:border-primary/50 group-hover/file:text-primary/40'
}

function getDocumentTreeFileTitle(file: DocumentTreeFileItem): string {
  if (file.error) return file.error
  if (file.sourcePath) return `${file.name} · ${file.sourcePath}`
  return file.name
}

function getParsingProgressTitle(progress: number | null): string {
  if (progress == null) return '处理中'
  return `处理中 ${Math.round(progress)}%`
}

type DocumentFolderTreeProps = {
  className?: string
  onRequestUpload?: (folderId: string) => void
  onRequestUploadFolder?: (folderId: string) => void
  fileItems?: DocumentTreeFileItem[]
  showFiles?: FolderFileVisibility
  onSelectFile?: (fileId: string) => void
  onDeleteFolder?: (folderIds: string[], fileIds: string[]) => void
  onFileDrop?: (fileId: string, folderId: string) => void | Promise<void>
  onRetryFile?: (fileId: string) => void
  onRemoveFile?: (fileId: string) => void | Promise<void>
  onFileDragStart?: (event: ReactDragEvent<HTMLElement>, fileId: string) => void
  onToggleFileSelected?: (fileId: string) => void
  selectedDatasetId?: string | null
  search?: string
  onSearchChange?: (value: string) => void
  renderFile?: (file: DocumentTreeFileItem, depth: number) => ReactNode
}

export function DocumentFolderTree({
  className,
  onRequestUpload,
  onRequestUploadFolder,
  fileItems,
  showFiles = 'none',
  onSelectFile,
  onDeleteFolder,
  onFileDrop,
  onRetryFile,
  onRemoveFile,
  onFileDragStart,
  onToggleFileSelected,
  selectedDatasetId,
  search,
  onSearchChange,
  renderFile,
}: Readonly<DocumentFolderTreeProps>) {
  const libraryFiles = useParsedFiles((state) => state.files)
  const folders = useParsedFiles((state) => state.folders)
  const activeFolderId = useParsedFiles((state) => state.activeFolderId)
  const setActiveFolderId = useParsedFiles((state) => state.setActiveFolderId)
  const createFolder = useParsedFiles((state) => state.createFolder)
  const renameFolder = useParsedFiles((state) => state.renameFolder)
  const deleteFolder = useParsedFiles((state) => state.deleteFolder)
  const moveFolder = useParsedFiles((state) => state.moveFolder)

  const [dialog, setDialog] = useState<FolderDialogState>({ open: false })
  const [folderName, setFolderName] = useState('')
  const [moveParentId, setMoveParentId] = useState(ROOT_FOLDER_ID)
  const [confirmingFolderId, setConfirmingFolderId] = useState<string | null>(null)
  const [expandedFileFolderIds, setExpandedFileFolderIds] = useState<Set<string>>(() => new Set([ROOT_FOLDER_ID]))
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [localSearch, setLocalSearch] = useState('')
  const [groupExpansion, setGroupExpansion] = useState<Record<string, boolean>>({})
  const searchValue = search ?? localSearch
  const updateSearch = onSearchChange ?? setLocalSearch
  const draggedFolderIdRef = useRef<string | null>(null)
  const dragExpandTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const dragActivateTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const dragScrollRafRef = useRef<number | null>(null)
  const dragScrollDirRef = useRef<1 | -1 | 0>(0)

  const handleDelete = useCallback(
    (folderId: string) => {
      const idsToDelete = [folderId, ...collectFolderDescendantIds(folders, folderId)]
      const fileIds = useParsedFiles
        .getState()
        .files.filter((file) => file.folderId !== undefined && idsToDelete.includes(file.folderId))
        .map((file) => file.id)

      deleteFolder(folderId)
      onDeleteFolder?.(idsToDelete, fileIds)
      toast.success('文件夹已删除')
    },
    [deleteFolder, folders, onDeleteFolder],
  )

  const displayFiles = useMemo<DocumentTreeFileItem[]>(() => {
    if (fileItems) return fileItems
    return libraryFiles.map((f) => ({
      id: f.id,
      name: f.filename,
      folderId: f.folderId,
      sourcePath: f.sourcePath ?? undefined,
      datasetId: f.datasetId,
      datasetName: f.datasetName,
      source: f.source,
      fileSize: f.fileSize,
      status: f.status,
    }))
  }, [fileItems, libraryFiles])

  const filteredFiles = useMemo(
    () => displayFiles.filter((file) => matchesDocumentTreeSearch(file, searchValue)),
    [displayFiles, searchValue],
  )
  const datasetGroups = useMemo(() => buildDocumentDatasetGroups(filteredFiles), [filteredFiles])
  const workspaceFiles = useMemo(() => filteredFiles.filter((file) => !isKnowledgeTreeFile(file)), [filteredFiles])
  const activeDatasetGroupId = datasetGroups.find((group) => group.files.some((file) => file.isActive))?.id
  const activeWorkspaceFolderId = displayFiles.find((file) => file.isActive && !isKnowledgeTreeFile(file))?.folderId
  const matchingWorkspaceFolderIds = useMemo(() => {
    if (!searchValue.trim()) return null
    const byId = new Map(folders.map((folder) => [folder.id, folder]))
    const ids = new Set<string>()
    for (const file of workspaceFiles) {
      let id = file.folderId
      while (id && id !== ROOT_FOLDER_ID && !ids.has(id)) {
        ids.add(id)
        id = byId.get(id)?.parentId
      }
    }
    return ids
  }, [folders, searchValue, workspaceFiles])

  useEffect(() => {
    const id = selectedDatasetId ? `dataset:${selectedDatasetId}` : activeDatasetGroupId
    if (id) setGroupExpansion((previous) => ({ ...previous, [id]: true }))
  }, [selectedDatasetId, activeDatasetGroupId])

  const directCountByFolderId = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const file of workspaceFiles) {
      const folderId = file.folderId || ROOT_FOLDER_ID
      counts[folderId] = (counts[folderId] || 0) + 1
    }
    return counts
  }, [workspaceFiles])

  const directFilesByFolderId = useMemo(() => {
    const map = new Map<string, DocumentTreeFileItem[]>()
    for (const file of workspaceFiles) {
      const folderId = file.folderId || ROOT_FOLDER_ID
      const list = map.get(folderId) || []
      list.push(file)
      map.set(folderId, list)
    }
    for (const [folderId, list] of map.entries()) {
      list.sort((a, b) => a.name.localeCompare(b.name))
      map.set(folderId, list)
    }
    return map
  }, [workspaceFiles])

  useEffect(() => {
    if (showFiles !== 'expanded') return
    const byId = new Map(folders.map((folder) => [folder.id, folder]))
    setExpandedFileFolderIds((prev) => {
      const next = new Set(prev)
      for (let id of [activeFolderId, activeWorkspaceFolderId]) {
        while (id && !next.has(id)) {
          next.add(id)
          id = byId.get(id)?.parentId
        }
      }
      if (next.size === prev.size) return prev
      return next
    })
  }, [showFiles, activeFolderId, activeWorkspaceFolderId, folders])

  useEffect(() => {
    const expandTimers = dragExpandTimersRef.current
    const activateTimers = dragActivateTimersRef.current
    return () => {
      if (dragScrollRafRef.current != null) {
        cancelAnimationFrame(dragScrollRafRef.current)
      }
      for (const timer of expandTimers.values()) {
        clearTimeout(timer)
      }
      for (const timer of activateTimers.values()) {
        clearTimeout(timer)
      }
    }
  }, [])

  const toggleFileList = useCallback((folderId: string) => {
    const id = folderId || ROOT_FOLDER_ID
    setExpandedFileFolderIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const DND_FOLDER_MIME = 'application/x-mimirq-folder'

  const moveFolderWithToast = useCallback(
    (folderId: string, targetParentId: string) => {
      const target = targetParentId || ROOT_FOLDER_ID
      let ok: boolean
      try {
        ok = moveFolder(folderId, target)
      } catch (error) {
        toast.error(formatApiError(error, '移动文件夹失败'))
        return false
      }
      if (ok) {
        toast.success('文件夹已移动')
        return true
      }
      const currentParentId = folders.find((f) => f.id === folderId)?.parentId || ROOT_FOLDER_ID
      if ((currentParentId || ROOT_FOLDER_ID) === (target || ROOT_FOLDER_ID)) {
        toast.info('该文件夹已在目标目录')
      } else {
        toast.error('移动失败：目标目录不合法（可能是自身/子目录/不存在）')
      }
      return false
    },
    [moveFolder, folders],
  )

  const childrenByParentId = useMemo(() => {
    const map = new Map<string, FolderNode[]>()
    for (const folder of folders) {
      const parentId = folder.parentId || ROOT_FOLDER_ID
      const list = map.get(parentId) || []
      list.push(folder)
      map.set(parentId, list)
    }
    for (const [parentId, list] of map.entries()) {
      list.sort((a, b) => a.name.localeCompare(b.name))
      map.set(parentId, list)
    }
    return map
  }, [folders])

  const folderPathById = useMemo(() => {
    const byId = new Map(folders.map((f) => [f.id, f]))
    const cache = new Map<string, string>()

    const getPath = (folderId: string): string => {
      if (!folderId || folderId === ROOT_FOLDER_ID) return '根目录'
      const cached = cache.get(folderId)
      if (cached) return cached
      const node = byId.get(folderId)
      if (!node) return '根目录'
      const parentPath = node.parentId && node.parentId !== ROOT_FOLDER_ID ? getPath(node.parentId) : '根目录'
      const path = `${parentPath} / ${node.name}`
      cache.set(folderId, path)
      return path
    }

    const result: Record<string, string> = { [ROOT_FOLDER_ID]: '根目录' }
    for (const f of folders) result[f.id] = getPath(f.id)
    return result
  }, [folders])

  const openCreate = useCallback((parentId: string) => {
    setFolderName('')
    setDialog({ open: true, mode: 'create', parentId })
  }, [])

  const openRename = useCallback((folder: FolderNode) => {
    setFolderName(folder.name)
    setDialog({ open: true, mode: 'rename', folderId: folder.id })
  }, [])

  const openMove = useCallback((folder: FolderNode) => {
    setMoveParentId(folder.parentId || ROOT_FOLDER_ID)
    setDialog({ open: true, mode: 'move', folderId: folder.id })
  }, [])

  const closeDialog = useCallback(() => setDialog({ open: false }), [])

  const handleSubmit = useCallback(() => {
    const name = folderName.trim()
    if (!name) return

    try {
      if (dialog.open && dialog.mode === 'create') {
        const newId = createFolder(name, dialog.parentId)
        closeDialog()
        toast.success('文件夹已创建')
        try {
          setActiveFolderId(newId)
        } catch (error) {
          toast.error(`文件夹已创建，切换目录失败：${formatApiError(error, '无法保存当前位置')}`)
        }
        return
      }

      if (dialog.open && dialog.mode === 'rename') {
        renameFolder(dialog.folderId, name)
        toast.success('文件夹已重命名')
        closeDialog()
      }
    } catch (error) {
      toast.error(formatApiError(error, '保存文件夹失败'))
    }
  }, [folderName, dialog, createFolder, renameFolder, setActiveFolderId, closeDialog])

  const handleMoveSubmit = useCallback(() => {
    if (!(dialog.open && dialog.mode === 'move')) return
    const targetParentId = moveParentId || ROOT_FOLDER_ID
    if (moveFolderWithToast(dialog.folderId, targetParentId)) closeDialog()
  }, [dialog, moveParentId, moveFolderWithToast, closeDialog])

  const moveTargetOptions = useMemo(() => {
    if (!(dialog.open && dialog.mode === 'move')) return []

    const movingFolderId = dialog.folderId
    const blocked = new Set([movingFolderId, ...collectFolderDescendantIds(folders, movingFolderId)])

    const options = [
      { id: ROOT_FOLDER_ID, label: '根目录' },
      ...folders.filter((f) => !blocked.has(f.id)).map((f) => ({ id: f.id, label: folderPathById[f.id] })),
    ]

    options.sort((a, b) => a.label.localeCompare(b.label))
    return options
  }, [dialog, folders, folderPathById])

  const requestExpand = useCallback(
    (targetId: string) => {
      if (showFiles !== 'expanded') return
      if (expandedFileFolderIds.has(targetId)) return
      const existing = dragExpandTimersRef.current.get(targetId)
      if (existing) return
      const timer = setTimeout(() => {
        dragExpandTimersRef.current.delete(targetId)
        setExpandedFileFolderIds((prev) => {
          if (prev.has(targetId)) return prev
          const next = new Set(prev)
          next.add(targetId)
          return next
        })
      }, 350)
      dragExpandTimersRef.current.set(targetId, timer)
    },
    [expandedFileFolderIds, showFiles],
  )

  const clearExpandTimer = useCallback((targetId: string) => {
    const timer = dragExpandTimersRef.current.get(targetId)
    if (timer) {
      clearTimeout(timer)
      dragExpandTimersRef.current.delete(targetId)
    }
  }, [])

  const requestActivate = useCallback(
    (targetId: string) => {
      const existing = dragActivateTimersRef.current.get(targetId)
      if (existing) return
      const timer = setTimeout(() => {
        dragActivateTimersRef.current.delete(targetId)
        setActiveFolderId(targetId)
      }, 220)
      dragActivateTimersRef.current.set(targetId, timer)
    },
    [setActiveFolderId],
  )

  const clearActivateTimer = useCallback((targetId: string) => {
    const timer = dragActivateTimersRef.current.get(targetId)
    if (timer) {
      clearTimeout(timer)
      dragActivateTimersRef.current.delete(targetId)
    }
  }, [])

  const autoScrollOnDrag = useCallback((e: ReactDragEvent) => {
    const container = scrollContainerRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    const edge = 24
    let dir: 1 | -1 | 0 = 0
    if (e.clientY < rect.top + edge) dir = -1
    else if (e.clientY > rect.bottom - edge) dir = 1
    dragScrollDirRef.current = dir
    if (dir === 0) return
    if (dragScrollRafRef.current != null) return
    const step = () => {
      const d = dragScrollDirRef.current
      if (d === 0) {
        dragScrollRafRef.current = null
        return
      }
      container.scrollTop += d * 6
      dragScrollRafRef.current = requestAnimationFrame(step)
    }
    dragScrollRafRef.current = requestAnimationFrame(step)
  }, [])

  const renderIndentGuides = (level: number) => {
    if (level <= 0) return null

    return (
      <div aria-hidden className="pointer-events-none absolute inset-y-1 left-0">
        {Array.from({ length: level }).map((_, index) => (
          <span
            key={`${level}-${index}`}
            className="absolute inset-y-0 w-px bg-border/22"
            style={{ left: `${TREE_ROW_BASE_PADDING + index * TREE_INDENT_STEP + 6}px` }}
          />
        ))}
      </div>
    )
  }

  const renderFileRow = useCallback(
    (file: DocumentTreeFileItem, parentFolderId: string, level: number) => {
      const status = file.status
      const isParsing = status === 'parsing'
      const isError = status === 'error'
      const isPending = status === 'pending'
      const governanceStatusLabel = getGovernanceStatusLabel(file.governanceStatus)
      const progress =
        file.progress == null || !Number.isFinite(file.progress) ? null : Math.max(0, Math.min(100, file.progress))
      const canRunFile = !file.readOnly && Boolean(onRetryFile) && (isPending || isError)
      const canRemoveFile = Boolean(onRemoveFile)
      const hasInlineActions = canRunFile || canRemoveFile
      const progressTitle = getParsingProgressTitle(progress)
      let selectableControl: ReactNode = null
      if (file.isSelectable) {
        selectableControl = (
          <button
            type="button"
            aria-label={file.isSelected ? '取消选择待提交文档' : '选择待提交文档'}
            className={cn(
              'flex size-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold transition-colors focus-ring',
              getSelectableFileClass(Boolean(file.isSelected)),
            )}
            onClick={(event) => {
              event.stopPropagation()
              onToggleFileSelected?.(file.id)
            }}
          >
            ✓
          </button>
        )
      }

      let inlineActions: ReactNode = null
      if (hasInlineActions) {
        let runAction: ReactNode = null
        if (canRunFile && onRetryFile) {
          const actionLabel = isPending ? '解析' : '重试'
          const ActionIcon = isPending ? Play : RotateCcw
          runAction = (
            <button
              type="button"
              className="flex h-5 w-5 items-center justify-center rounded-md text-muted-foreground/80 hover:bg-muted/40 hover:text-foreground focus-ring"
              title={actionLabel}
              aria-label={actionLabel}
              onClick={(event) => {
                event.stopPropagation()
                onRetryFile(file.id)
              }}
            >
              <ActionIcon className="h-3 w-3" />
            </button>
          )
        }

        let removeAction: ReactNode = null
        if (canRemoveFile && onRemoveFile) {
          removeAction = (
            <ConfirmDialog
              title="删除该文件？"
              description={`将永久删除“${file.name}”。此操作不可恢复。`}
              confirmLabel="删除"
              cancelLabel="返回"
              confirmVariant="destructive"
              confirmDisabled={file.canRemove === false}
              onConfirm={() => onRemoveFile(file.id)}
            >
              <button
                type="button"
                disabled={file.canRemove === false}
                className="flex h-5 w-5 items-center justify-center rounded-md text-muted-foreground/65 hover:bg-destructive/10 hover:text-destructive focus-ring"
                title={file.canRemove === false ? '源文件正在上传，完成后可以删除' : '删除'}
                aria-label="删除"
                onClick={(event) => {
                  event.stopPropagation()
                }}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </ConfirmDialog>
          )
        }

        inlineActions = (
          <div className="pointer-events-none flex w-12 shrink-0 items-center justify-end gap-0.5 pr-1 opacity-0 transition-opacity duration-150 group-hover/file:pointer-events-auto group-hover/file:opacity-100 group-focus-within/file:pointer-events-auto group-focus-within/file:opacity-100">
            {runAction}
            {removeAction}
          </div>
        )
      }

      let parsingProgressBar: ReactNode = null
      if (isParsing) {
        parsingProgressBar = (
          <div
            className="pointer-events-none absolute inset-x-2 bottom-0 h-0.5 overflow-hidden rounded-full bg-primary/12"
            role="progressbar"
            aria-label="文档解析进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress ?? undefined}
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${progress ?? 45}%` }}
            />
          </div>
        )
      }

      const selectFile = () => {
        setActiveFolderId(parentFolderId || ROOT_FOLDER_ID)
        onSelectFile?.(file.id)
      }

      const handleFileKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget) return
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        selectFile()
      }

      return (
        <div
          key={file.id}
          className={cn(
            'group/file relative flex items-center overflow-hidden rounded-lg before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[2.5px] before:rounded-full before:bg-transparent before:transition-colors',
            getFileRowShellClass(Boolean(file.isActive), isError),
          )}
        >
          {renderIndentGuides(level)}
          <div
            role="treeitem"
            tabIndex={0}
            aria-selected={Boolean(file.isActive)}
            data-document-tree-file-id={file.id}
            className={cn(
              'focus-ring flex h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 pr-2 text-left',
              file.isSelectable && 'pl-1',
            )}
            style={{ paddingLeft: `${TREE_ROW_BASE_PADDING + level * TREE_INDENT_STEP}px` }}
            title={getDocumentTreeFileTitle(file)}
            draggable={Boolean(onFileDragStart) && !file.readOnly}
            onClick={(event) => {
              event.stopPropagation()
              selectFile()
            }}
            onKeyDown={handleFileKeyDown}
            onDragStart={!file.readOnly && onFileDragStart ? (event) => onFileDragStart(event, file.id) : undefined}
          >
            {selectableControl}
            <div className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
              {getFileIcon(file.name, 'size-[26px]')}
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="min-w-0 truncate text-[13px] font-medium leading-4">{file.name}</span>
                <span className="shrink-0 rounded border border-border/70 bg-background/70 px-1 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                  {getFileTypeMeta({ filename: file.name }).label}
                </span>
              </span>
              {governanceStatusLabel ? (
                <span
                  className={cn(
                    'shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium',
                    getGovernanceStatusBadgeClass(file.governanceStatus),
                  )}
                >
                  {governanceStatusLabel}
                </span>
              ) : null}
              {isParsing ? (
                <span
                  className="flex shrink-0 items-center gap-1 rounded-full border border-primary/20 bg-primary/5 px-1.5 py-0.5 text-[10px] text-primary"
                  title={progressTitle}
                >
                  <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                  解析中
                </span>
              ) : null}
              {isPending ? (
                <span className="icon-ink-code flex shrink-0 items-center gap-1 rounded-full border border-warning/20 bg-warning/[0.07] px-1.5 py-0.5 text-[10px] font-medium">
                  <span className="size-1 rounded-full bg-current" aria-hidden="true" />
                  待解析
                </span>
              ) : null}
              {isError ? (
                <span className="shrink-0 rounded-full border border-destructive/20 bg-destructive/5 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
                  失败
                </span>
              ) : null}
            </div>
          </div>

          {inlineActions}

          {parsingProgressBar}
        </div>
      )
    },
    [onFileDragStart, onRemoveFile, onRetryFile, onSelectFile, onToggleFileSelected, setActiveFolderId],
  )

  const expandVisibleFolder = useCallback(
    (folderId: string) => {
      if (showFiles !== 'expanded') return
      setExpandedFileFolderIds((prev) => {
        if (prev.has(folderId)) return prev
        const next = new Set(prev)
        next.add(folderId)
        return next
      })
    },
    [showFiles],
  )

  const collapseVisibleFolder = useCallback(
    (folderId: string) => {
      if (showFiles !== 'expanded') return
      setExpandedFileFolderIds((prev) => {
        if (!prev.has(folderId)) return prev
        const next = new Set(prev)
        next.delete(folderId)
        return next
      })
    },
    [showFiles],
  )

  const selectFolder = useCallback(
    (folderId: string) => {
      setActiveFolderId(folderId)
      expandVisibleFolder(folderId)
    },
    [expandVisibleFolder, setActiveFolderId],
  )

  const handleFolderRowKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>, folderId: string, hasContent: boolean) => {
      if (event.target !== event.currentTarget) return

      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        selectFolder(folderId)
        return
      }

      if (!hasContent || showFiles !== 'expanded') return

      if (event.key === 'ArrowRight') {
        event.preventDefault()
        expandVisibleFolder(folderId)
        return
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        collapseVisibleFolder(folderId)
      }
    },
    [collapseVisibleFolder, expandVisibleFolder, selectFolder, showFiles],
  )

  const renderTreeFile = (file: DocumentTreeFileItem, folderId: string, depth: number) =>
    renderFile ? renderFile(file, depth) : renderFileRow(file, folderId, depth)

  const renderDatasetPath = (node: DocumentPathNode, groupId: string, depth: number): ReactNode => (
    <div key={node.path} role="group">
      {node.children.map((child) => {
        const id = `${groupId}:${child.path}`
        const expanded = Boolean(searchValue.trim()) || (groupExpansion[id] ?? true)
        return (
          <div key={child.path}>
            <button
              type="button"
              role="treeitem"
              aria-expanded={expanded}
              aria-selected={false}
              className="focus-ring flex h-8 max-md:h-11 w-full min-w-0 items-center gap-1.5 rounded-lg pr-2 text-left text-muted-foreground hover:bg-muted/40"
              style={{ paddingLeft: TREE_ROW_BASE_PADDING + depth * TREE_INDENT_STEP }}
              onClick={() => setGroupExpansion((previous) => ({ ...previous, [id]: !expanded }))}
            >
              {expanded ? (
                <ChevronDown className="size-3.5 shrink-0" />
              ) : (
                <ChevronRight className="size-3.5 shrink-0" />
              )}
              {getFolderIconElement(expanded)}
              <span className="truncate text-xs" title={child.name}>
                {child.name}
              </span>
            </button>
            {expanded && renderDatasetPath(child, groupId, depth + 1)}
          </div>
        )
      })}
      {node.files.map((file) => renderTreeFile(file, ROOT_FOLDER_ID, depth))}
    </div>
  )

  const isGroupExpanded = (id: string, index: number) =>
    Boolean(searchValue.trim()) || (groupExpansion[id] ?? (index < 2 || id === activeDatasetGroupId))
  const areDatasetPathsExpanded = (node: DocumentPathNode, groupId: string): boolean =>
    node.children.every(
      (child) => (groupExpansion[`${groupId}:${child.path}`] ?? true) && areDatasetPathsExpanded(child, groupId),
    )
  const allGroupsExpanded =
    datasetGroups.every(
      (group, index) => isGroupExpanded(group.id, index) && areDatasetPathsExpanded(group.root, group.id),
    ) &&
    expandedFileFolderIds.has(ROOT_FOLDER_ID) &&
    folders.every((folder) => expandedFileFolderIds.has(folder.id))

  const toggleAllGroups = () => {
    const expanded = !allGroupsExpanded
    const next: Record<string, boolean> = {}
    const setPaths = (node: DocumentPathNode, groupId: string) => {
      for (const child of node.children) {
        next[`${groupId}:${child.path}`] = expanded
        setPaths(child, groupId)
      }
    }
    for (const group of datasetGroups) {
      next[group.id] = expanded
      setPaths(group.root, group.id)
    }
    setGroupExpansion(next)
    setExpandedFileFolderIds(new Set(expanded ? [ROOT_FOLDER_ID, ...folders.map((folder) => folder.id)] : []))
  }

  function renderFolder(folder: FolderNode, depth: number) {
    const isActive = activeFolderId === folder.id
    const count = directCountByFolderId[folder.id] || 0
    const children = (childrenByParentId.get(folder.id) || []).filter(
      (child) => !matchingWorkspaceFolderIds || matchingWorkspaceFolderIds.has(child.id),
    )

    const isExpanded =
      Boolean(searchValue.trim()) ||
      showFiles === 'all' ||
      (showFiles === 'active' && isActive) ||
      (showFiles === 'expanded' && expandedFileFolderIds.has(folder.id))

    const hasContent = count > 0 || children.length > 0
    const directFiles = isExpanded ? directFilesByFolderId.get(folder.id) || [] : []

    return (
      <div key={folder.id}>
        <div
          role="treeitem"
          tabIndex={0}
          aria-selected={isActive}
          aria-expanded={hasContent ? isExpanded : undefined}
          className={cn(
            'group relative flex items-center gap-1 rounded-xl py-1.5 transition-colors before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-0.5 before:rounded-full before:bg-primary/0 before:transition-colors',
            isActive
              ? 'text-foreground before:bg-muted-foreground/35'
              : 'text-foreground/72 hover:bg-muted/36 hover:text-foreground/88',
            dragOverId === folder.id && 'bg-info/[0.08] before:bg-info/50',
          )}
          style={{
            paddingLeft: `${TREE_ROW_BASE_PADDING + depth * TREE_INDENT_STEP}px`,
            paddingRight: '0.5rem',
          }}
          draggable
          onKeyDown={(e) => handleFolderRowKeyDown(e, folder.id, hasContent)}
          onDragStart={(e) => {
            // Folder drag
            draggedFolderIdRef.current = folder.id
            try {
              e.dataTransfer.setData(DND_FOLDER_MIME, folder.id)
            } catch {
              // ignore
            }
            e.dataTransfer.effectAllowed = 'move'
          }}
          onDragEnd={() => {
            draggedFolderIdRef.current = null
            setDragOverId(null)
            dragScrollDirRef.current = 0
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOverId(folder.id)
            requestExpand(folder.id)
            autoScrollOnDrag(e)
            requestActivate(folder.id)
          }}
          onDragLeave={() => {
            setDragOverId((prev) => (prev === folder.id ? null : prev))
            clearExpandTimer(folder.id)
            clearActivateTimer(folder.id)
          }}
          onDrop={(e) => {
            e.preventDefault()
            // Folder drop has priority over file drop.
            const draggedFolderId = e.dataTransfer.getData(DND_FOLDER_MIME) || draggedFolderIdRef.current
            if (draggedFolderId) {
              moveFolderWithToast(draggedFolderId, folder.id)
            } else {
              const fileId = e.dataTransfer.getData('text/plain')
              if (fileId) onFileDrop?.(fileId, folder.id)
            }
            setDragOverId(null)
            clearExpandTimer(folder.id)
            clearActivateTimer(folder.id)
            dragScrollDirRef.current = 0
          }}
        >
          {renderIndentGuides(depth)}
          {dragOverId === folder.id && (
            <div className="absolute left-2 right-2 bottom-0 h-0.5 bg-primary rounded-full" />
          )}
          {showFiles === 'expanded' && hasContent && (
            <button
              type="button"
              className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground/75 hover:bg-muted/40 hover:text-foreground focus-ring"
              onClick={(e) => {
                e.stopPropagation()
                toggleFileList(folder.id)
              }}
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
            onClick={() => selectFolder(folder.id)}
            type="button"
            title={folder.name}
          >
            {getFolderIconElement(isActive)}
            <span className="truncate text-[12px] font-medium leading-4">{folder.name}</span>
            <span className="ml-auto rounded-md bg-muted/55 px-1.5 py-0.5 text-[9px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
              {count}
            </span>
          </button>

          {onRequestUpload && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 rounded-md text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-muted/60 hover:text-foreground"
                  aria-label="Add content"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48 p-1">
                <DropdownMenuItem
                  className="py-2"
                  onClick={() => {
                    setActiveFolderId(folder.id)
                    onRequestUpload(folder.id)
                  }}
                >
                  <Paperclip className="w-4 h-4 mr-2 text-muted-foreground" />
                  上传文件
                </DropdownMenuItem>
                {onRequestUploadFolder && (
                  <DropdownMenuItem
                    className="py-2"
                    onClick={() => {
                      setActiveFolderId(folder.id)
                      onRequestUploadFolder(folder.id)
                    }}
                  >
                    <FolderUp className="w-4 h-4 mr-2 text-muted-foreground" />
                    上传文件夹
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="py-2" onClick={() => openCreate(folder.id)}>
                  <Folder className="w-4 h-4 mr-2 text-muted-foreground" />
                  新建文件夹
                </DropdownMenuItem>
                <DropdownMenuItem className="py-2" onClick={() => openMove(folder)}>
                  <ArrowRightLeft className="w-4 h-4 mr-2 text-muted-foreground" />
                  移动目录
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 rounded-md text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-muted/40 hover:text-foreground"
                aria-label="Folder actions"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onRequestUpload && (
                <DropdownMenuItem
                  onClick={() => {
                    setActiveFolderId(folder.id)
                    onRequestUpload(folder.id)
                  }}
                >
                  <Paperclip className="w-4 h-4 mr-2" />
                  上传文件
                </DropdownMenuItem>
              )}
              {onRequestUploadFolder && (
                <DropdownMenuItem
                  onClick={() => {
                    setActiveFolderId(folder.id)
                    onRequestUploadFolder(folder.id)
                  }}
                >
                  <FolderUp className="w-4 h-4 mr-2" />
                  上传文件夹
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => openCreate(folder.id)}>
                <Plus className="w-4 h-4 mr-2" />
                新建子文件夹
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openMove(folder)}>
                <ArrowRightLeft className="w-4 h-4 mr-2" />
                移动到…
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openRename(folder)}>
                <Pencil className="w-4 h-4 mr-2" />
                重命名
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive focus:text-destructive dark:focus:text-destructive"
                onSelect={() => setConfirmingFolderId(folder.id)}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                删除
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <ConfirmDialog
            open={confirmingFolderId === folder.id}
            onOpenChange={(open) => {
              setConfirmingFolderId(open ? folder.id : null)
            }}
            title="删除该文件夹？"
            description="将删除该文件夹、子文件夹和本地解析记录。服务器中的文档会保留。"
            confirmLabel="删除"
            cancelLabel="返回"
            confirmVariant="destructive"
            onConfirm={() => {
              handleDelete(folder.id)
              setConfirmingFolderId(null)
            }}
          >
            <span className="sr-only">删除该文件夹</span>
          </ConfirmDialog>
        </div>

        {isExpanded && directFiles.map((f) => renderTreeFile(f, folder.id, depth + 1))}
        {isExpanded && children.map((c) => renderFolder(c, depth + 1))}
      </div>
    )
  }

  const rootCount = workspaceFiles.length
  const rootChildren = (childrenByParentId.get(ROOT_FOLDER_ID) || []).filter(
    (folder) => !matchingWorkspaceFolderIds || matchingWorkspaceFolderIds.has(folder.id),
  )
  const isRootExpanded = expandedFileFolderIds.has(ROOT_FOLDER_ID)
  const showRootFolders = Boolean(searchValue.trim()) || showFiles !== 'expanded' || isRootExpanded
  const rootDirectFiles =
    Boolean(searchValue.trim()) ||
    showFiles === 'all' ||
    (showFiles === 'active' && activeFolderId === ROOT_FOLDER_ID) ||
    (showFiles === 'expanded' && isRootExpanded)
      ? directFilesByFolderId.get(ROOT_FOLDER_ID) || []
      : []
  const rootDirectCount = directCountByFolderId[ROOT_FOLDER_ID] || 0
  const rootHasContent = rootDirectCount > 0 || rootChildren.length > 0
  const showWorkspace = rootCount > 0 || rootChildren.length > 0
  const isWorkspaceActive = showWorkspace && activeFolderId === ROOT_FOLDER_ID && !activeDatasetGroupId

  return (
    <div className={cn('flex min-w-0 flex-col', className)} ref={scrollContainerRef}>
      {showFiles !== 'none' && (
        <div className="sticky top-0 z-10 mb-2 flex items-center gap-2 bg-background pb-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input
              type="search"
              aria-label="搜索文件名或知识库"
              placeholder="搜索文件名或知识库..."
              className="h-9 max-md:h-11 rounded-lg bg-card pl-8 pr-8 text-[13px] max-md:text-base [&::-webkit-search-cancel-button]:hidden"
              value={searchValue}
              onChange={(event) => updateSearch(event.target.value)}
            />
            {searchValue && (
              <button
                type="button"
                aria-label="清除文档搜索"
                className="focus-ring absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded text-muted-foreground"
                onClick={() => updateSearch('')}
              >
                <X className="size-3" />
              </button>
            )}
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 max-md:h-11 shrink-0 px-2 text-xs text-muted-foreground"
            onClick={toggleAllGroups}
            disabled={Boolean(searchValue.trim())}
          >
            {allGroupsExpanded ? '全部收起' : '全部展开'}
          </Button>
        </div>
      )}
      <div className="space-y-0.5" role="tree" aria-label="文档目录">
        {datasetGroups.map((group, index) => {
          const expanded = isGroupExpanded(group.id, index)
          const pending = group.files.filter((file) => file.status === 'pending').length
          return (
            <div key={group.id} data-document-dataset-group={group.id} className="pb-1">
              <button
                type="button"
                role="treeitem"
                aria-expanded={expanded}
                aria-selected={false}
                aria-label={`${group.name}，${group.files.length} 个文档`}
                className="focus-ring flex h-9 max-md:h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left hover:bg-muted/40"
                onClick={() => setGroupExpansion((previous) => ({ ...previous, [group.id]: !expanded }))}
              >
                {expanded ? (
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span className="icon-border-source flex size-[22px] shrink-0 items-center justify-center rounded-md border bg-card">
                  <Dataset appearance="color" className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-foreground" title={group.name}>
                  {group.name}
                </span>
                {pending > 0 && (
                  <span
                    className="icon-ink-code flex shrink-0 items-center gap-1 text-[10px] font-medium"
                    title={`${pending} 个待解析文档`}
                    aria-label={`${pending} 个待解析文档`}
                  >
                    <span className="size-1 rounded-full bg-current" aria-hidden="true" />
                    {pending}
                  </span>
                )}
                <span className="min-w-5 shrink-0 rounded-md border border-border/70 bg-card px-1 text-center font-mono text-[10px] leading-5 text-muted-foreground">
                  {group.files.length}
                </span>
              </button>
              {expanded && showFiles !== 'none' && renderDatasetPath(group.root, group.id, 1)}
            </div>
          )
        })}
        {(showWorkspace || onRequestUpload) && (
          <div
            role="treeitem"
            tabIndex={0}
            aria-selected={isWorkspaceActive}
            aria-expanded={rootHasContent ? showRootFolders : undefined}
            className={cn(
              'group relative flex items-center gap-1 rounded-xl py-1.5 transition-colors before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-0.5 before:rounded-full before:bg-primary/0 before:transition-colors',
              isWorkspaceActive
                ? 'text-foreground before:bg-muted-foreground/35'
                : 'text-foreground/72 hover:bg-muted/36 hover:text-foreground/88',
              dragOverId === ROOT_FOLDER_ID && 'bg-info/[0.08] before:bg-info/50',
            )}
            style={{ paddingLeft: `${TREE_ROW_BASE_PADDING}px`, paddingRight: '0.5rem' }}
            onKeyDown={(event) => {
              if (
                !showWorkspace &&
                event.target === event.currentTarget &&
                (event.key === 'Enter' || event.key === ' ')
              ) {
                event.preventDefault()
                onRequestUpload?.(ROOT_FOLDER_ID)
              } else {
                handleFolderRowKeyDown(event, ROOT_FOLDER_ID, rootHasContent)
              }
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOverId(ROOT_FOLDER_ID)
              requestActivate(ROOT_FOLDER_ID)
              if (showFiles === 'expanded' && !expandedFileFolderIds.has(ROOT_FOLDER_ID)) {
                setExpandedFileFolderIds((prev) => {
                  if (prev.has(ROOT_FOLDER_ID)) return prev
                  const next = new Set(prev)
                  next.add(ROOT_FOLDER_ID)
                  return next
                })
              }
              autoScrollOnDrag(e)
            }}
            onDragLeave={() => {
              setDragOverId((prev) => (prev === ROOT_FOLDER_ID ? null : prev))
              clearActivateTimer(ROOT_FOLDER_ID)
            }}
            onDrop={(e) => {
              e.preventDefault()
              const draggedFolderId = e.dataTransfer.getData(DND_FOLDER_MIME) || draggedFolderIdRef.current
              if (draggedFolderId) {
                moveFolderWithToast(draggedFolderId, ROOT_FOLDER_ID)
              } else {
                const fileId = e.dataTransfer.getData('text/plain')
                if (fileId) onFileDrop?.(fileId, ROOT_FOLDER_ID)
              }
              setDragOverId(null)
              clearActivateTimer(ROOT_FOLDER_ID)
              dragScrollDirRef.current = 0
            }}
          >
            {dragOverId === ROOT_FOLDER_ID && (
              <div className="absolute left-2 right-2 bottom-0 h-0.5 bg-primary rounded-full" />
            )}
            {showFiles === 'expanded' && rootHasContent && (
              <button
                type="button"
                className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground/75 hover:bg-muted/40 hover:text-foreground focus-ring"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleFileList(ROOT_FOLDER_ID)
                }}
                aria-label={isRootExpanded ? 'Collapse' : 'Expand'}
              >
                {isRootExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            )}
            <button
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              onClick={() => (showWorkspace ? selectFolder(ROOT_FOLDER_ID) : onRequestUpload?.(ROOT_FOLDER_ID))}
              type="button"
            >
              {showWorkspace ? (
                getFolderIconElement(isRootExpanded)
              ) : (
                <Paperclip className="size-4 text-muted-foreground" />
              )}
              <span className="truncate text-[13px] font-semibold leading-4">
                {showWorkspace ? '解析工作区' : '上传文件'}
              </span>
              {rootCount > 0 && (
                <span className="ml-auto rounded-md border border-border/70 bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {rootCount}
                </span>
              )}
            </button>

            {onRequestUpload && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5 rounded-md text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 hover:bg-muted/60 hover:text-foreground"
                    aria-label="上传或新建文件夹"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48 p-1">
                  <DropdownMenuItem
                    className="py-2"
                    onClick={() => {
                      setActiveFolderId(ROOT_FOLDER_ID)
                      onRequestUpload(ROOT_FOLDER_ID)
                    }}
                  >
                    <Paperclip className="w-4 h-4 mr-2 text-muted-foreground" />
                    上传文件
                  </DropdownMenuItem>
                  {onRequestUploadFolder && (
                    <DropdownMenuItem
                      className="py-2"
                      onClick={() => {
                        setActiveFolderId(ROOT_FOLDER_ID)
                        onRequestUploadFolder(ROOT_FOLDER_ID)
                      }}
                    >
                      <FolderUp className="w-4 h-4 mr-2 text-muted-foreground" />
                      上传文件夹
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem className="py-2" onClick={() => openCreate(ROOT_FOLDER_ID)}>
                    <Folder className="w-4 h-4 mr-2 text-muted-foreground" />
                    新建文件夹
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}

        {rootDirectFiles.map((file) => renderTreeFile(file, ROOT_FOLDER_ID, 1))}
        {showRootFolders && rootChildren.map((folder) => renderFolder(folder, 1))}
        {searchValue.trim() && filteredFiles.length === 0 && (
          <p className="px-3 py-8 text-center text-xs text-muted-foreground" role="status">
            没有找到匹配的文件或知识库
          </p>
        )}
      </div>

      <Dialog
        open={dialog.open}
        onOpenChange={(open) => {
          if (!open) closeDialog()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {(() => {
                if (dialog.open && dialog.mode === 'rename') {
                  return '重命名文件夹'
                } else if (dialog.open && dialog.mode === 'move') {
                  return '移动文件夹'
                } else {
                  return '新建文件夹'
                }
              })()}
            </DialogTitle>
          </DialogHeader>

          {dialog.open && dialog.mode === 'move' ? (
            <div className="space-y-3">
              <div className="text-sm text-foreground">
                将{' '}
                <span className="font-medium">{folders.find((f) => f.id === dialog.folderId)?.name || '文件夹'}</span>{' '}
                移动到：
              </div>
              <Select value={moveParentId || ROOT_FOLDER_ID} onValueChange={setMoveParentId}>
                <SelectTrigger>
                  <SelectValue placeholder="选择目标目录" />
                </SelectTrigger>
                <SelectContent>
                  {moveTargetOptions.map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="text-xs text-muted-foreground">不支持移动到自身或子目录。</div>
            </div>
          ) : (
            <div className="space-y-2">
              <Input
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                placeholder="输入文件夹名称"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleSubmit()
                  }
                }}
                autoFocus
              />
              <div className="text-xs text-muted-foreground">支持多级目录：在任意文件夹下创建子文件夹。</div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              取消
            </Button>
            {dialog.open && dialog.mode === 'move' ? (
              <Button
                onClick={handleMoveSubmit}
                disabled={moveTargetOptions.length === 0 || !moveParentId || moveParentId === dialog.folderId}
              >
                移动
              </Button>
            ) : (
              <Button onClick={handleSubmit} disabled={!folderName.trim()}>
                确定
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
