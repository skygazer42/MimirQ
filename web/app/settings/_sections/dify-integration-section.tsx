'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertCircle, CheckCircle2, Copy, RefreshCw, Trash2 } from '@/components/icons'

import { SettingsNumberInput } from '@/components/settings/settings-number-input'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { SettingsSwitch } from '@/components/settings/settings-switch'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { InlineHelp } from '@/components/ui/inline-help'
import { settingsLayoutTokens, settingsTextTokens } from '@/components/ui/system-page-tokens'
import { datasetApi } from '@/lib/api/datasets'
import { formatApiError } from '@/lib/api-errors'
import { queryKeys } from '@/lib/query-keys'
import type { DifyExternalKnowledgeConfig } from '@/types/settings'
import { cn } from '@/lib/utils'
import type { Dataset } from '@/types/datasets'
import styles from '../settings.module.css'

type DifyIntegrationSectionProps = {
  difyExternalKnowledge: DifyExternalKnowledgeConfig
  updateDifyExternalKnowledge: (patch: Partial<DifyExternalKnowledgeConfig>) => void
}

type KnowledgeMap = Record<string, unknown>

const DATASET_SELECTOR_KEYS = ['dataset_ids', 'datasets', 'dataset_id'] as const

function isKnowledgeMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseKnowledgeMap(raw: string): KnowledgeMap {
  if (raw.trim() === '') return {}
  const parsed: unknown = JSON.parse(raw)
  if (!isKnowledgeMapping(parsed)) throw new TypeError('Knowledge map must be a JSON object')
  return parsed
}

function bindingDatasetIds(value: unknown): string[] {
  if (typeof value === 'string') return value ? [value] : []
  if (Array.isArray(value)) return Array.from(new Set(value.flatMap(bindingDatasetIds)))
  if (isKnowledgeMapping(value)) {
    for (const key of DATASET_SELECTOR_KEYS) {
      if (Object.hasOwn(value, key)) return bindingDatasetIds(value[key])
    }
  }
  return []
}

function formatKnowledgeMap(map: KnowledgeMap): string {
  return Object.keys(map).length ? JSON.stringify(map) : ''
}

function shortId(value: string): string {
  return value.length > 10 ? `${value.slice(0, 8)}…` : value
}

function slugify(value: string): string {
  const chars = Array.from(value.toLowerCase())
  const normalized = chars.map((char) => (/[a-z0-9\u4e00-\u9fa5]/u.test(char) ? char : '_')).join('')
  return normalized.split('_').filter(Boolean).join('_').slice(0, 36) || 'dataset'
}

function buildKnowledgeId(datasets: Dataset[]): string {
  if (datasets.length === 1) return `kb_${slugify(datasets[0].name)}`
  if (datasets.length > 1) return `kb_${datasets.length}_datasets`
  return 'kb_default'
}

function datasetLabel(dataset: Dataset | undefined, datasetId: string): string {
  if (!dataset) return shortId(datasetId)
  return `${dataset.name} [${shortId(dataset.id)}]`
}

export function DifyIntegrationSection({
  difyExternalKnowledge,
  updateDifyExternalKnowledge,
}: Readonly<DifyIntegrationSectionProps>) {
  const datasetsQuery = useQuery({
    queryKey: queryKeys.datasets.exhaustive(),
    queryFn: ({ signal }) => datasetApi.listAll(undefined, { signal }),
    retry: false,
  })
  const [selectedDatasetIds, setSelectedDatasetIds] = useState<string[]>([])
  const [knowledgeIdDraft, setKnowledgeIdDraft] = useState<string | null>(null)
  const [origin, setOrigin] = useState('')
  const [copied, setCopied] = useState(false)
  const copyOwnerRef = useRef({ active: true })
  const copyTimerRef = useRef<number | null>(null)

  const endpointUrl = `${origin}${difyExternalKnowledge.endpoint_path}`

  let knowledgeMap: KnowledgeMap = {}
  let knowledgeMapError: string | null = null
  try {
    knowledgeMap = parseKnowledgeMap(difyExternalKnowledge.knowledge_map_json)
  } catch {
    knowledgeMapError = '当前绑定配置不是有效的 JSON 对象，可重新生成绑定覆盖'
  }
  const knowledgeBindings = Object.entries(knowledgeMap)

  const selectedDatasets = useMemo(
    () => datasetsQuery.data?.filter((dataset) => selectedDatasetIds.includes(dataset.id)) ?? [],
    [datasetsQuery.data, selectedDatasetIds],
  )
  const suggestedKnowledgeId = buildKnowledgeId(selectedDatasets)
  const knowledgeId = knowledgeIdDraft ?? suggestedKnowledgeId

  useEffect(() => {
    const owner = { active: true }
    copyOwnerRef.current = owner
    setOrigin(globalThis.window.location.origin)
    return () => {
      owner.active = false
      if (copyTimerRef.current != null) globalThis.window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const toggleDataset = (datasetId: string) => {
    setSelectedDatasetIds((prev) =>
      prev.includes(datasetId) ? prev.filter((id) => id !== datasetId) : [...prev, datasetId],
    )
  }

  const writeBinding = () => {
    const ids = selectedDatasets.map((dataset) => dataset.id)
    if (ids.length === 0) return
    const draftId = knowledgeId.trim()
    const bindingId = draftId === '' ? suggestedKnowledgeId : draftId
    const current = Object.hasOwn(knowledgeMap, bindingId) ? knowledgeMap[bindingId] : undefined
    let binding: unknown = ids
    if (isKnowledgeMapping(current)) {
      const selector = DATASET_SELECTOR_KEYS.find((key) => Object.hasOwn(current, key)) ?? 'dataset_ids'
      binding = { ...current, [selector]: ids }
    }
    updateDifyExternalKnowledge({
      knowledge_map_json: formatKnowledgeMap({
        ...knowledgeMap,
        [bindingId]: binding,
      }),
    })
  }

  const removeBinding = (bindingId: string) => {
    const next = { ...knowledgeMap }
    delete next[bindingId]
    updateDifyExternalKnowledge({ knowledge_map_json: formatKnowledgeMap(next) })
  }

  const copyEndpoint = async () => {
    if (origin === '') return
    const owner = copyOwnerRef.current
    try {
      if (!navigator.clipboard?.writeText) throw new Error('当前浏览器不支持剪贴板复制')
      await navigator.clipboard.writeText(endpointUrl)
      if (!owner.active) return
      setCopied(true)
      if (copyTimerRef.current != null) globalThis.window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = globalThis.window.setTimeout(() => setCopied(false), 1200)
    } catch (error) {
      if (owner.active) toast.error(formatApiError(error, '复制接入地址失败'))
    }
  }

  const inputClassName = cn(
    settingsLayoutTokens.input,
    'border-input bg-background placeholder:text-muted-foreground focus-visible:border-input',
  )

  return (
    <div className={styles.integrationWorkspace}>
      <div className={styles.integrationToggle}>
        <label htmlFor="dify-enabled" className={settingsTextTokens.panelTitle}>
          开放检索接口
        </label>
        <p className={cn(settingsTextTokens.helpText, styles.integrationToggleHint)}>
          Dify 可通过下方接口检索已绑定的数据集。
        </p>
        <div className={cn(styles.integrationToggleStatus, 'flex shrink-0 items-center')}>
          <SettingsSwitch
            id="dify-enabled"
            checked={difyExternalKnowledge.enabled}
            onCheckedChange={(enabled) => updateDifyExternalKnowledge({ enabled })}
            aria-label="切换 Dify 外部知识库接入"
          />
        </div>
      </div>

      <div className={styles.integrationFlow}>
        <section aria-labelledby="dify-connection-title" className={styles.integrationGroup}>
          <h3 id="dify-connection-title" className={styles.integrationTitle}>
            连接凭证
          </h3>
          <form
            autoComplete="off"
            onSubmit={(event) => event.preventDefault()}
            className={styles.integrationCredentials}
          >
            <div className="min-w-0">
              <div id="dify-endpoint-label" className={styles.integrationLabel}>
                检索接入地址
              </div>
              <div className={styles.integrationEndpoint}>
                <code aria-labelledby="dify-endpoint-label">{endpointUrl}</code>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 shrink-0 gap-1.5 px-2 text-[13px] sm:h-9"
                  onClick={copyEndpoint}
                  disabled={origin === ''}
                  aria-label="复制检索地址"
                >
                  {copied ? <CheckCircle2 className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied ? '已复制' : '复制'}
                </Button>
              </div>
            </div>
            <div>
              <label htmlFor="dify-api-key" className={styles.integrationLabel}>
                API Key
              </label>
              <Input
                id="dify-api-key"
                type="password"
                name="dify-api-key"
                autoComplete="new-password"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                value={difyExternalKnowledge.api_keys}
                placeholder="Dify Bearer Token"
                className={cn(inputClassName, 'mt-2')}
                onChange={(event) => updateDifyExternalKnowledge({ api_keys: event.target.value })}
              />
            </div>
            <div className={styles.integrationRequestFields}>
              <div>
                <label htmlFor="dify-account" className={styles.integrationLabel}>
                  服务账号
                </label>
                <Input
                  id="dify-account"
                  value={difyExternalKnowledge.account_id}
                  className={cn(inputClassName, 'mt-2')}
                  onChange={(event) => updateDifyExternalKnowledge({ account_id: event.target.value })}
                />
              </div>
              <div>
                <label htmlFor="dify-top-k" className={styles.integrationLabel}>
                  最大返回条数
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <SettingsNumberInput
                    id="dify-top-k"
                    min={1}
                    max={200}
                    value={difyExternalKnowledge.top_k_max}
                    className={cn(inputClassName, 'tabular-nums')}
                    onValueChange={(topKMax) => updateDifyExternalKnowledge({ top_k_max: topKMax })}
                  />
                  <span className="text-[13px] text-muted-foreground">条</span>
                </div>
              </div>
            </div>
          </form>
        </section>

        <section aria-labelledby="dify-datasets-title" className={styles.integrationGroup}>
          <div className="flex items-center">
            <h3 id="dify-datasets-title" className={styles.integrationTitle}>
              数据集绑定
            </h3>
            <InlineHelp label="Dify 数据集绑定说明">将一个或多个数据集绑定到 Dify 使用的知识库标识</InlineHelp>
          </div>

          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span id="dify-dataset-label" className={styles.integrationLabel}>
                选择数据集
              </span>
              {selectedDatasets.length > 0 ? (
                <span className="text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
                  已选 {selectedDatasets.length} 项
                </span>
              ) : null}
            </div>
            <div role="group" aria-labelledby="dify-dataset-label" className={styles.integrationDatasetList}>
              {datasetsQuery.isLoading ? (
                <div role="status" className="flex items-center gap-2 px-3 py-3 text-[13px] text-muted-foreground">
                  <RefreshCw className="size-3.5 animate-spin motion-reduce:animate-none" />
                  正在加载数据集
                </div>
              ) : null}
              {datasetsQuery.isError ? (
                <Alert variant="destructive" className="m-3">
                  <AlertCircle className="size-4" />
                  <AlertTitle>数据集加载失败</AlertTitle>
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      {formatApiError(datasetsQuery.error, '请重新读取')}
                    </span>
                    <Button type="button" variant="ghost" size="sm" onClick={() => void datasetsQuery.refetch()}>
                      重试
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : null}
              {datasetsQuery.isSuccess && datasetsQuery.data.length === 0 ? (
                <div className="px-3 py-3 text-[13px] text-muted-foreground">暂无可绑定数据集</div>
              ) : null}
              {datasetsQuery.data?.map((dataset) => {
                const checked = selectedDatasetIds.includes(dataset.id)
                return (
                  <label key={dataset.id} className={styles.integrationDatasetRow} data-selected={checked}>
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleDataset(dataset.id)}
                      aria-label={dataset.name}
                    />
                    <span className={styles.integrationDatasetIdentity}>
                      <span className="min-w-0 break-words text-[13px] font-medium [overflow-wrap:anywhere]">
                        {dataset.name}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground" title={dataset.id}>
                        {shortId(dataset.id)}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className={styles.integrationBindingForm}>
            <div className="min-w-0 flex-1">
              <label htmlFor="dify-knowledge-id" className={styles.integrationLabel}>
                知识库标识{' '}
                <span className="ml-1 font-mono text-[13px] font-normal text-muted-foreground">knowledge_id</span>
              </label>
              <Input
                id="dify-knowledge-id"
                aria-label="knowledge_id"
                value={knowledgeId}
                className={cn(inputClassName, 'mt-2 font-mono')}
                placeholder="knowledge_id"
                onChange={(event) => setKnowledgeIdDraft(event.target.value)}
              />
            </div>
            <Button
              type="button"
              className="h-11 shrink-0 px-4 text-[13px] font-medium sm:h-9"
              disabled={selectedDatasets.length === 0}
              onClick={writeBinding}
            >
              生成绑定
            </Button>
          </div>

          {knowledgeMapError !== null || knowledgeBindings.length > 0 ? (
            <div className="mt-5 border-t border-border/60 pt-4">
              <div className="flex items-center gap-3">
                <h4 className={styles.integrationLabel}>已有绑定</h4>
                {knowledgeBindings.length > 0 ? (
                  <span className="text-[13px] tabular-nums text-muted-foreground">{knowledgeBindings.length} 条</span>
                ) : null}
              </div>
              {knowledgeMapError !== null ? (
                <Alert variant="destructive" className="mt-3">
                  <AlertCircle className="size-4" />
                  <AlertDescription className="break-words">{knowledgeMapError}</AlertDescription>
                </Alert>
              ) : null}
              <div className="mt-2 divide-y divide-border/60">
                {knowledgeBindings.map(([bindingId, datasetIds]) => (
                  <div key={bindingId} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="[overflow-wrap:anywhere] font-mono text-[13px] font-medium text-foreground">
                        {bindingId}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                        {bindingDatasetIds(datasetIds).map((datasetId) => (
                          <span
                            key={datasetId}
                            className="break-words text-[13px] leading-5 text-muted-foreground [overflow-wrap:anywhere]"
                          >
                            {datasetLabel(
                              datasetsQuery.data?.find((dataset) => dataset.id === datasetId),
                              datasetId,
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 shrink-0 gap-1.5 px-2 text-[13px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:h-9"
                      onClick={() => removeBinding(bindingId)}
                      aria-label={`删除 ${bindingId} 绑定`}
                    >
                      <Trash2 className="size-3.5" />
                      移除
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}
