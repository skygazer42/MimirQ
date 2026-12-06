// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { QAGenerationDialog } from './qa-generation-dialog'

it('preserves labeled QA options, boolean callbacks, and submitting locks with shared checkboxes', () => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const replace = vi.fn()
  const prefer = vi.fn()
  const props = {
    open: true,
    qaNumPairsInput: '5',
    qaMaxSourceCharsInput: '10000',
    qaReplaceExisting: false,
    qaPreferLlm: true,
    qaSubmitting: false,
    qaLastResult: null,
    canEditChunks: true,
    documentId: 'document',
    onOpenChange: vi.fn(),
    onNumPairsInputChange: vi.fn(),
    onMaxSourceCharsInputChange: vi.fn(),
    onReplaceExistingChange: replace,
    onPreferLlmChange: prefer,
    onSubmit: vi.fn(),
  }
  try {
    act(() => root.render(<QAGenerationDialog {...props} />))
    const dialog = document.querySelector('[role="dialog"]')!
    const checkboxes = dialog.querySelectorAll<HTMLButtonElement>('[role="checkbox"]')
    expect(checkboxes).toHaveLength(2)
    expect(checkboxes[0].closest('label')!.textContent).toContain('替换已有问答切片')
    expect(checkboxes[1].closest('label')!.textContent).toContain('优先使用已配置的语言模型')
    act(() => checkboxes[0].click())
    act(() => checkboxes[1].click())
    expect(replace).toHaveBeenCalledExactlyOnceWith(true)
    expect(prefer).toHaveBeenCalledExactlyOnceWith(false)
    act(() => root.render(<QAGenerationDialog {...props} qaSubmitting />))
    for (const checkbox of checkboxes) expect(checkbox.disabled).toBe(true)
    act(() => checkboxes[0].click())
    expect(replace).toHaveBeenCalledOnce()
  } finally {
    act(() => root.unmount())
    container.remove()
  }
})
