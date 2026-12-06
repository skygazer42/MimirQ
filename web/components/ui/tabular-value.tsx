import type { CSSProperties, HTMLAttributes } from 'react'

import { cn } from '@/lib/utils'

type TabularValueProps = Readonly<
  HTMLAttributes<HTMLSpanElement> & {
    reserveCharacters: number
  }
>

type TabularValueStyle = CSSProperties & { '--tabular-value-width': string }

export function TabularValue({ reserveCharacters, className, style, ...props }: TabularValueProps) {
  const valueStyle: TabularValueStyle = {
    '--tabular-value-width': `${Math.max(0, reserveCharacters)}ch`,
    ...style,
  }
  return (
    <span
      {...props}
      className={cn('inline-block min-w-[var(--tabular-value-width)] text-right tabular-nums', className)}
      style={valueStyle}
    />
  )
}
