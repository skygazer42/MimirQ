'use client'

import { Fragment, type ComponentProps, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from '@/components/icons'
import { cn } from '@/lib/utils'
import { Button } from './button'
import { Input } from './input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select'

type PaginationProps = Omit<ComponentProps<'nav'>, 'onChange'> & {
  page: number
  totalPages: number | undefined
  total?: number
  summary?: ReactNode
  pageSize?: number
  pageSizeOptions?: readonly number[]
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  disabled?: boolean
  navigationDisabled?: boolean
  compact?: boolean
  showNavigation?: boolean
  showQuickJumper?: boolean
  pageStatus?: ReactNode
  pageSizeLabel?: string
  pageSizeOptionLabel?: (size: number) => string
  previousLabel?: string
  nextLabel?: string
}

export function Pagination({
  page,
  totalPages,
  total,
  summary,
  pageSize,
  pageSizeOptions = [10, 20, 50],
  onPageChange,
  onPageSizeChange,
  disabled = false,
  navigationDisabled = false,
  compact = false,
  showNavigation = true,
  showQuickJumper = false,
  pageStatus,
  pageSizeLabel = '每页条数',
  pageSizeOptionLabel = (size) => `${size} 条 / 页`,
  previousLabel = '上一页',
  nextLabel = '下一页',
  className,
  'aria-label': ariaLabel = '分页',
  ...props
}: Readonly<PaginationProps>) {
  const count = totalPages ?? 0
  const start = Math.max(2, Math.min(page - 1, count - 3))
  const end = Math.min(count - 1, Math.max(page + 1, 4))
  const pages =
    count <= 7
      ? Array.from({ length: count }, (_, index) => index + 1)
      : [1, ...Array.from({ length: end - start + 1 }, (_, index) => start + index), count]
  const locked = disabled || navigationDisabled
  const status = pageStatus ?? (
    <>
      {page} / {totalPages ?? '—'}
    </>
  )
  const summaryContent = summary ?? (total === undefined ? null : `共 ${total} 条`)

  return (
    <nav
      aria-label={ariaLabel}
      className={cn('flex min-w-0 flex-wrap items-center justify-end gap-2 text-[13px] tabular-nums', className)}
      {...props}
    >
      {summaryContent !== null ? <div className="mr-auto text-muted-foreground">{summaryContent}</div> : null}
      {pageSize !== undefined && onPageSizeChange ? (
        <Select value={String(pageSize)} onValueChange={(value) => onPageSizeChange(Number(value))} disabled={disabled}>
          <SelectTrigger
            aria-label={pageSizeLabel}
            controlSize="sm"
            className="w-auto min-w-[6.5rem] gap-2 text-[13px] tabular-nums"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizeOptions.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {pageSizeOptionLabel(size)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {showNavigation ? (
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="iconSm"
            aria-label={previousLabel}
            disabled={locked || page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          {!compact ? (
            <div className="hidden items-center gap-1 sm:flex">
              {pages.map((value, index) => (
                <Fragment key={value}>
                  {index > 0 && value - pages[index - 1] > 1 ? (
                    <span aria-hidden="true" className="px-1 text-muted-foreground">
                      …
                    </span>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconSm"
                    aria-label={`第 ${value} 页`}
                    aria-current={page === value ? 'page' : undefined}
                    disabled={locked}
                    className={page === value ? 'border-accent bg-card text-accent hover:bg-accent/[0.04]' : undefined}
                    onClick={() => onPageChange(value)}
                  >
                    {value}
                  </Button>
                </Fragment>
              ))}
            </div>
          ) : null}
          <span
            className={cn('min-w-12 px-1 text-center', !compact && 'sm:hidden')}
            aria-current={page > 0 && totalPages !== undefined && page <= totalPages ? 'page' : undefined}
            aria-label={
              pageStatus === undefined && totalPages !== undefined ? `第 ${page} 页，共 ${totalPages} 页` : undefined
            }
            aria-live="polite"
          >
            {status}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="iconSm"
            aria-label={nextLabel}
            disabled={locked || totalPages === undefined || page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : null}
      {showQuickJumper && count > 0 ? (
        <label className="flex items-center gap-2 whitespace-nowrap text-muted-foreground">
          跳至
          <Input
            key={page}
            type="number"
            min={1}
            max={count}
            step={1}
            defaultValue={page}
            disabled={locked}
            aria-label="跳至页码"
            controlSize="sm"
            className="w-16 text-center tabular-nums"
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              const value = event.currentTarget.valueAsNumber
              if (Number.isInteger(value) && value >= 1 && value <= count) onPageChange(value)
            }}
          />
          页
        </label>
      ) : null}
    </nav>
  )
}
