import type { ReactNode } from 'react'

import { AuthBrandPanel } from '@/app/auth/auth-brand-panel'
import { BrandLogo } from '@/components/brand-logo'
import { FullScreenFrame } from '@/components/full-screen-frame'
import styles from '@/app/auth/auth.module.css'

type BrandStateShellProps = Readonly<{
  children: ReactNode
}>

export function BrandStateShell({ children }: BrandStateShellProps) {
  return (
    <FullScreenFrame className={styles.frame} mainClassName="items-start p-0">
      <div className={styles.shell} data-auth-layout="centered" data-brand-state-shell>
        <AuthBrandPanel />
        <div className={styles.formPanel}>
          <BrandLogo className={styles.brand} priority />
          {children}
        </div>
      </div>
    </FullScreenFrame>
  )
}
