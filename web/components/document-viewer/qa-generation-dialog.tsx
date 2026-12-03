'use client'

import { Loader2, Sparkles } from '@/components/icons'

import type { DocumentQAGenerateResponse } from '@/types/backend'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'

type QAGenerationDialogProps = {
  open: boolean
  qaNumPairsInput: string
  qaMaxSourceCharsInput: string
  qaReplaceExisting: boolean
  qaPreferLlm: boolean
  qaSubmitting: boolean
  qaLastResult: DocumentQAGenerateResponse | null
  canEditChunks: boolean
  documentId: string | null
  onOpenChange: (open: boolean) => void
  onNumPairsInputChange: (value: string) => void
  onMaxSourceCharsInputChange: (value: string) => void
  onReplaceExistingChange: (value: boolean) => void
  onPreferLlmChange: (value: boolean) => void
  onSubmit: () => void
}

export function QAGenerationDialog({
  open,
  qaNumPairsInput,
  qaMaxSourceCharsInput,
  qaReplaceExisting,
  qaPreferLlm,
  qaSubmitting,
  qaLastResult,
  canEditChunks,
  documentId,
  onOpenChange,
  onNumPairsInputChange,
  onMaxSourceCharsInputChange,
  onReplaceExistingChange,
  onPreferLlmChange,
  onSubmit,
}: Readonly<QAGenerationDialogProps>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>生成问答切片</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="viewer-qa-pairs" className="text-sm font-medium text-foreground/80">
                问答数量
              </label>
              <Input
                id="viewer-qa-pairs"
                value={qaNumPairsInput}
                disabled={qaSubmitting}
                onChange={(event) => onNumPairsInputChange(event.target.value)}
                inputMode="numeric"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="viewer-qa-chars" className="text-sm font-medium text-foreground/80">
                原文字符上限
              </label>
              <Input
                id="viewer-qa-chars"
                value={qaMaxSourceCharsInput}
                disabled={qaSubmitting}
                onChange={(event) => onMaxSourceCharsInputChange(event.target.value)}
                inputMode="numeric"
              />
            </div>
          </div>

          <label className="flex cursor-pointer select-none items-center justify-between gap-3 rounded-md border border-border bg-muted/20 px-3 py-2 text-sm">
            <span className="text-muted-foreground">替换已有问答切片</span>
            <input
              type="checkbox"
              checked={qaReplaceExisting}
              disabled={qaSubmitting}
              onChange={(event) => onReplaceExistingChange(event.target.checked)}
              className="accent-primary h-4 w-4"
            />
          </label>

          <label className="flex cursor-pointer select-none items-center justify-between gap-3 rounded-md border border-border bg-muted/20 px-3 py-2 text-sm">
            <span className="text-muted-foreground">优先使用已配置的语言模型</span>
            <input
              type="checkbox"
              checked={qaPreferLlm}
              disabled={qaSubmitting}
              onChange={(event) => onPreferLlmChange(event.target.checked)}
              className="accent-primary h-4 w-4"
            />
          </label>

          <div className="text-[11px] text-muted-foreground">
            生成的切片带有 <span className="font-mono">file_type=qa</span> 元数据，可通过{' '}
            <span className="font-mono">metadata_filter</span> 筛选。
          </div>

          {qaLastResult?.preview?.length ? (
            <div className="rounded-xl border border-border bg-background/60 p-3">
              <div className="mb-2 text-xs font-semibold text-foreground">预览</div>
              <div className="max-h-[220px] space-y-2 overflow-auto">
                {qaLastResult.preview.slice(0, 10).map((preview) => (
                  <div
                    key={`${preview.question}-${preview.answer}`}
                    className="rounded-lg border border-border/60 bg-muted/10 p-2"
                  >
                    <div className="text-[11px] text-muted-foreground">问题</div>
                    <div className="whitespace-pre-wrap text-xs text-foreground">{preview.question}</div>
                    <div className="mt-2 text-[11px] text-muted-foreground">回答</div>
                    <div className="whitespace-pre-wrap text-xs text-foreground">{preview.answer}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={qaSubmitting}>
            关闭
          </Button>
          <Button
            type="button"
            onClick={onSubmit}
            disabled={!canEditChunks || qaSubmitting || !documentId}
            className="gap-2"
          >
            {qaSubmitting ? (
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <Sparkles className="size-4" />
            )}
            生成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
