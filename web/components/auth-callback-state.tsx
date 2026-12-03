'use client'

import { BrandStateShell } from '@/components/brand-state-shell'
import { Loader2, ShieldAlert, ShieldCheck } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import styles from '@/app/auth/auth.module.css'

export function AuthCallbackState({
  status,
  error,
  detail,
  onBack,
}: {
  status: 'working' | 'success' | 'error'
  error: string | null
  detail?: string | null
  onBack: () => void
}) {
  const failed = status === 'error'
  const Icon = failed ? ShieldAlert : status === 'success' ? ShieldCheck : Loader2
  return (
    <BrandStateShell>
      <div role={failed ? 'alert' : 'status'} className={styles.callbackContent}>
        <Icon
          aria-hidden="true"
          data-tone={failed ? 'error' : 'default'}
          className={cn(styles.callbackIcon, status === 'working' && 'animate-spin motion-reduce:animate-none')}
        />
        <h1 id="auth-callback-title" className={styles.title}>
          {failed ? '单点登录未完成' : status === 'success' ? '登录成功' : '正在验证登录信息'}
        </h1>
        <p className={cn(styles.subtitle, styles.callbackMessage)}>
          {failed
            ? error || '请返回登录页，重新发起单点登录。'
            : status === 'success'
              ? '正在进入工作区…'
              : '验证完成后将自动进入工作区。'}
        </p>
        {failed && detail && detail !== error ? (
          <details className={styles.callbackDetails}>
            <summary className={styles.callbackSummary}>错误详情</summary>
            <p className={styles.callbackDetail}>{detail}</p>
          </details>
        ) : null}
      </div>
      {failed ? (
        <Button className={cn(styles.submit, styles.callbackAction)} onClick={onBack}>
          返回登录
        </Button>
      ) : null}
    </BrandStateShell>
  )
}
