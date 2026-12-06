// @vitest-environment happy-dom

import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FieldMessage } from './field-message'
import { LoadingButton } from './loading-button'
import { TabularValue } from './tabular-value'

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

function render(children: ReactNode) {
  act(() => root.render(children))
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('LoadingButton layout stability', () => {
  it('freezes the resting label while loading and reveals the completed label afterwards', () => {
    render(<LoadingButton loading={false}>保存</LoadingButton>)
    const button = container.querySelector('button')!
    render(<LoadingButton loading={true}>保存中</LoadingButton>)
    expect(button.textContent).toBe('保存')
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.disabled).toBe(true)
    expect(button.querySelector('svg')).not.toBeNull()
    expect(button.textContent).not.toContain('•••')

    render(<LoadingButton loading={false}>保存全部修改</LoadingButton>)
    expect(button.textContent).toBe('保存全部修改')
    expect(button.getAttribute('aria-busy')).toBe('false')
    expect(button.disabled).toBe(false)
  })

  it('animates layout width without including press or dialog scaling', () => {
    vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLButtonElement,
    ) {
      return { width: (this.textContent === '保存' ? 64 : 128) * 0.985 } as DOMRect
    })
    vi.stubGlobal('getComputedStyle', (element: HTMLElement) => ({
      width: element.textContent === '保存' ? '64px' : '128px',
    }))
    const animate = vi.fn()
    Object.defineProperty(HTMLButtonElement.prototype, 'animate', { configurable: true, value: animate })
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    )

    render(<LoadingButton loading={false}>保存</LoadingButton>)
    render(<LoadingButton loading={true}>保存中</LoadingButton>)
    expect(animate).not.toHaveBeenCalled()
    render(<LoadingButton loading={false}>保存全部修改</LoadingButton>)
    expect(animate).toHaveBeenCalledExactlyOnceWith([{ width: '64px' }, { width: '128px' }], {
      duration: 180,
      easing: 'cubic-bezier(0.2, 0, 0, 1)',
    })
  })
})

describe('FieldMessage layout stability', () => {
  it('replaces hint and error in the same reserved line', () => {
    render(<FieldMessage id="name-message" hint="名称会显示在成员目录中" />)
    const message = container.querySelector('#name-message')!
    expect(message.className).toContain('min-h-5')
    expect(message.getAttribute('role')).toBeNull()

    render(<FieldMessage id="name-message" hint="名称会显示在成员目录中" error="名称不能为空" />)
    expect(container.querySelector('#name-message')).toBe(message)
    expect(message.textContent).toBe('名称不能为空')
    expect(message.getAttribute('role')).toBe('alert')

    render(<FieldMessage id="name-message" />)
    expect(container.querySelector('#name-message')).toBe(message)
    expect(message.textContent).toBe(' ')
    expect(message.className).toContain('min-h-5')
  })
})

describe('TabularValue', () => {
  it('reserves the longest known value and aligns changing digits to the right', () => {
    render(<TabularValue reserveCharacters={4}>7</TabularValue>)
    const value = container.querySelector('span')!
    expect(value.style.getPropertyValue('--tabular-value-width')).toBe('4ch')
    expect(value.className).toContain('tabular-nums')
    expect(value.className).toContain('text-right')
  })
})
