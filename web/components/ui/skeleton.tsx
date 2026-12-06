import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'

import { cn } from '@/lib/utils'
import styles from './skeleton.module.css'

type SkeletonProps = React.HTMLAttributes<HTMLDivElement> & { asChild?: boolean }

export function Skeleton({ className, asChild = false, ...props }: Readonly<SkeletonProps>) {
  const Component = asChild ? Slot : 'div'
  return <Component data-skeleton="true" className={cn(styles.shape, className)} {...props} />
}

export function SkeletonRegion({
  label,
  className,
  children,
}: Readonly<{ label: string; className?: string; children: React.ReactNode }>) {
  return (
    <div role="status" aria-live="polite" aria-label={label} aria-busy="true" data-skeleton-region="true">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={cn(styles.delayed, className)}>
        {children}
      </div>
    </div>
  )
}

export const delayedSkeletonClassName = styles.delayed
