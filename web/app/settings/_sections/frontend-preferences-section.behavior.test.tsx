// @vitest-environment happy-dom

import React from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PARSER_BACKEND_OPTIONS } from '@/lib/parser-options'
import { waitForAssertion } from '@/test/hook-harness'

const availability = vi.hoisted(() => new Map<string, boolean>())
vi.mock('@/contexts/pipeline-capabilities-context', () => ({
  usePipelineCapabilities: () => ({
    capabilities: { pdf_backends: [{ name: 'docling', available: false, notes: '尚未启用 Docling 服务' }] },
    loading: false,
    error: null,
    refresh: vi.fn(),
    parserBackendAvailable: (name: string) => availability.get(name),
  }),
}))
vi.mock('@/components/pipeline-options-panel', () => ({
  PipelineOptionsPanel: () => <div data-testid="pipeline-options">真实管线选项</div>,
}))

import { FrontendPreferencesSection } from './frontend-preferences-section'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement | null = null
let root: ReturnType<typeof createRoot> | null = null

function mountPreferences(parserBackend = 'auto') {
  const onChange = vi.fn()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => {
    root!.render(
      <FrontendPreferencesSection
        parserBackend={parserBackend}
        setParserBackend={onChange}
        chunkStrategy="langchain_recursive"
        setChunkStrategy={vi.fn()}
      />,
    )
  })
  return { onChange }
}

function openParserDropdown(parserBackend = 'auto') {
  const { onChange } = mountPreferences(parserBackend)
  const trigger = host!.querySelector<HTMLButtonElement>('button[aria-label="选择解析方式"]')!
  expect(trigger.getAttribute('aria-haspopup')).toBe('listbox')
  expect(document.querySelector('[role="listbox"]')).toBeNull()
  act(() => {
    trigger.click()
  })
  const listbox = document.querySelector<HTMLElement>('[role="listbox"][aria-label="解析方式"]')!
  expect(listbox).not.toBeNull()
  return { listbox, trigger, onChange }
}

beforeEach(() => availability.clear())

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = null
  host?.remove()
  host = null
})

describe('pipeline dropdown disclosure', () => {
  it.each(['cancel', 'escape'] as const)(
    'opens advanced options in a dialog and returns focus after %s',
    async (close) => {
      mountPreferences()
      const trigger = [...host!.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
        button.textContent?.includes('管线高级选项'),
      )!
      expect(document.querySelector('[data-testid="pipeline-options"]')).toBeNull()
      expect(host!.querySelector('details')).toBeNull()
      await act(async () => {
        trigger.focus()
        trigger.click()
      })
      const dialog = document.querySelector('[role="dialog"]')!
      expect(dialog.textContent).toContain('真实管线选项')
      await act(async () => {
        if (close === 'escape')
          document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        else dialog.querySelector<HTMLButtonElement>('button')!.click()
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(document.querySelector('[role="dialog"]')).toBeNull()
      await waitForAssertion(() => expect(document.activeElement).toBe(trigger))
    },
  )
  it('shows available parsers first in the dropdown and folds unavailable or unknown options with their reasons', () => {
    availability.set('markitdown', true)
    availability.set('docling', false)
    const { listbox, onChange } = openParserDropdown()
    expect(
      [...listbox.querySelectorAll(':scope > button[role="option"]')].map((btn) => btn.getAttribute('data-value')),
    ).toEqual(['auto', 'basic', 'markitdown'])
    const details = listbox.querySelector('details')!
    expect(details.open).toBe(false)
    const docling = details.querySelector<HTMLButtonElement>('button[data-value="docling"]')!
    expect(docling.disabled).toBe(true)
    expect(docling.textContent).toContain('尚未启用 Docling 服务')
    expect(details.textContent).toContain('尚未读取到该解析器的可用状态')
    expect(details.textContent).toContain('可在「解析服务」中启用')

    const basic = listbox.querySelector<HTMLButtonElement>('button[data-value="basic"]')!
    act(() => {
      basic.click()
    })
    expect(onChange).toHaveBeenCalledWith('basic')
    expect(document.querySelector('[role="listbox"]')).toBeNull()
  })

  it('opens the unavailable disclosure when the saved parser is unavailable without changing the saved value', () => {
    availability.set('docling', false)
    const { listbox, onChange } = openParserDropdown('docling')
    expect(listbox.querySelector('details')!.open).toBe(true)
    expect(
      listbox.querySelector<HTMLButtonElement>('button[data-value="docling"]')!.getAttribute('aria-selected'),
    ).toBe('true')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('lists all available parsers directly inside the scrollable dropdown when all are enabled', () => {
    for (const option of PARSER_BACKEND_OPTIONS) availability.set(option.value, true)
    const { listbox } = openParserDropdown('markitdown')
    expect(listbox.querySelectorAll(':scope > button[role="option"]')).toHaveLength(PARSER_BACKEND_OPTIONS.length)
    expect(listbox.querySelectorAll('[data-disabled="true"]')).toHaveLength(0)
    expect(listbox.querySelector('details')).toBeNull()
    expect(
      listbox.querySelector<HTMLButtonElement>('button[data-value="markitdown"]')!.getAttribute('aria-selected'),
    ).toBe('true')
  })
})
