// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Skeleton, SkeletonRegion } from './skeleton'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip'
import { useLoadingPresentation } from '@/hooks/use-loading-presentation'

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('shared loading and hover feedback', () => {
  it('skips fast-request flashes and keeps a revealed skeleton for 500ms', () => {
    vi.useFakeTimers()
    ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    function Probe({ pending }: { pending: boolean }) {
      return useLoadingPresentation(pending) ? (
        <SkeletonRegion label="加载中">
          <Skeleton />
        </SkeletonRegion>
      ) : (
        <p>Loaded</p>
      )
    }
    const render = (pending: boolean) => act(() => root.render(<Probe pending={pending} />))
    try {
      render(true)
      expect(host.querySelector('[role="status"]')).not.toBeNull()
      act(() => vi.advanceTimersByTime(299))
      render(false)
      expect(host.textContent).toBe('Loaded')
      render(true)
      act(() => vi.advanceTimersByTime(300))
      render(false)
      act(() => vi.advanceTimersByTime(499))
      expect(host.querySelector('[role="status"]')).not.toBeNull()
      act(() => vi.advanceTimersByTime(1))
      expect(host.textContent).toBe('Loaded')
    } finally {
      act(() => root.unmount())
    }
  })

  it('announces loading immediately while reserving structured, decorative skeletons', () => {
    const html = renderToStaticMarkup(
      <SkeletonRegion label="加载文档…" className="document-rows">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-16" />
      </SkeletonRegion>,
    )
    const host = document.createElement('div')
    host.innerHTML = html
    expect(host.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('加载文档…')
    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(host.querySelectorAll('[aria-hidden="true"] [data-skeleton]')).toHaveLength(2)
    expect(host.querySelector('[aria-hidden="true"]')?.className).toContain('document-rows')
  })

  it('uses the library placement origin for both tooltip states', () => {
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(
      <TooltipProvider>
        <Tooltip open>
          <TooltipTrigger>提示</TooltipTrigger>
          <TooltipContent forceMount>查看来源</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    )
    expect(host.querySelector('.ragvia-tooltip')?.className).toContain(
      'origin-[var(--radix-tooltip-content-transform-origin)]',
    )
  })

  it('waits 500ms, skips the neighbour delay, then restores it after 400ms away', () => {
    vi.useFakeTimers()
    ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    act(() =>
      root.render(
        <TooltipProvider delayDuration={500} skipDelayDuration={400}>
          {['first', 'next'].map((id) => (
            <Tooltip key={id} disableHoverableContent>
              <TooltipTrigger>{id}</TooltipTrigger>
              <TooltipContent data-label={id}>{id} label</TooltipContent>
            </Tooltip>
          ))}
        </TooltipProvider>,
      ),
    )
    const [first, next] = host.querySelectorAll('button')
    const move = (element: Element) =>
      act(() => element.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' })))
    const leave = (element: Element) => {
      act(() =>
        element.dispatchEvent(
          new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }),
        ),
      )
      act(() =>
        document.dispatchEvent(
          new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 1000, clientY: 1000 }),
        ),
      )
    }
    try {
      move(first)
      act(() => vi.advanceTimersByTime(499))
      expect(host.querySelector('.ragvia-tooltip')).toBeNull()
      act(() => vi.advanceTimersByTime(1))
      expect(host.querySelector('[data-label="first"]')?.getAttribute('data-state')).toBe('delayed-open')
      leave(first)
      move(next)
      expect(host.querySelector('[data-label="next"]')?.getAttribute('data-state')).toBe('instant-open')
      leave(next)
      act(() => vi.advanceTimersByTime(401))
      move(first)
      act(() => vi.advanceTimersByTime(499))
      expect(host.querySelector('.ragvia-tooltip')).toBeNull()
      act(() => vi.advanceTimersByTime(1))
      expect(host.querySelector('[data-label="first"]')?.getAttribute('data-state')).toBe('delayed-open')
    } finally {
      act(() => root.unmount())
    }
  })
})
