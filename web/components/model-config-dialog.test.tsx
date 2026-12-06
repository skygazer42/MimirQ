// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }: React.PropsWithChildren<{ open: boolean }>) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogDescription: ({ children }: React.PropsWithChildren) => <p>{children}</p>,
  DialogFooter: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogTitle: ({ children }: React.PropsWithChildren) => <h2>{children}</h2>,
}))
vi.mock('@/components/provider-icon', () => ({
  ProviderIcon: () => null,
}))
vi.mock('@/lib/api/settings', () => ({
  settingsApi: { testLLM: vi.fn() },
}))

import { ModelConfigDialog } from './model-config-dialog'
import { MODEL_PROVIDERS } from '@/types/models'
import { settingsApi } from '@/lib/api/settings'

function setInputValue(input: HTMLInputElement, value: string) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function clickButtonByText(container: HTMLElement, text: string) {
  const button = Array.from(container.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.includes(text),
  )
  expect(button).toBeDefined()
  act(() => button!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
}

describe('ModelConfigDialog custom model IDs', () => {
  beforeEach(() => {
    ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  })

  afterEach(() => {
    document.body.replaceChildren()
    vi.clearAllMocks()
  })

  it('keeps provider credentials in their own form with password-manager autofill disabled', () => {
    const provider = MODEL_PROVIDERS.find((item) => item.id === 'openai')!
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    const onSave = vi.fn()
    act(() => root.render(<ModelConfigDialog provider={provider} open onClose={vi.fn()} onSave={onSave} />))

    const key = container.querySelector<HTMLInputElement>('input[type="password"]')!
    const form = key.closest('form[autocomplete="off"]')!
    expect(form).not.toBeNull()
    expect(key.form).not.toBeNull()
    expect(form.querySelector('fieldset')).not.toBeNull()
    expect(form.querySelector('input[type="search"]')).toBeNull()
    expect(key.name).toBe('provider-api-key')
    expect(key.autocomplete).toBe('new-password')
    expect(key.getAttribute('spellcheck')).toBe('false')
    for (const attribute of ['data-lpignore', 'data-1p-ignore', 'data-bwignore']) {
      expect(key.getAttribute(attribute)).toBe('true')
    }
    const base = container.querySelector<HTMLInputElement>('input[id$="-apiBase"]')!
    expect(base.autocomplete).toBe('off')
    expect(base.getAttribute('spellcheck')).toBe('false')
    clickButtonByText(container, '自定义模型 ID')
    const model = container.querySelector<HTMLInputElement>('input[id$="-model-custom"]')!
    expect(model.autocomplete).toBe('off')
    expect(model.getAttribute('spellcheck')).toBe('false')
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="显示 API Key"]')!.click())
    expect(key.type).toBe('text')
    expect(key.autocomplete).toBe('new-password')
    expect(key.closest('form')).toBe(form)
    const submit = new Event('submit', { bubbles: true, cancelable: true })
    act(() => form.dispatchEvent(submit))
    expect(submit.defaultPrevented).toBe(true)
    expect(onSave).not.toHaveBeenCalled()
    act(() => root.unmount())
  })

  it('saves a provider-specific model ID that is not limited to the presets', () => {
    const provider = MODEL_PROVIDERS.find((item) => item.id === 'ark')
    expect(provider).toBeDefined()

    const onSave = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <ModelConfigDialog
          provider={{ ...provider!, config: { apiKey: 'test-key' } }}
          open
          onClose={vi.fn()}
          onSave={onSave}
        />,
      )
    })

    clickButtonByText(container, '自定义模型 ID')

    const modelInput = container.querySelector('input[id$="-model-custom"]') as HTMLInputElement | null
    expect(modelInput).not.toBeNull()
    setInputValue(modelInput!, 'doubao-seed-2-0-lite-260428-custom')

    clickButtonByText(container, '保存配置')

    expect(onSave).toHaveBeenCalledWith('ark', expect.objectContaining({ model: 'doubao-seed-2-0-lite-260428-custom' }))
    act(() => root.unmount())
  })

  it('offers the dated Doubao model ID as a preset value', () => {
    const provider = MODEL_PROVIDERS.find((item) => item.id === 'ark')
    expect(provider?.models).toContainEqual(expect.objectContaining({ name: 'doubao-seed-2-0-lite-260428' }))
  })

  it('offers the current GPT-5.6 model family as presets', () => {
    const provider = MODEL_PROVIDERS.find((item) => item.id === 'openai')
    expect(provider?.models.map((model) => model.name)).toEqual(
      expect.arrayContaining(['gpt-5.6', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-luna']),
    )
  })

  it('opens an unlisted saved model in explicit custom mode', () => {
    const provider = MODEL_PROVIDERS.find((item) => item.id === 'ark')
    expect(provider).toBeDefined()

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <ModelConfigDialog
          provider={{ ...provider!, config: { apiKey: 'test-key', model: 'ep-account-specific' } }}
          open
          onClose={vi.fn()}
          onSave={vi.fn()}
        />,
      )
    })

    const customModeButton = Array.from(container.querySelectorAll('button[aria-pressed]')).find((button) =>
      button.textContent?.includes('自定义模型 ID'),
    )
    expect(customModeButton?.getAttribute('aria-pressed')).toBe('true')
    expect((container.querySelector('input[id$="-model-custom"]') as HTMLInputElement | null)?.value).toBe(
      'ep-account-specific',
    )
    act(() => root.unmount())
  })

  it('keeps connection failures visible in the dialog instead of only a transient toast', async () => {
    const provider = MODEL_PROVIDERS.find((item) => item.id === 'openai')!
    vi.mocked(settingsApi.testLLM).mockResolvedValue({ success: false, message: '连接被拒绝：API Key 无效' })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() =>
      root.render(
        <ModelConfigDialog
          provider={{ ...provider, config: { apiKey: 'test-key', model: 'gpt-5.6' } }}
          open
          onClose={vi.fn()}
          onSave={vi.fn()}
        />,
      ),
    )

    clickButtonByText(container, '自定义模型 ID')
    setInputValue(container.querySelector<HTMLInputElement>('input[id$="-model-custom"]')!, 'gpt-5.6')

    const testButton = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('测试连接'),
    )
    expect(container.querySelector<HTMLInputElement>('input[type="password"]')?.value).toBe('test-key')
    expect(container.querySelector('code')?.textContent).toBe('gpt-5.6')
    expect(testButton?.disabled).toBe(false)
    act(() => testButton!.click())
    expect(settingsApi.testLLM).toHaveBeenCalledOnce()
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    const alert = [...container.querySelectorAll('[role="alert"]')].find((item) =>
      item.textContent?.includes('连接被拒绝：API Key 无效'),
    )
    expect(alert).toBeDefined()
    expect(alert?.textContent).toContain('连接被拒绝：API Key 无效')
    act(() => root.unmount())
  })
})
