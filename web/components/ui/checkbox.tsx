import * as React from 'react'
import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import { Check, Minus } from '@/components/icons'

import { cn } from '@/lib/utils'
import type { RadixRef } from '@/lib/radix-utils'

const Checkbox = React.forwardRef<
  RadixRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      'peer size-4 shrink-0 rounded-[4px] border border-foreground/25 bg-card text-foreground transition-[border-color,background-color,box-shadow] duration-150 ease-[var(--ease-snappy)] hover:border-accent/60 focus-visible:outline-none focus-visible:border-accent/70 focus-visible:ring-[3px] focus-visible:ring-ring/20 aria-[invalid=true]:border-destructive/75 aria-[invalid=true]:focus-visible:ring-destructive/18 disabled:cursor-not-allowed disabled:bg-muted/60 disabled:text-muted-foreground disabled:opacity-75 data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=checked]:text-accent-foreground data-[state=indeterminate]:border-accent data-[state=indeterminate]:bg-accent data-[state=indeterminate]:text-accent-foreground motion-reduce:transition-none',
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator className="group/checkbox flex h-full w-full items-center justify-center text-current">
      <Check strokeWidth={2.5} className="size-3 group-data-[state=indeterminate]/checkbox:hidden" />
      <Minus strokeWidth={2.5} className="hidden size-3 group-data-[state=indeterminate]/checkbox:block" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
))
Checkbox.displayName = CheckboxPrimitive.Root.displayName

export { Checkbox }
