'use client'

import * as React from 'react'

import { cn } from '@/lib/utils'

export type SwitchProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> & {
  readonly checked?: boolean
  readonly defaultChecked?: boolean
  readonly onCheckedChange?: (checked: boolean) => void
}

const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, checked: checkedProp, defaultChecked, onCheckedChange, disabled, onClick, ...props }, ref) => {
    const [uncontrolledChecked, setUncontrolledChecked] = React.useState(defaultChecked ?? false)

    const isControlled = typeof checkedProp === 'boolean'
    const checked = isControlled ? checkedProp : uncontrolledChecked
    const switchState = checked ? 'checked' : 'unchecked'

    const toggle = () => {
      if (disabled) return
      const next = !checked
      if (!isControlled) setUncontrolledChecked(next)
      onCheckedChange?.(next)
    }

    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        data-state={switchState}
        data-switch-state={switchState}
        disabled={disabled}
        onClick={(event) => {
          onClick?.(event)
          if (event.defaultPrevented) return
          toggle()
        }}
        ref={ref}
        className={cn(
          "peer relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-0 p-0.5 ring-1 ring-inset ring-foreground/12 transition-[background-color,box-shadow,transform,scale] duration-200 ease-[var(--ease-snappy)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 max-md:after:absolute max-md:after:-inset-x-1 max-md:after:-inset-y-3 max-md:after:content-[''] motion-reduce:transition-none motion-reduce:active:scale-100",
          checked ? 'bg-primary dark:bg-primary/40' : 'bg-input',
          className,
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          data-state={switchState}
          data-switch-state={switchState}
          className={cn(
            'pointer-events-none block h-4 w-4 rounded-full dark:bg-primary shadow-[0_1px_2px_rgba(24,20,16,0.22),0_0_0_0.5px_rgba(24,20,16,0.08)] ring-0 transition-transform duration-200 ease-[var(--ease-snappy)] motion-reduce:transition-none',
            checked ? 'bg-card' : 'bg-muted-foreground',
            checked
              ? 'translate-x-[var(--switch-translate-checked,1rem)]'
              : 'translate-x-[var(--switch-translate-unchecked,0rem)]',
          )}
        />
      </button>
    )
  },
)
Switch.displayName = 'Switch'

export { Switch }
