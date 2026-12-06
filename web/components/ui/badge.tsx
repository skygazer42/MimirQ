import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

// Mix semantic inks toward body text to keep light fills readable in both themes.
export const badgeVariants = cva(
  'inline-flex items-center rounded-[var(--radius-chip)] border border-transparent px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors duration-150 ease-[var(--ease-snappy)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20 motion-reduce:transition-none',
  {
    variants: {
      variant: {
        default: 'border-border/75 bg-foreground/[0.06] text-foreground',
        secondary: 'border-border/65 bg-muted text-muted-foreground',
        destructive:
          'border-destructive/25 bg-destructive/10 text-[color:color-mix(in_srgb,hsl(var(--destructive))_65%,hsl(var(--foreground)))]',
        success:
          'border-success/25 bg-success/10 text-[color:color-mix(in_srgb,hsl(var(--success))_80%,hsl(var(--foreground)))]',
        warning: 'border-warning/35 bg-warning/12 text-amber-800 dark:text-amber-300',
        info: 'border-info/25 bg-info/10 text-[color:color-mix(in_srgb,hsl(var(--info))_80%,hsl(var(--foreground)))]',
        soft: 'border-border/55 bg-muted/70 text-muted-foreground',
        outline: 'border-border bg-card text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export type BadgeProps = React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants>

export function Badge({ className, variant, ...props }: Readonly<BadgeProps>) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}
