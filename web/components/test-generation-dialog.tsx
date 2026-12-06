'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslations } from 'next-intl'
import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CheckCircle2, ChevronRight, FileText, Info, MessageSquare, Sparkles, X } from '@/components/icons'
import { DatasetSelectField } from '@/components/ops/dataset-select-field'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LoadingButton } from '@/components/ui/loading-button'
import { WorkspaceNotice } from '@/components/ui/operational-workspace'
import { Switch } from '@/components/ui/switch'
import { evaluationApi, documentApi, chatApi } from '@/lib/api'
import { formatApiError } from '@/lib/api-errors'
import { getAuthSessionKey, subscribeAuthSession } from '@/lib/auth-storage'
import { queryKeys } from '@/lib/query-keys'
import {
  QUESTION_TYPE_OPTIONS,
  conversationQuestionRequestSchema,
  documentQuestionRequestSchema,
  questionDocumentPageSchema,
  type QuestionType,
} from '@/lib/question-generation-schema'
import { cn, detachPromise } from '@/lib/utils'
import type {
  TestGenFromDocsRequest,
  TestGenFromConversationsRequest,
  TestGenResponse,
  DocumentList,
  ConversationListResponse,
} from '@/types'

type SourceType = 'documents' | 'conversations'
type Step = 'select_source' | 'configure' | 'preview'
type GenerationRequest =
  | { sourceType: 'documents'; params: TestGenFromDocsRequest }
  | { sourceType: 'conversations'; params: TestGenFromConversationsRequest }
type GenerationResult = {
  autoSave: boolean
  response: Extract<TestGenResponse, { status: 'completed' }>
}
type SourceOption = { id: string; label: string; description?: string }
type DocumentSourceView = Readonly<{ data: DocumentList; datasetId: string; search: string; page: number }>
type ConversationSourceView = Readonly<{ data: ConversationListResponse; search: string; offsets: readonly number[] }>

type TestGenerationDialogProps = {
  open: boolean
  onClose: () => void
  onCasesSaved?: (caseIds: readonly string[]) => void
  initialSourceType?: SourceType
  initialDatasetId?: string
  initialDocumentIds?: string[]
}

const SOURCE_PAGE_SIZE = 50

export function TestGenerationDialog({ open, onClose, onCasesSaved, ...initial }: Readonly<TestGenerationDialogProps>) {
  const t = useTranslations('TestGenerationDialog')
  const queryClient = useQueryClient()
  const sessionKey = useSyncExternalStore(subscribeAuthSession, getAuthSessionKey, getAuthSessionKey)
  const requests = useRef(new Map<string, Promise<TestGenResponse>>())
  const [pendingSessions, setPendingSessions] = useState<ReadonlySet<string>>(new Set())
  const ownerRef = useRef<{ active: boolean } | null>(null)
  useLayoutEffect(() => {
    const owner = { active: true }
    ownerRef.current = owner
    return () => {
      owner.active = false
    }
  }, [])

  async function submit(request: GenerationRequest): Promise<TestGenResponse> {
    if (getAuthSessionKey() !== sessionKey) throw new Error(t('errors.sessionChanged'))
    if (requests.current.has(sessionKey)) throw new Error(t('errors.generationPending'))
    const owner = ownerRef.current!
    const promise =
      request.sourceType === 'documents'
        ? evaluationApi.generateFromDocuments(request.params)
        : evaluationApi.generateFromConversations(request.params)
    requests.current.set(sessionKey, promise)
    setPendingSessions(new Set(requests.current.keys()))
    try {
      return await promise
    } finally {
      requests.current.delete(sessionKey)
      if (owner.active) setPendingSessions(new Set(requests.current.keys()))
      if (getAuthSessionKey() === sessionKey && request.params.auto_save_as_cases !== false) {
        detachPromise(queryClient.invalidateQueries({ queryKey: queryKeys.evaluations.regressionCaseLists() }))
      }
    }
  }

  const editorKey = JSON.stringify([
    sessionKey,
    initial.initialSourceType,
    initial.initialDatasetId,
    initial.initialDocumentIds,
  ])
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
    >
      {open ? (
        <GenerationContent
          key={editorKey}
          {...initial}
          onClose={onClose}
          onCasesSaved={onCasesSaved}
          sessionKey={sessionKey}
          pending={pendingSessions.has(sessionKey)}
          submit={submit}
        />
      ) : null}
    </Dialog>
  )
}

function GenerationContent({
  onClose,
  onCasesSaved,
  initialSourceType,
  initialDatasetId,
  initialDocumentIds,
  sessionKey,
  pending,
  submit,
}: Readonly<
  Omit<TestGenerationDialogProps, 'open'> & {
    sessionKey: string
    pending: boolean
    submit: (request: GenerationRequest) => Promise<TestGenResponse>
  }
>) {
  const t = useTranslations('TestGenerationDialog')
  const commonT = useTranslations('Common')
  const formId = useId()
  const hasInitialDocuments = initialDocumentIds !== undefined && initialDocumentIds.length > 0
  const [step, setStep] = useState<Step>(hasInitialDocuments ? 'configure' : 'select_source')
  const [sourceType, setSourceType] = useState<SourceType>(
    hasInitialDocuments ? 'documents' : (initialSourceType ?? 'documents'),
  )
  const [selectedDatasetId, setSelectedDatasetId] = useState(initialDatasetId === undefined ? '' : initialDatasetId)
  const [selectedDocuments, setSelectedDocuments] = useState<ReadonlyMap<string, string>>(
    () => new Map(initialDocumentIds?.map((id) => [id, id] as const)),
  )
  const [selectedConversations, setSelectedConversations] = useState<ReadonlyMap<string, string>>(new Map())
  const [documentSearch, setDocumentSearch] = useState('')
  const [conversationSearch, setConversationSearch] = useState('')
  const [documentPage, setDocumentPage] = useState(0)
  const [conversationOffsets, setConversationOffsets] = useState<readonly number[]>([0])
  const [documentView, setDocumentView] = useState<DocumentSourceView | null>(null)
  const [conversationView, setConversationView] = useState<ConversationSourceView | null>(null)
  const [numQuestions, setNumQuestions] = useState(10)
  const [questionTypes, setQuestionTypes] = useState<ReadonlySet<QuestionType>>(
    () => new Set(['factual', 'multi_hop', 'comparison']),
  )
  const [qualityThreshold, setQualityThreshold] = useState(0.7)
  const [autoSave, setAutoSave] = useState(true)
  const [result, setResult] = useState<GenerationResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const scopeRef = useRef<{ active: boolean } | null>(null)
  useLayoutEffect(() => {
    const scope = { active: true }
    scopeRef.current = scope
    return () => {
      scope.active = false
    }
  }, [])

  const documentParams = {
    limit: SOURCE_PAGE_SIZE,
    skip: documentPage * SOURCE_PAGE_SIZE,
    status: 'completed',
    dataset_id: selectedDatasetId === '' ? undefined : selectedDatasetId,
    q: documentSearch.trim(),
  }
  const documentsQuery = useQuery({
    queryKey: queryKeys.documents.list(documentParams),
    enabled: sourceType === 'documents',
    queryFn: async ({ signal }) => {
      const page = await documentApi.list(documentParams, { signal })
      questionDocumentPageSchema.parse(page)
      return page
    },
  })
  const conversationParams = {
    limit: SOURCE_PAGE_SIZE,
    skip: conversationOffsets[conversationOffsets.length - 1],
    q: conversationSearch.trim(),
  }
  const conversationsQuery = useQuery({
    queryKey: queryKeys.chat.conversations(conversationParams),
    enabled: sourceType === 'conversations',
    queryFn: ({ signal }) => chatApi.listConversations(conversationParams, { signal }),
  })

  useLayoutEffect(() => {
    if (documentsQuery.data === undefined || documentsQuery.error !== null || documentsQuery.isPlaceholderData) return
    setDocumentView({
      data: documentsQuery.data,
      datasetId: selectedDatasetId,
      search: documentSearch,
      page: documentPage,
    })
  }, [
    documentsQuery.data,
    documentsQuery.error,
    documentsQuery.isPlaceholderData,
    selectedDatasetId,
    documentSearch,
    documentPage,
  ])
  useLayoutEffect(() => {
    if (
      conversationsQuery.data === undefined ||
      conversationsQuery.error !== null ||
      conversationsQuery.isPlaceholderData
    )
      return
    setConversationView({ data: conversationsQuery.data, search: conversationSearch, offsets: conversationOffsets })
  }, [
    conversationsQuery.data,
    conversationsQuery.error,
    conversationsQuery.isPlaceholderData,
    conversationSearch,
    conversationOffsets,
  ])

  let choices: SourceOption[] = []
  let displayedScope: string | null = null
  if (sourceType === 'documents' && documentView !== null) {
    choices = documentView.data.items.map((document) => ({
      id: document.id,
      label: document.filename,
      ...(document.chunk_count == null
        ? {}
        : { description: t('sourceView.chunkCount', { count: document.chunk_count }) }),
    }))
    const datasetScope = documentView.datasetId === '' ? t('sourceView.crossDataset') : documentView.datasetId
    const searchLabel = documentView.search.trim() === '' ? t('sourceView.noKeyword') : documentView.search
    displayedScope = t('sourceView.documents', {
      page: documentView.page + 1,
      dataset: datasetScope,
      search: searchLabel,
    })
  } else if (sourceType === 'conversations' && conversationView !== null) {
    choices = conversationView.data.items.map((conversation) => ({
      id: conversation.id,
      label: conversation.title ?? conversation.id,
      description: t('sourceView.messageCount', { count: conversation.message_count }),
    }))
    const searchLabel = conversationView.search.trim() === '' ? t('sourceView.noKeyword') : conversationView.search
    displayedScope = t('sourceView.conversations', { page: conversationView.offsets.length, search: searchLabel })
  }
  const sourceQuery = sourceType === 'documents' ? documentsQuery : conversationsQuery
  const hasSourceView = sourceType === 'documents' ? documentView !== null : conversationView !== null
  const sourceViewMatches =
    sourceType === 'documents'
      ? documentView !== null &&
        documentView.datasetId === selectedDatasetId &&
        documentView.search.trim() === documentSearch.trim() &&
        documentView.page === documentPage
      : conversationView !== null &&
        conversationView.search.trim() === conversationSearch.trim() &&
        conversationView.offsets[conversationView.offsets.length - 1] === conversationParams.skip
  const selection = sourceType === 'documents' ? selectedDocuments : selectedConversations
  const setSelection = sourceType === 'documents' ? setSelectedDocuments : setSelectedConversations
  const hasSource =
    sourceType === 'documents' ? selectedDocuments.size > 0 || selectedDatasetId !== '' : selectedConversations.size > 0

  function toggleSource(option: SourceOption) {
    setSelection((current) => {
      const next = new Map(current)
      if (next.has(option.id)) next.delete(option.id)
      else next.set(option.id, option.label)
      return next
    })
  }

  function restoreSourceView() {
    if (sourceType === 'documents' && documentView !== null) {
      setSelectedDatasetId(documentView.datasetId)
      setDocumentSearch(documentView.search)
      setDocumentPage(documentView.page)
    } else if (sourceType === 'conversations' && conversationView !== null) {
      setConversationSearch(conversationView.search)
      setConversationOffsets(conversationView.offsets)
    }
  }

  function nextSourcePage() {
    if (sourceType === 'documents' && documentView !== null) {
      const nextPage = documentView.page + 1
      if (
        selectedDatasetId === documentView.datasetId &&
        documentSearch.trim() === documentView.search.trim() &&
        documentPage === nextPage
      ) {
        detachPromise(documentsQuery.refetch())
        return
      }
      setSelectedDatasetId(documentView.datasetId)
      setDocumentSearch(documentView.search)
      setDocumentPage(nextPage)
    } else if (sourceType === 'conversations' && conversationView !== null) {
      const next = conversationView.data.next_skip
      if (next === null) return
      if (conversationSearch.trim() === conversationView.search.trim() && conversationParams.skip === next) {
        detachPromise(conversationsQuery.refetch())
        return
      }
      setConversationSearch(conversationView.search)
      setConversationOffsets([...conversationView.offsets, next])
    }
  }

  function previousSourcePage() {
    if (sourceType === 'documents' && documentView !== null) {
      const previousPage = documentView.page - 1
      if (
        selectedDatasetId === documentView.datasetId &&
        documentSearch.trim() === documentView.search.trim() &&
        documentPage === previousPage
      ) {
        detachPromise(documentsQuery.refetch())
        return
      }
      setSelectedDatasetId(documentView.datasetId)
      setDocumentSearch(documentView.search)
      setDocumentPage(previousPage)
    } else if (sourceType === 'conversations' && conversationView !== null) {
      const previousOffsets = conversationView.offsets.slice(0, -1)
      if (
        conversationSearch.trim() === conversationView.search.trim() &&
        conversationParams.skip === previousOffsets[previousOffsets.length - 1]
      ) {
        detachPromise(conversationsQuery.refetch())
        return
      }
      setConversationSearch(conversationView.search)
      setConversationOffsets(previousOffsets)
    }
  }

  function removeSource(id: string) {
    setSelection((current) => {
      const next = new Map(current)
      next.delete(id)
      return next
    })
  }

  function toggleQuestionType(type: QuestionType) {
    setQuestionTypes((current) => {
      const next = new Set(current)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }

  async function generate(): Promise<void> {
    if (pending) return
    let request: GenerationRequest
    try {
      request =
        sourceType === 'documents'
          ? {
              sourceType,
              params: documentQuestionRequestSchema.parse({
                ...(selectedDocuments.size === 0 ? { dataset_id: selectedDatasetId } : {}),
                document_ids: [...selectedDocuments.keys()],
                num_questions: numQuestions,
                question_types: [...questionTypes],
                auto_save_as_cases: autoSave,
              }),
            }
          : {
              sourceType,
              params: conversationQuestionRequestSchema.parse({
                conversation_ids: [...selectedConversations.keys()],
                num_questions: numQuestions,
                quality_threshold: qualityThreshold,
                auto_save_as_cases: autoSave,
              }),
            }
    } catch (cause) {
      setError(formatApiError(cause, t('errors.invalidParameters')))
      return
    }
    const scope = scopeRef.current!
    setError(null)
    let response: TestGenResponse
    try {
      response = await submit(request)
    } catch (cause) {
      if (scope.active && getAuthSessionKey() === sessionKey) {
        setError(
          formatApiError(cause, t('errors.generationFailed')) +
            (request.params.auto_save_as_cases === false ? '' : t('errors.confirmSavedBeforeRetry')),
        )
      }
      return
    }
    if (!scope.active || getAuthSessionKey() !== sessionKey) return
    if (response.status === 'failed') {
      setError(
        t('errors.serverFailed', { message: response.error_message }) +
          (request.params.auto_save_as_cases === false ? '' : t('errors.verifySavedCases')),
      )
      return
    }
    setResult({ autoSave: request.params.auto_save_as_cases !== false, response })
    setError(null)
    setStep('preview')
    if (response.saved_case_ids.length > 0) onCasesSaved?.(response.saved_case_ids)
  }

  return (
    <DialogContent className="flex max-h-[90dvh] w-full max-w-4xl flex-col gap-0 overflow-hidden bg-card p-0 sm:rounded-2xl">
      <div className="border-b border-border p-6 pr-12">
        <DialogTitle className="flex items-center gap-3 text-lg font-semibold text-foreground">
          <Sparkles className="size-5 text-primary" />
          {t('title')}
        </DialogTitle>
        <DialogDescription className="mt-1 text-xs text-muted-foreground">{t(`steps.${step}`)}</DialogDescription>
      </div>
      {pending ? (
        <p role="status" className="border-b border-border px-6 py-3 text-sm text-muted-foreground">
          {t('pending')}
        </p>
      ) : null}
      {error !== null ? (
        <div className="px-6 pt-4">
          <WorkspaceNotice>{error}</WorkspaceNotice>
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6">
        <fieldset disabled={pending} className="min-w-0 space-y-6">
          <legend className="sr-only">{t('fieldsetLabel')}</legend>
          {step === 'select_source' ? (
            <>
              <div role="group" aria-label={t('sourceType.label')} className="grid grid-cols-2 gap-4">
                <Button
                  type="button"
                  variant="outline"
                  aria-pressed={sourceType === 'documents'}
                  onClick={() => setSourceType('documents')}
                  className={cn(
                    'h-auto flex-col items-start whitespace-normal rounded-xl border-2 p-4 text-left',
                    sourceType === 'documents' ? 'border-info bg-info/10' : 'border-border/60',
                  )}
                >
                  <FileText className="mb-2 size-6 text-info" />
                  <span className="font-medium">{t('sourceType.documentsTitle')}</span>
                  <span className="mt-1 text-xs text-muted-foreground">{t('sourceType.documentsDescription')}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  aria-pressed={sourceType === 'conversations'}
                  onClick={() => setSourceType('conversations')}
                  className={cn(
                    'h-auto flex-col items-start whitespace-normal rounded-xl border-2 p-4 text-left',
                    sourceType === 'conversations' ? 'border-info bg-info/10' : 'border-border/60',
                  )}
                >
                  <MessageSquare className="mb-2 size-6 text-accent" />
                  <span className="font-medium">{t('sourceType.conversationsTitle')}</span>
                  <span className="mt-1 text-xs text-muted-foreground">{t('sourceType.conversationsDescription')}</span>
                </Button>
              </div>
              {sourceType === 'documents' ? (
                <>
                  <DatasetSelectField
                    value={selectedDatasetId}
                    allowAll
                    allLabel={t('dataset.allLabel')}
                    label={t('dataset.label')}
                    onChange={(id) => {
                      setSelectedDatasetId(id)
                      setDocumentPage(0)
                    }}
                  />
                  <p className="text-xs text-muted-foreground">{t('dataset.help')}</p>
                </>
              ) : null}
              <SourcePicker
                name={t(sourceType === 'documents' ? 'sources.document' : 'sources.conversation')}
                choices={choices}
                selected={selection}
                onToggle={toggleSource}
                onRemove={removeSource}
                onClear={() => setSelection(new Map())}
                search={sourceType === 'documents' ? documentSearch : conversationSearch}
                onSearchChange={(value) => {
                  if (sourceType === 'documents') {
                    setDocumentSearch(value)
                    setDocumentPage(0)
                  } else {
                    setConversationSearch(value)
                    setConversationOffsets([0])
                  }
                }}
                displayedScope={displayedScope}
                scopeChanged={hasSourceView && !sourceViewMatches}
                onRestore={restoreSourceView}
                page={
                  sourceType === 'documents'
                    ? documentView?.page
                    : conversationView === null
                      ? undefined
                      : conversationView.offsets.length - 1
                }
                canNext={
                  sourceType === 'documents'
                    ? documentView !== null && (documentView.page + 1) * SOURCE_PAGE_SIZE < documentView.data.total
                    : conversationView !== null && conversationView.data.has_more
                }
                onNext={nextSourcePage}
                onPrevious={previousSourcePage}
                total={sourceType === 'documents' ? documentView?.data.total : conversationView?.data.total}
                loading={!hasSourceView && sourceQuery.error === null}
                fetching={sourceQuery.isFetching}
                error={sourceQuery.error}
                onRetry={() => void sourceQuery.refetch()}
              />
            </>
          ) : null}
          {step === 'configure' ? (
            <>
              <p className="text-sm text-muted-foreground">
                {sourceType === 'documents'
                  ? selectedDocuments.size > 0
                    ? t('configuration.selectedDocuments', { count: selectedDocuments.size })
                    : t('configuration.datasetSample')
                  : t('configuration.selectedConversations', { count: selectedConversations.size })}
              </p>
              <div className="space-y-2">
                <Label htmlFor={`${formId}-count`}>{t('configuration.countLabel', { count: numQuestions })}</Label>
                <Input
                  id={`${formId}-count`}
                  type="range"
                  min={1}
                  max={50}
                  step={1}
                  value={numQuestions}
                  onChange={(event) => setNumQuestions(event.currentTarget.valueAsNumber)}
                />
                <p className="text-xs text-muted-foreground">{t('configuration.countHint')}</p>
              </div>
              {sourceType === 'documents' ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t('configuration.questionTypesLabel')}</p>
                  <div role="group" aria-label={t('configuration.questionTypesLabel')} className="flex flex-wrap gap-2">
                    {QUESTION_TYPE_OPTIONS.map((type) => (
                      <Button
                        key={type.key}
                        type="button"
                        variant="outline"
                        aria-pressed={questionTypes.has(type.key)}
                        onClick={() => toggleQuestionType(type.key)}
                        className={cn(
                          'h-auto flex-col items-start whitespace-normal rounded-lg border-2 px-4 py-2',
                          questionTypes.has(type.key) ? 'border-info bg-info/10 text-info' : 'border-border/60',
                        )}
                      >
                        <span>{t(`questionTypes.${type.key}.label`)}</span>
                        <span className="text-xs text-muted-foreground">
                          {t(`questionTypes.${type.key}.description`)}
                        </span>
                      </Button>
                    ))}
                  </div>
                  {questionTypes.size === 0 ? (
                    <p role="alert" className="text-sm text-destructive">
                      {t('configuration.questionTypeRequired')}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor={`${formId}-quality`}>
                    {t('configuration.qualityThresholdLabel', { value: qualityThreshold.toFixed(1) })}
                  </Label>
                  <Input
                    id={`${formId}-quality`}
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={qualityThreshold}
                    onChange={(event) => setQualityThreshold(event.currentTarget.valueAsNumber)}
                  />
                </div>
              )}
              <div className="flex items-start justify-between gap-4 rounded-lg bg-muted/40 p-4">
                <div className="space-y-1">
                  <Label htmlFor={`${formId}-save`}>{t('configuration.autoSaveLabel')}</Label>
                  <p className="text-xs text-muted-foreground">
                    {t(
                      sourceType === 'documents'
                        ? 'configuration.autoSaveDocuments'
                        : 'configuration.autoSaveConversations',
                    )}
                    {t('configuration.autoSaveHint')}
                  </p>
                </div>
                <Switch id={`${formId}-save`} checked={autoSave} onCheckedChange={setAutoSave} />
              </div>
            </>
          ) : null}
          {step === 'preview' && result !== null ? (
            <div className="space-y-4">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                {result.response.generated_questions.length > 0 ? (
                  result.autoSave &&
                  result.response.saved_case_ids.length < result.response.generated_questions.length ? (
                    <Info className="size-4 text-warning" />
                  ) : (
                    <CheckCircle2 className="size-4 text-success" />
                  )
                ) : null}
                {t('preview.summary', {
                  generated: result.response.generated_questions.length,
                  saved: result.response.saved_case_ids.length,
                })}
              </p>
              {result.response.generated_questions.length === 0 ? (
                <p className="py-8 text-center text-muted-foreground">{t('preview.empty')}</p>
              ) : (
                result.response.generated_questions.map((question, index) => {
                  const type = QUESTION_TYPE_OPTIONS.find((option) => option.key === question.metadata.question_type)
                  const save = question.metadata.auto_save
                  return (
                    <article key={index} className="space-y-2 rounded-lg border border-border bg-card p-4">
                      <h3 className="break-words text-sm font-medium">
                        {index + 1}. {question.question}
                      </h3>
                      {question.expected_answer === null ? null : (
                        <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
                          {t('preview.answer', { answer: question.expected_answer })}
                        </p>
                      )}
                      {type !== undefined ? (
                        <p className="text-xs text-info">{t(`questionTypes.${type.key}.label`)}</p>
                      ) : null}
                      <p className="[overflow-wrap:anywhere] text-xs text-muted-foreground">
                        {t('preview.source', {
                          source: t(question.source_type === 'document' ? 'sources.document' : 'sources.conversation'),
                        })}
                        {question.source_id === null ? null : ` · ${question.source_id}`}
                      </p>
                      {save !== undefined ? (
                        <p className={cn('break-words text-xs', save.saved ? 'text-success' : 'text-destructive')}>
                          {save.saved
                            ? t('preview.savedCase', { caseId: save.case_id })
                            : t('preview.unsavedCase', { reason: save.reason })}
                        </p>
                      ) : null}
                    </article>
                  )
                })
              )}
              {result.response.saved_case_ids.length > 0 ? (
                <p className="[overflow-wrap:anywhere] font-mono text-xs text-muted-foreground">
                  {t('preview.savedIdentities', { ids: result.response.saved_case_ids.join('、') })}
                </p>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-6">
        <Button type="button" variant="ghost" onClick={onClose}>
          {step === 'preview' ? t('actions.closeResult') : commonT('close')}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {step === 'select_source' ? (
            <Button type="button" disabled={pending || !hasSource} onClick={() => setStep('configure')}>
              {t('actions.next')}
              <ChevronRight className="ml-1 size-4" />
            </Button>
          ) : null}
          {step === 'configure' ? (
            <>
              {result !== null ? (
                <Button type="button" variant="ghost" disabled={pending} onClick={() => setStep('preview')}>
                  {t('actions.viewPrevious')}
                </Button>
              ) : null}
              <Button type="button" variant="outline" disabled={pending} onClick={() => setStep('select_source')}>
                {t('actions.back')}
              </Button>
              <LoadingButton
                loading={pending}
                disabled={!hasSource || (sourceType === 'documents' && questionTypes.size === 0)}
                onClick={() => detachPromise(generate())}
              >
                <Sparkles className="mr-2 size-4" />
                {t('actions.generate')}
              </LoadingButton>
            </>
          ) : null}
          {step === 'preview' ? (
            <Button type="button" variant="outline" disabled={pending} onClick={() => setStep('configure')}>
              {t('actions.regenerate')}
            </Button>
          ) : null}
        </div>
      </div>
    </DialogContent>
  )
}

function SourcePicker({
  name,
  choices,
  selected,
  onToggle,
  onRemove,
  onClear,
  search,
  onSearchChange,
  page,
  canNext,
  onNext,
  onPrevious,
  displayedScope,
  scopeChanged,
  onRestore,
  total,
  loading,
  fetching,
  error,
  onRetry,
}: Readonly<{
  name: string
  choices: readonly SourceOption[]
  selected: ReadonlyMap<string, string>
  onToggle: (option: SourceOption) => void
  onRemove: (id: string) => void
  onClear: () => void
  search: string
  onSearchChange: (value: string) => void
  page: number | undefined
  canNext: boolean
  onNext: () => void
  onPrevious: () => void
  displayedScope: string | null
  scopeChanged: boolean
  onRestore: () => void
  total: number | undefined
  loading: boolean
  fetching: boolean
  error: unknown
  onRetry: () => void
}>) {
  const t = useTranslations('TestGenerationDialog.sourcePicker')
  const searchId = useId()
  const visibleSelected = choices.filter((choice) => selected.has(choice.id)).length
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor={searchId}>{t('searchLabel', { name })}</Label>
        <Input id={searchId} value={search} onChange={(event) => onSearchChange(event.target.value)} />
      </div>
      {error !== null ? (
        <WorkspaceNotice retry={onRetry} pending={fetching}>
          {formatApiError(error, t('readFailed', { name }))}
        </WorkspaceNotice>
      ) : null}
      {displayedScope !== null ? (
        <p className="break-words text-xs text-muted-foreground">{t('currentScope', { scope: displayedScope })}</p>
      ) : null}
      {scopeChanged ? (
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>{t('scopeChanged')}</p>
          <Button type="button" size="sm" variant="ghost" onClick={onRestore}>
            {t('restoreScope')}
          </Button>
        </div>
      ) : null}
      {loading || fetching ? (
        <p role="status" className="text-xs text-muted-foreground">
          {t(loading ? 'loading' : 'refreshing')}
        </p>
      ) : null}
      {choices.length > 0 ? (
        <fieldset className="max-h-64 min-w-0 overflow-y-auto rounded-lg border border-border/60">
          <legend className="sr-only">{t('selectionLabel', { name })}</legend>
          {choices.map((choice) => (
            <label
              key={choice.id}
              className="flex cursor-pointer items-start gap-3 border-b border-border/60 p-3 last:border-0 hover:bg-muted/30"
            >
              <Checkbox
                checked={selected.has(choice.id)}
                onCheckedChange={() => onToggle(choice)}
                className="mt-1 size-4 shrink-0"
              />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="block break-words text-sm">{choice.label}</span>
                <span className="block [overflow-wrap:anywhere] font-mono text-[11px] text-muted-foreground">
                  {choice.id}
                </span>
              </span>
              {choice.description === undefined ? null : (
                <span className="shrink-0 text-xs text-muted-foreground">{choice.description}</span>
              )}
            </label>
          ))}
        </fieldset>
      ) : !loading && !fetching && !scopeChanged && error === null ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {t(search.trim().length > 0 ? 'emptyFiltered' : 'emptyPage', { name })}
        </p>
      ) : null}
      {total !== undefined && page !== undefined ? (
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{t('pageSummary', { page: page + 1, total, name })}</span>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" disabled={page === 0 || fetching} onClick={onPrevious}>
              {t('previousPage')}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={!canNext || fetching} onClick={onNext}>
              {t('nextPage')}
            </Button>
          </div>
        </div>
      ) : null}
      {selected.size > 0 ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {t('selectionSummary', { selected: selected.size, name, visible: visibleSelected })}
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={onClear}>
            {t('clearSelection')}
          </Button>
          <ul className="max-h-40 space-y-1 overflow-y-auto">
            {Array.from(selected, ([id, label]) => (
              <li key={id} className="flex items-start justify-between gap-2 rounded-md bg-muted/40 px-2 py-1">
                <span className="min-w-0 break-words text-xs">
                  {label}
                  <span className="block [overflow-wrap:anywhere] font-mono text-[10px] text-muted-foreground">
                    {id}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 shrink-0"
                  aria-label={t('removeSelection', { name, id })}
                  onClick={() => onRemove(id)}
                >
                  <X className="size-3" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
