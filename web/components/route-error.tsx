'use client'

import { useEffect } from 'react'
import { ConnectionLost } from '@/components/icons'
import Link from 'next/link'
import { useTranslations } from 'next-intl'

import { BrandStateShell } from '@/components/brand-state-shell'
import { PageStatus, pageStatusStandaloneActionClass } from '@/components/ui/page-status'
import { extractRequestIdFromError } from '@/lib/api-errors'
import { captureApiError } from '@/lib/api-error-reporting'
import { reloadOnceForStaleChunk } from '@/lib/stale-chunk-recovery'
import { Button } from '@/components/ui/button'

type RouteErrorProps = Readonly<{
  error: Error & { digest?: string }
  reset: () => void
  title?: string
  message?: string
  href?: string
  hrefLabel?: string
}>

export function RouteError({ error, title, message, href = '/', hrefLabel }: RouteErrorProps) {
  const t = useTranslations('RouteBoundaries')
  const requestId = extractRequestIdFromError(error)
  const resolvedTitle = title ?? t('error.title')
  const resolvedHrefLabel = hrefLabel ?? t('error.home')

  useEffect(() => {
    if (reloadOnceForStaleChunk(error)) return
    captureApiError(error, message ?? resolvedTitle, { tags: { boundary: 'route-error' } })
  }, [error, message, resolvedTitle])

  const status = (
    <PageStatus
      variant="standalone"
      tone="error"
      title={resolvedTitle}
      description={message}
      icon={<ConnectionLost />}
      actions={
        <>
          <Button className={pageStatusStandaloneActionClass} onClick={() => window.location.reload()}>
            {t('error.retry')}
          </Button>
          <Button variant="outline" className={pageStatusStandaloneActionClass} asChild>
            <Link href={href}>{resolvedHrefLabel}</Link>
          </Button>
        </>
      }
      metadata={
        requestId || error.digest ? (
          <div className="space-y-1 [overflow-wrap:anywhere] font-mono">
            {requestId ? <p>{t('error.requestId', { requestId })}</p> : null}
            {error.digest ? <p>{t('error.errorId', { errorId: error.digest })}</p> : null}
          </div>
        ) : undefined
      }
    />
  )

  return <BrandStateShell>{status}</BrandStateShell>
}
