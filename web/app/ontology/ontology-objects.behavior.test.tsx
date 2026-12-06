// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OntologyDirectory } from './ontology-directory'
import { OntologyProperties } from './ontology-objects'
import { emptyDefinition } from './ontology-model'
import type { OntologyController } from './use-ontology-workspace'

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let controller: OntologyController
const mutate = vi.fn()
const chooseAsset = vi.fn()

function fill(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function openDialog() {
  act(() => root.render(<OntologyDirectory controller={controller} />))
  const trigger = container.querySelector<HTMLButtonElement>('nav button[aria-label="新建对象"]')!
  expect(trigger.parentElement?.querySelector('button button')).toBeNull()
  expect(container.querySelector('input[placeholder="例如 work_order"]')).toBeNull()
  act(() => {
    trigger.focus()
    trigger.click()
  })
  await act(async () => {})
  return document.querySelector<HTMLElement>('[role="dialog"]')!
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.clearAllMocks()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  controller = {
    definition: emptyDefinition(),
    category: 'object_types',
    selected: '',
    objectIds: [],
    busy: '',
    unappliedDefinition: false,
    mutate,
    chooseAsset,
  } as unknown as OntologyController
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

it.each(['维修工单', ''])(
  'creates and selects an object with optional label %j through the dialog form',
  async (label) => {
    const dialog = await openDialog()
    const id = dialog.querySelector<HTMLInputElement>('input[placeholder="例如 work_order"]')!
    expect(document.activeElement).toBe(id)
    expect(id.required).toBe(true)
    fill(id, ' work_order ')
    fill(dialog.querySelector<HTMLInputElement>('input[placeholder="例如 维修工单"]')!, ` ${label} `)
    act(() => dialog.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(mutate).toHaveBeenCalledExactlyOnceWith({
      ...emptyDefinition(),
      object_types: { work_order: { ...(label ? { label } : {}), key: ['id'], properties: { id: 'string' } } },
    })
    expect(chooseAsset).toHaveBeenCalledExactlyOnceWith('object_types', 'work_order')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await act(async () => {
      await vi.waitFor(() =>
        expect(document.activeElement === container.querySelector('nav button[aria-label="新建对象"]')).toBe(true),
      )
    })
    const reopened = await openDialog()
    expect(reopened.querySelector<HTMLInputElement>('input')!.value).toBe('')
  },
)

it('rejects an existing key, exposes its error, and clears canceled input', async () => {
  controller.definition.object_types.work_order = { key: ['id'], properties: { id: 'string' } }
  const dialog = await openDialog()
  const id = dialog.querySelector<HTMLInputElement>('input')!
  fill(id, 'work_order')
  expect(id.getAttribute('aria-invalid')).toBe('true')
  expect(document.getElementById(id.getAttribute('aria-describedby')!)?.textContent).toBe('对象标识已存在')
  const create = [...dialog.querySelectorAll('button')].find((button) => button.textContent === '创建对象')!
  expect(create.disabled).toBe(true)
  act(() => dialog.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  expect(mutate).not.toHaveBeenCalled()
  act(() => [...dialog.querySelectorAll('button')].find((button) => button.textContent === '取消')!.click())
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  await act(async () => {
    await vi.waitFor(() =>
      expect(document.activeElement === container.querySelector('nav button[aria-label="新建对象"]')).toBe(true),
    )
  })
  const reopened = await openDialog()
  expect(reopened.querySelector<HTMLInputElement>('input')!.value).toBe('')
})

it('keeps object creation disabled while saving or while an advanced definition is unapplied', () => {
  for (const state of [{ busy: '保存' }, { unappliedDefinition: true }]) {
    act(() => root.render(<OntologyDirectory controller={{ ...controller, ...state }} />))
    const triggers = container.querySelectorAll<HTMLButtonElement>('button[aria-label="新建对象"]')
    expect(triggers).toHaveLength(2)
    for (const trigger of triggers) {
      expect(trigger.disabled).toBe(true)
    }
  }
})

it('edits primary keys through the shared checkbox without changing other properties', () => {
  controller.selected = 'work_order'
  controller.active = { key: ['id'], properties: { id: 'string', status: 'string' } }
  controller.definition.object_types.work_order = controller.active
  act(() => root.render(<OntologyProperties controller={controller} />))
  const key = container.querySelector<HTMLButtonElement>('[role="checkbox"][aria-label="status 主键"]')!
  expect(key.getAttribute('aria-checked')).toBe('false')
  act(() => key.click())
  expect(mutate.mock.lastCall?.[0].object_types.work_order).toEqual({
    key: ['id', 'status'],
    properties: { id: 'string', status: 'string' },
  })
})
