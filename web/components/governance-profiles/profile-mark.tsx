import Image from 'next/image'
import { Braces, Database, FileMarkdown, FilePdf, Globe, ShieldCheck } from '@/components/icons'
import type { GovernanceProfileSummary } from '@/types'
import { profileIdentity } from './profile-presentation'
import styles from './profiles.module.css'

const PROFILE_MARKS = {
  pdf: { Icon: FilePdf, ink: undefined },
  web: { Icon: Globe, ink: 'icon-ink-process' },
  privacy: { Icon: ShieldCheck, ink: 'icon-ink-governance' },
  code: { Icon: Braces, ink: 'icon-ink-analysis' },
  data: { Icon: Database, ink: 'icon-ink-source' },
  text: { Icon: FileMarkdown, ink: undefined },
}

const BRAND_PROFILE_MARKS = {
  'builtin:confluence_enterprise': { brand: 'confluence', src: '/logos/integrations/confluence.svg' },
  'builtin:sharepoint_o365': { brand: 'sharepoint', src: '/logos/integrations/sharepoint.svg' },
  'builtin:notion_database': { brand: 'notion', src: '/logos/integrations/notion.svg' },
  'builtin:feishu_lark_doc': { brand: 'feishu', src: '/logos/integrations/feishu.png' },
} as const

export function ProfileMark({ profile }: Readonly<{ profile: GovernanceProfileSummary }>) {
  const { kind } = profileIdentity(profile)
  const brandMark =
    profile.is_system && Object.hasOwn(BRAND_PROFILE_MARKS, profile.key)
      ? BRAND_PROFILE_MARKS[profile.key as keyof typeof BRAND_PROFILE_MARKS]
      : undefined
  if (brandMark) {
    return (
      <span className={styles.profileMark} data-kind={kind} data-brand={brandMark.brand}>
        <Image src={brandMark.src} alt="" width={20} height={20} unoptimized aria-hidden="true" />
      </span>
    )
  }
  const { Icon, ink } = PROFILE_MARKS[kind]
  return (
    <span className={styles.profileMark} data-kind={kind}>
      <Icon appearance="color" className={ink} aria-hidden="true" />
    </span>
  )
}
