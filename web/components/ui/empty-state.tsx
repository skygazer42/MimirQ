import * as React from 'react'
import type { PlatformIcon } from '@/components/icons'

import { cn } from '@/lib/utils'

type EmptyStateProps = {
  title: string
  description?: React.ReactNode
  icon?: PlatformIcon
  iconClassName?: string
  className?: string
  children?: React.ReactNode
  role?: 'alert' | 'status'
}

export function EmptyState({
  title,
  description,
  icon: Icon,
  iconClassName,
  className,
  children,
  role,
}: Readonly<EmptyStateProps>) {
  return (
    <section
      role={role}
      className={cn('group flex min-h-[240px] flex-col items-center justify-center px-6 py-10 text-center', className)}
    >
      {Icon ? (
        <div className="mb-4 flex size-11 shrink-0 items-center justify-center rounded-[var(--radius)] border border-border/80 bg-surface-2/80">
          <Icon
            aria-hidden="true"
            appearance={iconClassName ? 'monochrome' : 'color'}
            className={cn('size-6 text-muted-foreground', iconClassName)}
          />
        </div>
      ) : null}

      <h2 className="max-w-[28rem] text-pretty text-[15px] font-semibold leading-6 text-foreground">{title}</h2>
      {description ? (
        <div className="mt-2 max-w-[30rem] text-pretty text-[13px] leading-5 text-muted-foreground">{description}</div>
      ) : null}

      {children ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 [&_a]:max-md:min-h-11 [&_button]:max-md:min-h-11">
          {children}
        </div>
      ) : null}
    </section>
  )
}
