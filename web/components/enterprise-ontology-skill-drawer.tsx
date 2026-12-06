'use client'

import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { enterpriseOntologyApi } from '@/lib/api/enterprise-ontology'
import { downloadBlob } from '@/lib/download'
import type { EnterpriseOntologySkillPackage } from '@/types/enterprise-ontology'
import styles from './enterprise-ontology-skill-drawer.module.css'

type SkillTarget =
  | { kind: 'question'; ontologyId: string; versionId: string; ontologyName: string; versionNumber: number }
  | { kind: 'generation' }

export function EnterpriseOntologySkillDrawer({
  target,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  target: SkillTarget
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus?: ComponentProps<typeof SheetContent>['onCloseAutoFocus']
}) {
  const scope = target.kind === 'question' ? `${target.ontologyId}/${target.versionId}` : 'generation'
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={`${styles.drawer} w-full sm:max-w-[56rem]`}
        onCloseAutoFocus={onCloseAutoFocus}
        showCloseButton={false}
      >
        {open && <SkillContents key={scope} target={target} onClose={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}

function SkillContents({ target, onClose }: { target: SkillTarget; onClose: () => void }) {
  const question = target.kind === 'question' ? target : null
  const ontologyId = question?.ontologyId
  const versionId = question?.versionId
  const [reload, setReload] = useState(0)
  const [skill, setSkill] = useState<EnterpriseOntologySkillPackage>()
  const [selectedPath, setSelectedPath] = useState('SKILL.md')
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const download = useRef<AbortController | null>(null)
  const selected = skill?.files.find((file) => file.path === selectedPath) ?? skill?.files[0]

  useEffect(() => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    const request =
      ontologyId && versionId
        ? enterpriseOntologyApi.getVersionSkill(ontologyId, versionId, options)
        : enterpriseOntologyApi.getGenerationSkill(options)
    void request
      .then((data) => {
        if (!controller.signal.aborted) setSkill(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Skill 读取失败，请重新加载。')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [ontologyId, versionId, reload])

  useEffect(() => () => download.current?.abort(), [])

  function reloadSkill() {
    setSkill(undefined)
    setSelectedPath('SKILL.md')
    setLoading(true)
    setError('')
    setCopyStatus('')
    setReload((value) => value + 1)
  }

  function selectFile(path: string) {
    setSelectedPath(path)
    setCopyStatus('')
  }

  async function downloadSkill() {
    if (!skill || download.current) return
    const controller = new AbortController()
    download.current = controller
    setDownloading(true)
    setError('')
    try {
      const options = { signal: controller.signal }
      const blob = question
        ? await enterpriseOntologyApi.downloadVersionSkill(question.ontologyId, question.versionId, options)
        : await enterpriseOntologyApi.downloadGenerationSkill(options)
      if (controller.signal.aborted) return
      const filename = question
        ? `${skill.ontology ?? question.ontologyName}-v${question.versionNumber}-question-skill.zip`
        : 'ontology-generation-skill.zip'
      downloadBlob(filename, blob)
    } catch {
      if (!controller.signal.aborted) setError('ZIP 下载失败，请重试。')
    } finally {
      if (!controller.signal.aborted) {
        download.current = null
        setDownloading(false)
      }
    }
  }

  async function copyContent(content: string) {
    try {
      await navigator.clipboard.writeText(content)
      setCopyStatus('已复制')
    } catch {
      setCopyStatus('复制失败')
    }
  }

  return (
    <>
      <header className={styles.header}>
        <div className={styles.heading}>
          <SheetTitle>{question ? '问数 Skill' : '生成本体 Skill'}</SheetTitle>
          <Button type="button" variant="ghost" size="sm" disabled={loading || downloading} onClick={reloadSkill}>
            重新加载
          </Button>
        </div>
        <SheetDescription className={styles.metadata}>
          {question && (
            <span>
              {question.ontologyName} · 版本 {question.versionNumber}
            </span>
          )}
          {skill && <span>{skill.summary.file_count} 个文件</span>}
          <span>不含实例数据与凭据</span>
        </SheetDescription>
      </header>
      {error && (
        <Alert variant="destructive" role="alert" className={styles.alert}>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {loading ? (
        <p role="status" className={styles.message}>
          正在读取 Skill…
        </p>
      ) : selected && skill ? (
        <div className={styles.body}>
          <nav className={styles.files} aria-label="Skill 文件">
            {skill.files.map((file) => (
              <button
                key={file.path}
                type="button"
                aria-current={selected.path === file.path ? 'true' : undefined}
                onClick={() => selectFile(file.path)}
              >
                {file.path}
              </button>
            ))}
          </nav>
          <div className={styles.picker}>
            <Select value={selected.path} onValueChange={selectFile}>
              <SelectTrigger aria-label="选择 Skill 文件" className="w-full min-w-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" className={styles.options}>
                {skill.files.map((file) => (
                  <SelectItem key={file.path} value={file.path}>
                    {file.path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <section className={styles.preview} aria-label="Skill 文件预览">
            <div className={styles.fileHeader}>
              <h3>{selected.path}</h3>
              <Button type="button" variant="ghost" size="sm" onClick={() => void copyContent(selected.content)}>
                {copyStatus === '已复制' ? '已复制' : '复制内容'}
              </Button>
              <span role="status" className={copyStatus === '复制失败' ? styles.copyError : 'sr-only'}>
                {copyStatus}
              </span>
            </div>
            <pre tabIndex={0} aria-label="Skill 文件内容" className={styles.source}>
              {selected.content}
            </pre>
          </section>
        </div>
      ) : (
        !error && <p className={styles.message}>当前没有 Skill 文件。</p>
      )}
      <footer className={styles.footer}>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          关闭
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!skill || loading || downloading}
          onClick={() => void downloadSkill()}
        >
          {downloading ? '正在下载…' : '下载 ZIP'}
        </Button>
      </footer>
    </>
  )
}
