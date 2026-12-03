import { getLocale } from 'next-intl/server'

import { redirect } from '@/i18n/navigation'

export default async function DatasetDocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  redirect({ href: `/knowledge?dataset=${encodeURIComponent(id)}`, locale: await getLocale() })
}
