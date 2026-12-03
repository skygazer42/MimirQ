'use client'

import { useMemo, useRef, useState } from 'react'
import { Download, FileCode, Upload } from '@/components/icons'
import { SettingsDialogContent } from '@/components/settings/settings-dialog-content'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { parseRuleJson, type RuleSection } from '@/components/industry-rules/rule-editor-model'
import { formatApiError } from '@/lib/api-errors'
import styles from '../settings.module.css'

type IndustryRuleJsonDialogProps = {
  section: RuleSection
  title: string
  initialValue: string
  onApply: (value: ReturnType<typeof parseRuleJson>) => void
  onClose: () => void
  onReturnFocus: () => void
}

export function IndustryRuleJsonDialog({
  section,
  title,
  initialValue,
  onApply,
  onClose,
  onReturnFocus,
}: Readonly<IndustryRuleJsonDialogProps>) {
  const [raw, setRaw] = useState(initialValue)
  const [fileError, setFileError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const validation = useMemo(() => {
    try {
      return { value: parseRuleJson(section, raw), error: null }
    } catch (error) {
      return { value: null, error: formatApiError(error, '请检查规则内容。') }
    }
  }, [section, raw])

  const handleFileImport = async (file: File | undefined) => {
    if (!file) return
    try {
      const content = await file.text()
      setRaw(content)
      setFileError(null)
    } catch (error) {
      setFileError(formatApiError(error, '读取 JSON 文件失败。'))
    }
  }

  const handleExport = () => {
    const blob = new Blob([raw], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `industry-rules-${section}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  const displayError = fileError ?? validation.error

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SettingsDialogContent
        title={`${title} JSON 编辑`}
        description="支持导入、导出或直接编辑当前分区的 JSON 策略，应用后回填表单。"
        icon={FileCode}
        style={{ maxWidth: 720 }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onReturnFocus()
        }}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" form="industry-json-form" disabled={validation.error !== null}>
              应用更改
            </Button>
          </>
        }
      >
        <form
          id="industry-json-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (validation.value !== null) onApply(validation.value)
          }}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor={`industry-${section}-json`} className="text-[13px]">
              {title} JSON
            </Label>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                aria-label={`导入 ${title} JSON 文件`}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  void handleFileImport(file)
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 px-2.5 text-[12.5px] sm:h-8"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload aria-hidden="true" className="size-3.5" />
                导入文件
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 px-2.5 text-[12.5px] sm:h-8"
                onClick={handleExport}
              >
                <Download aria-hidden="true" className="size-3.5" />
                导出 JSON
              </Button>
            </div>
          </div>
          <Textarea
            id={`industry-${section}-json`}
            value={raw}
            onChange={(event) => {
              setRaw(event.target.value)
              setFileError(null)
            }}
            spellCheck={false}
            aria-invalid={displayError !== null}
            aria-describedby={displayError !== null ? 'industry-json-error' : undefined}
            className={styles.ruleJsonInput}
          />
          {displayError !== null ? (
            <p id="industry-json-error" role="alert" className="mt-3 text-[13px] leading-6 text-destructive">
              {displayError}
            </p>
          ) : null}
        </form>
      </SettingsDialogContent>
    </Dialog>
  )
}
