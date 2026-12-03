'use client'

import { useState } from 'react'
import { PipelineOptionsPanel } from '@/components/pipeline-options-panel'
import { SettingsDialogContent } from '@/components/settings/settings-dialog-content'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogTrigger } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { usePipelineCapabilities } from '@/contexts/pipeline-capabilities-context'
import { PARSER_BACKEND_OPTIONS, getParserOption, type ParserBackendOption } from '@/lib/parser-options'
import { buildChunkStrategyCatalog, getChunkStrategyOption, type ChunkStrategyOption } from '@/lib/chunk-strategies'
import { normalizeParserBackendName } from '@/lib/parser-compat'
import {
  AlertCircle,
  FileText,
  Cpu,
  LayoutGrid,
  Cloud,
  ScanLine,
  ScanText,
  FileCode,
  Layers,
  Hash,
  AlignLeft,
  GitBranch,
  ChevronDown,
  ChevronRight,
  Check,
  type PlatformIcon,
} from '@/components/icons'
import { cn } from '@/lib/utils'
import styles from '../settings.module.css'

type FrontendPreferencesSectionProps = {
  parserBackend: string
  setParserBackend: (value: string) => void
  chunkStrategy: string
  setChunkStrategy: (value: string) => void
}

const PARSER_ICONS: Record<ParserBackendOption['icon'], PlatformIcon> = {
  auto: FileText,
  basic: FileText,
  docling: Cpu,
  layout: LayoutGrid,
  mineru: Cloud,
  deepdoc: ScanLine,
  deepseekocr: ScanText,
  markitdown: FileCode,
  magicpdf: LayoutGrid,
}
const CHUNK_ICONS: Record<ChunkStrategyOption['icon'], PlatformIcon> = {
  recursive: Layers,
  token: Hash,
  sentence: AlignLeft,
  separator: AlignLeft,
  hierarchical: GitBranch,
  integrated: Layers,
}
const PARSER_DESCRIPTIONS: Record<string, string> = {
  docling: '结构感知解析，可提取 PDF 结构与表格',
  marker: '将 PDF 转为 Markdown，可保留图片引用',
  etl4llm: '识别版面、表格与图片，需要自建服务',
  paddle_vl: '扫描件 PDF 的 OCR 与版面解析',
}

type PipelineChoice = {
  value: string
  label: string
  description: string
  icon: PlatformIcon
  unavailable?: { label: '待确认' | '不可用'; reason: string }
}

export function PipelineChoiceList({
  label,
  choices,
  value,
  onChange,
}: Readonly<{
  label: string
  choices: PipelineChoice[]
  value: string
  onChange: (value: string) => void
}>) {
  const availableChoices = choices.filter((choice) => !choice.unavailable)
  const unavailableChoices = choices.filter((choice) => choice.unavailable)
  const [expanded, setExpanded] = useState<boolean>()
  const showUnavailableChoices = expanded ?? unavailableChoices.some((choice) => choice.value === value)

  const renderChoice = (choice: PipelineChoice) => {
    const selected = choice.value === value
    const isUnavailable = choice.unavailable !== undefined
    const Icon = choice.icon
    return (
      <button
        key={choice.value}
        type="button"
        role="option"
        aria-selected={selected}
        disabled={isUnavailable}
        className={cn(styles.choice, 'focus-ring')}
        data-value={choice.value}
        data-selected={selected}
        data-disabled={isUnavailable}
        title={choice.unavailable?.reason}
        onClick={() => onChange(choice.value)}
      >
        <Icon className={cn(styles.choiceIcon, 'size-4 shrink-0')} />
        <span className={styles.choiceCopy}>
          <span className={styles.choiceName}>
            {choice.label}
            {choice.value === 'auto' && !choice.label.includes('推荐') ? (
              <span className={styles.recommended}>推荐</span>
            ) : null}
          </span>
          <span className={cn(styles.choiceDescription, 'block')}>{choice.description}</span>
          {choice.unavailable ? (
            <span className={cn(styles.choiceDescription, 'block')}>{choice.unavailable.reason}</span>
          ) : null}
        </span>
        {choice.unavailable ? (
          <span className={styles.availability}>{choice.unavailable.label}</span>
        ) : selected ? (
          <Check className="mt-0.5 size-4 shrink-0 text-foreground" />
        ) : null}
      </button>
    )
  }

  return (
    <div role="listbox" aria-label={label} className={styles.choices}>
      {availableChoices.map(renderChoice)}
      {unavailableChoices.length > 0 ? (
        <details
          className={styles.more}
          open={showUnavailableChoices}
          onToggle={(event) => setExpanded(event.currentTarget.open)}
        >
          <summary className={cn(styles.moreSummary, 'focus-ring')}>
            <span>
              暂不可用的{label}（{unavailableChoices.length}）
            </span>
            <ChevronRight className={cn(styles.advancedChevron, 'size-3.5')} />
          </summary>
          {label === '解析方式' ? (
            <p className={styles.moreHint}>可在「解析服务」中启用解析器；待确认的选项需先读取可用状态。</p>
          ) : null}
          {unavailableChoices.map(renderChoice)}
        </details>
      ) : null}
    </div>
  )
}

function PipelineChoiceSelect({
  label,
  triggerAriaLabel,
  selectedLabel,
  selectedIcon: SelectedIcon,
  note,
  choices,
  value,
  loading,
  error,
  onRetry,
  onChange,
}: Readonly<{
  label: string
  triggerAriaLabel: string
  selectedLabel: string
  selectedIcon: PlatformIcon
  note: string
  choices: PipelineChoice[]
  value: string
  loading: boolean
  error: string | null
  onRetry: () => void
  onChange: (value: string) => void
}>) {
  const [open, setOpen] = useState(false)

  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>默认{label}</span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={triggerAriaLabel}
            aria-haspopup="listbox"
            aria-expanded={open}
            data-open={open}
            className={cn(styles.value, 'focus-ring')}
          >
            <SelectedIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className={styles.valueCopy}>{selectedLabel}</span>
            <ChevronDown className={cn(styles.valueChevron, 'size-3.5 shrink-0 text-muted-foreground')} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            styles.choicePopover,
            'z-50 max-h-[min(420px,var(--radix-popover-content-available-height))] w-[max(340px,var(--radix-popover-trigger-width))] max-w-[var(--radix-popover-content-available-width)] overflow-y-auto overscroll-contain p-1.5',
          )}
        >
          {loading ? (
            <p role="status" className={styles.inspectorStatus}>
              正在读取可用选项…
            </p>
          ) : null}
          {error ? (
            <Alert variant="destructive" className="m-1.5">
              <AlertCircle className="size-4" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">无法读取解析能力。</span>
                <button type="button" className={cn(styles.retry, 'focus-ring')} onClick={onRetry}>
                  重试
                </button>
              </AlertDescription>
            </Alert>
          ) : null}
          <PipelineChoiceList
            label={label}
            choices={choices}
            value={value}
            onChange={(nextValue) => {
              onChange(nextValue)
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      <p className={styles.note}>{note}</p>
    </div>
  )
}

export function FrontendPreferencesSection({
  parserBackend,
  setParserBackend,
  chunkStrategy,
  setChunkStrategy,
}: Readonly<FrontendPreferencesSectionProps>) {
  const { capabilities, loading, error, refresh, parserBackendAvailable } = usePipelineCapabilities()
  const selectedParser = getParserOption(parserBackend)
  const ParserIcon = PARSER_ICONS[selectedParser.icon]
  const catalog = buildChunkStrategyCatalog(capabilities?.chunk_strategies)
  const normalizedChunkStrategy = chunkStrategy.trim().toLowerCase()
  const selectedChunk =
    catalog.find((choice) => choice.value === normalizedChunkStrategy) ?? getChunkStrategyOption(chunkStrategy)
  const ChunkIcon = CHUNK_ICONS[selectedChunk.icon]

  const parserChoices: PipelineChoice[] = PARSER_BACKEND_OPTIONS.map((option) => {
    const choice = {
      ...option,
      description: PARSER_DESCRIPTIONS[option.value] ?? option.description,
      icon: PARSER_ICONS[option.icon],
    }
    if (option.value === 'auto' || option.value === 'basic') return choice

    const available = parserBackendAvailable(option.value)
    if (available) return choice
    if (available === undefined) {
      return { ...choice, unavailable: { label: '待确认', reason: '尚未读取到该解析器的可用状态' } }
    }

    const notes = capabilities?.pdf_backends
      .find((item) => normalizeParserBackendName(item.name) === option.value)
      ?.notes?.trim()
    return {
      ...choice,
      unavailable: { label: '不可用', reason: notes ? notes : '此解析器暂不可用' },
    }
  })

  const chunkChoices: PipelineChoice[] = catalog.map((option) => ({
    ...option,
    icon: CHUNK_ICONS[option.icon],
    unavailable:
      option.disabled === true || option.available === false
        ? { label: '不可用', reason: '当前无法使用此切块策略' }
        : undefined,
  }))

  const selectedParserNote = PARSER_DESCRIPTIONS[selectedParser.value] ?? selectedParser.description
  const selectedChunkNote =
    chunkStrategy === 'langchain_recursive'
      ? '按段落、句号等分隔符递归切分，保留语义完整性。'
      : selectedChunk.description
  const capabilitiesLoading = loading && !capabilities

  return (
    <div className={styles.preferences}>
      <div className={styles.current}>
        <PipelineChoiceSelect
          label="解析方式"
          triggerAriaLabel="选择解析方式"
          selectedLabel={selectedParser.label}
          selectedIcon={ParserIcon}
          note={selectedParserNote}
          choices={parserChoices}
          value={selectedParser.value}
          loading={capabilitiesLoading}
          error={error}
          onRetry={() => void refresh()}
          onChange={setParserBackend}
        />
        <PipelineChoiceSelect
          label="切块策略"
          triggerAriaLabel="选择切块策略"
          selectedLabel={selectedChunk.label}
          selectedIcon={ChunkIcon}
          note={selectedChunkNote}
          choices={chunkChoices}
          value={selectedChunk.value}
          loading={capabilitiesLoading}
          error={error}
          onRetry={() => void refresh()}
          onChange={setChunkStrategy}
        />
        <Dialog>
          <div className={styles.advanced}>
            <DialogTrigger asChild>
              <button type="button" className={cn(styles.advancedSummary, 'focus-ring')}>
                <span className="min-w-0 flex-1">
                  <span className="block">管线高级选项</span>
                  <span className={cn(styles.advancedNote, 'block')}>索引策略、知识图谱与治理清洗</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </DialogTrigger>
          </div>
          <SettingsDialogContent
            title="管线高级选项"
            description="索引策略、知识图谱与治理清洗，修改即时保存到当前浏览器。"
            icon={GitBranch}
            footer={
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  完成
                </Button>
              </DialogClose>
            }
          >
            <PipelineOptionsPanel compact layout="form" />
          </SettingsDialogContent>
        </Dialog>
      </div>
    </div>
  )
}
