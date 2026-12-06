import { useTranslations } from 'next-intl'

import { badgeVariants, type BadgeProps } from './badge'
import { cn } from '@/lib/utils'

type StatusBadgeStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'quarantined' | 'cancelled' | 'deleting'

function getStatusMeta(
  t: ReturnType<typeof useTranslations<'CommonUi'>>,
): Record<StatusBadgeStatus, { label: string; variant: BadgeProps['variant']; dotColor: string; spin?: boolean }> {
  return {
    pending: {
      label: t('statusBadge.pending'),
      variant: 'default',
      dotColor: 'bg-info',
    },
    processing: {
      label: t('statusBadge.processing'),
      variant: 'info',
      dotColor: 'bg-info',
      spin: true,
    },
    completed: {
      label: t('statusBadge.completed'),
      variant: 'success',
      dotColor: 'bg-success',
    },
    failed: {
      label: t('statusBadge.failed'),
      variant: 'destructive',
      dotColor: 'bg-destructive',
    },
    quarantined: {
      label: t('statusBadge.quarantined'),
      variant: 'warning',
      dotColor: 'bg-warning',
    },
    cancelled: {
      label: t('statusBadge.cancelled'),
      variant: 'secondary',
      dotColor: 'bg-muted-foreground',
    },
    deleting: {
      label: t('statusBadge.deleting'),
      variant: 'info',
      dotColor: 'bg-info',
      spin: true,
    },
  }
}

export function StatusBadge({
  status,
  className,
  label,
  dense = false,
}: Readonly<{
  status: StatusBadgeStatus
  className?: string
  label?: string
  dense?: boolean
}>) {
  const t = useTranslations('CommonUi')
  const meta = getStatusMeta(t)[status]
  return (
    <span
      className={cn(
        badgeVariants({ variant: meta.variant }),
        'gap-1.5 tracking-[-0.01em]',
        dense ? 'h-5 px-2 text-[11px] font-semibold' : 'px-2.5 py-1 text-xs font-medium',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 rounded-full shrink-0',
          meta.dotColor,
          meta.spin && 'animate-pulse motion-reduce:animate-none',
        )}
      />
      <span className="leading-none">{label ?? meta.label}</span>
    </span>
  )
}
