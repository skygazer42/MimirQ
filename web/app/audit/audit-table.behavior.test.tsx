// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuditTable } from './audit-table'
import { useAudit } from './use-audit'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))
vi.mock('@/hooks/use-tenant-access', () => ({ useTenantAccess: () => ({ data: { permissions: ['audit.read'] } }) }))
vi.mock('@/lib/api/audit', () => ({
  auditApi: {
    listLogs: async () => ({
      total: 2,
      items: ['custom.unmapped', 'preview.samples.import'].map((action, i) => ({
        id: `audit-${i}`,
        action,
        resource_type: 'workspace',
        resource_id: null,
        actor_id: null,
        request_id: null,
        details: {},
        created_at: '2026-12-03T00:00:00Z',
      })),
    }),
  },
}))

const cleanup: Array<() => void> = []
afterEach(() =>
  cleanup
    .splice(0)
    .reverse()
    .forEach((dispose) => dispose()),
)

function Table() {
  return <AuditTable audit={useAudit('session', () => {})} />
}

describe('audit event labels', () => {
  it('prints unknown actions once and retains the raw key for translated actions', async () => {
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
          <Table />
        </QueryClientProvider>,
      ),
    )
    await act(async () => vi.waitFor(() => expect(container.textContent).toContain('custom.unmapped')))
    expect(container.textContent?.match(/custom\.unmapped/g)).toHaveLength(1)
    expect(container.textContent).toContain('导入预览资料')
    expect(container.textContent).toContain('preview.samples.import')
    expect(container.textContent).toContain('工作空间')
  })
})
