import { Skeleton } from '@/components/ui/skeleton'

export function RouteLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[40vh] w-full flex-col items-center justify-center gap-7 p-6 text-muted-foreground"
    >
      <div aria-hidden="true" className="w-full max-w-2xl space-y-7">
        <div className="space-y-3">
          <Skeleton className="h-6 w-44 max-w-[65%]" />
          <Skeleton className="h-3.5 w-72 max-w-[90%]" />
        </div>
        <div className="space-y-5">
          {['first', 'second', 'third'].map((row) => (
            <div key={row} className="flex items-start gap-4">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <Skeleton className="h-3.5 w-2/5" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="text-sm font-medium">加载中…</span>
    </div>
  )
}
