import * as React from 'react'

import { controlClassName, controlSizeClasses, type ControlSize } from './control-styles'
import { cn } from '@/lib/utils'

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { controlSize?: ControlSize }

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, controlSize = 'default', ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn('flex w-full', controlClassName, controlSizeClasses[controlSize], className)}
        ref={ref}
        {...props}
      />
    )
  },
)
Input.displayName = 'Input'

export { Input }
