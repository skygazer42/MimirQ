'use client'

import type { ReactNode } from 'react'
import { SettingsSwitchIndicator } from '@/components/settings/settings-switch'
import type { FeatureFlags } from '@/types/settings'
import type { ParserBackendIconKey } from '@/lib/parser-options'
import { Network, Search, Sparkles, type PlatformIcon } from '@/components/icons'
import { ParserIcon } from '@/components/parser-icon'
import { cn } from '@/lib/utils'
import styles from '../settings.module.css'

type CoreFeatureFlagDescriptor = {
  key: keyof FeatureFlags
  name: string
  description: string
  icon: PlatformIcon
  group: 'core'
  dependencies: string[]
}

type ParserFeatureFlagDescriptor = {
  key: keyof FeatureFlags
  name: string
  description: string
  parserIcon: ParserBackendIconKey
  group: 'parsers'
  dependencies: string[]
}

const CORE_FEATURE_FLAGS: readonly CoreFeatureFlagDescriptor[] = [
  {
    key: 'kg_enabled',
    name: 'KG 知识抽取',
    description: '自动抽取文档中的实体与关系',
    icon: Sparkles,
    group: 'core',
    dependencies: ['向量数据库（Milvus）', '大语言模型（LLM）'],
  },
  {
    key: 'llama_index_enabled',
    name: 'LlamaIndex 分块',
    description: '扩展高级语义与结构化切块策略',
    icon: Network,
    group: 'core',
    dependencies: [],
  },
]

const PARSER_FEATURE_FLAGS: readonly ParserFeatureFlagDescriptor[] = [
  {
    key: 'deepdoc_enabled',
    name: 'DeepDoc',
    description: '视觉与 OCR 解析，适合扫描件 PDF',
    parserIcon: 'deepdoc',
    group: 'parsers',
    dependencies: [],
  },
  {
    key: 'docling_enabled',
    name: 'Docling',
    description: '版面与表格结构感知抽取',
    parserIcon: 'docling',
    group: 'parsers',
    dependencies: [],
  },
  {
    key: 'markitdown_enabled',
    name: 'MarkItDown',
    description: '多格式 Office / 表格 / PDF 转 Markdown',
    parserIcon: 'markitdown',
    group: 'parsers',
    dependencies: [],
  },
  {
    key: 'etl4llm_enabled',
    name: 'ETL4LLM',
    description: '版面、表格与图片自建解析服务',
    parserIcon: 'etl4llm',
    group: 'parsers',
    dependencies: ['ETL4LLM 服务地址'],
  },
  {
    key: 'marker_enabled',
    name: 'Marker',
    description: '启发式 PDF 转 Markdown 解析服务',
    parserIcon: 'marker',
    group: 'parsers',
    dependencies: ['Marker 服务地址'],
  },
  {
    key: 'paddle_vl_enabled',
    name: 'PaddleOCR-VL',
    description: '扫描件 PDF 的 OCR 与版面识别',
    parserIcon: 'paddle_vl',
    group: 'parsers',
    dependencies: ['PaddleOCR-VL 服务地址'],
  },
  {
    key: 'textin_enabled',
    name: 'TextIn xParse',
    description: '外部 API 多格式转 Markdown',
    parserIcon: 'textin',
    group: 'parsers',
    dependencies: ['TextIn API 地址', 'TextIn APP ID', 'TextIn Secret Code'],
  },
  {
    key: 'mineru_enabled',
    name: 'MinerU',
    description: '复杂 PDF 本地服务或在线 API 解析',
    parserIcon: 'mineru',
    group: 'parsers',
    dependencies: ['本地 MinerU 服务地址或 API 令牌'],
  },
  {
    key: 'magicpdf_enabled',
    name: 'MagicPDF',
    description: '本地 magic-pdf 复杂版面解析',
    parserIcon: 'magicpdf',
    group: 'parsers',
    dependencies: ['magic-pdf'],
  },
]

type FeatureFlagsSectionProps = {
  getFeatureValue: (key: keyof FeatureFlags) => boolean
  toggleFeature: (key: keyof FeatureFlags) => void
  bm25Enabled?: boolean
  onToggleBm25?: () => void
}

function SwitchTile({
  name,
  description,
  icon,
  enabled,
  tooltip,
  onToggle,
}: Readonly<{
  name: string
  description: string
  icon: ReactNode
  enabled: boolean
  tooltip?: string
  onToggle: () => void
}>) {
  return (
    <button
      type="button"
      aria-pressed={enabled}
      title={tooltip ?? description}
      data-enabled={enabled}
      onClick={onToggle}
      className={cn(styles.switchTile, 'focus-ring')}
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium leading-[18px] text-foreground">{name}</span>
        <span className="mt-0.5 block truncate text-[11.5px] leading-4 text-muted-foreground">{description}</span>
      </span>
      <SettingsSwitchIndicator checked={enabled} />
    </button>
  )
}

export function FeatureFlagsSection({
  getFeatureValue,
  toggleFeature,
  bm25Enabled,
  onToggleBm25,
}: Readonly<FeatureFlagsSectionProps>) {
  return (
    <div className={styles.flagGroups}>
      <div className={styles.flagGroup}>
        <div className={styles.flagGroupHeader}>
          <h3 className={styles.flagGroupTitle}>检索与增强</h3>
          <span className={styles.flagGroupHint}>索引、图谱抽取与高级切块</span>
        </div>
        <div className={styles.switchGrid}>
          {onToggleBm25 !== undefined ? (
            <SwitchTile
              name="BM25 关键词索引"
              description="精确词与标题匹配，补充语义召回"
              icon={<Search className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
              enabled={Boolean(bm25Enabled)}
              onToggle={onToggleBm25}
            />
          ) : null}
          {CORE_FEATURE_FLAGS.map((feature) => {
            const Icon = feature.icon
            return (
              <SwitchTile
                key={feature.key}
                name={feature.name}
                description={feature.description}
                icon={<Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                enabled={getFeatureValue(feature.key)}
                tooltip={feature.dependencies.length > 0 ? `依赖：${feature.dependencies.join('、')}` : undefined}
                onToggle={() => toggleFeature(feature.key)}
              />
            )
          })}
        </div>
      </div>

      <div className={styles.flagGroup}>
        <div className={styles.flagGroupHeader}>
          <h3 className={styles.flagGroupTitle}>文档解析器</h3>
          <span className={styles.flagGroupHint}>外部解析引擎需配置服务地址</span>
        </div>
        <div className={styles.switchGrid}>
          {PARSER_FEATURE_FLAGS.map((feature) => (
            <SwitchTile
              key={feature.key}
              name={feature.name}
              description={feature.description}
              icon={<ParserIcon parser={feature.parserIcon} className="mt-0.5 size-[18px]" />}
              enabled={getFeatureValue(feature.key)}
              tooltip={feature.dependencies.length > 0 ? `依赖：${feature.dependencies.join('、')}` : undefined}
              onToggle={() => toggleFeature(feature.key)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
