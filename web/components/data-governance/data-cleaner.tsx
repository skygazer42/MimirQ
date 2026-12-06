'use client'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { FeedbackToast } from '@/components/feedback-toast'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Loader2, Wrench } from '@/components/icons'
import { useTranslations } from 'next-intl'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { pipelineApi } from '@/lib/api/pipeline'
import { promptTemplateApi } from '@/lib/api/prompts'
import { formatApiError } from '@/lib/api-errors'
import { queryKeys } from '@/lib/query-keys'
import type { CleanPreviewRequest, CleanPreviewResponse, LLMCleanPreviewRequest } from '@/types/processing'
import type { DocumentPipelineOptions } from '@/types/backend'
import { usePipelineOptions } from '@/contexts/pipeline-options-context'
import { CleanPreviewRuleStatsPanel } from '@/components/governance-profiles/clean-preview-rule-stats-panel'
import styles from './governance-inbox.module.css'

const DATA_CLEANER_INPUT_FORMAT_VALUES = ['markdown', 'html'] as const
const CLEANING_SWITCHES = [
  ['governance_pii_anonymize', 'PII 脱敏'],
  ['governance_secrets_redact', '密钥脱敏'],
  ['governance_drop_duplicate_paragraphs', '重复段清理'],
  ['governance_remove_noise_lines', '噪声行清理'],
  ['governance_remove_toc_lines', '目录行清理'],
  ['governance_remove_common_lines', '公共行清理'],
  ['governance_unwrap_lines', '断行合并'],
  ['governance_remove_boilerplate', '样板内容清理'],
  ['governance_normalize_tables', '表格规范化'],
  ['governance_normalize_urls', 'URL 规范化'],
  ['governance_strip_code_line_numbers', '代码行号清理'],
  ['governance_extract_frontmatter', '提取元数据'],
  ['governance_strip_frontmatter', '移除元数据'],
  ['governance_detect_language', '语言识别'],
  ['governance_extract_keywords', '关键词提取'],
  ['governance_trim_references', '参考文献清理'],
  ['governance_drop_outline_only', '过滤纯目录'],
  ['governance_drop_low_density', '过滤低密度内容'],
] as const satisfies ReadonlyArray<readonly [keyof DocumentPipelineOptions, string]>

type DataCleanerProps = {
  content: string
  disabled?: boolean
  onConfigure?: () => void
  resetRevision?: number
  onClean: (cleaned: string) => void
}

export function DataCleaner({
  content,
  resetRevision = 0,
  onClean,
  disabled = false,
  onConfigure,
}: Readonly<DataCleanerProps>) {
  const t = useTranslations('DataCleaner')
  const { options, updateOption, setEnabled } = usePipelineOptions()
  const [isApplying, setIsApplying] = useState(false)
  const [backendError, setBackendError] = useState<string | null>(null)
  const [backendInfo, setBackendInfo] = useState<string | null>(null)
  const [lastPreview, setLastPreview] = useState<CleanPreviewResponse | null>(null)
  const [inputFormat, setInputFormat] = useState<'markdown' | 'html'>('markdown')
  const [llmEnabled, setLlmEnabled] = useState(false)
  const [promptTemplateId, setPromptTemplateId] = useState<string>('')
  const inputChars = lastPreview?.input_chars
  const outputChars = lastPreview?.output_chars
  const activeApplyRef = useRef<AbortController | null>(null)
  const appliedPreviewRef = useRef<{ content: string; resetRevision: number } | null>(null)
  const onCleanRef = useRef(onClean)

  useLayoutEffect(() => {
    onCleanRef.current = onClean
  }, [onClean])

  const discardPreview = useCallback(() => {
    activeApplyRef.current?.abort()
    activeApplyRef.current = null
    appliedPreviewRef.current = null
    setIsApplying(false)
    setBackendError(null)
    setBackendInfo(null)
    setLastPreview(null)
  }, [])

  useLayoutEffect(() => {
    const applied = appliedPreviewRef.current
    if (applied?.content === content && applied.resetRevision === resetRevision) {
      appliedPreviewRef.current = null
      return
    }
    discardPreview()
  }, [content, discardPreview, resetRevision])

  useLayoutEffect(
    () => () => {
      activeApplyRef.current?.abort()
      activeApplyRef.current = null
    },
    [],
  )

  const promptTemplatesQuery = useQuery({
    queryKey: [...queryKeys.prompts.all, 'selection', { is_active: true }],
    queryFn: async ({ signal }) => {
      const response = await promptTemplateApi.list({ is_active: true, limit: 50 }, { signal })
      const templates = [...response.items]
      let page = response
      while (page.items.length > 0 && templates.length < response.total) {
        signal.throwIfAborted()
        page = await promptTemplateApi.list({ is_active: true, limit: 50, skip: templates.length }, { signal })
        templates.push(...page.items)
      }
      return templates
    },
  })
  const promptTemplates = promptTemplatesQuery.data ?? []
  const suggestedPatch = lastPreview?.suggested_pipeline_patch
  const activeRules = CLEANING_SWITCHES.filter(([key]) => options[key] === true)

  const handleApply = useCallback(async () => {
    if (activeApplyRef.current !== null || disabled || content.trim() === '') return
    const apply = new AbortController()
    activeApplyRef.current = apply
    setIsApplying(true)
    setBackendError(null)
    setBackendInfo(null)

    try {
      const opt = <T,>(value: T | null | undefined): T | undefined => value ?? undefined

      const request: CleanPreviewRequest = {
        markdown: content,
        use_default_rules: true,
        rules: Array.isArray(options.governance_regex_rules) ? options.governance_regex_rules : [],
        include_diff: true,
        diff_max_lines: 2000,
        input_format: inputFormat,
        html_xpath: inputFormat === 'html' ? options.governance_html_xpath || undefined : undefined,
        normalize_line_endings: true,
        trim_trailing_spaces: true,
        remove_toc_lines: opt(options.governance_remove_toc_lines),
        remove_noise_lines: opt(options.governance_remove_noise_lines),
        remove_common_lines: opt(options.governance_remove_common_lines),
        unwrap_lines: opt(options.governance_unwrap_lines),
        remove_boilerplate: opt(options.governance_remove_boilerplate),
        remove_images: opt(options.governance_remove_images),
        extract_frontmatter: opt(options.governance_extract_frontmatter),
        strip_frontmatter: opt(options.governance_strip_frontmatter),
        detect_language: opt(options.governance_detect_language),
        language_min_chars: opt(options.governance_language_min_chars),
        normalize_urls: opt(options.governance_normalize_urls),
        normalize_urls_strip_tracking: opt(options.governance_normalize_urls_strip_tracking),
        drop_duplicate_paragraphs: opt(options.governance_drop_duplicate_paragraphs),
        drop_duplicate_paragraphs_min_occurrences: opt(options.governance_drop_duplicate_paragraphs_min_occurrences),
        drop_duplicate_paragraphs_min_chars: opt(options.governance_drop_duplicate_paragraphs_min_chars),
        drop_duplicate_paragraphs_max_chars: opt(options.governance_drop_duplicate_paragraphs_max_chars),
        trim_references: opt(options.governance_trim_references),
        extract_keywords: opt(options.governance_extract_keywords),
        keywords_provider: opt(options.governance_keywords_provider),
        keywords_top_k: opt(options.governance_keywords_top_k),
        keywords_max_chars: opt(options.governance_keywords_max_chars),
        normalize_tables: opt(options.governance_normalize_tables),
        strip_code_line_numbers: opt(options.governance_strip_code_line_numbers),
        pii_anonymize: opt(options.governance_pii_anonymize),
        pii_mode: opt(options.governance_pii_mode),
        pii_mask: opt(options.governance_pii_mask),
        secrets_redact: opt(options.governance_secrets_redact),
        secrets_mode: opt(options.governance_secrets_mode),
        secrets_mask: opt(options.governance_secrets_mask),
        max_blank_lines: opt(options.governance_max_blank_lines),
        drop_outline_only: opt(options.governance_drop_outline_only),
        drop_outline_min_content_chars: opt(options.governance_drop_outline_min_content_chars),
        drop_outline_max_heading_ratio: opt(options.governance_drop_outline_max_heading_ratio),
        drop_low_density: opt(options.governance_drop_low_density),
        drop_low_density_threshold: opt(options.governance_drop_low_density_threshold),
        unwrap_max_line_length: opt(options.governance_unwrap_max_line_length),
        noise_min_chars: opt(options.governance_noise_min_chars),
        noise_ratio_threshold: opt(options.governance_noise_ratio_threshold),
        common_lines_min_occurrences: opt(options.governance_common_lines_min_docs),
      }

      const response = await pipelineApi.cleanPreview(request, { signal: apply.signal })
      if (activeApplyRef.current !== apply) return
      setLastPreview(response)

      const info: string[] = []
      if (typeof response.input_lines === 'number' && typeof response.output_lines === 'number') {
        info.push(
          t('info.cleaningStats', {
            inputLines: response.input_lines,
            outputLines: response.output_lines,
            removed: response.removed_lines ?? '—',
            added: response.added_lines ?? '—',
            changedLines: response.changed_lines ?? '—',
            inputChars: response.input_chars ?? '—',
            outputChars: response.output_chars ?? '—',
          }),
        )
      }

      if (typeof response.urls_changed === 'number' && response.urls_changed > 0) {
        info.push(t('info.urlsChanged', { count: response.urls_changed }))
      }
      if (typeof response.paragraphs_dropped === 'number' && response.paragraphs_dropped > 0) {
        info.push(t('info.paragraphsDropped', { count: response.paragraphs_dropped }))
      }
      if (typeof response.references_removed_lines === 'number' && response.references_removed_lines > 0) {
        info.push(t('info.referencesRemoved', { count: response.references_removed_lines }))
      }

      if (response.title) info.push(t('info.title', { value: response.title }))
      if (response.tags?.length) {
        const value = `${response.tags.slice(0, 12).join('，')}${response.tags.length > 12 ? '...' : ''}`
        info.push(t('info.tags', { value }))
      }
      if (response.language) {
        const confidence =
          typeof response.language_confidence === 'number'
            ? t('info.languageWithConfidence', {
                value: response.language,
                confidence: response.language_confidence.toFixed(2),
              })
            : response.language
        info.push(t('info.language', { value: confidence }))
      }
      if (response.keywords?.length) {
        const value = `${response.keywords.slice(0, 12).join('，')}${response.keywords.length > 12 ? '...' : ''}`
        info.push(t('info.keywords', { value }))
      }
      if (response.frontmatter) {
        const keys = Object.keys(response.frontmatter)
        if (keys.length) {
          const value = `${keys.slice(0, 8).join('，')}${keys.length > 8 ? '...' : ''}`
          info.push(t('info.frontmatter', { value }))
        }
      }

      if (response.pii_hits && Object.keys(response.pii_hits).length > 0) {
        const summary = Object.entries(response.pii_hits)
          .map(([key, value]) => `${key}=${value}`)
          .join('，')
        info.push(t('info.piiHits', { value: summary }))
      }
      if (response.secrets_hits && Object.keys(response.secrets_hits).length > 0) {
        const summary = Object.entries(response.secrets_hits)
          .map(([key, value]) => `${key}=${value}`)
          .join('，')
        info.push(t('info.secretsHits', { value: summary }))
      }
      setBackendInfo(info.length ? info.join('\n') : null)

      if (response.dropped) {
        setBackendError(
          t('errors.filtered', {
            reason: response.drop_reason ?? t('errors.qualityFilterTriggered'),
          }),
        )
        return
      }

      let next = response.markdown

      if (llmEnabled) {
        try {
          const llmRequest: LLMCleanPreviewRequest = {
            markdown: next,
            prompt_template_id: promptTemplateId === '' ? undefined : promptTemplateId,
          }
          const llmResponse = await pipelineApi.llmCleanPreview(llmRequest, { signal: apply.signal })
          if (activeApplyRef.current !== apply) return
          next = llmResponse.markdown
          if (llmResponse.warnings?.length) {
            setBackendError(llmResponse.warnings.join('；'))
          }
        } catch (error: unknown) {
          if (activeApplyRef.current !== apply) return
          setBackendError(formatApiError(error, t('errors.llmCleanFailedKeepPreview')))
        }
      }

      if (next !== content) appliedPreviewRef.current = { content: next, resetRevision }
      onCleanRef.current(next)
    } catch (error: unknown) {
      if (activeApplyRef.current !== apply) return
      setBackendError(formatApiError(error, t('errors.backendCleanFailed')))
    } finally {
      if (activeApplyRef.current === apply) {
        activeApplyRef.current = null
        setIsApplying(false)
      }
    }
  }, [content, disabled, inputFormat, llmEnabled, options, promptTemplateId, resetRevision, t])

  const applyPipelinePatch = useCallback(
    (patch: Partial<DocumentPipelineOptions>) => {
      setEnabled(true)
      for (const key of Object.keys(patch) as Array<keyof DocumentPipelineOptions>) {
        const value = patch[key]
        if (value === undefined) continue
        updateOption(key, value)
      }
    },
    [setEnabled, updateOption],
  )

  const enabledRuleCount =
    2 +
    activeRules.length +
    (typeof options.governance_max_blank_lines === 'number' ? 1 : 0) +
    (options.governance_remove_images && options.governance_remove_images !== 'none' ? 1 : 0)

  return (
    <>
      <div className={styles.toolLine}>
        <div className={styles.toolMetaRow}>
          <span>已启用 {enabledRuleCount} 项规则</span>
          {onConfigure && (
            <Button size="sm" variant="ghost" disabled={isApplying || disabled} onClick={onConfigure}>
              调整规则
            </Button>
          )}
        </div>
        <div className={styles.toolActions}>
          <Button className={styles.primaryAction} onClick={() => void handleApply()} disabled={isApplying || disabled}>
            {isApplying ? <Loader2 className={styles.spinner} /> : <Wrench className="size-3.5" />}
            {isApplying ? '正在清洗…' : '运行清洗'}
          </Button>
        </div>
      </div>
      <FeedbackToast type="error" message={backendError} id="governance-cleaning-feedback" />
      <div className={styles.toolBody}>
        <section className={styles.rulesCard} aria-label="当前已启用规则">
          <ul className={styles.rulesList}>
            <li>统一换行</li>
            <li>清理行尾空格</li>
            {activeRules.map(([key, label]) => (
              <li key={key}>{label}</li>
            ))}
            {typeof options.governance_max_blank_lines === 'number' && (
              <li>空行规整 · 最多 {options.governance_max_blank_lines} 行</li>
            )}
            {options.governance_remove_images && options.governance_remove_images !== 'none' && <li>图片清理</li>}
          </ul>
        </section>
        <div className={styles.optionsSection}>
          <div className={styles.propRow}>
            <span className={styles.fieldLabel}>输入格式</span>
            <div className={styles.inlineSegment} role="group" aria-label="输入格式" id="governance-clean-format">
              {DATA_CLEANER_INPUT_FORMAT_VALUES.map((format) => (
                <button
                  key={format}
                  type="button"
                  aria-pressed={inputFormat === format}
                  disabled={isApplying || disabled}
                  onClick={() => setInputFormat(format)}
                >
                  {format === 'markdown' ? 'Markdown' : 'HTML'}
                </button>
              ))}
            </div>
          </div>
          <label className={`${styles.switchControl} ${styles.switchRow}`}>
            <span>模型二次清洗</span>
            <input
              type="checkbox"
              checked={llmEnabled}
              disabled={isApplying || disabled}
              onChange={(event) => setLlmEnabled(event.target.checked)}
            />
          </label>
          {llmEnabled && (
            <div className={styles.propRow}>
              <label className={styles.fieldLabel} htmlFor="governance-clean-prompt">
                提示词模板
              </label>
              <Select
                value={promptTemplateId || '__empty__'}
                disabled={isApplying || disabled}
                onValueChange={(value) => setPromptTemplateId(value === '__empty__' ? '' : value)}
              >
                <SelectTrigger className={styles.fieldControl} id="governance-clean-prompt" aria-label="清洗提示词模板">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__empty__">默认提示词</SelectItem>
                  {promptTemplates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {llmEnabled && promptTemplatesQuery.isError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {formatApiError(promptTemplatesQuery.error, '清洗提示词模板读取失败')}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={promptTemplatesQuery.isFetching}
                  onClick={() => void promptTemplatesQuery.refetch()}
                >
                  重新读取模板
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </div>
        {lastPreview && (
          <details className={styles.compactDetails} open>
            <summary>清洗结果</summary>
            <div>
              {inputChars !== undefined && outputChars !== undefined && (
                <dl className={styles.cleanMetrics} aria-label="清洗前后字符数">
                  <div>
                    <dt>清洗前</dt>
                    <dd>{inputChars.toLocaleString()} 字</dd>
                  </div>
                  <div>
                    <dt>清洗后</dt>
                    <dd>{outputChars.toLocaleString()} 字</dd>
                  </div>
                </dl>
              )}
              {lastPreview.dropped ? (
                <Alert variant="destructive">
                  <AlertCircle className="size-4" />
                  <AlertDescription className="text-xs break-words">
                    当前规则会过滤该文档，正文已保留。请调整规则后重试。
                  </AlertDescription>
                </Alert>
              ) : (
                <p className="text-xs text-muted-foreground">清洗结果已放入正文，保存后用于切块。</p>
              )}
              {lastPreview.issues?.map((issue) => (
                <p key={issue.code} className="mt-2 text-xs leading-6 text-muted-foreground">
                  {issue.message}
                  {issue.count ? ' · ' + issue.count + ' 处' : ''}
                </p>
              ))}
              {suggestedPatch != null && Object.keys(suggestedPatch).length > 0 && (
                <Button
                  className={styles.primaryAction}
                  variant="ghost"
                  size="sm"
                  disabled={isApplying || disabled}
                  onClick={() => applyPipelinePatch(suggestedPatch)}
                >
                  应用建议规则
                </Button>
              )}
              {backendInfo && (
                <details className={styles.compactDetails}>
                  <summary>处理记录</summary>
                  <pre>{backendInfo}</pre>
                </details>
              )}
              {lastPreview.rule_stats?.length ? (
                <details className={`${styles.compactDetails} ${styles.ruleStats}`}>
                  <summary>规则命中记录</summary>
                  <CleanPreviewRuleStatsPanel ruleStats={lastPreview.rule_stats} />
                </details>
              ) : null}
              {lastPreview.diff_unified?.trim() && (
                <details className={styles.compactDetails}>
                  <summary>查看文本差异{lastPreview.diff_truncated ? '（已截断）' : ''}</summary>
                  <pre className={styles.diff}>{lastPreview.diff_unified}</pre>
                </details>
              )}
            </div>
          </details>
        )}
      </div>
    </>
  )
}
