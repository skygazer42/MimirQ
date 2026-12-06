'use client'

import { useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, Copy, File, Fingerprint, Search } from '@/components/icons'
import { AuthImage } from '@/components/auth-image'
import { KnowledgeRetrievalPanel } from '@/components/knowledge/knowledge-retrieval-panel'
import { Button } from '@/components/ui/button'
import { FileTypeIcon } from '@/components/ui/file-type-icon'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { FieldMessage } from '@/components/ui/field-message'
import { LoadingButton } from '@/components/ui/loading-button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton'
import { resolveSafeCitationImageUrl } from '@/lib/citation-images'
import { getDocumentPreviewAnchorFromCitation } from '@/lib/document-preview-anchor'
import { prefetchDocumentView } from '@/lib/document-view-prefetch'
import { cn, detachPromise } from '@/lib/utils'
import { useDocumentView } from '@/store/document-view'
import { getCitationRange, type RetrievePreviewCitation } from '@/lib/citations'
import { useRetrievalPreview, type RetrievalOverrides, type RetrievalRun } from './use-retrieval-preview'
import styles from './retrieve-preview-panel.module.css'

type RetrievePreviewPanelProps = {
  selectedDatasetId: string | null | undefined
  availableDatasetIds?: readonly string[]
  aggregateDocuments?: number
  aggregateChunks?: number
  scopeLoading?: boolean
  scopeLabel?: string
  renderScopeBar?: (utilities: ReactNode) => ReactNode
  onGoToDocuments?: () => void
  className?: string
}

function getHitScore(hit: RetrievePreviewCitation): string {
  const score = hit.score ?? hit.relevance_score ?? hit.retrieval_score
  return score === undefined ? '—' : score.toFixed(3)
}

function matchedTerms(hit: RetrievePreviewCitation): string[] {
  return [...new Set(hit.matched_terms?.filter((term) => term.trim() !== ''))].slice(0, 24)
}

function HighlightedText({ text, terms }: Readonly<{ text: string; terms: string[] }>) {
  if (!terms.length) return text
  const escaped = [...terms]
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(${escaped.join('|')})`, 'gi')
  const matches = new Set(terms.map((term) => term.toLocaleLowerCase()))
  return text
    .split(pattern)
    .map((part, index) => (matches.has(part.toLocaleLowerCase()) ? <mark key={index}>{part}</mark> : part))
}

function HistoryList({
  items,
  currentId,
  disabled,
  onSelect,
  onClear,
}: Readonly<{
  items: RetrievalRun[]
  currentId?: number
  disabled: boolean
  onSelect: (run: RetrievalRun) => void
  onClear: () => void
}>) {
  return (
    <>
      <header className={styles.historyHeader}>
        <h2>最近检索</h2>
        {items.length > 0 ? <span className={styles.countBadge}>{items.length}</span> : null}
        {items.length > 0 ? (
          <Button variant="ghost" onClick={onClear}>
            清空
          </Button>
        ) : null}
      </header>
      <div className={styles.historyList}>
        {items.length ? (
          items.map((item) => (
            <button
              type="button"
              key={item.id}
              className={styles.historyItem}
              disabled={disabled}
              aria-current={item.id === currentId ? 'true' : undefined}
              onClick={() => onSelect(item)}
            >
              <span className={styles.historyQuery}>{item.query}</span>
              <span className={styles.historyMeta}>
                <time dateTime={new Date(item.timestamp).toISOString()}>
                  {new Date(item.timestamp).toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })}
                </time>
                <span>· {item.hits.length} 个片段</span>
                <span>· {(item.durationMs / 1000).toFixed(2)} 秒</span>
              </span>
              {item.appliedSummary ? (
                <span className={styles.historySummary} title={item.appliedSummary}>
                  {item.appliedSummary}
                </span>
              ) : null}
            </button>
          ))
        ) : (
          <p className={styles.historyEmpty}>本次会话的检索记录会保留在这里</p>
        )}
      </div>
    </>
  )
}

function EmptyState({
  icon,
  title,
  description,
  children,
}: Readonly<{ icon: ReactNode; title: string; description: string; children?: ReactNode }>) {
  return (
    <div className={styles.stateStage}>
      <div className={styles.emptyState}>
        <div className={styles.emptyIcon}>{icon}</div>
        <h3>{title}</h3>
        <p>{description}</p>
        {children}
      </div>
    </div>
  )
}

function OverrideSegments<T extends string>({
  label,
  value,
  options,
  onChange,
  compact = false,
}: Readonly<{
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  compact?: boolean
}>) {
  return (
    <fieldset className={cn(styles.segmentField, compact && styles.compactSegmentField)}>
      <legend>{label}</legend>
      <div className={styles.segments}>
        {options.map((option) => (
          <label key={option.value}>
            <input
              className="sr-only"
              type="radio"
              name={`retrieval-${label}`}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function ResultsSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <SkeletonRegion label={label} className={styles.skeletonList}>
      {[0, 1, 2].map((index) => (
        <div key={index} className={styles.skeletonCard}>
          <div className={styles.skeletonHeading}>
            <Skeleton className={styles.skeletonRank} />
            <Skeleton className={styles.skeletonTitle} />
            <Skeleton className={styles.skeletonScore} />
          </div>
          <Skeleton className={styles.skeletonLine} />
          <Skeleton className={styles.skeletonLine} />
          <Skeleton className={styles.skeletonMeta} />
        </div>
      ))}
    </SkeletonRegion>
  )
}

const MODE_OPTIONS = [
  { value: 'default', label: '默认' },
  { value: 'hybrid', label: '混合' },
  { value: 'vector', label: '向量' },
  { value: 'keyword', label: '全文' },
] as const
const TRI_STATE_OPTIONS = [
  { value: 'default', label: '默认' },
  { value: 'on', label: '开' },
  { value: 'off', label: '关' },
] as const

export function RetrievePreviewPanel({
  selectedDatasetId,
  availableDatasetIds,
  aggregateDocuments,
  aggregateChunks,
  scopeLoading = false,
  scopeLabel = selectedDatasetId || '全部数据集',
  renderScopeBar,
  onGoToDocuments,
  className,
}: Readonly<RetrievePreviewPanelProps>) {
  const preview = useRetrievalPreview(selectedDatasetId, availableDatasetIds)
  const { openDocument } = useDocumentView()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const detailRef = useRef<HTMLElement>(null)
  const selectedHitRef = useRef<HTMLButtonElement>(null)
  const [selection, setSelection] = useState<{ runId: number; index: number } | null>(null)
  const [mobileDetail, setMobileDetail] = useState(false)
  const [auditOpen, setAuditOpen] = useState(false)
  const { run, isSearching, error } = preview
  const hits = run?.hits ?? []
  const selectedIndex = run && selection?.runId === run.id ? Math.min(selection.index, hits.length - 1) : 0
  const activeHit = hits[selectedIndex]
  const terms = activeHit ? matchedTerms(activeHit) : []
  const activeName = activeHit?.document_name || '未命名文档'
  const imageUrl = activeHit ? resolveSafeCitationImageUrl(activeHit.img_url) : null
  const hasDetail = Boolean(activeHit && !isSearching)
  const hasHistory = preview.history.length > 0
  const showingDetail = Boolean(mobileDetail && hasDetail)
  const scopeIsEmpty = !scopeLoading && aggregateDocuments === 0
  const isPristine =
    !run && !isSearching && !error && !scopeLoading && preview.scopeError === null && preview.hasScope && !scopeIsEmpty
  const canSearch =
    preview.draft.trim() !== '' &&
    preview.hasScope &&
    preview.scopeError === null &&
    preview.overrideError === null &&
    !isSearching &&
    !scopeLoading &&
    !scopeIsEmpty

  function submitQuestion() {
    if (!canSearch) return
    setMobileDetail(false)
    detachPromise(preview.search())
  }

  function selectHit(index: number, reveal = false) {
    if (!run || index < 0 || index >= hits.length) return
    setSelection({ runId: run.id, index })
    if (reveal) {
      setMobileDetail(true)
      requestAnimationFrame(() => detailRef.current?.focus())
    }
  }

  function restoreRun(item: RetrievalRun) {
    preview.restore(item)
    setMobileDetail(false)
  }

  function setOverride<K extends keyof RetrievalOverrides>(key: K, value: RetrievalOverrides[K]) {
    preview.setOverrides((previous) => ({ ...previous, [key]: value }))
  }

  function prefetchHit(hit: RetrievePreviewCitation) {
    if (!hit.document_id) return
    prefetchDocumentView({
      documentId: hit.document_id,
      chunkId: hit.chunk_id,
    })
  }

  function openHit(hit: RetrievePreviewCitation) {
    if (!hit.document_id) return
    openDocument(hit.document_id, hit.chunk_id, getCitationRange(hit), {
      previewAnchor: getDocumentPreviewAnchorFromCitation(hit),
    })
  }

  async function copyHit() {
    if (!activeHit?.chunk_content) return
    try {
      await navigator.clipboard.writeText(activeHit.chunk_content)
      toast.success('已复制片段')
    } catch {
      toast.error('复制失败，请重试')
    }
  }

  const history = (
    <HistoryList
      items={preview.history}
      currentId={run?.id}
      disabled={isSearching}
      onSelect={restoreRun}
      onClear={preview.clearHistory}
    />
  )

  const scopeSummary = [
    aggregateDocuments ? `${aggregateDocuments.toLocaleString('zh-CN')} 份文档` : null,
    aggregateChunks ? `${aggregateChunks.toLocaleString('zh-CN')} 个分块` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const utilities = (
    <>
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" className={styles.utility}>
          <Fingerprint aria-hidden="true" />
          索引检查
        </Button>
      </SheetTrigger>
      <Button asChild variant="ghost" className={styles.utility}>
        <Link href="/settings#sec-rag">
          检索设置
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </Button>
    </>
  )

  return (
    <Sheet open={auditOpen} onOpenChange={setAuditOpen}>
      <div className={cn(styles.workbench, className)}>
        {renderScopeBar ? renderScopeBar(utilities) : <header className={styles.standaloneToolbar}>{utilities}</header>}
        <div
          className={styles.console}
          data-retrieval-console
          data-mobile-detail={showingDetail}
          data-has-detail={hasDetail}
          data-has-history={hasHistory}
          data-pristine={isPristine}
        >
          <aside className={styles.controlRail} aria-label="检索控制">
            <div className={styles.controlsScroll}>
              <form
                className={styles.composer}
                onSubmit={(event) => {
                  event.preventDefault()
                  submitQuestion()
                }}
              >
                <div className={styles.composerHeading}>
                  <label htmlFor="retrieval-question">检索问题</label>
                  {preview.draft.length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className={styles.clearButton}
                      onClick={() => {
                        preview.setDraft('')
                        inputRef.current?.focus()
                      }}
                      aria-label="清空问题"
                    >
                      清空
                    </Button>
                  ) : null}
                </div>
                <div className={styles.inputWrap}>
                  <textarea
                    id="retrieval-question"
                    ref={inputRef}
                    value={preview.draft}
                    onChange={(event) => preview.setDraft(event.target.value)}
                    placeholder="输入问题，检索文档内容"
                    rows={4}
                    maxLength={8000}
                    onKeyDown={(event) => {
                      if (
                        event.key === 'Enter' &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing &&
                        event.keyCode !== 229
                      ) {
                        event.preventDefault()
                        submitQuestion()
                      }
                    }}
                  />
                </div>
                <div className={styles.composerActions}>
                  <span>Enter 检索 · Shift+Enter 换行</span>
                  <LoadingButton
                    type="submit"
                    loading={isSearching}
                    aria-label={isSearching ? '检索中…' : '开始检索'}
                    title="检索（Enter）"
                    disabled={!canSearch}
                    className={styles.submit}
                  >
                    <Search className="size-3.5" aria-hidden="true" />
                    开始检索
                  </LoadingButton>
                </div>
              </form>
              <section className={styles.parameters} aria-label="检索参数">
                <header className={styles.parameterHeader}>
                  <h2>检索参数</h2>
                  <span className={cn(styles.overrideStatus, preview.overrideCount > 0 && styles.overrideActive)}>
                    {preview.overrideCount > 0 ? `已覆盖 ${preview.overrideCount} 项` : '跟随系统默认'}
                  </span>
                  {preview.overrideCount > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className={styles.clearButton}
                      onClick={preview.resetOverrides}
                    >
                      恢复默认
                    </Button>
                  ) : null}
                </header>
                <OverrideSegments
                  label="检索模式"
                  value={preview.overrides.retrievalMode}
                  options={MODE_OPTIONS}
                  onChange={(value) => setOverride('retrievalMode', value)}
                />
                <fieldset
                  className={styles.numericFields}
                  aria-label="召回数量与阈值"
                  aria-invalid={preview.overrideError !== null}
                  aria-describedby="retrieval-override-error"
                >
                  <label htmlFor="retrieval-top-k">
                    召回数量 Top K
                    <Input
                      id="retrieval-top-k"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={50}
                      step={1}
                      placeholder="默认"
                      value={preview.overrides.topK}
                      onChange={(event) => setOverride('topK', event.target.value)}
                      aria-describedby="retrieval-override-error"
                    />
                  </label>
                  <label htmlFor="retrieval-threshold">
                    相似度阈值
                    <Input
                      id="retrieval-threshold"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={1}
                      step={0.05}
                      placeholder="默认"
                      value={preview.overrides.scoreThreshold}
                      onChange={(event) => setOverride('scoreThreshold', event.target.value)}
                      aria-describedby="retrieval-override-error"
                    />
                  </label>
                </fieldset>
                <FieldMessage
                  id="retrieval-override-error"
                  error={preview.overrideError}
                  className={styles.parameterError}
                />
                <div className={styles.booleanFields}>
                  <OverrideSegments
                    compact
                    label="重排"
                    value={preview.overrides.reranker}
                    options={TRI_STATE_OPTIONS}
                    onChange={(value) => setOverride('reranker', value)}
                  />
                  <OverrideSegments
                    compact
                    label="图谱增强"
                    value={preview.overrides.useGraph}
                    options={TRI_STATE_OPTIONS}
                    onChange={(value) => setOverride('useGraph', value)}
                  />
                </div>
              </section>
            </div>
            <section className={styles.historyPane} aria-label="最近检索">
              {history}
            </section>
          </aside>
          <section className={styles.resultsPane} aria-label="检索结果与证据">
            {!isPristine ? (
              <div className={styles.resultsHeading}>
                <div className={styles.resultsTitle}>
                  <h2>命中片段{run ? <span className={styles.countBadge}>{hits.length}</span> : null}</h2>
                  {run && run.queryForRetrieval !== run.query ? (
                    <span className={styles.rewriteIndicator} title={run.queryForRetrieval}>
                      问题已改写
                    </span>
                  ) : null}
                </div>
                <div className={styles.telemetry} role="status" aria-live="polite">
                  {isSearching ? '正在检索…' : run ? `${(run.durationMs / 1000).toFixed(2)} 秒` : '按相关度排序'}
                  {run?.appliedSummary ? (
                    <span className={styles.appliedSummary} title={run.appliedSummary}>
                      {run.appliedSummary}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
            <div className={styles.evidenceSplit}>
              <div className={styles.resultsScroll} aria-busy={isSearching || (!run && scopeLoading)}>
                {isPristine ? (
                  <EmptyState
                    icon={<Search className="size-5" />}
                    title="在左侧输入问题开始检索测试"
                    description={`当前范围：${scopeLabel}${scopeSummary ? `（${scopeSummary}）` : ''}，${preview.overrideCount > 0 ? '检索时应用左侧参数覆盖。' : '默认沿用系统检索与重排配置。'}`}
                  >
                    <div className={styles.capabilities}>
                      <span>按相关度排序召回</span>
                      <span>命中词高亮定位</span>
                      <span>原文与分片溯源</span>
                    </div>
                  </EmptyState>
                ) : isSearching ? (
                  <ResultsSkeleton label="正在检索…" />
                ) : error ? (
                  <div role="alert" className={styles.errorState}>
                    <EmptyState icon={<Search className="size-6" />} title="检索未完成" description={error}>
                      <Button variant="outline" disabled={!canSearch} onClick={submitQuestion}>
                        重试
                      </Button>
                    </EmptyState>
                  </div>
                ) : !run && scopeLoading ? (
                  <ResultsSkeleton label="正在加载文档范围" />
                ) : preview.scopeError !== null ? (
                  <EmptyState
                    icon={<File className="size-6" />}
                    title="数据集范围过大"
                    description={preview.scopeError}
                  />
                ) : !preview.hasScope ? (
                  <EmptyState
                    icon={<File className="size-6" />}
                    title="还没有可检索的数据集"
                    description="先导入文档，再到这里测试检索结果。"
                  >
                    {onGoToDocuments ? (
                      <Button variant="outline" onClick={onGoToDocuments}>
                        前往文档
                      </Button>
                    ) : null}
                  </EmptyState>
                ) : !run && scopeIsEmpty ? (
                  <EmptyState
                    icon={<File className="size-6" />}
                    title="当前范围还没有文档"
                    description="先导入并完成文档处理，再测试检索结果。"
                  >
                    {onGoToDocuments ? (
                      <Button variant="outline" onClick={onGoToDocuments}>
                        前往文档
                      </Button>
                    ) : null}
                  </EmptyState>
                ) : !run ? null : !hits.length ? (
                  <EmptyState
                    icon={<Search className="size-6" />}
                    title="没有找到相关片段"
                    description="试试原文关键词，或切换顶部的数据集范围。"
                  >
                    <Button variant="outline" onClick={() => inputRef.current?.focus()}>
                      修改问题
                    </Button>
                  </EmptyState>
                ) : (
                  <ol className={styles.hitList} aria-label="命中片段">
                    {hits.map((hit, index) => (
                      <li key={`${run.id}-${index}`}>
                        <button
                          type="button"
                          ref={index === selectedIndex ? selectedHitRef : undefined}
                          className={styles.hit}
                          aria-pressed={index === selectedIndex}
                          aria-label={`查看片段 ${index + 1}：${hit.document_name || '未命名文档'}`}
                          onClick={() => selectHit(index, true)}
                          onMouseEnter={() => prefetchHit(hit)}
                          onFocus={() => prefetchHit(hit)}
                          onKeyDown={(event) => {
                            const next =
                              event.key === 'ArrowDown'
                                ? index + 1
                                : event.key === 'ArrowUp'
                                  ? index - 1
                                  : event.key === 'Home'
                                    ? 0
                                    : event.key === 'End'
                                      ? hits.length - 1
                                      : -1
                            if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
                              event.preventDefault()
                              selectHit(next)
                              const buttons = event.currentTarget.closest('ol')?.querySelectorAll('button')
                              buttons?.[Math.max(0, Math.min(next, hits.length - 1))]?.focus()
                            }
                          }}
                        >
                          <span className={styles.hitBody}>
                            <span className={styles.hitTitle}>
                              <span className={styles.rank}>{String(index + 1).padStart(2, '0')}</span>
                              <FileTypeIcon filename={hit.document_name} className={styles.documentIcon} />
                              <strong>{hit.document_name || '未命名文档'}</strong>
                              <span className={styles.hitScore}>{getHitScore(hit)}</span>
                            </span>
                            <span className={styles.hitExcerpt}>
                              <HighlightedText
                                text={hit.chunk_content || '该片段未返回正文。'}
                                terms={matchedTerms(hit)}
                              />
                            </span>
                            <span className={styles.hitMeta}>
                              {hit.policy_clause_number ? `§ ${hit.policy_clause_number} · ` : ''}
                              {hit.chunk_id || '未返回分片 ID'}
                              {hit.family_hit ? <span className={styles.familyTag}>同源命中</span> : null}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <section ref={detailRef} tabIndex={-1} className={styles.detailPane} aria-label="片段详情">
                <header className={styles.detailHeader}>
                  <Button
                    variant="ghost"
                    className={styles.back}
                    onClick={() => {
                      setMobileDetail(false)
                      requestAnimationFrame(() => selectedHitRef.current?.focus())
                    }}
                  >
                    <ArrowLeft className="size-4" />
                    返回结果
                  </Button>
                  <h2>片段详情</h2>
                  <span className={styles.detailCounter}>
                    {activeHit
                      ? `${String(selectedIndex + 1).padStart(2, '0')} / ${String(hits.length).padStart(2, '0')}`
                      : '—'}
                  </span>
                  <div className={styles.detailPaging}>
                    <IconButton
                      variant="ghost"
                      label="上一个片段"
                      disabled={!activeHit || selectedIndex <= 0}
                      onClick={() => selectHit(selectedIndex - 1)}
                    >
                      <ChevronLeft className="size-4" />
                    </IconButton>
                    <IconButton
                      variant="ghost"
                      label="下一个片段"
                      disabled={!activeHit || selectedIndex >= hits.length - 1}
                      onClick={() => selectHit(selectedIndex + 1)}
                    >
                      <ChevronRight className="size-4" />
                    </IconButton>
                  </div>
                </header>
                <div className={styles.detailScroll}>
                  {activeHit && !isSearching ? (
                    <article key={`${run?.id}-${selectedIndex}`} className={styles.fragment}>
                      <div className={styles.fragmentHeading}>
                        <h3>
                          <FileTypeIcon filename={activeHit.document_name} className={styles.documentIcon} />
                          <span>{activeName}</span>
                        </h3>
                        <div className={styles.relevance}>
                          <span>相关度</span>
                          <strong>{getHitScore(activeHit)}</strong>
                        </div>
                      </div>
                      <dl className={styles.metadata}>
                        {activeHit.policy_path_str ? (
                          <>
                            <dt>章节路径</dt>
                            <dd>{activeHit.policy_path_str}</dd>
                          </>
                        ) : null}
                        {activeHit.policy_clause_number ? (
                          <>
                            <dt>条款编号</dt>
                            <dd>{activeHit.policy_clause_number}</dd>
                          </>
                        ) : null}
                        {activeHit.chunk_id ? (
                          <>
                            <dt>分片 ID</dt>
                            <dd>{activeHit.chunk_id}</dd>
                          </>
                        ) : null}
                        {activeHit.family_hit ? (
                          <>
                            <dt>匹配方式</dt>
                            <dd>同源命中</dd>
                          </>
                        ) : null}
                        {activeHit.retrieval_role ? (
                          <>
                            <dt>召回来源</dt>
                            <dd>{activeHit.retrieval_role}</dd>
                          </>
                        ) : null}
                      </dl>
                      {run?.queryForRetrieval && run.queryForRetrieval !== run.query ? (
                        <div className={styles.rewritten}>
                          <h4>实际检索问题</h4>
                          <p>{run.queryForRetrieval}</p>
                        </div>
                      ) : null}
                      <section className={styles.contentSection}>
                        <h4>命中内容</h4>
                        <p className={styles.chunkText}>
                          <HighlightedText text={activeHit.chunk_content || '该片段未返回正文。'} terms={terms} />
                        </p>
                        {imageUrl ? (
                          <AuthImage
                            src={imageUrl}
                            alt="命中片段中的图片"
                            width={900}
                            height={600}
                            unoptimized
                            className={styles.chunkImage}
                          />
                        ) : null}
                      </section>
                      {terms.length ? (
                        <section className={styles.terms}>
                          <h4>匹配词</h4>
                          <div>
                            {terms.map((term) => (
                              <span key={term}>{term}</span>
                            ))}
                          </div>
                        </section>
                      ) : null}
                      <div className={styles.detailActions}>
                        <Button
                          variant="outline"
                          disabled={!activeHit.document_id}
                          onClick={() => openHit(activeHit)}
                          onMouseEnter={() => prefetchHit(activeHit)}
                          onFocus={() => prefetchHit(activeHit)}
                        >
                          <ArrowUpRight className="size-4" />
                          查看原文
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={!activeHit.chunk_content}
                          onClick={() => detachPromise(copyHit())}
                        >
                          <Copy className="size-4" />
                          复制内容
                        </Button>
                      </div>
                    </article>
                  ) : null}
                </div>
              </section>
            </div>
          </section>
        </div>
      </div>
      <SheetContent className={styles.auditSheet}>
        <SheetHeader>
          <SheetTitle>索引检查</SheetTitle>
          <SheetDescription>检查当前数据集的索引与文档是否一致。</SheetDescription>
        </SheetHeader>
        <div className={styles.auditBody}>
          {auditOpen ? (
            <KnowledgeRetrievalPanel
              key={selectedDatasetId}
              selectedDatasetId={selectedDatasetId ?? undefined}
              aggregateDocuments={aggregateDocuments}
              aggregateChunks={aggregateChunks}
              compact
            />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}
