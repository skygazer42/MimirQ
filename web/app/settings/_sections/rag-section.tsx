'use client'

import type { CSSProperties } from 'react'
import { SettingsNumberInput } from '@/components/settings/settings-number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SettingsSwitch } from '@/components/settings/settings-switch'
import type { RAGConfig } from '@/types/settings'
import { normalizeRerankerProvider, RERANKER_PROVIDER_OPTIONS } from '@/lib/reranker-provider-options'
import { InlineHelp } from '@/components/ui/inline-help'
import { usePipelineCapabilities } from '@/contexts/pipeline-capabilities-context'
import { clampChunkStrategySettings, resolveChunkStrategyContract } from '@/lib/chunk-strategies'
import styles from '../settings.module.css'

type RagSectionProps = {
  rag: RAGConfig
  updateRag: (patch: Partial<RAGConfig>) => void
}

export function RagSection({ rag, updateRag }: Readonly<RagSectionProps>) {
  const { capabilities } = usePipelineCapabilities()
  const contract = resolveChunkStrategyContract(rag.default_chunk_strategy, capabilities?.chunk_strategies)
  const unit = contract.unit === 'tokens' ? 'Token' : '字符'
  const overlapMax = Math.min(contract.overlap_max, Math.max(0, rag.chunk_size - 1))
  const isBm25IndexEnabled = rag.bm25_index_enabled
  const isRerankerEnabled = rag.enable_reranker
  const showImageInAnswer = rag.show_image_in_answer
  const rerankerProviderValue = normalizeRerankerProvider(rag.reranker_provider, rag.reranker_provider)

  return (
    <section className={styles.ragGroups}>
      <div className={styles.ragGroup}>
        <h3 className={styles.ragGroupTitle}>检索召回</h3>
        <div className={styles.ragSliderGrid}>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <div className={styles.parserFieldTitle}>召回 Top K</div>
              <span className={styles.rangeValue}>{rag.retrieval_top_k}</span>
            </div>
            <input
              type="range"
              aria-label="召回 Top K"
              min="1"
              max="20"
              value={rag.retrieval_top_k}
              onChange={(event) =>
                updateRag({
                  retrieval_top_k: event.currentTarget.valueAsNumber,
                })
              }
              className={styles.rangeInput}
              style={{ '--range-pct': `${((rag.retrieval_top_k - 1) / 19) * 100}%` } as CSSProperties}
            />
            <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">每次检索返回的最相关片段数</p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <div className={styles.parserFieldTitle}>相似度阈值</div>
              <span className={styles.rangeValue}>{rag.similarity_threshold.toFixed(1)}</span>
            </div>
            <input
              type="range"
              aria-label="相似度阈值"
              min="0"
              max="1"
              step="0.1"
              value={rag.similarity_threshold}
              onChange={(event) =>
                updateRag({
                  similarity_threshold: event.currentTarget.valueAsNumber,
                })
              }
              className={styles.rangeInput}
              style={{ '--range-pct': `${rag.similarity_threshold * 100}%` } as CSSProperties}
            />
            <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">过滤相关性低于此值的片段</p>
          </div>
        </div>

        <div className={styles.ragToggle} data-enabled={isBm25IndexEnabled}>
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-medium leading-[18px] text-foreground">
              BM25 关键字检索
              <InlineHelp label="BM25 检索模式说明">
                对应 hybrid / keyword 模式；关闭后将不再构建或使用 BM25 索引，省内存但可能降低精确词召回质量
              </InlineHelp>
            </div>
            <p className="mt-0.5 text-[11.5px] leading-4 text-muted-foreground">
              启用关键词通道，提升标题、编号与术语精确匹配
            </p>
          </div>
          <SettingsSwitch
            aria-label="切换 BM25 检索"
            checked={isBm25IndexEnabled}
            onCheckedChange={(checked) => updateRag({ bm25_index_enabled: checked })}
            className="shrink-0"
          />
        </div>
      </div>

      <div className={styles.ragGroup}>
        <div className={styles.ragBox}>
          <div className={styles.ragRow}>
            <div className="min-w-0 flex-1">
              <h3 className={styles.ragGroupTitle}>
                启用重排序
                <InlineHelp label="Reranker 说明">
                  对候选片段二次排序，通常可提升复杂问题质量，但会增加检索延迟和模型调用成本
                </InlineHelp>
              </h3>
              <p className="mt-0.5 text-[11.5px] leading-4 text-muted-foreground">
                开启后将作为默认重排配置，并同步至实验页
              </p>
            </div>
            <SettingsSwitch
              aria-label="切换重排器"
              checked={isRerankerEnabled}
              onCheckedChange={(checked) => updateRag({ enable_reranker: checked })}
              className="shrink-0"
            />
          </div>

          <div className={styles.ragParameters}>
            <div className={styles.parserField}>
              <div className={styles.parserFieldTitle}>重排服务</div>
              <Select value={rerankerProviderValue} onValueChange={(value) => updateRag({ reranker_provider: value })}>
                <SelectTrigger
                  aria-label="重排服务"
                  className="h-11 border-input bg-card text-base sm:h-8 sm:text-[13px]"
                >
                  <SelectValue placeholder="选择重排服务" />
                </SelectTrigger>
                <SelectContent>
                  {!RERANKER_PROVIDER_OPTIONS.some((option) => option.key === rerankerProviderValue) ? (
                    <SelectItem value={rerankerProviderValue} disabled>
                      {rag.reranker_provider}
                    </SelectItem>
                  ) : null}
                  {RERANKER_PROVIDER_OPTIONS.map((option) => (
                    <SelectItem key={option.key} value={option.key}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className={styles.parserField}>
              <div className={styles.parserFieldTitle}>重排数量</div>
              <SettingsNumberInput
                aria-label="重排数量"
                min={1}
                max={200}
                value={rag.reranker_top_n}
                onValueChange={(value) => updateRag({ reranker_top_n: value })}
                className="h-11 rounded-md border-input bg-card text-base sm:h-8 sm:text-[13px]"
              />
            </div>
          </div>
        </div>
      </div>

      <div className={styles.ragGroup}>
        <h3 className={styles.ragGroupTitle}>内容切分</h3>
        <div className={styles.ragChunkGrid}>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <div className={styles.parserFieldTitle}>分块大小</div>
              <span className={styles.rangeValue}>
                {contract.size_role === 'ignored' ? '不使用' : `${rag.chunk_size} ${unit}`}
              </span>
            </div>
            <div className="flex h-8 items-center">
              {contract.size_role !== 'ignored' ? (
                <input
                  type="range"
                  min={contract.size_min}
                  aria-label="分块大小"
                  max={contract.size_max}
                  step={contract.unit === 'tokens' ? 50 : 100}
                  value={rag.chunk_size}
                  onChange={(event) => {
                    const next = clampChunkStrategySettings(
                      rag.default_chunk_strategy,
                      event.currentTarget.valueAsNumber,
                      rag.chunk_overlap,
                      capabilities?.chunk_strategies,
                    )
                    updateRag({
                      chunk_size: next.chunkSize,
                      ...(next.chunkOverlap !== rag.chunk_overlap ? { chunk_overlap: next.chunkOverlap } : {}),
                    })
                  }}
                  className={styles.rangeInput}
                  style={
                    {
                      '--range-pct': `${((rag.chunk_size - contract.size_min) / (contract.size_max - contract.size_min)) * 100}%`,
                    } as CSSProperties
                  }
                />
              ) : null}
            </div>
            <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">
              {contract.size_note ?? `目标${unit}数`}
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <div className={styles.parserFieldTitle}>分块重叠</div>
              <span className={styles.rangeValue}>
                {contract.overlap_role === 'ignored' ? '不使用' : `${rag.chunk_overlap} ${unit}`}
              </span>
            </div>
            <div className="flex h-8 items-center">
              {contract.overlap_role !== 'ignored' ? (
                <input
                  type="range"
                  min="0"
                  max={overlapMax}
                  aria-label="分块重叠"
                  step="50"
                  value={rag.chunk_overlap}
                  onChange={(event) =>
                    updateRag({
                      chunk_overlap: Math.max(0, Math.min(overlapMax, event.currentTarget.valueAsNumber)),
                    })
                  }
                  className={styles.rangeInput}
                  style={
                    {
                      '--range-pct': `${overlapMax === 0 ? 0 : (rag.chunk_overlap / overlapMax) * 100}%`,
                    } as CSSProperties
                  }
                />
              ) : null}
            </div>
            <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">
              {contract.overlap_role === 'ignored'
                ? '此策略不使用重叠'
                : (contract.overlap_note ?? `相邻重叠${unit}数`)}
              <InlineHelp label="分块重叠说明">增加重叠可提高上下文连续性，但会增加索引体积</InlineHelp>
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <div className={styles.parserFieldTitle}>最小分块长度</div>
            </div>
            <SettingsNumberInput
              aria-label="最小分块长度"
              className="h-11 rounded-md border-input bg-card text-[13px] sm:h-8"
              value={rag.chunk_min_chars}
              onValueChange={(value) => updateRag({ chunk_min_chars: value })}
            />
            <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">
              丢弃过短分块
              <InlineHelp label="最小分块长度说明">0 表示关闭；图片和表格分块会尽量保留，避免误删结构化内容</InlineHelp>
            </p>
          </div>
        </div>
      </div>

      <div className={styles.ragGroup}>
        <div className={styles.ragBox}>
          <div className={styles.ragRow}>
            <div className="min-w-0 flex-1">
              <h3 className={styles.ragGroupTitle}>
                回答附图
                <InlineHelp label="回答附图说明">
                  召回命中图片证据时在答案末尾附上图片引用，只影响展示，不改变解析或索引
                </InlineHelp>
              </h3>
              <p className="mt-0.5 text-[11.5px] leading-4 text-muted-foreground">命中图片证据时在答案末尾附带引用</p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="rag-image-max" className="shrink-0 text-xs font-medium text-muted-foreground">
                  最多附图
                </label>
                <SettingsNumberInput
                  id="rag-image-max"
                  max={10}
                  value={rag.image_append_max}
                  disabled={!showImageInAnswer}
                  onValueChange={(value) => updateRag({ image_append_max: value })}
                  className="h-11 w-16 border-input bg-card text-center text-[13px] disabled:opacity-50 sm:h-8"
                />
              </div>
              <SettingsSwitch
                aria-label="切换回答附图"
                checked={showImageInAnswer}
                onCheckedChange={(checked) => updateRag({ show_image_in_answer: checked })}
                className="shrink-0"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
