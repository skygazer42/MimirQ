// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { GovernanceProfileSelector } from './governance-profile-selector'

vi.mock('@/lib/api/pipeline', () => ({
  pipelineApi: { listGovernanceProfiles: vi.fn(async () => ({ items: [], total: 0 })) },
}))

it('refreshes profiles and opens import without submitting its enclosing dataset form', async () => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onSubmit = vi.fn()
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              onSubmit()
            }}
          >
            <GovernanceProfileSelector onApplyPatch={() => {}} />
          </form>
        </QueryClientProvider>,
      ),
    )
    const refresh = container.querySelector<HTMLButtonElement>('button[aria-label="刷新治理预设"]')!
    await act(async () => vi.waitFor(() => expect(refresh.disabled).toBe(false)))
    await act(async () => refresh.click())
    const importer = Array.from(container.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('导入脚本'),
    )!
    await act(async () => importer.click())
    expect(onSubmit).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    client.clear()
    container.remove()
  }
})
