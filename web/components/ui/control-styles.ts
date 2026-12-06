export const controlClassName =
  'rounded-[var(--radius-control)] border border-input bg-card px-3 py-2 text-base text-foreground placeholder:text-muted-foreground sm:text-sm hover:border-foreground/32 focus-visible:outline-none focus-visible:border-accent/70 focus-visible:ring-[3px] focus-visible:ring-ring/14 aria-[invalid=true]:border-destructive/75 aria-[invalid=true]:focus-visible:border-destructive/75 aria-[invalid=true]:focus-visible:ring-destructive/18 disabled:cursor-not-allowed disabled:bg-muted/60 disabled:text-muted-foreground disabled:opacity-75 transition-[border-color,background-color,box-shadow] duration-150 ease-[var(--ease-snappy)] motion-reduce:transition-none'

export const controlSizeClasses = {
  sm: 'h-11 sm:h-8',
  default: 'h-11 sm:h-9',
  lg: 'h-12 sm:h-10',
} as const

export type ControlSize = keyof typeof controlSizeClasses
