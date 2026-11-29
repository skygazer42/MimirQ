'use client'

import type { BackendMetaDetails } from '@/lib/api/meta'
import type { SystemStatus } from '@/types/settings'
import { getParserLabel } from '@/lib/parser-options'
import { cn } from '@/lib/utils'
import { ChevronDown } from '@/components/icons'
import styles from '../settings.module.css'

type SystemStatusSectionProps = { status: SystemStatus; backendMeta: BackendMetaDetails | null }

function formatHealthyDetail(message?: string): string | undefined {
  if (!message) return undefined
  const cleaned = message.replace(/\s*(已连接|已配置|connected|ready|ok|就绪)\s*$/i, '').trim()
  if (!cleaned || /^(已连接|已配置|connected|ready|ok|就绪)$/i.test(cleaned)) return undefined
  return cleaned
}

function StatusTile({
  label,
  ready,
  message,
  configuration = false,
}: Readonly<{ label: string; ready: boolean; message?: string; configuration?: boolean }>) {
  const statusLabel = configuration ? (ready ? '已配置' : '未配置') : ready ? '已连接' : '未连接'
  const detail = ready ? formatHealthyDetail(message) : message && message !== statusLabel ? message : undefined
  return (
    <div className={styles.statusTile} data-state={ready ? 'ready' : configuration ? 'idle' : 'error'}>
      <div className={styles.statusTileHead}>
        <dt className={cn(styles.statusName, !ready && configuration && 'text-muted-foreground')}>
          <span
            className={cn(
              styles.statusDot,
              ready ? 'bg-success' : configuration ? 'bg-muted-foreground/45' : 'bg-destructive',
            )}
            aria-hidden="true"
          />
          <span>{label}</span>
        </dt>
        <dd className={cn(styles.statusValue, ready || configuration ? 'sr-only' : 'text-destructive')}>
          {statusLabel}
        </dd>
      </div>
      {detail ? (
        <dd className={styles.statusDetail} title={detail}>
          {detail}
        </dd>
      ) : null}
    </div>
  )
}

export function SystemStatusSection({ status, backendMeta }: Readonly<SystemStatusSectionProps>) {
  const parsers = Object.entries(status.parsers)
  const availableParsers = parsers.filter(([, info]) => info.enabled && info.available).length
  return (
    <div className={styles.statusGroups}>
      <dl className={styles.statusGrid} aria-label="核心服务与模型状态">
        <StatusTile label="PostgreSQL" ready={status.database.connected} message={status.database.message} />
        <StatusTile label="向量数据库" ready={status.milvus.connected} message={status.milvus.message} />
        <StatusTile
          label="语言模型"
          ready={status.llm.configured}
          message={status.llm.configured ? status.llm.model : undefined}
          configuration
        />
        <StatusTile
          label="向量模型"
          ready={status.embedding.configured}
          message={status.embedding.configured ? status.embedding.model : undefined}
          configuration
        />
      </dl>
      {backendMeta !== null || parsers.length > 0 ? (
        <details open className={styles.statusParsers}>
          <summary className={cn(styles.statusSummary, 'focus-ring')}>
            <span>解析器与运行环境</span>
            {parsers.length ? (
              <span className={styles.statusParserCount}>
                {availableParsers} / {parsers.length}
              </span>
            ) : null}
            <ChevronDown className={cn(styles.statusChevron, 'size-3.5 shrink-0 text-muted-foreground')} />
          </summary>
          <div className={styles.statusParserBody}>
            {parsers.length ? (
              <ul aria-label="解析器状态" className={styles.statusParserList}>
                {parsers.map(([key, info]) => {
                  const isAvailable = info.enabled && info.available
                  return (
                    <li key={key} title={info.message} className={styles.statusParserRow}>
                      <span className={cn(styles.statusParserName, !info.enabled && 'text-muted-foreground')}>
                        <span
                          className={cn(
                            styles.statusDot,
                            isAvailable ? 'bg-success' : info.enabled ? 'bg-destructive' : 'bg-muted-foreground/35',
                          )}
                          aria-hidden="true"
                        />
                        <span>{key === 'libreoffice' ? 'LibreOffice' : getParserLabel(key)}</span>
                      </span>
                      <span
                        className={cn(
                          styles.statusParserState,
                          isAvailable || !info.enabled ? 'sr-only' : 'text-destructive',
                        )}
                      >
                        {isAvailable ? '可用' : info.enabled ? '不可用' : '未启用'}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : null}
            {backendMeta ? (
              <dl aria-label="运行环境" className={styles.statusEnvironment}>
                <div>
                  <dt>API 版本</dt>
                  <dd>{backendMeta.api_version}</dd>
                </div>
                {backendMeta.runtime?.python ? (
                  <div>
                    <dt>Python</dt>
                    <dd>{backendMeta.runtime.python}</dd>
                  </div>
                ) : null}
                {backendMeta.build?.sha ? (
                  <div>
                    <dt>构建版本</dt>
                    <dd title={backendMeta.build.sha}>{backendMeta.build.sha.slice(0, 7)}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </div>
        </details>
      ) : null}
    </div>
  )
}
