export const settingsTextTokens = {
  sectionTitle: 'text-base font-medium leading-6 text-foreground',
  sectionIcon: 'h-4 w-4 text-muted-foreground',
  sectionBadge: 'rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground',
  panelTitle: 'text-sm font-medium leading-6 text-foreground',
  panelTitleIcon: 'h-4 w-4 text-muted-foreground',
  fieldLabel: 'text-sm font-medium leading-6 text-foreground',
  helpText: 'text-[13px] leading-5 text-muted-foreground',
  microText: 'text-xs leading-5 text-muted-foreground',
  valueText: 'text-foreground',
} as const

export const settingsLayoutTokens = {
  row: 'flex min-w-0 items-start justify-between gap-4 py-3',
  group:
    'grid min-w-0 gap-4 border-t border-border/60 py-5 first:border-t-0 first:pt-0 last:pb-0 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.5fr)] lg:gap-8',
  input: 'h-11 min-w-0 rounded-[var(--radius-control)] border-input bg-card text-base sm:h-9 sm:text-sm',
} as const

export const pipelinePickerTokens = {
  trigger: 'border-border bg-card text-foreground shadow-subtle hover:border-foreground/20 hover:bg-card',
  menu: 'rounded-[var(--radius)] border border-border bg-popover text-foreground shadow-md',
  row: 'flex min-h-[52px] w-full items-center gap-3 rounded-[var(--radius-chip)] px-2.5 py-2 transition-colors duration-150 motion-reduce:transition-none focus-ring',
  selectedRow: 'bg-muted/75',
  idleRow: 'hover:bg-muted/45',
  iconFrame: 'text-muted-foreground',
  badge: 'rounded-[var(--radius-chip)] bg-muted/75 text-muted-foreground',
} as const
