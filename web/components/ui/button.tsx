import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-[background-color,color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:active:scale-100',
  {
    variants: {
      variant: {
        default:
          'bg-accent text-accent-foreground shadow-[0_1px_2px_hsl(var(--accent)/0.28),inset_0_1px_0_hsl(0_0%_100%/0.2)] hover:bg-accent/92 hover:shadow-[0_2px_6px_hsl(var(--accent)/0.34),inset_0_1px_0_hsl(0_0%_100%/0.24)] active:shadow-none dark:shadow-[0_1px_2px_rgba(0,0,0,0.35),inset_0_1px_0_hsl(0_0%_100%/0.18)] disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none',
        destructive:
          'bg-destructive text-destructive-foreground shadow-[0_1px_2px_hsl(var(--destructive)/0.2),inset_0_1px_0_hsl(0_0%_100%/0.16)] hover:bg-destructive/90',
        success:
          'bg-success text-success-foreground shadow-[0_1px_2px_hsl(var(--success)/0.2),inset_0_1px_0_hsl(0_0%_100%/0.16)] hover:bg-success/90',
        warning:
          'bg-warning text-warning-foreground shadow-[0_1px_2px_hsl(var(--warning)/0.2),inset_0_1px_0_hsl(0_0%_100%/0.16)] hover:bg-warning/90',
        info: 'bg-info text-info-foreground shadow-[0_1px_2px_hsl(var(--info)/0.2),inset_0_1px_0_hsl(0_0%_100%/0.16)] hover:bg-info/90',
        outline:
          'border border-input bg-card text-foreground shadow-[0_1px_2px_hsl(var(--foreground)/0.04)] hover:bg-muted/70 hover:border-foreground/22 hover:text-foreground dark:shadow-[0_1px_2px_rgba(0,0,0,0.22)]',
        secondary: 'border border-border/60 bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-foreground/5 hover:text-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-4 py-2 sm:h-9',
        sm: 'h-11 px-3 sm:h-9',
        lg: 'h-12 rounded-xl px-8 sm:h-11',
        icon: 'size-11 sm:size-9',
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
    const iconAccessibleLabel =
      size === 'icon' ? (normalizeAccessibleLabel(ariaLabel) ?? normalizeAccessibleLabel(title)) : undefined

    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        title={size === 'icon' ? (title ?? iconAccessibleLabel) : title}
        aria-label={iconAccessibleLabel ?? ariaLabel}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }
