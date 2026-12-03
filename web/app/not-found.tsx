import Link from 'next/link'
import { Compass } from '@/components/icons'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { BrandStateShell } from '@/components/brand-state-shell'
import { PageStatus, pageStatusStandaloneActionClass } from '@/components/ui/page-status'

export default function NotFound() {
  const t = useTranslations('RouteBoundaries')

  return (
    <BrandStateShell>
      <PageStatus
        variant="standalone"
        title={t('notFound.title')}
        description={t('notFound.description')}
        icon={<Compass />}
        actions={
          <>
            <Button asChild className={pageStatusStandaloneActionClass}>
              <Link href="/">{t('notFound.goHome')}</Link>
            </Button>
            <Button variant="outline" asChild className={pageStatusStandaloneActionClass}>
              <Link href="/knowledge">{t('notFound.goKnowledge')}</Link>
            </Button>
          </>
        }
      />
    </BrandStateShell>
  )
}
