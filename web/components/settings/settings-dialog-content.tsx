'use client'

import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import type { PlatformIcon } from '@/components/icons'
import { DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import styles from './settings-dialog-content.module.css'

type SettingsDialogContentProps = ComponentPropsWithoutRef<typeof DialogContent> & {
  title: string
  description: string
  icon: PlatformIcon
  footer: ReactNode
  busy?: boolean
  destructive?: boolean
}

export function SettingsDialogContent({
  title,
  description,
  icon: Icon,
  footer,
  children,
  className,
  busy = false,
  destructive = false,
  ...props
}: Readonly<SettingsDialogContentProps>) {
  return (
    <DialogContent
      {...props}
      className={cn(styles.dialog, className)}
      showCloseButton={!busy}
      onEscapeKeyDown={(event) => {
        if (busy) event.preventDefault()
      }}
      onInteractOutside={(event) => {
        if (busy) event.preventDefault()
      }}
    >
      <header className={styles.header}>
        <span className={styles.icon} data-destructive={destructive}>
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <DialogTitle className={styles.title}>{title}</DialogTitle>
          <DialogDescription className={styles.description}>{description}</DialogDescription>
        </div>
      </header>
      <div className={styles.body}>{children}</div>
      <DialogFooter className={styles.footer}>{footer}</DialogFooter>
    </DialogContent>
  )
}
