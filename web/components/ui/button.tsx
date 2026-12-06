import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] border border-transparent text-sm font-medium transition-[background-color,color,border-color,box-shadow,transform,translate,scale] duration-100 ease-[var(--ease-snappy)] active:translate-y-[0.5px] active:scale-[0.985] active:shadow-none focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20 focus-visible:border-accent/70 disabled:pointer-events-none disabled:bg-muted/60 disabled:text-muted-foreground disabled:opacity-75 disabled:shadow-none disabled:active:translate-y-0 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:translate-y-0 motion-reduce:active:scale-100',
  {
    variants: {
      variant: {
        default:
          'bg-accent text-accent-foreground shadow-[0_1px_1px_rgba(24,20,16,0.12),inset_0_0_0_1px_hsl(var(--accent)/0.95)] hover:bg-[color:color-mix(in_srgb,hsl(var(--accent))_92%,black)]',
        destructive:
          'bg-destructive text-destructive-foreground shadow-[0_1px_1px_rgba(24,20,16,0.12)] hover:bg-destructive/90',
        destructiveOutline:
          'border-destructive/35 bg-card text-[color:color-mix(in_srgb,hsl(var(--destructive))_65%,hsl(var(--foreground)))] shadow-subtle hover:border-destructive/65 hover:bg-destructive/[0.06]',
        success: 'bg-success text-success-foreground shadow-[0_1px_1px_rgba(24,20,16,0.12)] hover:bg-success/90',
        warning: 'bg-warning text-warning-foreground shadow-[0_1px_1px_rgba(24,20,16,0.12)] hover:bg-warning/90',
        info: 'bg-info text-info-foreground shadow-[0_1px_1px_rgba(24,20,16,0.12)] hover:bg-info/90',
        outline: 'border-input bg-card text-foreground shadow-subtle hover:border-foreground/30 hover:bg-surface-2/60',
        dashed:
          'border-dashed border-input bg-card/60 text-foreground hover:border-accent/55 hover:text-accent hover:bg-accent/[0.04]',
        secondary:
          'border-border/75 bg-secondary/80 text-secondary-foreground hover:bg-secondary hover:border-foreground/22',
        ghost: 'text-foreground/85 hover:bg-foreground/[0.05] hover:text-foreground',
        link: 'text-accent hover:text-[color:color-mix(in_srgb,hsl(var(--accent))_85%,hsl(var(--foreground)))] underline-offset-4 hover:underline',
      },
      size: {
        xs: 'h-10 px-2.5 text-xs sm:h-7',
        sm: 'h-11 px-3 text-[13px] sm:h-8',
        default: 'h-11 px-4 py-2 text-sm sm:h-9',
        lg: 'h-12 px-6 text-sm sm:h-10',
        icon: 'size-11 sm:size-9',
        iconSm: 'size-11 sm:size-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export type ButtonProps = Readonly<
  React.ButtonHTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof buttonVariants> & {
      asChild?: boolean
    }
>

function normalizeAccessibleLabel(value: string | undefined): string | undefined {
  const normalized = value?.trim()
  return normalized === '' ? undefined : normalized
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, title, 'aria-label': ariaLabel, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    const isIcon = size === 'icon' || size === 'iconSm'
    const iconAccessibleLabel = isIcon
      ? (normalizeAccessibleLabel(ariaLabel) ?? normalizeAccessibleLabel(title))
      : undefined

    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        title={isIcon ? (title ?? iconAccessibleLabel) : title}
        aria-label={iconAccessibleLabel ?? ariaLabel}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }
