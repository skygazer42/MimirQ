/**
 * 设置页面 - 系统配置管理
 */
'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { WorkspaceNotice, WorkspaceNoticeStack } from '@/components/ui/operational-workspace'
import { FeedbackToast } from '@/components/feedback-toast'
import { TenantPermissionGate } from '@/components/auth/tenant-permission-gate'
import { AppFrame } from '@/components/app-frame'
import { ModelConfigDialog } from '@/components/model-config-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton'
import { useLoadingPresentation } from '@/hooks/use-loading-presentation'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useChunkStrategyPreference } from '@/contexts/chunk-strategy-context'
import { useParserBackendPreference } from '@/contexts/parser-backend-context'
import { FeatureFlagsSection } from './_sections/feature-flags-section'
import { DifyIntegrationSection } from './_sections/dify-integration-section'
import { FrontendPreferencesSection } from './_sections/frontend-preferences-section'
import { GovernanceSection } from './_sections/governance-section'
import { IndustryRulesSection } from './_sections/industry-rules-section'
import { ModelProvidersSection } from './_sections/model-providers-section'
import { NavigationVisibilitySection } from './_sections/navigation-visibility-section'
import { ObservabilitySection } from './_sections/observability-section'
import { ParserServicesSection } from './_sections/parser-services-section'
import { RagSection } from './_sections/rag-section'
import { RuntimeControlsSection } from './_sections/runtime-controls-section'
import { SystemStatusSection } from './_sections/system-status-section'
import { useSettingsPageState } from './use-settings-page-state'
import { useAccessAdminSession } from './use-access-admin-session'
import {
  Activity,
  AuditLog,
  Blocks,
  DataGovernance,
  Gauge,
  Layout,
  ExternalBridge,
  Loader2,
  Model,
  Parsing,
  RefreshCw,
  RuleSet,
  Retrieval,
  Search,
  SlidersHorizontal,
  X,
  type PlatformIcon,
} from '@/components/icons'
import { cn } from '@/lib/utils'
import { TENANT_PERMISSIONS } from '@/lib/tenant-permissions'
import { useTenantAccess } from '@/hooks/use-tenant-access'
import { tenantAccessIsAdmin } from '@/lib/navigation-visibility'
import styles from './settings.module.css'

const SETTINGS_SECTION_GROUPS = [
  { id: 'general', label: '通用与状态' },
  { id: 'pipeline', label: '内容与检索' },
  { id: 'governance', label: '治理与规则' },
  { id: 'operations', label: '集成与运行' },
] as const
type SettingsGroupId = (typeof SETTINGS_SECTION_GROUPS)[number]['id']

type SettingsSectionDefinition = {
  id: string
  label: string
  hint: string
  group: SettingsGroupId
  column: 'full' | 'left' | 'right'
  keywords: string
  icon: PlatformIcon
  adminOnly?: boolean
}

const SETTINGS_SECTIONS: readonly SettingsSectionDefinition[] = [
  {
    id: 'sec-status',
    label: '系统状态',
    hint: '查看数据库、模型和解析服务的可用状态。',
    group: 'general',
    column: 'full',
    keywords: '数据库 向量 PostgreSQL Milvus LLM 嵌入 健康 服务状态',
    icon: Activity,
  },
  {
    id: 'sec-models',
    label: '模型接入',
    hint: '配置语言、嵌入和重排序模型。',
    group: 'general',
    column: 'left',
    keywords: 'LLM 嵌入 重排 OpenAI Ollama API Key 向量',
    icon: Model,
  },
  {
    id: 'sec-flags',
    label: '功能开关',
    hint: '外部解析器还需启动相应服务。',
    group: 'general',
    column: 'right',
    keywords: '开关 BM25 关键词 知识图谱 解析器 启用',
    icon: Blocks,
  },
  {
    id: 'sec-navigation',
    label: '导航显示',
    hint: '选择普通成员可见的功能入口，具体操作仍受成员权限限制。',
    group: 'general',
    column: 'right',
    keywords: '导航 入口 菜单 成员 可见',
    icon: Layout,
    adminOnly: true,
  },
  {
    id: 'sec-frontend',
    label: '处理偏好',
    hint: '保存在当前浏览器，用于新上传和预览。',
    group: 'pipeline',
    column: 'full',
    keywords: '解析 Docling OCR 切块 上传 管线 浏览器',
    icon: SlidersHorizontal,
  },
  {
    id: 'sec-rag',
    label: '检索与生成',
    hint: '调整召回、重排序和内容切分参数。',
    group: 'pipeline',
    column: 'left',
    keywords: 'Top K BM25 重排 reranker 切块 召回 相似度 RAG',
    icon: Retrieval,
  },
  {
    id: 'sec-parsers',
    label: '解析服务',
    hint: '设置各解析器的服务地址、超时和解析参数。',
    group: 'pipeline',
    column: 'right',
    keywords: '解析 Docling OCR MinerU Marker TextIn PaddleOCR 超时',
    icon: Parsing,
  },
  {
    id: 'sec-governance',
    label: '数据治理',
    hint: '文档脱敏、隔离与复核。',
    group: 'governance',
    column: 'left',
    keywords: '脱敏 PII 隔离 复核 密钥 secrets',
    icon: DataGovernance,
  },
  {
    id: 'sec-industry-rules',
    label: '行业规则',
    hint: '术语词库、匹配规则与意图规则。',
    group: 'governance',
    column: 'right',
    keywords: '术语 行业规则 词库 匹配 意图 ruleset',
    icon: RuleSet,
  },
  {
    id: 'sec-dify',
    label: 'Dify 外部知识库',
    hint: '提供 Dify 兼容检索接口，管理访问密钥与数据集绑定。',
    group: 'operations',
    column: 'left',
    keywords: 'Dify 集成 外部知识库 API Key 绑定',
    icon: ExternalBridge,
    adminOnly: true,
  },
  {
    id: 'sec-runtime',
    label: '运行控制',
    hint: '聊天、缓存、安全和子图编排。',
    group: 'operations',
    column: 'right',
    keywords: '缓存 限流 子图 LangGraph 聊天 心跳 安全 PII',
    icon: Gauge,
  },
  {
    id: 'sec-observability',
    label: '监控与审计',
    hint: '设置运行记录、审计和诊断选项。',
    group: 'operations',
    column: 'right',
    keywords: '审计 日志 监控 metrics agent 工具调用 诊断',
    icon: AuditLog,
    adminOnly: true,
  },
] as const

type SettingsPageState = ReturnType<typeof useSettingsPageState>
type ParserBackendPreference = ReturnType<typeof useParserBackendPreference>
type ChunkStrategyPreference = ReturnType<typeof useChunkStrategyPreference>
type SettingsContentProps = {
  state: SettingsPageState
  visibleSections: SettingsSectionDefinition[]
  isAdmin: boolean
  parserBackend: ParserBackendPreference['parserBackend']
  setParserBackend: ParserBackendPreference['setParserBackend']
  chunkStrategy: ChunkStrategyPreference['chunkStrategy']
  setChunkStrategy: ChunkStrategyPreference['setChunkStrategy']
}

function SettingsSectionFrame({
  section,
  children,
  hidden,
}: Readonly<{
  section: SettingsSectionDefinition
  children: ReactNode
  hidden: boolean
}>) {
  const Icon = section.icon

  return (
    <section
      id={section.id}
      hidden={hidden}
      data-settings-section
      data-group={section.group}
      data-column={section.column}
      aria-labelledby={`${section.id}-title`}
      className={styles.section}
    >
      <header className={styles.sectionHeader}>
        <span className={styles.sectionIcon}>
          <Icon appearance="color" aria-hidden="true" className="size-4" />
        </span>
        <div className={styles.sectionHeading}>
          <h2 id={`${section.id}-title`} className={styles.sectionTitle} tabIndex={-1}>
            {section.label}
          </h2>
          <p className={styles.sectionHint} title={section.hint}>
            {section.hint}
          </p>
        </div>
      </header>
      <div className={cn(styles.sectionBody, 'space-y-5')}>{children}</div>
    </section>
  )
}

export default function SettingsPage() {
  return (
    <TenantPermissionGate permission={TENANT_PERMISSIONS.SETTINGS_READ} pageName="系统设置">
      <SettingsPageContent />
    </TenantPermissionGate>
  )
}

function SettingsPageContent() {
  const state = useSettingsPageState()
  const session = useAccessAdminSession()
  const access = useTenantAccess()
  const isAdmin = tenantAccessIsAdmin(access.data)
  const visibleSections = useMemo(() => SETTINGS_SECTIONS.filter((section) => !section.adminOnly || isAdmin), [isAdmin])
  const { parserBackend, setParserBackend } = useParserBackendPreference()
  const { chunkStrategy, setChunkStrategy } = useChunkStrategyPreference()
  return (
    <AppFrame showBackground={false} className={styles.workspace}>
      <SettingsContent
        key={session}
        state={state}
        visibleSections={visibleSections}
        isAdmin={isAdmin}
        parserBackend={parserBackend}
        setParserBackend={setParserBackend}
        chunkStrategy={chunkStrategy}
        setChunkStrategy={setChunkStrategy}
      />

      <ModelConfigDialog
        provider={state.selectedProvider}
        open={state.dialogOpen}
        saving={state.saving}
        onClose={() => state.setDialogOpen(false)}
        onSave={state.handleSaveConfig}
      />
    </AppFrame>
  )
}

function SettingsContent({
  state,
  visibleSections,
  isAdmin,
  parserBackend,
  setParserBackend,
  chunkStrategy,
  setChunkStrategy,
}: Readonly<SettingsContentProps>) {
  const showInitialSkeleton = useLoadingPresentation(state.loading && !state.hasLoadedSettings)
  const [activeGroup, setActiveGroup] = useState<SettingsGroupId>('general')
  const [query, setQuery] = useState('')
  const [targetSectionId, setTargetSectionId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const readHash = () => {
      const id = window.location.hash.slice(1)
      const section = visibleSections.find((item) => item.id === id)
      const group = SETTINGS_SECTION_GROUPS.find((item) => `tab-${item.id}` === id)
      setActiveGroup(section?.group ?? group?.id ?? 'general')
      setQuery('')
      setTargetSectionId(section?.id ?? null)
      if (group) scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' })
    }
    readHash()
    window.addEventListener('hashchange', readHash)
    return () => window.removeEventListener('hashchange', readHash)
  }, [visibleSections])

  useLayoutEffect(() => {
    if (!targetSectionId || !state.hasLoadedSettings) return
    const frame = requestAnimationFrame(() => {
      document.getElementById(targetSectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      document.getElementById(`${targetSectionId}-title`)?.focus({ preventScroll: true })
      setTargetSectionId(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [targetSectionId, state.hasLoadedSettings])

  const updateHash = (id: string) => {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${id}`)
  }
  const selectTab = (group: SettingsGroupId) => {
    setActiveGroup(group)
    setQuery('')
    setTargetSectionId(null)
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' })
    updateHash(`tab-${group}`)
  }
  const selectSection = (id: string) => {
    const section = visibleSections.find((item) => item.id === id)
    if (!section) return
    setActiveGroup(section.group)
    setQuery('')
    setTargetSectionId(section.id)
    updateHash(section.id)
  }
  const search = query.trim().toLowerCase()
  const shownSectionIds = new Set(
    visibleSections
      .filter((section) =>
        search
          ? `${section.label} ${section.hint} ${section.keywords}`.toLowerCase().includes(search)
          : section.group === activeGroup,
      )
      .map((section) => section.id),
  )

  const hasFloatingSettingsError = state.hasLoadedSettings && state.loadError !== null
  const hasFloatingStatusError = shownSectionIds.has('sec-status') && Boolean(state.status) && state.statusError != null
  const visibleSaveError = state.saveError?.replace(/\s*\(request_id=[^)]+\)/g, '') ?? null
  const initialLoadErrorNotice =
    !state.hasLoadedSettings && state.loadError !== null ? (
      <div className={styles.alerts}>
        <WorkspaceNotice
          placement="inline"
          tone="error"
          titleAs="h5"
          title="首次读取设置失败"
          retry={() => void state.loadSettings()}
          retryLabel="重新读取设置"
          pending={state.loading}
        >
          {state.loadError}
        </WorkspaceNotice>
      </div>
    ) : null

  const sectionContent: Record<string, ReactNode> = {
    'sec-status': (
      <>
        {state.statusError != null && !state.status ? (
          <WorkspaceNotice
            tone="error"
            title="读取服务状态失败"
            retry={() => void state.reloadStatus()}
            retryLabel="重试服务状态"
            pending={state.statusLoading}
          >
            {state.statusError}
          </WorkspaceNotice>
        ) : null}
        {state.status ? (
          <SystemStatusSection status={state.status} backendMeta={state.backendMeta} />
        ) : state.statusError == null ? (
          <p role="status" className="text-[13px] leading-5 text-muted-foreground">
            {state.statusLoading ? '正在读取服务状态…' : '暂时无法读取服务状态。'}
          </p>
        ) : null}
      </>
    ),
    'sec-models': (
      <ModelProvidersSection
        groupedProviders={state.groupedProviders}
        onConfigure={state.handleConfigure}
        onConfigureReranker={() => selectSection('sec-rag')}
        retiredEmbeddingModel={state.retiredEmbeddingModel}
        reranker={state.ragMerged}
      />
    ),
    'sec-frontend': (
      <FrontendPreferencesSection
        parserBackend={parserBackend}
        setParserBackend={setParserBackend}
        chunkStrategy={chunkStrategy}
        setChunkStrategy={setChunkStrategy}
      />
    ),
    'sec-flags': (
      <FeatureFlagsSection
        getFeatureValue={state.getFeatureValue}
        toggleFeature={state.toggleFeature}
        bm25Enabled={state.ragMerged.bm25_index_enabled}
        onToggleBm25={() => state.updateRag({ bm25_index_enabled: !state.ragMerged.bm25_index_enabled })}
      />
    ),
    'sec-navigation': (
      <NavigationVisibilitySection navigation={state.navigationMerged} updateNavigation={state.updateNavigation} />
    ),
    'sec-rag': <RagSection rag={state.ragMerged} updateRag={state.updateRag} />,
    'sec-parsers': (
      <ParserServicesSection
        mineru={state.mineruMerged}
        etl4llm={state.etl4llmMerged}
        marker={state.markerMerged}
        docling={state.doclingMerged}
        paddleVl={state.paddleVlMerged}
        textIn={state.textInMerged}
        magicPdf={state.magicPdfMerged}
        updateMinerU={state.updateMinerU}
        updateEtl4Llm={state.updateEtl4Llm}
        updateMarker={state.updateMarker}
        updateDocling={state.updateDocling}
        updatePaddleVL={state.updatePaddleVL}
        updateTextIn={state.updateTextIn}
        updateMagicPDF={state.updateMagicPDF}
      />
    ),
    'sec-governance': (
      <GovernanceSection
        isGovernanceEnabled={state.isGovernanceEnabled}
        isPiiAnonymizeEnabled={state.isPiiAnonymizeEnabled}
        isSecretsRedactEnabled={state.isSecretsRedactEnabled}
        isQuarantineOnDropEnabled={state.isQuarantineOnDropEnabled}
        updateGovernance={state.updateGovernance}
      />
    ),
    'sec-industry-rules': <IndustryRulesSection />,
    'sec-dify': (
      <DifyIntegrationSection
        difyExternalKnowledge={state.difyExternalKnowledgeMerged}
        updateDifyExternalKnowledge={state.updateDifyExternalKnowledge}
      />
    ),
    'sec-runtime': (
      <RuntimeControlsSection
        chat={state.chatMerged}
        updateChat={state.updateChat}
        cache={state.cacheMerged}
        updateCache={state.updateCache}
        safety={state.safetyMerged}
        updateSafety={state.updateSafety}
        langgraph={state.langGraphMerged}
        updateLangGraph={state.updateLangGraph}
      />
    ),
    'sec-observability': (
      <ObservabilitySection observability={state.observabilityMerged} updateObservability={state.updateObservability} />
    ),
  }

  return (
    <Tabs
      value={activeGroup}
      onValueChange={(value) => selectTab(value as SettingsGroupId)}
      className={styles.layout}
      data-settings-workspace
    >
      <div className={styles.main}>
        <header className={styles.toolbar}>
          <div className={styles.heading}>
            <SlidersHorizontal aria-hidden="true" className="size-5 text-muted-foreground" />
            <h1>系统设置</h1>
          </div>
          <TabsList variant="underline" aria-label="设置分组" className={styles.tabs}>
            {SETTINGS_SECTION_GROUPS.map((group) => (
              <TabsTrigger
                key={group.id}
                value={group.id}
                id={`tab-${group.id}`}
                aria-controls={`settings-panel-${group.id}`}
                className={cn(styles.tab, 'focus-ring')}
              >
                {group.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <form role="search" autoComplete="off" onSubmit={(event) => event.preventDefault()} className={styles.search}>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              ref={searchRef}
              type="search"
              name="settings-search-query"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              aria-label="搜索设置项"
              placeholder="搜索设置项..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={cn(
                styles.searchInput,
                'pl-9 pr-10 [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none',
              )}
            />
            {query ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="清空搜索"
                className={styles.searchClear}
                onClick={() => {
                  setQuery('')
                  searchRef.current?.focus()
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            ) : null}
          </form>
          <div className={styles.toolbarStatus}>
            <div role="status" aria-live="polite" className="flex min-h-8 items-center gap-2">
              {state.loading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                  正在读取…
                </>
              ) : state.saveError ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void state.retrySave()}
                  className="h-11 text-destructive sm:h-8"
                >
                  重试保存
                </Button>
              ) : state.saving || state.hasChanges ? (
                <>
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                  正在保存…
                </>
              ) : null}
            </div>
          </div>
        </header>
        <FeedbackToast
          type="error"
          id="settings-save-error"
          message={visibleSaveError === null ? null : '设置未保存，修改已保留。'}
        />
        <div ref={scrollRef} className={styles.scroll} data-page-scroll-container>
          {hasFloatingSettingsError || hasFloatingStatusError || visibleSaveError !== null ? (
            <WorkspaceNoticeStack ariaLabel="系统设置同步提示">
              {visibleSaveError !== null ? (
                <WorkspaceNotice tone="error" titleAs="h5" title="设置未保存">
                  {visibleSaveError}
                </WorkspaceNotice>
              ) : null}
              {hasFloatingSettingsError ? (
                <WorkspaceNotice
                  tone="warning"
                  titleAs="h5"
                  title="设置同步异常"
                  retry={() => void state.loadSettings()}
                  retryLabel="重新读取设置"
                  pending={state.loading}
                >
                  {state.loadError}
                </WorkspaceNotice>
              ) : null}
              {hasFloatingStatusError ? (
                <WorkspaceNotice
                  tone="warning"
                  title="读取服务状态失败"
                  retry={() => void state.reloadStatus()}
                  retryLabel="重试服务状态"
                  pending={state.statusLoading}
                >
                  {state.statusError}
                </WorkspaceNotice>
              ) : null}
            </WorkspaceNoticeStack>
          ) : null}
          {showInitialSkeleton ? (
            <SkeletonRegion label="正在加载设置" className={styles.modules}>
              <div
                className={cn(
                  styles.sectionGrid,
                  activeGroup === 'governance' && styles.governanceGrid,
                  activeGroup === 'operations' && !isAdmin && styles.singleColumn,
                )}
              >
                {(['full', 'left', 'right'] as const).map((column) => {
                  const sections = visibleSections.filter(
                    (section) => section.group === activeGroup && section.column === column,
                  )
                  return sections.length ? (
                    <div key={column} className={styles.gridCol} data-settings-column={column}>
                      {sections.map((section) => (
                        <section
                          key={section.id}
                          className={styles.section}
                          data-column={column}
                          data-settings-skeleton={section.id}
                        >
                          <header className={styles.sectionHeader}>
                            <Skeleton className={cn(styles.sectionIcon, 'size-7 shrink-0')} />
                            <div className={styles.sectionHeading}>
                              <div className={styles.sectionTitle}>{section.label}</div>
                              <Skeleton className={cn(styles.sectionHint, 'mt-2 h-3 w-36 max-w-full')} />
                            </div>
                          </header>
                          <div className={styles.sectionBody}>
                            {column === 'full' ? (
                              <div className="flex min-h-8 flex-wrap items-center gap-5">
                                {[0, 1, 2, 3].map((key) => (
                                  <Skeleton key={key} className="h-3 w-28" />
                                ))}
                              </div>
                            ) : section.id === 'sec-models' ? (
                              <div className="grid grid-cols-2 gap-2">
                                {Array.from({ length: 14 }, (_, row) => (
                                  <Skeleton key={row} className="h-11 w-full" />
                                ))}
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-x-5">
                                {Array.from({ length: 8 }, (_, row) => (
                                  <div key={row} className="flex min-h-14 items-center justify-between gap-3">
                                    <Skeleton className="h-3 w-2/3" />
                                    <Skeleton className="h-5 w-9 rounded-full" />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </section>
                      ))}
                    </div>
                  ) : null
                })}
              </div>
            </SkeletonRegion>
          ) : state.loadError !== null && !state.hasLoadedSettings ? (
            initialLoadErrorNotice
          ) : (
            <>
              <div className={styles.modules} data-searching={Boolean(search)}>
                {SETTINGS_SECTION_GROUPS.map((group) => (
                  <div
                    key={group.id}
                    id={`settings-panel-${group.id}`}
                    role="tabpanel"
                    aria-labelledby={`tab-${group.id}`}
                    hidden={!search && activeGroup !== group.id}
                    className={cn(
                      styles.sectionGrid,
                      group.id === 'governance' && styles.governanceGrid,
                      group.id === 'operations' && !isAdmin && styles.singleColumn,
                    )}
                  >
                    {(['full', 'left', 'right'] as const).map((column) => {
                      const sections = visibleSections.filter(
                        (section) => section.group === group.id && section.column === column,
                      )
                      return sections.length ? (
                        <div key={column} className={styles.gridCol} data-settings-column={column}>
                          {sections.map((section) => (
                            <SettingsSectionFrame
                              key={section.id}
                              section={section}
                              hidden={!shownSectionIds.has(section.id)}
                            >
                              {sectionContent[section.id]}
                            </SettingsSectionFrame>
                          ))}
                        </div>
                      ) : null
                    })}
                  </div>
                ))}
              </div>
              {search && shownSectionIds.size === 0 ? (
                <div className={styles.empty} role="status">
                  <Search aria-hidden="true" className="size-5 text-muted-foreground" />
                  <p>未找到匹配的设置项</p>
                  <Button type="button" variant="outline" onClick={() => setQuery('')}>
                    清空搜索
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </Tabs>
  )
}
