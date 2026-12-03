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

function formatCompactParserName(key: string): string {
  if (key === 'libreoffice') return 'LibreOffice'
  return getParserLabel(key)
    .replace(/\s*[（(][^）)]*[）)]\s*/g, '')
    .replace(/\s*(结构化|版面解析|高级解析)$/, '')
    .trim()
}

function StatusTile({
  label,
  ready,
  message,
  configuration = false,
}: Readonly<{ label: string; ready: boolean; message?: string; configuration?: boolean }>) {
  const statusLabel = configuration ? (ready ? '已配置' : '未配置') : ready ? '已连接' : '未连接'
  const detail = configuration
    ? message
    : ready
      ? formatHealthyDetail(message)
      : message && message !== statusLabel
        ? message
        : undefined
  return (
    <div
      className={styles.statusTile}
      data-state={configuration ? (ready ? 'configured' : 'idle') : ready ? 'ready' : 'error'}
    >
      <dt className={cn(styles.statusName, !ready && configuration && 'text-muted-foreground')}>
        <span
          className={cn(
            styles.statusDot,
            configuration ? styles.statusConfigurationMark : ready ? 'bg-success' : 'bg-destructive',
          )}
          aria-hidden="true"
        />
        <span>{label}</span>
      </dt>
      <dd className={styles.statusValue}>{statusLabel}</dd>
      {detail ? (
        <dd className={styles.statusDetail} title={detail}>
          {configuration ? '· ' : null}
          {detail}
        </dd>
      ) : null}
    </div>
  )
}

export function SystemStatusSection({ status, backendMeta }: Readonly<SystemStatusSectionProps>) {
  const parsers = Object.entries(status.parsers)
  const enabledParsers = parsers.filter(([, info]) => info.enabled)
  const availableParsers = enabledParsers.filter(([, info]) => info.available).length

  return (
    <div className={styles.statusGroups}>
      <dl className={styles.statusGrid} aria-label="核心服务与模型状态">
        <StatusTile label="PostgreSQL" ready={status.database.connected} message={status.database.message} />
        <StatusTile
          label={backendMeta?.features.vector_backend === 'milvus' ? '向量数据库 (Milvus)' : '向量数据库'}
          ready={status.milvus.connected}
          message={status.milvus.message}
        />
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
      <div className={styles.statusExtras}>
        {parsers.length > 0 ? (
          <details className={styles.statusParsers}>
            <summary className={cn(styles.statusSummary, 'focus-ring')}>
              <span className={styles.statusSummaryTitle}>解析器状态</span>
              <span className={styles.statusParserCount}>
                {availableParsers} / {parsers.length}
              </span>
              <ChevronDown className={cn(styles.statusChevron, 'size-3.5 shrink-0 text-muted-foreground')} />
            </summary>
            <div className={styles.statusParserBody}>
              <ul aria-label="解析器状态" className={styles.statusParserList}>
                {parsers.map(([key, info]) => {
                  const isAvailable = info.enabled && info.available
                  const fullName = key === 'libreoffice' ? 'LibreOffice' : getParserLabel(key)
                  const shortName = formatCompactParserName(key)
                  const tooltip = info.message ? `${fullName} · ${info.message}` : fullName
                  return (
                    <li
                      key={key}
                      title={tooltip}
                      className={styles.statusParserChip}
                      data-state={isAvailable ? 'ready' : info.enabled ? 'error' : 'idle'}
                    >
                      <span
                        className={cn(
                          styles.statusDot,
                          isAvailable ? 'bg-success' : info.enabled ? 'bg-destructive' : 'bg-muted-foreground/35',
                        )}
                        aria-hidden="true"
                      />
                      <span className={cn(styles.statusParserName, !info.enabled && 'text-muted-foreground')}>
                        {shortName}
                      </span>
                      <span className="sr-only">{isAvailable ? '可用' : info.enabled ? '不可用' : '未启用'}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          </details>
        ) : null}
        {backendMeta ? (
          <dl aria-label="运行环境" className={styles.statusEnvironment}>
            <div>
              <dt>API</dt>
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
                <dt>构建</dt>
                <dd title={backendMeta.build.sha}>{backendMeta.build.sha.slice(0, 7)}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </div>
    </div>
  )
}
