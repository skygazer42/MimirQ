// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuditTable } from './audit-table'
import { AuditDialogs } from './audit-dialogs'
import { AuditFiltersBar } from './audit-filters'
import { createAuditFilterDraft, formatAuditTimestamp, QUICK_ACTIONS } from './audit-model'
import { useAudit } from './use-audit'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))
const access = vi.hoisted(() => ({ is_active: true, permissions: ['audit.read'] }))
vi.mock('@/hooks/use-tenant-access', () => ({ useTenantAccess: () => ({ data: access }) }))
vi.mock('@/lib/api/audit', () => ({
  auditApi: {
    listLogs: async () => ({
      total: 2,
      items: ['custom.unmapped', 'preview.samples.import'].map((action, i) => ({
        id: `audit-${i}`,
        action,
        resource_type: i === 0 ? 'settings' : 'workspace',
        resource_id: i === 0 ? '00000000-0000-0000-0000-000000000000' : 'workspace-preview',
        actor_id: i === 0 ? 'f1234567-1234-1234-1234-123456789abc' : null,
        request_id: i === 0 ? 'a2345678-1234-1234-1234-123456789abc' : null,
        tenant_id: 'tenant-a',
        ip: null,
        user_agent: null,
        details: i === 0 ? {} : { datasets: 4, documents: 12, chunks: 48 },
        created_at: '2026-12-03T00:00:00Z',
      })),
    }),
  },
}))

const cleanup: Array<() => void> = []
afterEach(() => {
  cleanup
    .splice(0)
    .reverse()
    .forEach((dispose) => dispose())
  access.permissions = ['audit.read']
})

type SetAuditFilters = ReturnType<typeof useAudit>['setFilters']

function Table({ setFilters = vi.fn<SetAuditFilters>() }: { setFilters?: SetAuditFilters }) {
  const audit = useAudit('session', () => {})
  return (
    <>
      <AuditFiltersBar
        audit={{
          ...audit,
          setFilters,
          filterSuggestions: {
            ...audit.filterSuggestions,
            action: [...QUICK_ACTIONS.map((action) => action.value), ...audit.filterSuggestions.action],
          },
        }}
      >
        <h2>审计记录</h2>
      </AuditFiltersBar>
      <AuditTable audit={audit} />
      <AuditDialogs audit={audit} />
    </>
  )
}

async function renderAudit(setFilters?: SetAuditFilters) {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  cleanup.push(() => {
    act(() => root.unmount())
    client.clear()
    container.remove()
  })
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <Table setFilters={setFilters} />
      </QueryClientProvider>,
    ),
  )
  await act(async () => vi.waitFor(() => expect(container.textContent).toContain('custom.unmapped')))
  return container
}

describe('audit ledger', () => {
  it('prints unknown actions once and retains the raw key for translated actions', async () => {
    const container = await renderAudit()
    expect(container.textContent?.match(/custom\.unmapped/g)).toHaveLength(1)
    expect(container.textContent).toContain('导入预览资料')
    expect(container.textContent).toContain('preview.samples.import')
    expect(container.textContent).toContain('工作空间')
    expect(Array.from(container.querySelectorAll('td .sr-only')).map((element) => element.textContent)).toContain(
      'preview.samples.import',
    )
  })

  it('shows one timestamp and quiet identifiers without a misleading sort control', async () => {
    const container = await renderAudit()
    const time = formatAuditTimestamp('2026-12-03T00:00:00Z')
    expect(time.date).toMatch(/^\d{4}\/\d{2}\/\d{2}$/)
    expect(container.querySelector('tbody time')?.textContent).toBe(`${time.date} ${time.time}`)
    const heading = Array.from(container.querySelectorAll('th')).find((cell) => cell.textContent === '时间')!
    expect(heading.hasAttribute('aria-sort')).toBe(false)
    expect(heading.querySelector('svg')).toBeNull()
    const cells = container.querySelectorAll('tbody tr:first-child td')
    expect(Array.from(container.querySelectorAll('th')).map((cell) => cell.textContent)).toEqual([
      '时间',
      '动作',
      '资源',
      '变更摘要',
      '操作者',
      '请求 ID',
      '记录',
    ])
    expect(cells[2].textContent).toBe('系统设置')
    expect(cells[3].textContent).toBe('—')
    expect(cells[4].textContent).toBe('f12345…9abc')
    expect(cells[4].querySelector('[title]')?.getAttribute('title')).toBe('f1234567-1234-1234-1234-123456789abc')
    expect(cells[5].textContent).toBe('a23456…9abc')
    expect(cells[5].querySelector('[title]')?.getAttribute('title')).toBe('a2345678-1234-1234-1234-123456789abc')
    const importCells = container.querySelectorAll('tbody tr:last-child td')
    expect(importCells[2].querySelector('strong')?.textContent).toBe('工作空间')
    const resourceMeta = importCells[2].querySelector('span[title]')!
    expect(resourceMeta.textContent).toBe('workspace-preview')
    expect(resourceMeta.getAttribute('title')).toBe('工作空间 · workspace-preview')
    expect(importCells[3].textContent).toBe('导入 4 个数据集 · 12 份文档 · 48 个分块')
    expect(importCells[3].querySelector('[title]')?.getAttribute('title')).toBe(importCells[3].textContent)
    expect(importCells[4].textContent).toBe('—')
    expect(importCells[5].textContent).toBe('—')
  })

  it('groups all compliance presets in the action filter once and submits the original code', async () => {
    const setFilters = vi.fn<SetAuditFilters>()
    const container = await renderAudit(setFilters)
    const trigger = container.querySelector<HTMLButtonElement>('[role="combobox"][aria-label="动作"]')!
    await act(async () => trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
    const options = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
    for (const action of QUICK_ACTIONS) {
      expect(options.filter((option) => option.textContent?.includes(action.value))).toHaveLength(1)
      expect(options.find((option) => option.textContent?.includes(action.value))?.textContent).toContain(action.label)
    }
    const groups = Array.from(document.querySelectorAll('[role="group"]'))
    expect(groups).toHaveLength(2)
    expect(groups[0].textContent).toContain('快捷合规审计')
    expect(groups[1].textContent).toContain('近期动作')
    expect(groups[1].textContent).toContain('custom.unmapped')
    expect(options[1].textContent).toContain('访问审查')
    const accessTrace = options.find((option) => option.textContent?.includes('compliance.access_graph.export'))!
    await act(async () => accessTrace.click())
    expect(setFilters).toHaveBeenCalledOnce()
    const updater = setFilters.mock.calls[0]?.[0]
    expect(typeof updater === 'function' ? updater(createAuditFilterDraft()) : updater).toMatchObject({
      action: 'compliance.access_graph.export',
    })
  })

  it('opens complete record details through the existing accessible row action', async () => {
    const container = await renderAudit()
    const opener = container.querySelector<HTMLButtonElement>('[aria-label="查看审计记录 audit-1"]')!
    await act(async () => opener.click())
    const detail = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(detail.querySelector('h2')?.textContent).toBe('导入预览资料')
    expect(detail.textContent).toContain('preview.samples.import')
    expect(detail.textContent).toContain('tenant-a')
    expect(detail.querySelector('pre')?.getAttribute('aria-label')).toBe('审计原始明细')
    const close = Array.from(detail.querySelectorAll('button')).find(
      (button) => button.textContent === '关闭' && !button.querySelector('.sr-only'),
    )!
    await act(async () => close.click())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="查看审计记录 audit-0"]')!.click())
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('00000000-0000-0000-0000-000000000000')
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('f1234567-1234-1234-1234-123456789abc')
  })

  it('opens and closes the detail Sheet by clicking a record cell', async () => {
    const container = await renderAudit()
    const resource = container.querySelectorAll<HTMLElement>('tbody tr:last-child td')[2]
    await act(async () => resource.querySelector('strong')!.click())
    const detail = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(detail.querySelector('h2')?.textContent).toBe('导入预览资料')
    const close = Array.from(detail.querySelectorAll('button')).find(
      (button) => button.textContent === '关闭' && !button.querySelector('.sr-only'),
    )!
    await act(async () => close.click())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps manager checkboxes independent from row detail opening', async () => {
    access.permissions.push('audit.manage')
    const container = await renderAudit()
    const checkbox = container.querySelector<HTMLButtonElement>('[aria-label="选择审计日志 audit-0"]')!
    await act(async () => checkbox.click())
    expect(checkbox.getAttribute('data-state')).toBe('checked')
    expect(container.querySelector('tbody tr')?.getAttribute('aria-selected')).toBe('true')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(container.querySelectorAll('th')).toHaveLength(8)
  })

  it('does not open record details from interactive descendants or selected text', async () => {
    const container = await renderAudit()
    const cell = container.querySelector<HTMLElement>('tbody td')!
    for (const html of [
      '<button><span>按钮</span></button>',
      '<a><span>链接</span></a>',
      '<input />',
      '<span role="checkbox">选择</span>',
      '<span role="menuitem">菜单</span>',
      '<span data-row-interactive><span>交互内容</span></span>',
    ]) {
      const interactive = document.createElement('span')
      interactive.innerHTML = html
      cell.appendChild(interactive)
      await act(async () =>
        interactive
          .querySelector<HTMLElement>('span span, button span, a span, input, [role], [data-row-interactive] span')!
          .click(),
      )
      expect(document.querySelector('[role="dialog"]')).toBeNull()
      interactive.remove()
    }
    const selection = vi.spyOn(window, 'getSelection').mockReturnValue({ isCollapsed: false } as Selection)
    try {
      await act(async () => cell.click())
      expect(document.querySelector('[role="dialog"]')).toBeNull()
    } finally {
      selection.mockRestore()
    }
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="审计记录 audit-0 的更多操作"]')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })),
    )
    expect(document.querySelector('[role="menu"]')).not.toBeNull()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
})
