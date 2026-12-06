'use client'

import { useRef } from 'react'
import { ChevronRight, Copy, FileJson, MoreHorizontal, ScrollText, Trash2 } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { AuditLogItem } from '@/types/audit'
import type { AuditState } from './use-audit'
import {
  PAGE_SIZES,
  getAuditActionLabel,
  getAuditActionTone,
  abbreviateAuditIdentifier,
  createAuditFilterDraft,
  getAuditDetailsSummary,
  getAuditResourceLabel,
  getAuditResourceTypeLabel,
  formatAuditTimestamp,
  formatAuditJson,
} from './audit-model'
import styles from './audit.module.css'

export function AuditTable({ audit }: Readonly<{ audit: AuditState }>) {
  const loading = audit.snapshot === undefined && audit.filterError === undefined && audit.logs.isPending
  if (!loading && audit.rows.length === 0) {
    const failed = audit.snapshot === undefined && (audit.filterError !== undefined || audit.logs.isError)
    const emptyPage = audit.snapshot !== undefined && audit.snapshot.data.total > 0
    const filtered = audit.displayedFilters !== undefined && Object.keys(audit.displayedFilters).length > 0
    let title = filtered ? '没有符合筛选条件的记录' : '暂无审计记录'
    let message = filtered ? '调整条件，或清空筛选查看全部记录。' : '当前租户还没有审计记录。'
    if (failed) {
      title = '未取得审计记录'
      message = '请调整筛选或在上方重试读取。'
    } else if (emptyPage) {
      title = '当前页没有审计记录'
      message = '请切换页码，或刷新后核对当前记录。'
    } else if (audit.showingPrevious) {
      title = '已显示范围没有记录'
    }
    return (
      <section className={styles.empty} aria-label="审计列表状态" aria-busy={loading}>
        <ScrollText />
        <h2>{title}</h2>
        <p>{message}</p>
        {!failed && !emptyPage && filtered ? (
          <Button variant="outline" onClick={() => audit.setFilters(createAuditFilterDraft())}>
            清空筛选
          </Button>
        ) : null}
      </section>
    )
  }
  return (
    <div className={styles.tableArea} aria-busy={audit.logs.isFetching}>
      {loading && (
        <p role="status" className="sr-only">
          正在读取审计记录…
        </p>
      )}
      <p className={styles.scrollHint}>左右滑动查看表格，更多信息见明细</p>
      <TableContainer
        loading={audit.logs.isFetching}
        className={cn(styles.tableScroll, 'rounded-none border-0')}
        role="region"
        aria-label="审计记录表，可横向滚动"
        tabIndex={0}
      >
        <Table className={styles.table} data-manage={audit.canManage}>
          <caption className="sr-only">按时间倒序排列的审计日志。查看明细可读取完整标识与原始数据。</caption>
          <TableHeader>
            <TableRow>
              {audit.canManage ? (
                <TableHead scope="col" className={styles.checkColumn}>
                  <Checkbox
                    className={styles.rowCheckbox}
                    aria-label="选择当前页审计日志"
                    disabled={audit.busy !== null || loading || audit.showingPrevious || audit.logs.isFetching}
                    checked={
                      audit.rows.length > 0 && audit.selectedVisible === audit.rows.length
                        ? true
                        : audit.selectedVisible > 0
                          ? 'indeterminate'
                          : false
                    }
                    onCheckedChange={(checked) => audit.togglePage(checked === true)}
                  />
                </TableHead>
              ) : null}
              <TableHead scope="col" className={styles.timeColumn}>
                时间
              </TableHead>
              <TableHead scope="col" className={styles.eventColumn}>
                动作
              </TableHead>
              <TableHead scope="col" className={styles.resourceColumn}>
                资源
              </TableHead>
              <TableHead scope="col" className={styles.summaryColumn}>
                变更摘要
              </TableHead>
              <TableHead scope="col" className={styles.actorColumn}>
                操作者
              </TableHead>
              <TableHead scope="col" className={styles.requestColumn}>
                请求 ID
              </TableHead>
              <TableHead scope="col" className={styles.actionsColumn}>
                记录
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading
              ? [0, 1, 2, 3].map((index) => (
                  <TableRow key={index} aria-hidden="true">
                    {audit.canManage && (
                      <TableCell className={styles.checkColumn}>
                        <Skeleton className="size-4" />
                      </TableCell>
                    )}
                    <TableCell className={styles.timeColumn}>
                      <Skeleton className="h-4 w-36" />
                    </TableCell>
                    <TableCell className={styles.eventColumn}>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell className={styles.resourceColumn}>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell className={styles.summaryColumn}>
                      <Skeleton className="h-4 w-4/5" />
                    </TableCell>
                    <TableCell className={styles.actorColumn}>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell className={styles.requestColumn}>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell className={styles.actionsColumn}>
                      <Skeleton className="h-8 w-20" />
                    </TableCell>
                  </TableRow>
                ))
              : audit.rows.map((row) => <AuditRow key={row.id} row={row} audit={audit} />)}
          </TableBody>
        </Table>
      </TableContainer>
    </div>
  )
}

function AuditRow({ row, audit }: Readonly<{ row: AuditLogItem; audit: AuditState }>) {
  const detailRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const time = formatAuditTimestamp(row.created_at)
  const resource = getAuditResourceLabel(row)
  const actionLabel = getAuditActionLabel(row.action)
  const summary = getAuditDetailsSummary(row)
  const selected = audit.selectedSet.has(row.id)
  return (
    <TableRow
      className={styles.recordRow}
      data-selected={selected ? true : undefined}
      aria-selected={audit.canManage ? selected : undefined}
      onClick={(event) => {
        if (
          (event.target instanceof Element &&
            event.target.closest('button, a, input, [role="checkbox"], [role="menuitem"], [data-row-interactive]')) ||
          window.getSelection()?.isCollapsed === false
        )
          return
        audit.openRecord(row, detailRef.current!)
      }}
    >
      {audit.canManage ? (
        <TableCell className={styles.checkColumn}>
          <Checkbox
            className={styles.rowCheckbox}
            aria-label={`选择审计日志 ${row.id}`}
            disabled={audit.busy !== null || audit.showingPrevious || audit.logs.isFetching}
            checked={selected}
            onCheckedChange={(checked) => audit.toggle(row.id, checked === true)}
          />
        </TableCell>
      ) : null}
      <TableCell className={styles.timeColumn}>
        <time dateTime={row.created_at}>
          {time.date} {time.time}
        </time>
      </TableCell>
      <TableCell className={styles.eventColumn}>
        <div className={cn(styles.eventTitle, styles[getAuditActionTone(row.action)])}>
          <i aria-hidden="true" />
          <strong title={row.action}>{actionLabel}</strong>
        </div>
        {actionLabel !== row.action ? <span className="sr-only">{row.action}</span> : null}
      </TableCell>
      <TableCell className={styles.resourceColumn}>
        <div className={styles.resourceCell}>
          <strong title={resource.name}>{resource.name}</strong>
          {resource.detail ? (
            <span
              className={styles.resourceMeta}
              title={`${getAuditResourceTypeLabel(row.resource_type)} · ${row.resource_id}`}
            >
              {resource.detail}
            </span>
          ) : null}
        </div>
      </TableCell>
      <TableCell className={styles.summaryColumn}>
        {summary === null ? <span className={styles.missing}>—</span> : <span title={summary}>{summary}</span>}
      </TableCell>
      <TableCell className={styles.actorColumn}>
        <span
          className={row.actor_id === null ? styles.missing : undefined}
          title={row.actor_id === null ? '未记录操作者' : row.actor_id}
        >
          {abbreviateAuditIdentifier(row.actor_id)}
        </span>
      </TableCell>
      <TableCell className={styles.requestColumn}>
        <span title={row.request_id === null ? undefined : row.request_id}>
          {abbreviateAuditIdentifier(row.request_id)}
        </span>
      </TableCell>
      <TableCell className={styles.actionsColumn}>
        <div className={styles.rowActions}>
          <Button
            ref={detailRef}
            variant="ghost"
            aria-label={`查看审计记录 ${row.id}`}
            onClick={(event) => audit.openRecord(row, event.currentTarget)}
          >
            <span>明细</span>
            <ChevronRight />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                ref={menuRef}
                variant="ghost"
                size="icon"
                className={styles.rowMore}
                aria-label={`审计记录 ${row.id} 的更多操作`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" data-row-interactive>
              <DropdownMenuItem
                onSelect={() => {
                  void audit.copy(formatAuditJson(row.details))
                }}
              >
                <FileJson />
                复制明细 JSON
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  void audit.copy(row.id)
                }}
              >
                <Copy />
                复制日志 ID
              </DropdownMenuItem>
              {audit.canManage ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive"
                    disabled={audit.busy !== null || audit.showingPrevious}
                    onSelect={() => audit.askDelete([row.id], menuRef.current)}
                  >
                    <Trash2 />
                    删除记录
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  )
}

export function AuditPagination({ audit }: Readonly<{ audit: AuditState }>) {
  return (
    <footer className={styles.footer} data-task-center-dock>
      <span>
        {audit.total === undefined
          ? '记录数未取得'
          : audit.total === 0 && audit.rows.length === 0
            ? '共 0 条'
            : `本页 ${audit.rows.length} 条 · 统计 ${audit.total} 条`}
      </span>
      <span className={styles.spacer} />
      {audit.total !== 0 ? (
        <Pagination
          aria-label="审计分页"
          page={audit.snapshot?.scope.page ?? audit.scope.page}
          totalPages={audit.pageCount}
          compact
          summary={<span className="hidden md:inline">每页</span>}
          pageStatus={
            audit.snapshot === undefined
              ? '页数未取得'
              : audit.pageCount === undefined
                ? `第 ${audit.snapshot.scope.page} 页，页数待核对`
                : audit.snapshot.scope.page > audit.pageCount && audit.pageCount > 0
                  ? '请求页超过统计页数'
                  : `${audit.pageCount === 0 ? 0 : audit.snapshot.scope.page} / ${audit.pageCount}`
          }
          pageSize={audit.scope.limit}
          pageSizeOptions={PAGE_SIZES}
          pageSizeLabel="审计每页条数"
          pageSizeOptionLabel={(size) => `${size} 条`}
          previousLabel="审计上一页"
          nextLabel="审计下一页"
          disabled={audit.busy !== null || audit.showingPrevious}
          navigationDisabled={audit.snapshot === undefined || audit.logs.isFetching}
          onPageSizeChange={audit.setPageSize}
          onPageChange={(page) => audit.changePage(page < (audit.snapshot?.scope.page ?? audit.scope.page) ? -1 : 1)}
        />
      ) : null}
    </footer>
  )
}
