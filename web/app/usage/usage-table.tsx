'use client'

import { ArrowUpRight, ChevronLeft, ChevronRight, Database, Dataset } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { SplitEmptyStudio } from '@/components/ui/split-empty-studio'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'
import { averageRetrievalMs, formatCount, formatDuration, shortDatasetId, type UsageRow } from './usage-model'
import { COST_ATTRIBUTION_PAGE_SIZE, paginateUsageRows } from './usage-pagination'
import styles from './usage.module.css'

type Props = {
  rows: readonly UsageRow[]
  mode: 'attribution' | 'resources'
  page: number
  onPageChange: (page: number) => void
  pending: boolean
  failed: boolean
  windowDays: number
}

export function UsageTable({ rows, mode, page, onPageChange, pending, failed, windowDays }: Readonly<Props>) {
  const { items, page: currentPage, pageCount } = paginateUsageRows(rows, page)
  const resourceMode = mode === 'resources'
  if (rows.length === 0 && !pending && !failed)
    return (
      <SplitEmptyStudio
        className={styles.emptyStudio}
        ariaLabel={resourceMode ? '链路资源状态' : '用量归因状态'}
        illustration={<Database className={styles.emptyIcon} />}
        title={resourceMode ? '暂无链路资源记录' : '暂无用量记录'}
        description={`近 ${windowDays} 天内没有${resourceMode ? '模型或检索资源' : '助手消息'}记录。`}
        actions={
          <>
            <Button asChild>
              <Link href="/">
                开始对话
                <ArrowUpRight />
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/knowledge">查看知识库</Link>
            </Button>
          </>
        }
        stepsHeading="用量监控维度"
        steps={[
          { index: '01', title: '按数据集归因', description: '对照消息量与助手 Token，查看各数据集的使用情况。' },
          { index: '02', title: '检索与重排开销', description: '查看向量查询消耗、检索耗时与重排耗时。' },
          { index: '03', title: '独立配额保护', description: '租户配额按各自窗口统计，独立于当前用量窗口。' },
        ]}
      />
    )
  if (rows.length === 0 && !pending)
    return (
      <section className={styles.empty} aria-label={resourceMode ? '链路资源状态' : '用量归因状态'} aria-busy={pending}>
        <Database />
        <h2>未取得完整用量数据</h2>
        <p>请在页面上方重试，统计窗口会保留。</p>
      </section>
    )

  return (
    <section aria-label={resourceMode ? '数据集链路资源' : '数据集用量归因'} aria-busy={pending}>
      <p className={styles.scrollHint}>
        <ChevronLeft />
        左右滑动查看全部字段
        <ChevronRight />
      </p>
      <TableContainer loading={pending} className={styles.tableScroll} tabIndex={0} role="region" aria-label="数据集用量表，可横向滚动">
        <Table className={cn(styles.table, pending && styles.pendingTable)}>
          <caption className="sr-only">
            {pending
              ? '正在读取用量。'
              : `按${resourceMode ? '模型 token' : '助手 token'}从高到低排列；未取得的字段显示为破折号。`}
          </caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className={styles.datasetColumn}>
                数据集
              </TableHead>
              {resourceMode ? (
                <>
                  <TableHead scope="col" sortDirection="desc">LLM token</TableHead>
                  <TableHead scope="col">向量 token</TableHead>
                  <TableHead scope="col">向量字符</TableHead>
                  <TableHead scope="col" title="每条助手消息平均检索耗时">
                    平均检索耗时
                  </TableHead>
                  <TableHead scope="col">重排总耗时</TableHead>
                </>
              ) : (
                <>
                  <TableHead scope="col">助手消息</TableHead>
                  <TableHead scope="col" sortDirection="desc">助手 token</TableHead>
                  <TableHead scope="col">占比</TableHead>
                  <TableHead scope="col">向量 token</TableHead>
                  <TableHead scope="col" title="每条助手消息平均检索耗时">
                    平均检索耗时
                  </TableHead>
                </>
              )}
              <TableHead scope="col" className={styles.actionColumn}>
                入口
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-hidden={pending ? true : undefined}>
            {pending
              ? Array.from({ length: 4 }, (_, rowIndex) => (
                  <TableRow key={rowIndex}>
                    <TableHead scope="row">
                      <Skeleton className="h-4 w-24" />
                    </TableHead>
                    {Array.from({ length: 6 }, (_, columnIndex) => (
                      <TableCell key={columnIndex}>
                        <Skeleton className="h-4 w-12" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : items.map((row) => (
                  <TableRow key={row.key}>
                    <TableHead scope="row" className={styles.datasetColumn}>
                      <div className={styles.datasetIdentity}>
                        <span className={styles.datasetIcon}>
                          <Dataset appearance="color" />
                        </span>
                        <div>
                          <strong
                            data-visibility={row.visibility}
                            title={row.datasetId === null ? row.name : `${row.name} · ${row.datasetId}`}
                          >
                            {row.name}
                          </strong>
                          {row.visibility === 'hidden' ? (
                            <small className={styles.hiddenLabel}>
                              <code>{shortDatasetId(row.datasetId)}</code>
                            </small>
                          ) : row.visibility === 'unresolved' ? (
                            <small>名称未取得</small>
                          ) : null}
                        </div>
                      </div>
                    </TableHead>
                    {resourceMode ? (
                      <>
                        <TableCell>{formatCount(row.cost?.llm_total_tokens)}</TableCell>
                        <TableCell>{formatCount(row.cost?.embedding_query_tokens)}</TableCell>
                        <TableCell>{formatCount(row.cost?.embedding_query_chars)}</TableCell>
                        <TableCell>
                          {formatDuration(
                            averageRetrievalMs(row.cost?.retrieval_elapsed_sec_sum, row.cost?.assistant_messages),
                          )}
                        </TableCell>
                        <TableCell>
                          {formatDuration(row.cost === null ? undefined : row.cost.rerank_elapsed_sec_sum * 1000)}
                        </TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell>{formatCount(row.messages)}</TableCell>
                        <TableCell className={styles.emphasized}>{formatCount(row.assistantTokens)}</TableCell>
                        <TableCell>
                          {row.share === null ? (
                            '—'
                          ) : (
                            <span className={styles.share}>
                              <span aria-hidden="true">
                                <i style={{ width: `${Math.max(0, Math.min(100, row.share))}%` }} />
                              </span>
                              {formatCount(row.share, 1)}%
                            </span>
                          )}
                        </TableCell>
                        <TableCell>{formatCount(row.cost?.embedding_query_tokens)}</TableCell>
                        <TableCell>
                          {formatDuration(
                            averageRetrievalMs(row.cost?.retrieval_elapsed_sec_sum, row.cost?.assistant_messages),
                          )}
                        </TableCell>
                      </>
                    )}
                    <TableCell className={styles.actionColumn}>
                      {row.href !== null ? (
                        <Link href={row.href} className={styles.datasetLink} aria-label={`查看${row.name}知识库`}>
                          查看知识库
                          <ArrowUpRight />
                        </Link>
                      ) : (
                        <span className={styles.unavailable} aria-label="无可访问的知识库入口">
                          —
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </TableContainer>
      {rows.length > 0 ? (
        <div className={styles.pagination}>
          <span>共 {rows.length} 项归因</span>
          <span className={styles.spacer} />
          {pageCount > 1 ? (
            <>
              <span>
                {(currentPage - 1) * COST_ATTRIBUTION_PAGE_SIZE + 1}–
                {Math.min(currentPage * COST_ATTRIBUTION_PAGE_SIZE, rows.length)} · {currentPage} / {pageCount}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="用量上一页"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="用量下一页"
                disabled={currentPage >= pageCount}
                onClick={() => onPageChange(currentPage + 1)}
              >
                <ChevronRight />
              </Button>
            </>
          ) : null}
          <span className={cn(styles.sortHint, pageCount > 1 && styles.pagedHint)}>
            按{resourceMode ? '模型' : '助手'} token 排序
          </span>
        </div>
      ) : null}
    </section>
  )
}
