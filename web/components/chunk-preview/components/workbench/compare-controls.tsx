'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, ChevronDown, Loader2, Play, Settings2, X } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ChunkStrategyDropdown } from '@/components/business/chunk-strategy-dropdown'
import { useChunkPreview } from '@/components/chunk-preview/context'
import { usePipelineCapabilities } from '@/contexts/pipeline-capabilities-context'
import { applyChunkEdits } from '@/components/chunk-preview/utils/chunk-edits'
import { chunkIsReviewed, chunkNeedsReview, isChunkOverrideDisabled } from '@/components/chunk-preview/utils/metadata'
import { resolveChunkStrategyContract } from '@/lib/chunk-strategies'
import styles from './compare.module.css'

export function CompareParameters({ variant = 'toolbar' }: Readonly<{ variant?: 'toolbar' | 'form' }>) {
  const {
    chunkStrategy,
    chunkSize,
    chunkOverlap,
    currentFile,
    isLoading,
    isSubmitting,
    updateSettings,
    runPreview,
    cancelPreview,
    toggleSettingsPanel,
  } = useChunkPreview()
  const { capabilities } = usePipelineCapabilities()
  const [sizeDraft, setSizeDraft] = useState(String(chunkSize))
  const [overlapDraft, setOverlapDraft] = useState(String(chunkOverlap))
  const [expanded, setExpanded] = useState(false)
  useEffect(() => setSizeDraft(String(chunkSize)), [chunkSize])
  useEffect(() => setOverlapDraft(String(chunkOverlap)), [chunkOverlap])
  const contract = resolveChunkStrategyContract(chunkStrategy, capabilities?.chunk_strategies)
  const { size_min: sizeMin, size_max: sizeMax, overlap_role: overlapRole } = contract
  const showSize = contract.size_role !== 'ignored'
  const showOverlap =
    showSize &&
    (overlapRole === 'primary' || overlapRole === 'dynamic' || (overlapRole === 'fallback' && variant === 'form'))
  const overlapMax = Math.min(contract.overlap_max, Math.max(0, chunkSize - 1))
  const unit = contract.unit === 'tokens' ? 'Token' : '字符'
  const setSize = (raw: string, commit = false) => {
    setSizeDraft(raw)
    const parsed = Number(raw)
    if (!raw.trim() || !Number.isFinite(parsed)) {
      if (commit) setSizeDraft(String(chunkSize))
      return
    }
    if (!commit && (!Number.isInteger(parsed) || parsed < sizeMin || parsed > sizeMax)) return
    const next = Math.max(sizeMin, Math.min(sizeMax, Math.trunc(parsed)))
    updateSettings({
      chunkSize: next,
      chunkOverlap: Math.min(chunkOverlap, Math.min(contract.overlap_max, Math.max(0, next - 1))),
    })
    if (commit) setSizeDraft(String(next))
  }
  const setOverlap = (raw: string, commit = false) => {
    setOverlapDraft(raw)
    const parsed = Number(raw)
    if (!raw.trim() || !Number.isFinite(parsed)) {
      if (commit) setOverlapDraft(String(chunkOverlap))
      return
    }
    if (!commit && (!Number.isInteger(parsed) || parsed < 0 || parsed > overlapMax)) return
    const next = Math.max(0, Math.min(overlapMax, Math.trunc(parsed)))
    updateSettings({ chunkOverlap: next })
    if (commit) setOverlapDraft(String(next))
  }
  return (
    <div
      className={variant === 'form' ? styles.formParameters : styles.parameters}
      aria-label="常用切块参数"
      data-compare-parameters
      data-expanded={expanded}
    >
      {variant === 'toolbar' && (
        <button
          type="button"
          className={styles.parameterSummary}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          <span>切块参数</span>
          <span className={styles.metadata}>
            {!showSize ? '内置规则' : showOverlap ? `${chunkSize} / ${chunkOverlap} ${unit}` : `${chunkSize} ${unit}`}
          </span>
          <ChevronDown />
        </button>
      )}
      <fieldset className="contents" disabled={isLoading || isSubmitting}>
        <div className={`${styles.parameter} ${styles.strategy}`}>
          <span>切块策略</span>
          <ChunkStrategyDropdown
            compact
            disabled={isLoading || isSubmitting}
            value={chunkStrategy}
            onChange={(strategy) => updateSettings({ strategy })}
          />
        </div>
        {showSize ? (
          <label
            className={styles.parameter}
            title={variant === 'toolbar' ? (contract.size_note ?? undefined) : undefined}
          >
            <span>目标长度</span>
            <span className={styles.numberInput}>
              <Input
                controlSize="sm"
                aria-label={`目标长度（${unit}）`}
                type="number"
                min={sizeMin}
                max={sizeMax}
                step={1}
                value={sizeDraft}
                onChange={(event) => setSize(event.target.value)}
                onBlur={(event) => setSize(event.target.value, true)}
              />
              <small>{unit}</small>
            </span>
            {variant === 'form' && contract.size_note && (
              <span className={styles.parameterNote}>{contract.size_note}</span>
            )}
          </label>
        ) : (
          <span className={styles.parameterNote}>{contract.size_note ?? '此策略按内置规则切分，无需设置长度'}</span>
        )}
        {showOverlap && (
          <label
            className={styles.parameter}
            title={variant === 'toolbar' ? (contract.overlap_note ?? undefined) : undefined}
          >
            <span>
              {overlapRole === 'fallback' ? (chunkStrategy === 'json' ? '回退重叠' : '超长细分重叠') : '重叠长度'}
            </span>
            <span className={styles.numberInput}>
              <Input
                controlSize="sm"
                aria-label={`重叠长度（${unit}）`}
                type="number"
                min={0}
                max={overlapMax}
                step={1}
                value={overlapDraft}
                onChange={(event) => setOverlap(event.target.value)}
                onBlur={(event) => setOverlap(event.target.value, true)}
              />
              <small>{unit}</small>
            </span>
            {variant === 'form' && contract.overlap_note && (
              <span className={styles.parameterNote}>{contract.overlap_note}</span>
            )}
          </label>
        )}
      </fieldset>
      {variant === 'toolbar' && (
        <div className={styles.parameterActions}>
          <Button
            variant="ghost"
            disabled={isSubmitting || isLoading}
            onClick={toggleSettingsPanel}
            aria-label="打开高级切块配置"
          >
            <Settings2 />
            更多参数
          </Button>
          <Button
            variant="outline"
            disabled={!currentFile || isSubmitting}
            onClick={() => (isLoading ? cancelPreview() : void runPreview({ force: true }))}
          >
            {isLoading ? (
              <X />
            ) : isSubmitting ? (
              <Loader2 className="animate-spin motion-reduce:animate-none" />
            ) : (
              <Play />
            )}
            {isLoading ? '取消预览' : '生成预览'}
          </Button>
        </div>
      )}
    </div>
  )
}

export function CompareFooter({ onOpenDocuments }: Readonly<{ onOpenDocuments: () => void }>) {
  const { previewData, chunkOverrides, selectedChunkIndex, datasetId, currentFileItem, isLoading } = useChunkPreview()
  let reviewCount = 0
  let reviewedCount = 0
  let disabledCount = 0
  if (previewData !== null) {
    for (const chunk of previewData.chunks) {
      const override = chunkOverrides[chunk.index]
      if (isChunkOverrideDisabled(override)) {
        disabledCount += 1
      } else if (chunkNeedsReview(applyChunkEdits(chunk, override))) {
        reviewCount += 1
      } else if (chunkIsReviewed(applyChunkEdits(chunk, override))) {
        reviewedCount += 1
      }
    }
  }
  const scope = datasetId ? currentFileItem?.datasetName || '已选数据集' : '解析工作区'
  return (
    <footer className={styles.footer}>
      <span>
        {isLoading
          ? '正在生成预览…'
          : previewData
            ? `${previewData.total_chunks_full ?? previewData.total_chunks} 个切块`
            : '尚未生成预览'}
      </span>
      {reviewCount > 0 && (
        <span className={styles.reviewCount}>
          <AlertCircle />
          {reviewCount} 项待复核
        </span>
      )}
      {disabledCount > 0 && <span>{disabledCount} 项已跳过</span>}
      {reviewedCount > 0 && <span className={styles.reviewedCount}>{reviewedCount} 项已复核</span>}
      {selectedChunkIndex !== null && <span className="hidden md:inline">当前第 {selectedChunkIndex + 1} 块</span>}
      <div className={styles.footerScope}>
        <span>数据范围</span>
        <Button variant="outline" onClick={onOpenDocuments} aria-label={`选择数据范围，当前${scope}`}>
          <span>{scope}</span>
          <ChevronDown />
        </Button>
      </div>
    </footer>
  )
}
