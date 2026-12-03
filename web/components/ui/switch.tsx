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
          'peer relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 max-md:after:absolute max-md:after:-inset-x-0.5 max-md:after:-inset-y-3 max-md:after:content-[\'\']',
          checked ? 'bg-primary' : 'bg-input',
          className,
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          data-state={switchState}
          data-switch-state={switchState}
          className={cn(
            'pointer-events-none block h-5 w-5 rounded-full shadow-md ring-0 transition-all duration-150',
            checked ? 'bg-primary-foreground' : 'bg-foreground',
            checked
              ? 'translate-x-[var(--switch-translate-checked,1.25rem)] scale-[1.02]'
              : 'translate-x-[var(--switch-translate-unchecked,0rem)]',
          )}
        />
      </button>
    )
  },
)
Switch.displayName = 'Switch'

export { Switch }
