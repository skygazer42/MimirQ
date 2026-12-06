// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SearchableSelect } from './searchable-select'

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

afterEach(() => {
  document.body.replaceChildren()
})

it('filters long options and submits the original case-sensitive value', async () => {
  const onValueChange = vi.fn()
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const options = [
    { value: 'Section:Alpha', label: 'Alpha' },
    { value: 'section:alpha', label: 'alpha lower' },
    ...Array.from({ length: 18 }, (_, index) => ({ value: `section:${index}`, label: `Section ${index}` })),
  ]

  function Harness() {
    const [value, setValue] = React.useState('Section:Alpha')
    return (
      <SearchableSelect
        value={value}
        onValueChange={(nextValue) => {
          onValueChange(nextValue)
          setValue(nextValue)
        }}
        options={options}
        aria-label="章节"
        searchPlaceholder="搜索章节"
      />
    )
  }

  try {
    await act(async () => root.render(<Harness />))
    const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="章节"]')!
    expect(trigger.getAttribute('role')).toBe('combobox')
    await act(async () => trigger.click())
    const search = document.querySelector<HTMLInputElement>('[cmdk-input]')!
    expect(search).not.toBeNull()
    expect(document.activeElement).toBe(search)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'lower')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    let match: HTMLElement | undefined
    await act(async () => {
      await vi.waitFor(() => {
        match = Array.from(document.querySelectorAll<HTMLElement>('[cmdk-item]')).find((item) =>
          item.textContent?.includes('alpha lower'),
        )
        expect(match).toBeDefined()
        expect(match!.checkVisibility()).toBe(true)
      })
    })
    await act(async () => match!.click())
    expect(onValueChange).toHaveBeenCalledWith('section:alpha')
    expect(trigger.textContent).toContain('alpha lower')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})

it('does not expose internal item identities to numeric searches', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const options = Array.from({ length: 20 }, (_, index) => ({ value: String(index), label: `P.${index}` }))

  try {
    await act(async () =>
      root.render(
        <SearchableSelect
          value=""
          onValueChange={() => {}}
          options={options}
          aria-label="页面"
          searchPlaceholder="搜索页面"
        />,
      ),
    )
    const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="页面"]')!
    await act(async () => trigger.click())
    const search = document.querySelector<HTMLInputElement>('[cmdk-input]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, '19')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      await vi.waitFor(() => {
        const visibleOptions = Array.from(document.querySelectorAll<HTMLElement>('[cmdk-item]'))
          .filter((item) => item.checkVisibility())
          .map((item) => item.textContent)
        expect(visibleOptions).toEqual(['P.19'])
      })
    })
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
