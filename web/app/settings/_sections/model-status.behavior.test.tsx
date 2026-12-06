// @vitest-environment jsdom

import React, { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MODEL_PROVIDERS } from '@/types/models'
import type { SystemStatus } from '@/types/settings'
import { ModelProvidersSection } from './model-providers-section'
import { SystemStatusSection } from './system-status-section'

const viewport = vi.hoisted(() => ({ mobile: true }))
vi.mock('@/hooks/use-media-query', () => ({ useIsMobile: () => viewport.mobile }))

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  viewport.mobile = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})
function render(children: ReactNode) {
  act(() => root.render(children))
}

describe('real connection and configuration status', () => {
  it.each([true, false])('keeps configuration distinct from a connection when configured is %s', (configured) => {
    const status: SystemStatus = {
      database: { connected: true, message: 'connected' },
      milvus: { connected: false, message: '连接超时' },
      llm: { configured, model: 'provider-ready' },
      embedding: { configured, model: 'text-embedding-v3' },
      parsers: {},
    }
    render(<SystemStatusSection status={status} backendMeta={null} />)
    const tiles = container.querySelectorAll('dl[aria-label="核心服务与模型状态"] > div')
    expect(tiles[0].querySelector('dd.sr-only')?.textContent).toBe('已连接')
    expect(tiles[1].querySelector('dd.sr-only')?.textContent).toBe('未连接')
    expect(tiles[1].textContent).toContain('连接超时')
    for (const tile of [tiles[2], tiles[3]]) {
      expect(tile.querySelector('dd.sr-only')?.textContent).toBe(configured ? '已配置' : '未配置')
      expect(tile.textContent).not.toContain('已连接')
      expect(tile.getAttribute('data-state')).toBe(configured ? 'configured' : 'idle')
    }
    if (configured) expect(tiles[2].querySelector('dd:not(.sr-only)')?.textContent).toBe('provider-ready')
  })
})

describe('configured provider priority and mobile discovery', () => {
  function providers(configured = true, rerankerEnabled = true) {
    const onConfigure = vi.fn()
    render(
      <ModelProvidersSection
        groupedProviders={{
          model: MODEL_PROVIDERS.filter((provider) => provider.category === 'model').map((provider, index) => ({
            ...provider,
            isConfigured: configured && index === 2,
            config: index === 2 ? { model: 'current-model' } : undefined,
          })),
          embedding: MODEL_PROVIDERS.filter((provider) => provider.category === 'embedding').map((provider, index) => ({
            ...provider,
            isConfigured: configured && index === 2,
          })),
        }}
        onConfigure={onConfigure}
        onConfigureReranker={vi.fn()}
        retiredEmbeddingModel={null}
        reranker={{ enable_reranker: rerankerEnabled, reranker_provider: 'llm' }}
      />,
    )
    return onConfigure
  }

  it('puts configured providers first in both groups and keeps their configuration action', () => {
    const configure = providers()
    for (const group of container.querySelectorAll('[data-provider-category]')) {
      expect(group.querySelector('button[data-configured]')?.getAttribute('data-configured')).toBe('true')
      const disclosure = group.querySelector('button[aria-expanded]')!
      expect(disclosure.getAttribute('aria-expanded')).toBe('false')
      expect(container.querySelector(`#${disclosure.getAttribute('aria-controls')}`)).not.toBeNull()
    }
    const active = container.querySelector<HTMLButtonElement>('button[data-configured="true"]')!
    expect(active.querySelector('.font-mono')?.textContent).toBe('current-model')
    expect(active.querySelector('.sr-only')?.textContent).toBe('已配置')
    expect(active.querySelector('.bg-success')).not.toBeNull()
    expect(container.querySelectorAll('button[data-configured="false"] .bg-destructive')).toHaveLength(0)
    act(() => active.click())
    expect(configure).toHaveBeenCalledOnce()
    expect(configure.mock.calls[0][0].config.model).toBe('current-model')
    expect(container.textContent).toContain('大模型重排')
    expect(container.textContent).not.toContain('已启用 ·')
    expect(container.textContent).not.toContain('更换后需重新入库')
  })

  it('filters alternatives on phones without removing the configured card', () => {
    providers()
    const group = container.querySelector('[data-provider-category="model"]')!
    act(() => group.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click())
    expect(group.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe('true')
    const search = group.querySelector<HTMLInputElement>('input[type="search"]')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, '  openai  ')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const alternatives = group.querySelectorAll('button[data-configured="false"]')
    expect(alternatives).toHaveLength(1)
    expect(alternatives[0].textContent).toContain('OpenAI')
    expect(group.querySelectorAll('button[data-configured="true"]')).toHaveLength(1)
    viewport.mobile = false
    providers()
    expect(group.querySelectorAll('button[data-configured="false"]').length).toBeGreaterThan(1)
  })

  it('offers every provider directly when nothing is configured', () => {
    providers(false, false)
    expect(container.querySelectorAll('button[aria-expanded]')).toHaveLength(0)
    expect(container.querySelectorAll('button[data-configured]')).toHaveLength(16)
    expect(container.querySelectorAll('.bg-success, .bg-destructive')).toHaveLength(0)
    expect(container.textContent).not.toMatch(/0\s*\/\s*\d/)
  })
})
