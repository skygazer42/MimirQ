'use client'

import { useState } from 'react'
import { ModelProviderCard } from '@/components/model-provider-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useIsMobile } from '@/hooks/use-media-query'
import { normalizeRerankerProvider, RERANKER_PROVIDER_OPTIONS } from '@/lib/reranker-provider-options'
import type { ModelProvider } from '@/types/models'
import type { RAGConfig } from '@/types/settings'
import type { PlatformIcon } from '@/components/icons'
import { ChevronDown, Cpu, Layers, Server } from '@/components/icons'
import styles from '../settings.module.css'

const PROVIDER_CATEGORIES = ['model', 'embedding'] as const
type ConfigurableCategory = (typeof PROVIDER_CATEGORIES)[number]

const CATEGORY_INFO: Record<ConfigurableCategory, { title: string; description: string; icon: PlatformIcon }> = {
  model: {
    title: '语言模型',
    description: '用于对话与文本生成',
    icon: Server,
  },
  embedding: {
    title: '嵌入模型',
    description: '向量化检索',
    icon: Cpu,
  },
}

type ModelProvidersSectionProps = {
  groupedProviders: Readonly<Record<ConfigurableCategory, readonly ModelProvider[]>>
  onConfigure: (provider: ModelProvider) => void
  onConfigureReranker: () => void
  retiredEmbeddingModel: string | null
  reranker: Pick<RAGConfig, 'enable_reranker' | 'reranker_provider'>
}

function ProviderGroup({
  category,
  providers,
  onConfigure,
}: Readonly<{
  category: ConfigurableCategory
  providers: readonly ModelProvider[]
  onConfigure: (provider: ModelProvider) => void
}>) {
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')
  const isMobile = useIsMobile()
  const info = CATEGORY_INFO[category]
  const InfoIcon = info.icon
  const configured = providers.filter((provider) => provider.isConfigured)
  const alternatives = providers.filter((provider) => !provider.isConfigured)
  const canCollapse = configured.length > 0 && alternatives.length > 0
  const search = query.trim().toLocaleLowerCase()
  const visibleAlternatives =
    isMobile && canCollapse
      ? alternatives.filter((provider) =>
          `${provider.name} ${provider.description}`.toLocaleLowerCase().includes(search),
        )
      : alternatives
  const alternativesId = `provider-alternatives-${category}`
  const cards = (items: readonly ModelProvider[]) => (
    <div className={styles.providerGrid}>
      {items.map((provider) => (
        <ModelProviderCard key={provider.id} provider={provider} onConfigure={onConfigure} />
      ))}
    </div>
  )

  return (
    <div className={styles.providerGroup} data-provider-category={category}>
      <div className={styles.providerGroupHeader}>
        <InfoIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <h3 className={styles.providerGroupTitle}>{info.title}</h3>
        <span className={styles.providerGroupHint}>{info.description}</span>
        {configured.length > 0 ? (
          <span className={styles.providerGroupCount}>
            {configured.length} / {providers.length}
          </span>
        ) : null}
      </div>
      {configured.length > 0 ? cards(configured) : null}
      {canCollapse ? (
        <div className={styles.providerAlternatives} data-expanded={expanded}>
          <button
            type="button"
            className={`${styles.providerDisclosure} focus-ring`}
            aria-expanded={expanded}
            aria-controls={alternativesId}
            onClick={() => setExpanded(!expanded)}
          >
            <span>其他可选服务商 ({alternatives.length})</span>
            <ChevronDown className="size-4" aria-hidden="true" />
          </button>
          <div id={alternativesId} className={styles.providerAlternativesBody}>
            <Input
              type="search"
              name={`${category}-provider-search`}
              autoComplete="off"
              aria-label={`搜索${info.title}服务商`}
              placeholder="搜索服务商"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={styles.providerSearch}
            />
            {visibleAlternatives.length > 0 ? (
              cards(visibleAlternatives)
            ) : (
              <p className={styles.providerGroupHint} role="status">
                没有匹配的服务商
              </p>
            )}
          </div>
        </div>
      ) : alternatives.length > 0 ? (
        cards(alternatives)
      ) : null}
    </div>
  )
}

export function ModelProvidersSection({
  groupedProviders,
  onConfigure,
  onConfigureReranker,
  retiredEmbeddingModel,
  reranker,
}: Readonly<ModelProvidersSectionProps>) {
  const rerankerProvider = normalizeRerankerProvider(reranker.reranker_provider, reranker.reranker_provider)
  const rerankerLabel =
    RERANKER_PROVIDER_OPTIONS.find((option) => option.key === rerankerProvider)?.label ?? rerankerProvider
  return (
    <section className={styles.providerGroups}>
      {retiredEmbeddingModel !== null ? (
        <p role="alert" className="mb-3 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs leading-5">
          {retiredEmbeddingModel === '' ? '当前嵌入配置' : `当前嵌入模型 ${retiredEmbeddingModel}`}{' '}
          使用已停用的本地推理。请配置向量模型服务后保存，已有索引需要重新入库。
        </p>
      ) : null}
      {PROVIDER_CATEGORIES.map((category) => (
        <ProviderGroup
          key={category}
          category={category}
          providers={groupedProviders[category]}
          onConfigure={onConfigure}
        />
      ))}
      <div className={styles.rerankerRow}>
        <div className={styles.rerankerMeta}>
          <Layers className="size-3.5 shrink-0 text-muted-foreground" />
          <h3 className={styles.providerGroupTitle}>重排序模型</h3>
          <span className={styles.providerGroupHint}>提升召回精排准确度</span>
          <span className={`${styles.providerGroupHint} inline-flex items-center gap-1.5`}>
            {reranker.enable_reranker ? (
              <span className="size-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
            ) : null}
            <span className="sr-only">{reranker.enable_reranker ? '已启用' : '未启用'}</span>
            {reranker.enable_reranker ? rerankerLabel : null}
          </span>
        </div>
        <Button type="button" variant="outline" aria-controls="sec-rag" onClick={onConfigureReranker}>
          配置重排服务
        </Button>
      </div>
    </section>
  )
}
