import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type FieldMessageProps = Readonly<{
  id: string
  error?: ReactNode
  hint?: ReactNode
  className?: string
}>

export function FieldMessage({ id, error, hint, className }: FieldMessageProps) {
  const hasError = error !== undefined && error !== null && error !== ''
  return (
    <p
      id={id}
      role={hasError ? 'alert' : undefined}
      className={cn('min-h-5 text-xs leading-5', hasError ? 'text-destructive' : 'text-muted-foreground', className)}
    >
      {hasError ? error : (hint ?? '\u00a0')}
    </p>
  )
}
