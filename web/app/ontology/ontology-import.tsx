'use client'

import { useRef, useState } from 'react'
import { EnterpriseOntologySkillDrawer } from '@/components/enterprise-ontology-skill-drawer'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AlertCircle } from '@/components/icons'
import type { OntologyController } from './use-ontology-workspace'
import styles from './ontology.module.css'

export function OntologyAssetScope({ controller: c }: { controller: OntologyController }) {
  return (
    <div className={styles.formGroup}>
      <label className={styles.field}>
        资产知识库
        <Select
          value={c.assetDatasetId || '__empty__'}
          onValueChange={(value) => {
            c.setAssetDatasetId(value === '__empty__' ? '' : value)
            c.setSuggestionAssets([])
            c.setSuggestion(null)
          }}
          disabled={Boolean(c.busy) || c.unappliedDefinition}
        >
          <SelectTrigger controlSize="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__empty__">
              {c.datasets.isPending ? '正在读取知识库' : '选择资产所在的知识库'}
            </SelectItem>
            {c.datasets.data?.map((dataset) => (
              <SelectItem value={dataset.id} key={dataset.id}>
                {dataset.name}
              </SelectItem>
            ))}
            {c.pendingBindDataset &&
              c.assetDatasetId === c.pendingBindDataset.id &&
              !c.datasets.data?.some((dataset) => dataset.id === c.pendingBindDataset?.id) && (
                <SelectItem value={c.pendingBindDataset.id}>{c.pendingBindDataset.name}</SelectItem>
              )}
          </SelectContent>
        </Select>
      </label>
      {c.assetDatasetId && c.assets.isFetching && <p className={styles.help}>正在读取登记资产</p>}
      {c.assetDatasetId && c.assets.isSuccess && !c.assets.data.length && (
        <p className={styles.help}>该知识库没有可选资产</p>
      )}
      {c.datasets.isError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription className="break-words">{c.datasets.error.message}</AlertDescription>
        </Alert>
      )}
      {c.assets.isError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription className="break-words">{c.assets.error.message}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}

export function OntologyImport({ controller: c }: { controller: OntologyController }) {
  const [skillOpen, setSkillOpen] = useState(false)
  const skillTrigger = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      open={c.importOpen}
      onOpenChange={(open) => {
        if (!c.busy) {
          if (!open) setSkillOpen(false)
          c.setImportOpen(open)
        }
      }}
    >
      <DialogContent className={styles.importDialog}>
        <DialogHeader>
          <DialogTitle>导入与生成</DialogTitle>
          <DialogDescription>导入 YAML/JSON 定义，或基于资产与样本生成本体定义建议。</DialogDescription>
        </DialogHeader>
        <div className={styles.importBody}>
          {c.issue && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="break-words">{c.issue}</AlertDescription>
            </Alert>
          )}
          {c.busy && (
            <p role="status" className={styles.help}>
              {c.busy}
            </p>
          )}
          <fieldset disabled={Boolean(c.busy) || c.unappliedDefinition} className={styles.formGroup}>
            <h3 className={styles.sectionTitle}>导入 YAML 或 JSON</h3>
            <Textarea
              aria-label="本体定义文件内容"
              rows={5}
              className={styles.code}
              value={c.importText}
              onChange={(event) => c.setImportText(event.target.value)}
            />
            <Button
              variant="outline"
              className={styles.startAction}
              disabled={!c.importText.trim()}
              onClick={() =>
                void c.run('校验定义', async () => {
                  await c.applyDefinition(c.importText)
                  c.setImportOpen(false)
                })
              }
            >
              导入到编辑区
            </Button>
          </fieldset>
          <fieldset disabled={Boolean(c.busy) || c.unappliedDefinition} className={styles.suggestion}>
            <div className={styles.suggestionHeading}>
              <h3 className={styles.sectionTitle}>从资产与样本生成</h3>
              <Button ref={skillTrigger} type="button" variant="ghost" size="sm" onClick={() => setSkillOpen(true)}>
                查看生成 Skill
              </Button>
            </div>
            {c.pendingBindDataset && !c.workspace && (
              <label className={styles.field}>
                本体标识
                <Input
                  value={c.definition.ontology}
                  pattern="[A-Za-z][A-Za-z0-9_]{0,63}"
                  maxLength={64}
                  placeholder="例如 equipment"
                  onChange={(event) => c.mutate({ ...c.definition, ontology: event.target.value })}
                />
              </label>
            )}
            <OntologyAssetScope controller={c} />
            {Boolean(c.assets.data?.length) && (
              <label className={styles.field}>
                添加参考资产
                <Select
                  value="__empty__"
                  disabled={c.suggestionAssets.length >= 8 || Boolean(c.busy) || c.unappliedDefinition}
                  onValueChange={(value) => {
                    if (value === '__empty__') return
                    c.setSuggestionAssets([...c.suggestionAssets, value])
                    c.setSuggestion(null)
                  }}
                >
                  <SelectTrigger controlSize="sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__empty__">
                      {c.suggestionAssets.length >= 8 ? '最多选择 8 个资产' : '选择参考资产'}
                    </SelectItem>
                    {c.assets.data
                      ?.filter((item) => !c.suggestionAssets.includes(item.id))
                      .map((asset) => (
                        <SelectItem value={asset.id} key={asset.id}>
                          {asset.label}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </label>
            )}
            {c.suggestionAssets.length > 0 && (
              <ul className={styles.chips}>
                {c.suggestionAssets.map((id) => (
                  <li key={id}>
                    {c.assets.data?.find((item) => item.id === id)?.label ?? id}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={'移除参考资产 ' + id}
                      onClick={() => {
                        c.setSuggestionAssets(c.suggestionAssets.filter((item) => item !== id))
                        c.setSuggestion(null)
                      }}
                    >
                      移除
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <label className={styles.field}>
              参考文档摘录
              <Textarea
                rows={3}
                maxLength={12000}
                value={c.suggestionSample}
                onChange={(event) => {
                  c.setSuggestionSample(event.target.value)
                  c.setSuggestion(null)
                }}
              />
            </label>
            <Button
              variant="outline"
              className={styles.startAction}
              disabled={
                !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(c.definition.ontology) ||
                !c.assetDatasetId ||
                (!c.suggestionAssets.length && !c.suggestionSample.trim())
              }
              onClick={c.generateSuggestion}
            >
              生成定义建议
            </Button>
            {c.suggestion && (
              <div className={styles.formGroup}>
                {c.suggestion.sources.length > 0 && (
                  <ul className={styles.help}>
                    {c.suggestion.sources.map((source) => (
                      <li key={source.id}>
                        {source.label}
                        {source.columns.length > 0 && ' · ' + source.columns.join('、')}
                      </li>
                    ))}
                  </ul>
                )}
                <details>
                  <summary>查看生成的定义</summary>
                  <pre className={styles.jsonPreview}>{JSON.stringify(c.suggestion.definition, null, 2)}</pre>
                </details>
                <p className={styles.help}>应用将替换当前编辑内容。</p>
                <Button
                  variant="outline"
                  className={styles.startAction}
                  onClick={() => {
                    c.loadDefinition(c.suggestion!.definition)
                    c.setImportOpen(false)
                  }}
                >
                  应用到编辑区
                </Button>
              </div>
            )}
          </fieldset>
        </div>
      </DialogContent>
      <EnterpriseOntologySkillDrawer
        target={{ kind: 'generation' }}
        open={c.importOpen && skillOpen}
        onOpenChange={setSkillOpen}
        onCloseAutoFocus={(event) => {
          if (skillTrigger.current?.isConnected) {
            event.preventDefault()
            skillTrigger.current.focus()
          }
        }}
      />
    </Dialog>
  )
}
