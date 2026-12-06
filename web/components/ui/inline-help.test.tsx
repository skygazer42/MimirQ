// @vitest-environment happy-dom

import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InlineHelp } from './inline-help'

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

function render(children: ReactNode) {
  act(() => root.render(children))
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
})

describe('inline help', () => {
  it('names both input modes without showing help text in the row', () => {
    render(<InlineHelp label="原文件说明">恢复原文件后可并排核对。</InlineHelp>)

    const buttons = container.querySelectorAll('button')
    expect(buttons).toHaveLength(2)
    for (const button of buttons) {
      expect(button.type).toBe('button')
      expect(button.getAttribute('aria-label')).toBe('原文件说明')
      expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    }
    expect(container.textContent).not.toContain('恢复原文件后可并排核对。')
  })

  it('shows delayed hover help outside a clipped toolbar', async () => {
    render(
      <div style={{ overflow: 'hidden' }}>
        <InlineHelp label="数据范围说明">选择数据集后查看已入库文档。</InlineHelp>
      </div>,
    )

    const desktop = container.querySelector('button')!
    act(() => desktop.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' })))
    act(() => vi.advanceTimersByTime(149))
    expect(document.querySelector('[role="tooltip"]')).toBeNull()
    await act(async () => vi.advanceTimersByTime(1))

    const tooltip = document.querySelector('[role="tooltip"]')!
    expect(tooltip.textContent).toBe('选择数据集后查看已入库文档。')
    expect(container.contains(tooltip)).toBe(false)
    expect(desktop.getAttribute('aria-describedby')).toBe(tooltip.id)
  })

  it('opens keyboard help on focus and dismisses it with Escape', () => {
    render(<InlineHelp label="规则匹配说明">采用第一条命中的启用规则。</InlineHelp>)

    const desktop = container.querySelector('button')!
    act(() => desktop.focus())
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('采用第一条命中的启用规则。')
    act(() => desktop.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' })))
    expect(document.querySelector('[role="tooltip"]')).toBeNull()
    expect(document.activeElement).toBe(desktop)
  })

  it('opens tap help without submitting the form and restores focus when dismissed', async () => {
    const submit = vi.fn()
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <InlineHelp label="阈值说明">达到阈值的样本计入超阈值数量。</InlineHelp>
      </form>,
    )

    const touch = container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!
    await act(async () => touch.click())
    expect(submit).not.toHaveBeenCalled()
    expect(touch.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('[role="dialog"]')?.textContent).toBe('达到阈值的样本计入超阈值数量。')

    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' })))
    await act(async () => vi.runOnlyPendingTimers())
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(touch.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(touch)
  })
})
