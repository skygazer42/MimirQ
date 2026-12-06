'use client'

import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Ontology } from '@/components/icons'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { InlineHelp } from '@/components/ui/inline-help'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Link } from '@/i18n/navigation'
import { enterpriseOntologyApi } from '@/lib/api/enterprise-ontology'
import { formatApiError } from '@/lib/api-errors'
import { queryKeys } from '@/lib/query-keys'
import styles from './knowledge-ontology-drawer.module.css'

function runtimeHref(id: string) {
  return '/ontology?ontologyId=' + encodeURIComponent(id) + '&stage=runtime'
}

export function KnowledgeOntologyDrawer({
  datasetId,
  datasetName,
  sessionKey,
}: {
  datasetId: string
  datasetName: string
  sessionKey: string
}) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [ontologyId, setOntologyId] = useState('')
  const [versionId, setVersionId] = useState('')
  const [busy, setBusy] = useState('')
  const [issue, setIssue] = useState('')
  const [notice, setNotice] = useState('')
  const bindingKey = queryKeys.ontology.datasetBinding(sessionKey, datasetId)
  const binding = useQuery({
    queryKey: bindingKey,
    queryFn: ({ signal }) => enterpriseOntologyApi.getActiveDataset(datasetId, { signal }),
    retry: false,
  })
  const workspaces = useQuery({
    queryKey: ['enterprise-ontology', 'workspaces', sessionKey],
    queryFn: ({ signal }) => enterpriseOntologyApi.listWorkspaces({ signal }),
    enabled: open,
    retry: false,
  })
  const versions = useQuery({
    queryKey: ['enterprise-ontology', 'versions', sessionKey, ontologyId],
    queryFn: ({ signal }) => enterpriseOntologyApi.listVersions(ontologyId, { signal }),
    enabled: open && Boolean(ontologyId),
    retry: false,
  })
  const current = binding.data
  const selectedVersion =
    versions.data?.find((version) => version.id === versionId) ??
    versions.data?.reduce((latest, version) => (version.number > latest.number ? version : latest), versions.data[0])
  const bound = current?.version_id && current.ontology_id ? current : undefined
  const triggerLabel = bound ? `本体 · ${bound.ontology} v${bound.version_number}` : '企业本体'
  const hasMissingEvidence = bound && bound.prepared_document_count < bound.published_document_count
  const failedQuery = [binding, workspaces, versions].find((query) => query.isError)
  const generationHref =
    '/ontology?generateForDataset=' + encodeURIComponent(datasetId) + '&datasetName=' + encodeURIComponent(datasetName)

  async function run(action: string, task: () => Promise<string>) {
    setBusy(action)
    setIssue('')
    setNotice('')
    try {
      setNotice(await task())
    } catch (error) {
      setIssue(formatApiError(error, action + '失败'))
    } finally {
      setBusy('')
    }
  }

  function bind(targetOntology: string, targetVersion: string, action: string) {
    void run(action, async () => {
      const result = await enterpriseOntologyApi.bindDataset(targetOntology, targetVersion, datasetId)
      await client.cancelQueries({ queryKey: bindingKey })
      client.setQueryData(bindingKey, result)
      return result.published_document_count
        ? `${action === '补抽新增文档' ? '补抽完成' : '已绑定到当前知识库'}（新准备 ${result.newly_prepared_count} 份，复用 ${result.already_prepared_count} 份）`
        : '已绑定，后续上传文档将自动沿用该本体抽取'
    })
  }

  function unbind() {
    void run('解除绑定', async () => {
      const result = await enterpriseOntologyApi.unbindDataset(datasetId)
      await client.cancelQueries({ queryKey: bindingKey })
      client.setQueryData(bindingKey, result)
      return '已解除绑定'
    })
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next && !busy) void binding.refetch()
      }}
    >
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={styles.trigger}
          data-bound={Boolean(bound)}
          aria-label={triggerLabel}
          title={triggerLabel}
        >
          <Ontology className={styles.triggerIcon} aria-hidden="true" />
          {bound && <span className={styles.dot} aria-hidden="true" />}
          <span className={styles.triggerText}>{triggerLabel}</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className={styles.sheet}>
        <SheetHeader className={styles.header}>
          <SheetTitle>知识库企业本体</SheetTitle>
          <SheetDescription className={styles.datasetName}>{datasetName}</SheetDescription>
        </SheetHeader>
        <div className={styles.body} aria-busy={Boolean(busy)}>
          {(issue || failedQuery) && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription className="break-words">
                {issue || formatApiError(failedQuery?.error, '读取本体绑定信息失败')}
                {failedQuery && (
                  <Button variant="outline" size="sm" onClick={() => void failedQuery.refetch()}>
                    重试
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}
          {(busy || notice) && <p role="status">{busy ? busy + '中…' : notice}</p>}
          <section className={styles.section} aria-label="当前绑定">
            <h3>当前绑定</h3>
            {bound ? (
              <>
                <p className={styles.identity}>
                  <span className={styles.dot} aria-hidden="true" />
                  <strong>{bound.ontology}</strong> · 版本 {bound.version_number}
                </p>
                <p className={styles.coverage} data-missing={hasMissingEvidence}>
                  已覆盖 {bound.prepared_document_count} / {bound.published_document_count} 份文档
                  <InlineHelp label="文档证据覆盖说明">覆盖当前入库版本的全部启用分块后，文档计入已覆盖。</InlineHelp>
                </p>
                <p>后续入库的新文档会沿用此运行版本抽取实体与关系。</p>
                <div className={styles.actions}>
                  {hasMissingEvidence && (
                    <Button
                      variant="outline"
                      disabled={Boolean(busy)}
                      onClick={() => bind(bound.ontology_id!, bound.version_id!, '补抽新增文档')}
                    >
                      补抽新增文档
                    </Button>
                  )}
                  <Button variant="outline" asChild>
                    <Link href={runtimeHref(bound.ontology_id!)}>前往本体运行</Link>
                  </Button>
                  <Button variant="destructiveOutline" disabled={Boolean(busy)} onClick={unbind}>
                    解除绑定
                  </Button>
                </div>
              </>
            ) : binding.isPending ? (
              <p role="status">正在读取绑定状态…</p>
            ) : current ? (
              <p>尚未绑定企业本体。可选择已有运行版本，或使用本知识库资产生成本体。</p>
            ) : null}
          </section>
          <section className={styles.section} aria-label="绑定已有本体">
            <h3>绑定已有本体</h3>
            <div className={styles.selects}>
              <label>
                选择本体
                <Select
                  value={ontologyId}
                  disabled={Boolean(busy) || !workspaces.data?.length}
                  onValueChange={(id) => {
                    setOntologyId(id)
                    setVersionId('')
                  }}
                >
                  <SelectTrigger aria-label="选择本体">
                    <SelectValue placeholder={workspaces.isPending ? '正在读取本体…' : '选择本体'} />
                  </SelectTrigger>
                  <SelectContent>
                    {workspaces.data?.map((workspace) => (
                      <SelectItem key={workspace.id} value={workspace.id}>
                        {workspace.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label>
                选择运行版本
                <Select
                  value={selectedVersion?.id ?? ''}
                  disabled={Boolean(busy) || !versions.data?.length}
                  onValueChange={setVersionId}
                >
                  <SelectTrigger aria-label="选择运行版本">
                    <SelectValue placeholder={versions.isFetching ? '正在读取版本…' : '选择运行版本'} />
                  </SelectTrigger>
                  <SelectContent>
                    {versions.data?.map((version) => (
                      <SelectItem key={version.id} value={version.id}>
                        版本 {version.number}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </div>
            {workspaces.isSuccess && !workspaces.data.length && <p>暂无已有本体。</p>}
            {ontologyId && versions.isSuccess && !versions.data.length && (
              <p>
                此本体暂无运行版本。<Link href={runtimeHref(ontologyId)}>前往本体生成运行版本</Link>
              </p>
            )}
            <div className={styles.actions}>
              <Button
                className={styles.primary}
                disabled={Boolean(busy) || !selectedVersion}
                onClick={() => selectedVersion && bind(ontologyId, selectedVersion.id, '绑定到当前知识库')}
              >
                绑定到当前知识库
              </Button>
            </div>
          </section>
          <section className={styles.section} aria-label="从知识库生成本体">
            <h3>从知识库生成本体</h3>
            <p>可用当前知识库的文档和表格生成本体，并在生成运行版本后绑定回来。</p>
            <div className={styles.actions}>
              <Button variant="outline" asChild>
                <Link href={generationHref}>基于本知识库生成本体</Link>
              </Button>
            </div>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  )
}
