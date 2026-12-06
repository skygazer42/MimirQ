// @vitest-environment happy-dom

import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import commonMessages from '@/i18n/messages/zh-CN/common'
import { Button, type ButtonProps } from './button'
import { Checkbox } from './checkbox'
import { Dialog, DialogContent, DialogTitle } from './dialog'
import { EmptyState } from './empty-state'
import { IconButton } from './icon-button'
import { Input } from './input'
import { LoadingButton } from './loading-button'
import { SearchInput } from './search-input'
import { SearchableSelect } from './searchable-select'
import { Select, SelectTrigger, SelectValue } from './select'
import { Sheet, SheetContent, SheetTitle } from './sheet'
import { StatusBadge } from './status-badge'
import { TagInput } from './tag-input'
import { Textarea } from './textarea'
import { Search } from '@/components/icons'

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

function render(children: ReactNode) {
  act(() =>
    root.render(
      <NextIntlClientProvider locale="zh-CN" timeZone="UTC" messages={commonMessages}>
        {children}
      </NextIntlClientProvider>,
    ),
  )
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
})

describe('enterprise button sizes and variants', () => {
  it.each([
    ['xs', 'h-10', 'sm:h-7'],
    ['sm', 'h-11', 'sm:h-8'],
    ['default', 'h-11', 'sm:h-9'],
    ['lg', 'h-12', 'sm:h-10'],
    ['icon', 'size-11', 'sm:size-9'],
    ['iconSm', 'size-11', 'sm:size-8'],
  ] as const)('keeps %s at its desktop grid size and phone touch size', (size, phone, desktop) => {
    render(<Button size={size}>操作</Button>)
    const button = container.querySelector('button')!
    expect(button.classList.contains(phone)).toBe(true)
    expect(button.classList.contains(desktop)).toBe(true)
  })

  it.each([
    ['dashed', 'border-dashed'],
    ['destructiveOutline', 'border-destructive/35'],
  ] as const)('supports %s through Button and LoadingButton without changing the pending label', (variant, edge) => {
    render(
      <LoadingButton loading={false} size="sm" variant={variant}>
        添加规则
      </LoadingButton>,
    )
    const button = container.querySelector('button')!
    render(
      <LoadingButton loading size="sm" variant={variant}>
        处理中
      </LoadingButton>,
    )
    expect(button.classList.contains(edge)).toBe(true)
    expect(button.classList.contains('sm:h-8')).toBe(true)
    expect(button.textContent).toBe('添加规则')
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
  })

  it('keeps a title-derived accessible name on the compact icon button', () => {
    render(
      <Button size="iconSm" title="刷新">
        <Search />
      </Button>,
    )
    expect(container.querySelector('button')!.getAttribute('aria-label')).toBe('刷新')
  })

  it('allows the compact IconButton size and forwards the danger variant and native events', () => {
    const onClick = vi.fn()
    render(
      <IconButton size="iconSm" variant="destructiveOutline" label="删除" onClick={onClick}>
        <Search />
      </IconButton>,
    )
    const button = container.querySelector('button')!
    expect(button.type).toBe('button')
    expect(button.getAttribute('aria-label')).toBe('删除')
    expect(button.classList.contains('sm:size-8')).toBe(true)
    expect(button.classList.contains('border-destructive/35')).toBe(true)
    act(() => button.click())
    expect(onClick).toHaveBeenCalledOnce()
  })

  it.each(['default', 'success', 'warning', 'info', 'destructive'] satisfies ButtonProps['variant'][])(
    'keeps %s disabled without activating its handler',
    (variant) => {
      const onClick = vi.fn()
      render(
        <Button disabled variant={variant} onClick={onClick}>
          执行
        </Button>,
      )
      const button = container.querySelector('button')!
      act(() => button.click())
      expect(onClick).not.toHaveBeenCalled()
      expect(button.className).toContain('disabled:shadow-none')
    },
  )
})

describe('aligned form controls', () => {
  it.each([
    ['sm', 'sm:h-8'],
    ['default', 'sm:h-9'],
    ['lg', 'sm:h-10'],
  ] as const)(
    'aligns Input, SearchInput and SelectTrigger in the %s size without leaking props',
    (controlSize, desktop) => {
      render(
        <>
          <Input aria-label="名称" controlSize={controlSize} />
          <SearchInput aria-label="搜索" value="很长的搜索关键词" onValueChange={vi.fn()} controlSize={controlSize} />
          <Select>
            <SelectTrigger aria-label="状态" controlSize={controlSize}>
              <SelectValue placeholder="选择状态" />
            </SelectTrigger>
          </Select>
        </>,
      )
      const controls = [
        container.querySelector('input[aria-label="名称"]')!,
        container.querySelector('input[aria-label="搜索"]')!,
        container.querySelector('button[role="combobox"]')!,
      ]
      for (const control of controls) {
        expect(control.classList.contains(desktop)).toBe(true)
        expect(control.className).toContain('rounded-[var(--radius-control)]')
        expect(control.hasAttribute('controlsize')).toBe(false)
      }
      expect(controls[1].classList.contains('pr-9')).toBe(true)
    },
  )

  it('inherits the default field surface and focus/error treatment in composite inputs', () => {
    render(
      <>
        <Input aria-invalid disabled />
        <Textarea aria-invalid disabled />
        <TagInput value={[]} onValueChange={vi.fn()} />
        <SearchableSelect
          aria-label="选项"
          aria-invalid
          value="a"
          onValueChange={vi.fn()}
          options={[{ value: 'a', label: 'A' }]}
        />
      </>,
    )
    for (const control of container.querySelectorAll('input, textarea, button[role="combobox"]')) {
      expect(control.className).toContain('rounded-[var(--radius-control)]')
      expect(control.classList.contains('bg-card')).toBe(true)
      expect(control.className).toContain('focus-visible:border-accent/70')
      expect(control.className).toContain('aria-[invalid=true]:border-destructive/75')
    }
    expect(container.querySelector('button[role="combobox"]')!.getAttribute('aria-invalid')).toBe('true')
    const add = [...container.querySelectorAll('button')].find((button) => button.textContent === '添加')!
    expect(add.className).not.toContain('rounded-xl')
    expect(add.classList.contains('sm:h-9')).toBe(true)
  })

  it('clears a compact search and returns focus to the field', () => {
    const onValueChange = vi.fn()
    render(<SearchInput controlSize="sm" value="长关键词" onValueChange={onValueChange} />)
    const input = container.querySelector('input')!
    const clear = container.querySelector('button')!
    act(() => clear.click())
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith('')
    expect(document.activeElement).toBe(input)
    expect(clear.className).toContain('inset-y-0')
  })

  it('preserves the checkbox checked and indeterminate semantics with the shared focus ring', () => {
    render(<Checkbox checked="indeterminate" aria-label="全选" />)
    const checkbox = container.querySelector('button')!
    expect(checkbox.getAttribute('aria-checked')).toBe('mixed')
    expect(checkbox.className).toContain('rounded-[4px]')
    expect(checkbox.className).toContain('focus-visible:ring-[3px]')
    expect(checkbox.className).toContain('focus-visible:ring-ring/20')
    expect(checkbox.className).toContain('size-4')
    expect(checkbox.className).toContain('data-[state=indeterminate]:bg-accent')
    for (const icon of checkbox.querySelectorAll('svg')) {
      expect(icon.classList.contains('size-3')).toBe(true)
      expect(icon.getAttribute('stroke-width')).toBe('2.5')
    }
  })

  it('toggles a labeled checkbox once and preserves disabled and Enter behavior', () => {
    const change = vi.fn()
    render(
      <label>
        选择对象
        <Checkbox onCheckedChange={change} />
      </label>,
    )
    const checkbox = container.querySelector<HTMLButtonElement>('[role="checkbox"]')!
    act(() => container.querySelector('label')!.click())
    expect(change).toHaveBeenCalledExactlyOnceWith(true)
    expect(checkbox.getAttribute('aria-checked')).toBe('true')
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    act(() => checkbox.dispatchEvent(enter))
    expect(enter.defaultPrevented).toBe(true)
    expect(change).toHaveBeenCalledOnce()
    render(<Checkbox checked disabled onCheckedChange={change} />)
    act(() => container.querySelector<HTMLButtonElement>('[role="checkbox"]')!.click())
    expect(change).toHaveBeenCalledOnce()
  })
})

describe('semantic status and empty state', () => {
  it.each([
    ['completed', '已完成', 'bg-success/10', 'bg-success', false],
    ['failed', '失败', 'bg-destructive/10', 'bg-destructive', false],
    ['quarantined', '已隔离', 'bg-warning/12', 'bg-warning', false],
    ['processing', '处理中', 'bg-info/10', 'bg-info', true],
    ['deleting', '删除中', 'bg-info/10', 'bg-info', true],
    ['pending', '等待', 'bg-foreground/[0.06]', 'bg-info', false],
    ['cancelled', '已取消', 'bg-muted', 'bg-muted-foreground', false],
  ] as const)('renders a distinct %s label, surface and status dot', (status, label, surface, dotColor, pulse) => {
    render(<StatusBadge status={status} />)
    const badge = container.firstElementChild!
    expect(badge.textContent).toBe(label)
    expect(badge.classList.contains(surface)).toBe(true)
    expect(badge.className).toContain('rounded-[var(--radius-chip)]')
    const dot = badge.firstElementChild!
    expect(dot.classList.contains(dotColor)).toBe(true)
    expect(dot.classList.contains('animate-pulse')).toBe(pulse)
    expect(dot.getAttribute('aria-hidden')).toBe('true')
  })

  it('preserves custom status labels and compact sizing', () => {
    render(<StatusBadge status="failed" label="解析失败" dense />)
    const badge = container.firstElementChild!
    expect(badge.textContent).toBe('解析失败')
    expect(badge.classList.contains('h-5')).toBe(true)
  })

  it('keeps empty-state feedback and actions in the shared 44px icon tray', () => {
    render(
      <EmptyState role="status" title="未找到结果" description="调整关键词后重试" icon={Search}>
        <Button>重置筛选</Button>
      </EmptyState>,
    )
    expect(container.querySelector('section')!.getAttribute('role')).toBe('status')
    expect(container.querySelector('h2')!.className).toContain('text-[15px] font-semibold')
    expect(container.querySelector('svg')!.parentElement!.className).toContain('size-11')
    expect(container.querySelector('button')!.parentElement!.classList.contains('gap-2')).toBe(true)
  })
})

describe('safe dialog viewport defaults', () => {
  it.each([
    ['right', 'l', 'r'],
    ['left', 'r', 'l'],
    ['top', 'b', 't'],
    ['bottom', 't', 'b'],
  ] as const)('rounds only the inward edge of a %s sheet', (side, inner, outer) => {
    render(
      <Sheet open>
        <SheetContent side={side} aria-describedby={undefined}>
          <SheetTitle>详情</SheetTitle>
        </SheetContent>
      </Sheet>,
    )
    const content = document.querySelector('[role="dialog"]')!
    expect(content.classList.contains(`rounded-${inner}-[var(--radius)]`)).toBe(true)
    expect(content.classList.contains(`rounded-${outer}-none`)).toBe(true)
    expect(content.classList.contains('rounded-[var(--radius)]')).toBe(false)
    expect(content.className).toContain('motion-reduce:animate-none')
  })

  it('restores focus to the external opener when a controlled sheet closes', async () => {
    function ControlledSheetDemo({ open }: Readonly<{ open: boolean }>) {
      return (
        <>
          <button type="button" id="sheet-opener">
            切换分类目录
          </button>
          <Sheet open={open}>
            <SheetContent side="left" aria-describedby={undefined}>
              <SheetTitle>数据分类</SheetTitle>
            </SheetContent>
          </Sheet>
        </>
      )
    }

    render(<ControlledSheetDemo open={false} />)
    const opener = container.querySelector<HTMLButtonElement>('#sheet-opener')!
    opener.focus()
    expect(document.activeElement).toBe(opener)

    render(<ControlledSheetDemo open />)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()

    render(<ControlledSheetDemo open={false} />)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(document.activeElement).toBe(opener)
  })

  it('bounds ordinary dialogs while retaining full-screen caller overrides', () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>编辑</DialogTitle>
        </DialogContent>
      </Dialog>,
    )
    const content = document.querySelector('[role="dialog"]')!
    expect(content.className).toContain('max-h-[calc(100dvh-2rem)]')
    expect(content.querySelector('button')!.textContent).toBe('关闭')
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined} className="max-h-[100dvh] overflow-hidden">
          <DialogTitle>全屏</DialogTitle>
        </DialogContent>
      </Dialog>,
    )
    expect(content.className).not.toContain('max-h-[calc(100dvh-2rem)]')
    expect(content.classList.contains('overflow-hidden')).toBe(true)
  })
})
