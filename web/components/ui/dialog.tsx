/**
 * Dialog (对话框) 组件 - 基于 Radix UI
 */
'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from '@/components/icons'

import { cn } from '@/lib/utils'
import type { RadixRef } from '@/lib/radix-utils'

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  RadixRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:duration-150 data-[state=closed]:duration-100 data-[state=open]:ease-[var(--ease-out-expo)] data-[state=closed]:ease-[var(--ease-exit)] data-[state=open]:motion-reduce:animate-none data-[state=closed]:motion-reduce:animate-none motion-reduce:transition-none',
      className,
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DialogContent = React.forwardRef<
  RadixRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    overlayClassName?: string
    showCloseButton?: boolean
  }
>(
  (
    { className, children, overlayClassName, showCloseButton = true, onOpenAutoFocus, onCloseAutoFocus, ...props },
    ref,
  ) => {
    const openerRef = React.useRef<HTMLElement | null>(null)
    return (
      <DialogPortal>
        <DialogOverlay className={overlayClassName} />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            'fixed left-[50%] top-[50%] z-50 grid max-h-[calc(100dvh-2rem)] w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto rounded-[var(--radius)] border border-foreground/15 bg-popover text-popover-foreground px-6 py-5 shadow-strong data-[state=open]:animate-popover-in data-[state=closed]:animate-popover-out data-[state=open]:motion-reduce:animate-none data-[state=closed]:motion-reduce:animate-none motion-reduce:transition-none',
            className,
          )}
          onOpenAutoFocus={(event) => {
            openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
            onOpenAutoFocus?.(event)
          }}
          onCloseAutoFocus={(event) => {
            if (onCloseAutoFocus) {
              onCloseAutoFocus(event)
            } else if (openerRef.current?.isConnected) {
              event.preventDefault()
              openerRef.current.focus()
            }
          }}
          {...props}
        >
          {children}
          {showCloseButton && (
            <DialogPrimitive.Close className="absolute right-4 top-4 inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] border border-transparent text-muted-foreground transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-snappy)] hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:border-accent/70 focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:pointer-events-none max-sm:right-2 max-sm:top-2 sm:size-7 motion-reduce:transition-none">
              <X className="h-4 w-4" />
              <span className="sr-only">关闭</span>
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPortal>
    )
  },
)
DialogContent.displayName = DialogPrimitive.Content.displayName

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 text-center sm:text-left', className)} {...props} />
}
DialogHeader.displayName = 'DialogHeader'

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)} {...props} />
}
DialogFooter.displayName = 'DialogFooter'

const DialogTitle = React.forwardRef<
  RadixRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-base font-semibold leading-6 tracking-[-0.01em] text-balance', className)}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  RadixRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm leading-relaxed text-muted-foreground text-pretty', className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export { Dialog, DialogClose, DialogTrigger, DialogContent, DialogTitle, DialogDescription }
