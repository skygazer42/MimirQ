'use client'

import { useRef, useState } from 'react'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { PublishedOntologyWorkspace } from '@/components/enterprise-ontology-published'
import { EnterpriseOntologySkillDrawer } from '@/components/enterprise-ontology-skill-drawer'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { AlertCircle } from '@/components/icons'
import type { OntologyController } from './use-ontology-workspace'
import styles from './ontology.module.css'

export function OntologyRuntime({ controller: c }: { controller: OntologyController }) {
  const [skillOpen, setSkillOpen] = useState(false)
  const skillTrigger = useRef<HTMLButtonElement>(null)
  const workspace = c.workspace
  const version = c.publishedVersion
  const hasPublishedRuntime = Boolean(c.workspace && c.publishedVersion && c.visitedRuntime)
  const versionControl = (
    <div className={styles.runtimeVersionControls}>
      <label className={styles.versionSelect}>
        运行版本
        <Select
          value={c.versionId || '__empty__'}
          disabled={Boolean(c.busy) || !c.versions.data?.length}
          onValueChange={(value) => {
            c.setVersionId(value === '__empty__' ? '' : value)
            c.setIssue('')
          }}
        >
          <SelectTrigger controlSize="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {!c.versions.data?.length && (
              <SelectItem value="__empty__">
                {c.versions.isFetching ? '正在读取运行版本' : c.versions.isError ? '运行版本读取失败' : '暂无运行版本'}
              </SelectItem>
            )}
            {c.versions.data?.map((item) => (
              <SelectItem value={item.id} key={item.id}>
                版本 {item.number}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      {c.publishedVersion && (
        <span className={styles.fixedVersion} title="运行基于固定版本">
          已固定版本
        </span>
      )}
      {hasPublishedRuntime && (
        <Button ref={skillTrigger} type="button" variant="outline" size="sm" onClick={() => setSkillOpen(true)}>
          查看 Skill
        </Button>
      )}
    </div>
  )
  return (
    <div className={styles.runtime}>
      {!hasPublishedRuntime && (
        <div className={styles.runtimeToolbar}>
          <h2>版本运行</h2>
          {versionControl}
        </div>
      )}
      {hasPublishedRuntime ? (
        <PublishedOntologyWorkspace
          key={c.publishedVersion!.id}
          version={c.publishedVersion!}
          ontologyId={c.workspace!.id}
          sessionKey={c.sessionKey}
          edoHeaders={c.edoHeaders}
          busy={Boolean(c.busy)}
          run={c.run}
          heading={<h2>版本运行</h2>}
          versionControl={versionControl}
        />
      ) : c.versions.isError ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>运行版本读取失败</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              请重试；读取失败不代表当前本体尚未生成运行版本。
            </span>
            <Button variant="outline" size="sm" onClick={() => void c.versions.refetch()}>
              重试
            </Button>
          </AlertDescription>
        </Alert>
      ) : c.workspace && c.versions.isFetching ? (
        <div role="status" className={styles.inlineEmpty}>
          <h3>正在读取运行版本</h3>
          <p>版本可用后即可在此运行本体能力。</p>
        </div>
      ) : (
        <div className={styles.inlineEmpty}>
          <h3>{c.workspace ? '暂无运行版本' : '先选择一个编辑版本'}</h3>
          <p>
            {c.workspace
              ? '生成运行版本后即可在此问数、问答、生成文书或执行动作。'
              : '选择或新建本体并生成运行版本后使用。'}
          </p>
        </div>
      )}
      {workspace && version && (
        <EnterpriseOntologySkillDrawer
          target={{
            kind: 'question',
            ontologyId: workspace.id,
            versionId: version.id,
            ontologyName: version.definition.ontology,
            versionNumber: version.number,
          }}
          open={skillOpen}
          onOpenChange={setSkillOpen}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            skillTrigger.current?.focus()
          }}
        />
      )}
    </div>
  )
}
