/**
 * Sheet (侧边抽屉) 组件 - 基于 Radix UI Dialog
 */
'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from '@/components/icons'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'
import type { RadixRef } from '@/lib/radix-utils'

const Sheet = DialogPrimitive.Root

const SheetTrigger = DialogPrimitive.Trigger

const SheetPortal = DialogPrimitive.Portal

const SheetOverlay = React.forwardRef<
  RadixRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    className={cn(
      'fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:duration-200 data-[state=closed]:duration-150 data-[state=open]:ease-[var(--ease-out-expo)] data-[state=closed]:ease-[var(--ease-exit)] data-[state=open]:motion-reduce:animate-none data-[state=closed]:motion-reduce:animate-none motion-reduce:transition-none',
      className,
    )}
    {...props}
    ref={ref}
  />
))
SheetOverlay.displayName = DialogPrimitive.Overlay.displayName

const sheetVariants = cva(
  'fixed z-50 gap-4 border border-foreground/15 bg-popover p-0 text-popover-foreground shadow-strong data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:duration-200 data-[state=closed]:duration-150 data-[state=open]:ease-[var(--ease-out-expo)] data-[state=closed]:ease-[var(--ease-exit)] data-[state=open]:motion-reduce:animate-none data-[state=closed]:motion-reduce:animate-none motion-reduce:transition-none',
  {
    variants: {
      side: {
        top: 'inset-x-0 top-0 rounded-b-[var(--radius)] rounded-t-none border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top',
        bottom:
          'inset-x-0 bottom-0 rounded-t-[var(--radius)] rounded-b-none border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
        left: 'inset-y-0 left-0 h-full w-3/4 rounded-r-[var(--radius)] rounded-l-none border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm',
        right:
          'inset-y-0 right-0 h-full w-3/4 rounded-l-[var(--radius)] rounded-r-none border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-sm',
      },
    },
    defaultVariants: {
      side: 'right',
    },
  },
)

type SheetContentProps = React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> &
  VariantProps<typeof sheetVariants> & {
    overlayClassName?: string
    showCloseButton?: boolean
  }

const SheetContent = React.forwardRef<RadixRef<typeof DialogPrimitive.Content>, SheetContentProps>(
  (
    {
      side = 'right',
      className,
      children,
      overlayClassName,
      showCloseButton = true,
      onOpenAutoFocus,
      onCloseAutoFocus,
      ...props
    },
    ref,
  ) => {
    const openerRef = React.useRef<HTMLElement | null>(null)
    return (
      <SheetPortal>
        <SheetOverlay className={overlayClassName} />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(sheetVariants({ side }), className)}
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
          {showCloseButton ? (
            <DialogPrimitive.Close className="absolute right-4 top-4 inline-flex size-11 items-center justify-center rounded-[var(--radius-control)] border border-transparent text-muted-foreground transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-snappy)] hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:border-accent/70 focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:pointer-events-none max-sm:right-2 max-sm:top-2 sm:size-7 motion-reduce:transition-none">
              <X className="h-4 w-4" />
              <span className="sr-only">关闭</span>
            </DialogPrimitive.Close>
          ) : null}
        </DialogPrimitive.Content>
      </SheetPortal>
    )
  },
)
SheetContent.displayName = DialogPrimitive.Content.displayName

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col space-y-2 text-center sm:text-left', className)} {...props} />
}
SheetHeader.displayName = 'SheetHeader'

const SheetTitle = React.forwardRef<
  RadixRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-base font-semibold leading-6 tracking-[-0.01em] text-foreground', className)}
    {...props}
  />
))
SheetTitle.displayName = DialogPrimitive.Title.displayName

const SheetDescription = React.forwardRef<
  RadixRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
))
SheetDescription.displayName = DialogPrimitive.Description.displayName

export { Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription }
