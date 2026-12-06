import type { ComponentProps } from 'react'
import { Loader2 } from '@/components/icons'
import { cn } from '@/lib/utils'
import { EmptyState } from './empty-state'
import styles from './table.module.css'

export function TableContainer({
  className,
  children,
  loading = false,
  ...props
}: ComponentProps<'div'> & { loading?: boolean }) {
  return (
    <div
      className={cn('relative min-w-0 overflow-x-auto rounded-[var(--radius)] border border-border bg-card', className)}
      {...props}
      aria-busy={loading || props['aria-busy']}
    >
      {children}
      {loading ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-card/45" role="status">
          <Loader2 aria-hidden="true" className="size-5 animate-spin text-accent motion-reduce:animate-none" />
          <span className="sr-only">正在加载表格</span>
        </div>
      ) : null}
    </div>
  )
}

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <table className={cn('w-full border-collapse text-left text-[13px]', className)} {...props} />
}

export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead className={cn('bg-surface-2 text-xs font-semibold text-muted-foreground', className)} {...props} />
}

export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody className={cn('[&_tr:last-child>*]:border-b-0', className)} {...props} />
}

export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={cn(styles.row, className)} {...props} />
}

type TableHeadProps = ComponentProps<'th'> & {
  sortable?: boolean
  sortDirection?: 'asc' | 'desc'
  onSort?: () => void
}

export function TableHead({
  className,
  children,
  sortable = false,
  sortDirection,
  onSort,
  scope = 'col',
  ...props
}: TableHeadProps) {
  const content = (
    <>
      {children}
      {sortable || sortDirection ? (
        <svg aria-hidden="true" width="10" height="14" viewBox="0 0 10 14" className="shrink-0">
          <path d="M5 1 9 6H1Z" className={sortDirection === 'asc' ? 'fill-accent' : 'fill-muted-foreground/40'} />
          <path d="m5 13 4-5H1Z" className={sortDirection === 'desc' ? 'fill-accent' : 'fill-muted-foreground/40'} />
        </svg>
      ) : null}
    </>
  )
  return (
    <th
      scope={scope}
      aria-sort={
        sortDirection === 'asc' ? 'ascending' : sortDirection === 'desc' ? 'descending' : sortable ? 'none' : undefined
      }
      className={cn('border-b border-border px-4 py-3 text-xs font-semibold', className)}
      {...props}
    >
      {onSort ? (
        <button
          type="button"
          onClick={onSort}
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
        >
          {content}
        </button>
      ) : sortable || sortDirection ? (
        <span className="inline-flex items-center gap-2">{content}</span>
      ) : (
        children
      )}
    </th>
  )
}

export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('border-b border-border/70 px-4 py-3 align-middle', className)} {...props} />
}

export function TableEmptyRow({
  colSpan,
  children,
  title = '暂无数据',
  description,
  className,
  ...props
}: ComponentProps<'tr'> & {
  colSpan: number
  title?: string
  description?: ComponentProps<typeof EmptyState>['description']
}) {
  return (
    <TableRow className={className} {...props}>
      <TableCell colSpan={colSpan} className="text-center">
        {children ?? <EmptyState title={title} description={description} />}
      </TableCell>
    </TableRow>
  )
}
