// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { waitForAssertion } from '@/test/hook-harness'

const api = vi.hoisted(() => ({ delete: vi.fn(), review: vi.fn() }))
vi.mock('@/lib/api/governance', () => ({
  chunkPresetApi: { delete: api.delete },
  governanceApi: { listStaleDocumentsByDataset: api.review },
}))
vi.mock('@/components/ops/dataset-select-field', () => ({ DatasetSelectField: () => <span>数据集选择</span> }))
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { GovernanceOpsPanel } from './governance-ops-panel'

let root: ReturnType<typeof createRoot>
let container: HTMLDivElement
function button(label: string) {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (node) => node.textContent?.trim() === label || node.getAttribute('aria-label') === label,
  )!
}
function fill(value: string) {
  const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
beforeEach(async () => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.resetAllMocks()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(<GovernanceOpsPanel />))
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ''
})

it('keeps preset deletion out of the canvas and returns focus after cancelling its dialog', async () => {
  expect(document.querySelector('input[id$="-preset"]')).toBeNull()
  const trigger = button('切块预设删除')
  act(() => {
    trigger.focus()
    trigger.click()
  })
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('切块预设 ID')
  expect(button('删除切块预设').disabled).toBe(true)
  fill('preset-a')
  await act(async () => button('取消').click())
  await waitForAssertion(() => expect(document.activeElement).toBe(trigger))
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  expect(api.delete).not.toHaveBeenCalled()
})

it('requires confirmation, locks the pending dialog and shows the deletion result inside it', async () => {
  let finish!: () => void
  api.delete.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  act(() => {
    button('切块预设删除').focus()
    button('切块预设删除').click()
  })
  fill('  preset-a  ')
  act(() => button('删除切块预设').click())
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('preset-a')
  expect(api.delete).not.toHaveBeenCalled()
  act(() => button('确认删除').click())
  expect(api.delete).toHaveBeenCalledExactlyOnceWith('preset-a')
  const cancel = document.querySelector<HTMLButtonElement>('[role="dialog"] button')!
  expect(cancel.disabled).toBe(true)
  act(() => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
  await act(async () => finish())
  await waitForAssertion(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull())
  expect(document.querySelector('[role="dialog"] details')?.textContent).toContain('"deleted": true')
  await act(async () => button('取消').click())
  await waitForAssertion(() => expect(document.activeElement).toBe(button('切块预设删除')))
})

it('retains the confirmation and preset ID after a failed delete', async () => {
  api.delete.mockRejectedValueOnce(new Error('preset is still referenced'))
  act(() => {
    button('切块预设删除').focus()
    button('切块预设删除').click()
  })
  fill('preset-a')
  act(() => button('删除切块预设').click())
  await act(async () => button('确认删除').click())
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('preset is still referenced')
  expect(document.querySelector<HTMLInputElement>('[role="dialog"] input')?.value).toBe('preset-a')
  expect(document.querySelector('[role="dialog"]')?.textContent).not.toContain('删除结果')
})
