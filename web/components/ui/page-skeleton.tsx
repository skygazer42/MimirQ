import { Loader2 } from '@/components/icons'
import { BrandLogo } from '@/components/brand-logo'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export type SkeletonLayout = 'neutral' | 'table' | 'knowledge' | 'directory' | 'matrix' | 'settings'
type PageSkeletonProps = Readonly<{
  layout: SkeletonLayout
  label: string
  chrome?: boolean
  directoryWidth?: number
}>
const ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const

function WorkspaceHeader({ settings = false }: Readonly<{ settings?: boolean }>) {
  return (
    <div
      data-workspace-header
      className="flex h-[52px] min-h-[52px] shrink-0 items-center gap-3 border-b border-border bg-background px-6 sm:px-7"
    >
      <Skeleton className="h-6 w-36 rounded" />
      {settings ? (
        <div className="ml-4 hidden items-center gap-5 md:flex">
          {ROWS.slice(0, 4).map((key) => (
            <Skeleton key={key} className="h-3 w-16 rounded" />
          ))}
        </div>
      ) : null}
      <div className="flex-1" />
      <Skeleton className={settings ? 'h-9 w-48 max-w-[40%] rounded-md' : 'h-8 w-20 rounded-md'} />
    </div>
  )
}

function TableRows({ layout }: Readonly<{ layout: 'table' | 'knowledge' | 'matrix' }>) {
  const matrix = layout === 'matrix'
  return (
    <div className="min-h-0 flex-1 overflow-hidden">
      <div
        data-skeleton-table-heading
        className={cn(
          'flex items-center gap-8 border-b border-border bg-background px-6 sm:px-7',
          matrix ? 'h-[42px]' : layout === 'knowledge' ? 'h-9' : 'h-[38px]',
        )}
      >
        <Skeleton className="h-3 w-24 rounded" />
        <div className="flex-1" />
        <Skeleton className="h-3 w-14 rounded" />
        <Skeleton className="hidden h-3 w-14 rounded sm:block" />
      </div>
      {ROWS.map((key) => (
        <div
          key={key}
          data-skeleton-row
          className={cn(
            'flex items-center gap-6 border-b border-border px-6 sm:px-7',
            matrix ? 'h-[72px]' : layout === 'knowledge' ? 'h-11' : 'h-16 md:h-12',
          )}
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3 max-w-72 rounded" />
            <Skeleton className="h-3 w-2/5 max-w-44 rounded" />
          </div>
          {matrix ? (
            <>
              <Skeleton className="hidden h-3 w-12 rounded md:block" />
              <Skeleton className="hidden h-3 w-12 rounded sm:block" />
            </>
          ) : (
            <Skeleton className="hidden h-3 w-24 rounded lg:block" />
          )}
          <Skeleton className="h-3 w-12 rounded" />
          <Skeleton className="size-6 rounded" />
        </div>
      ))}
    </div>
  )
}

function Footer({ layout }: Readonly<{ layout: SkeletonLayout }>) {
  return (
    <div
      data-skeleton-footer
      className={cn(
        'flex shrink-0 items-center gap-4 border-t border-border bg-background px-6 sm:px-7',
        layout === 'matrix' ? 'h-9' : layout === 'directory' ? 'h-[42px]' : 'h-11',
      )}
    >
      <Skeleton className="h-3 w-24 rounded" />
      <div className="flex-1" />
      <Skeleton className="h-3 w-20 rounded" />
    </div>
  )
}

function DirectoryRows() {
  return ROWS.map((key) => (
    <div key={key} className="space-y-2 border-b border-border px-5 py-4">
      <Skeleton className="h-3.5 w-3/4 rounded" />
      <Skeleton className="h-3 w-1/2 rounded" />
    </div>
  ))
}

export function PageSkeleton({ layout, label, chrome = true, directoryWidth = 280 }: PageSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-page-skeleton={layout}
      className="flex h-dvh min-h-0 w-full overflow-hidden bg-background font-sans text-foreground"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="flex h-full min-h-0 w-full">
        {chrome ? (
          <aside className="hidden w-[208px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
            <div className="flex h-[52px] shrink-0 items-center px-5">
              <BrandLogo decorative variant="lockup" className="w-[132px]" />
            </div>
            <div className="px-5 pt-4">
              <Skeleton className="h-10 w-full rounded-md" />
              <Skeleton className="mt-6 h-3 w-28 rounded" />
            </div>
            <div className="mt-5 min-h-0 flex-1 overflow-hidden px-6">
              {ROWS.map((key) => (
                <Skeleton key={key} className="mb-6 h-3.5 w-4/5 rounded" />
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-3 border-t border-sidebar-border px-5 py-4">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="h-3 w-28 rounded" />
            </div>
          </aside>
        ) : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-card">
          {layout === 'neutral' ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-9 p-8">
              <div className="w-full max-w-xl space-y-8">
                <div className="space-y-3">
                  <Skeleton className="h-7 w-52 max-w-[65%] rounded" />
                  <Skeleton className="h-3.5 w-80 max-w-[90%] rounded" />
                </div>
                {ROWS.slice(0, 3).map((key) => (
                  <div key={key} className="flex items-start gap-4">
                    <Skeleton className="size-8 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <Skeleton className="h-3.5 w-2/5 rounded" />
                      <Skeleton className="h-3 w-full rounded" />
                      <Skeleton className="h-3 w-4/5 rounded" />
                    </div>
                  </div>
                ))}
              </div>
              <span className="text-sm font-medium text-muted-foreground">{label}</span>
            </div>
          ) : (
            <WorkspaceHeader settings={layout === 'settings'} />
          )}
          {layout === 'table' || layout === 'knowledge' ? (
            <>
              <div
                className={cn(
                  'flex shrink-0 items-center gap-4 border-b border-border px-6 sm:px-7',
                  layout === 'knowledge' ? 'h-11' : 'h-12',
                )}
              >
                <Skeleton className="h-9 w-64 max-w-[60%] rounded-md" />
                <div className="flex-1" />
                <Skeleton className="h-8 w-20 rounded-md" />
              </div>
              <TableRows layout={layout} />
              <Footer layout={layout} />
            </>
          ) : null}
          {layout === 'directory' ? (
            <>
              <div className="flex h-12 shrink-0 items-center gap-4 border-b border-border px-6">
                <Skeleton className="h-3 w-28 rounded" />
                <Skeleton className="h-3 w-20 rounded" />
              </div>
              <div className="flex min-h-0 flex-1">
                <aside
                  data-directory-skeleton
                  className="hidden shrink-0 overflow-hidden border-r border-border lg:block"
                  style={{ width: directoryWidth }}
                >
                  <div className="border-b border-border p-4">
                    <Skeleton className="h-9 w-full rounded-md" />
                  </div>
                  <DirectoryRows />
                </aside>
                <div className="flex min-w-0 flex-1 items-center justify-center gap-3 p-6 text-[14px] text-muted-foreground">
                  <Loader2 className="size-5 animate-spin motion-reduce:animate-none" />
                  <span>{label}</span>
                </div>
              </div>
              <Footer layout={layout} />
            </>
          ) : null}
          {layout === 'matrix' ? (
            <>
              <div className="flex h-11 shrink-0 items-center gap-7 border-b border-border px-6 sm:px-7">
                <Skeleton className="h-3.5 w-20 rounded" />
                <Skeleton className="h-3.5 w-24 rounded" />
                <Skeleton className="hidden h-3.5 w-24 rounded sm:block" />
              </div>
              <div className="flex h-11 shrink-0 items-center gap-4 border-b border-border px-6">
                <Skeleton className="h-8 w-44 rounded-md" />
                <div className="flex-1" />
                <Skeleton className="h-3 w-24 rounded" />
              </div>
              <div className="flex min-h-0 flex-1">
                <TableRows layout="matrix" />
                <aside className="hidden w-[360px] shrink-0 space-y-5 overflow-hidden border-l border-border p-6 xl:block">
                  <Skeleton className="h-4 w-40 rounded" />
                  {ROWS.map((key) => (
                    <Skeleton key={key} className="h-3 w-full rounded" />
                  ))}
                </aside>
              </div>
              <Footer layout="matrix" />
            </>
          ) : null}
          {layout === 'settings' ? (
            <div className="min-h-0 flex-1 overflow-hidden px-6 py-8 sm:px-10">
              <div className="mt-1">
                {ROWS.slice(0, 5).map((key) => (
                  <div key={key} className="flex items-center gap-8 border-b border-border py-6">
                    <Skeleton className="h-3.5 w-1/3 max-w-44 rounded" />
                    <Skeleton className="h-9 min-w-0 flex-1 rounded-md" />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
