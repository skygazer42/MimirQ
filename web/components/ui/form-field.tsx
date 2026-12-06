'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Label } from './label'
import { FieldMessage } from './field-message'

type FormFieldProps = Readonly<{
  label: ReactNode
  htmlFor: string
  required?: boolean
  error?: ReactNode
  hint?: ReactNode
  errorId?: string
  className?: string
  children: ReactNode
}>

export function FormField({ label, htmlFor, required, error, hint, errorId, className, children }: FormFieldProps) {
  return (
    <div className={cn('grid min-w-0 gap-2', className)}>
      <div className="flex items-center gap-1">
        {required ? (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        ) : null}
        <Label htmlFor={htmlFor} className="inline-flex items-center gap-1 leading-5">
          {label}
        </Label>
      </div>
      <div className="grid min-w-0 gap-1">
        {children}
        <FieldMessage id={errorId ?? `${htmlFor}-message`} error={error} hint={hint} />
      </div>
    </div>
  )
}

export function focusFirstInvalidField(root: ParentNode | null) {
  if (root === null) return
  const fields = root.querySelectorAll<HTMLElement>('[aria-invalid="true"]:not(:disabled):not([aria-disabled="true"])')
  for (const field of fields) {
    if (
      !field.matches('input:not([type="hidden"]), textarea, select, button, [tabindex], [contenteditable="true"]') ||
      field.closest('[hidden], [inert]')
    )
      continue
    field.focus()
    if (field.ownerDocument.activeElement !== field) continue
    field.scrollIntoView({ block: 'nearest' })
    return
  }
}
