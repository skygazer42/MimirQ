'use client'

import { useState, type ReactNode } from 'react'
import { AlertTriangle, ChevronRight } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogTrigger } from '@/components/ui/dialog'
import { SettingsDialogContent } from '@/components/settings/settings-dialog-content'
import { cn } from '@/lib/utils'

type DangerZonePanelProps = {
  title: string
  impact: string
  children: ReactNode
  action: ReactNode
  className?: string
  busy: boolean
}

export function DangerZonePanel({ title, impact, children, action, className, busy }: Readonly<DangerZonePanelProps>) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next)
      }}
    >
      <div data-testid="danger-zone-panel" className={cn('border-t border-border/60', className)}>
        <DialogTrigger asChild>
          <button
            type="button"
            aria-label={title}
            className="focus-ring flex w-full items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-muted/50"
          >
            <AlertTriangle aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">{title}</span>
              <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{impact}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </DialogTrigger>
      </div>
      <SettingsDialogContent
        title={title}
        description={impact}
        icon={AlertTriangle}
        destructive
        busy={busy}
        footer={
          <>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={busy}>
                取消
              </Button>
            </DialogClose>
            {action}
          </>
        }
      >
        {children}
      </SettingsDialogContent>
    </Dialog>
  )
}
