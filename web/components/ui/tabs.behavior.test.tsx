// @vitest-environment happy-dom

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Tabs, TabsList, TabsTrigger } from './tabs'

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let resize: ResizeObserverCallback
let dimensions: { x: number; width: number }[]
let fonts: EventTarget & { ready: Promise<void> }
const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts')
const disconnect = vi.fn()

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  dimensions = [
    { x: 4, width: 80 },
    { x: 100, width: 132 },
  ]
  for (const property of ['offsetLeft', 'offsetWidth', 'offsetTop', 'offsetHeight'] as const) {
    vi.spyOn(HTMLElement.prototype, property, 'get').mockImplementation(function (this: HTMLElement) {
      const index = this.textContent === 'First' ? 0 : 1
      if (property === 'offsetLeft') return dimensions[index].x
      if (property === 'offsetWidth') return dimensions[index].width
      return property === 'offsetHeight' ? 40 : 4
    })
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        resize = callback
      }
      observe = vi.fn()
      disconnect = disconnect
    },
  )
  fonts = Object.assign(new EventTarget(), { ready: Promise.resolve() })
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts)
  else Reflect.deleteProperty(document, 'fonts')
  disconnect.mockClear()
})

async function mount(variant: 'default' | 'underline' = 'underline') {
  const ref = createRef<HTMLDivElement>()
  await act(async () =>
    root.render(
      <Tabs defaultValue="first">
        <TabsList ref={ref} variant={variant}>
          <TabsTrigger value="first">First</TabsTrigger>
          <TabsTrigger value="second">Second</TabsTrigger>
        </TabsList>
      </Tabs>,
    ),
  )
  expect(ref.current).toBe(container.querySelector('[role="tablist"]'))
  return ref.current!
}

async function selectSecond() {
  await act(async () => {
    container
      .querySelectorAll('[role="tab"]')[1]
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
  })
}

describe('Tabs moving indicator', () => {
  it.each(['default', 'underline'] as const)(
    'places %s on first paint and moves the same indicator with unequal widths',
    async (variant) => {
      const list = await mount(variant)
      const indicator = list.querySelector('[data-tabs-indicator]')!
      expect(list.dataset.indicatorReady).toBe('true')
      expect(list.dataset.indicatorMotion).toBe('false')
      expect(list.style.getPropertyValue('--tabs-indicator-x')).toBe('4px')
      expect(list.style.getPropertyValue('--tabs-indicator-width')).toBe('80px')
      await selectSecond()
      expect(list.querySelector('[data-tabs-indicator]')).toBe(indicator)
      expect(list.dataset.indicatorMotion).toBe('true')
      expect(list.style.getPropertyValue('--tabs-indicator-x')).toBe('100px')
      expect(list.style.getPropertyValue('--tabs-indicator-width')).toBe('132px')
    },
  )

  it('leaves the static selection available while hidden and snaps into place when visible', async () => {
    dimensions[0].width = 0
    const list = await mount()
    expect(list.hasAttribute('data-indicator-ready')).toBe(false)
    expect(list.querySelector('[role="tab"][data-state="active"]')).not.toBeNull()
    dimensions[0].width = 90
    act(() => resize([], {} as ResizeObserver))
    expect(list.dataset.indicatorReady).toBe('true')
    expect(list.dataset.indicatorMotion).toBe('false')
    expect(list.style.getPropertyValue('--tabs-indicator-width')).toBe('90px')
  })

  it('snaps on resize and font completion and disconnects its observers on unmount', async () => {
    const list = await mount()
    await selectSecond()
    dimensions[1] = { x: 112, width: 144 }
    act(() => window.dispatchEvent(new Event('resize')))
    expect(list.dataset.indicatorMotion).toBe('false')
    expect(list.style.getPropertyValue('--tabs-indicator-x')).toBe('112px')
    dimensions[1].width = 150
    act(() => fonts.dispatchEvent(new Event('loadingdone')))
    expect(list.style.getPropertyValue('--tabs-indicator-width')).toBe('150px')
    act(() => root.unmount())
    expect(disconnect).toHaveBeenCalled()
    dimensions[1].width = 200
    act(() => fonts.dispatchEvent(new Event('loadingdone')))
    expect(list.style.getPropertyValue('--tabs-indicator-width')).toBe('150px')
    root = createRoot(container)
  })

  it('disables indicator transitions for reduced motion without removing the flush static line', () => {
    const css = readFileSync(path.resolve(__dirname, 'tabs.module.css'), 'utf8')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none/)
    expect(css).toMatch(/\[data-state='active'\]::after[\s\S]*?bottom: 0;[\s\S]*?height: 2px;/)
  })
})
