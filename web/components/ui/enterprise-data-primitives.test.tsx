// @vitest-environment happy-dom

import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Pagination } from './pagination'
import { Table, TableBody, TableCell, TableContainer, TableEmptyRow, TableHead, TableHeader, TableRow } from './table'
import { FormField, focusFirstInvalidField } from './form-field'

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

function render(children: ReactNode) {
  act(() => root.render(children))
}

function button(label: string) {
  return container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('Pagination', () => {
  it('shows boundary pages, nearby pages and ellipses, and changes the requested page', () => {
    const onPageChange = vi.fn()
    render(<Pagination page={5} totalPages={12} total={240} onPageChange={onPageChange} />)
    expect(Array.from(container.querySelectorAll('button[aria-label^="第 "]')).map((item) => item.textContent)).toEqual(
      ['1', '4', '5', '6', '12'],
    )
    expect(container.textContent?.match(/…/g)).toHaveLength(2)
    expect(button('第 5 页').getAttribute('aria-current')).toBe('page')
    expect(container.textContent).toContain('共 240 条')
    act(() => button('第 6 页').click())
    expect(onPageChange).toHaveBeenCalledWith(6)
  })

  it('keeps the first and last page boundaries and the disabled state', () => {
    const onPageChange = vi.fn()
    render(<Pagination page={1} totalPages={2} compact onPageChange={onPageChange} />)
    expect(button('上一页').disabled).toBe(true)
    act(() => button('下一页').click())
    expect(onPageChange).toHaveBeenCalledWith(2)
    render(<Pagination page={2} totalPages={2} compact disabled onPageChange={onPageChange} />)
    expect(button('下一页').disabled).toBe(true)
    expect(button('上一页').disabled).toBe(true)
    expect(container.querySelector('button[aria-current="page"]')).toBeNull()
    expect(container.textContent).toContain('2 / 2')
    expect(container.querySelector('span[aria-current="page"]')?.textContent).toBe('2 / 2')
  })

  it('keeps unknown or zero page counts explicit and never enables next', () => {
    render(<Pagination page={1} totalPages={undefined} compact pageStatus="页数未取得" onPageChange={vi.fn()} />)
    expect(container.textContent).toContain('页数未取得')
    expect(container.querySelector('[aria-current="page"]')).toBeNull()
    expect(button('下一页').disabled).toBe(true)
    render(<Pagination page={0} totalPages={0} compact onPageChange={vi.fn()} />)
    expect(container.textContent).toContain('0 / 0')
    expect(button('上一页').disabled).toBe(true)
    expect(button('下一页').disabled).toBe(true)
  })

  it('accepts only whole, in-range quick jumps', () => {
    const onPageChange = vi.fn()
    render(<Pagination page={2} totalPages={12} showQuickJumper onPageChange={onPageChange} />)
    const input = container.querySelector<HTMLInputElement>('input[aria-label="跳至页码"]')!
    for (const value of ['0', '13', '2.5', '']) {
      input.value = value
      act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    }
    expect(onPageChange).not.toHaveBeenCalled()
    input.value = '8'
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(8)
  })

  it('changes the numeric size without resetting the caller’s page and keeps navigation independently disabled', async () => {
    const onPageSizeChange = vi.fn()
    const onPageChange = vi.fn()
    render(
      <Pagination
        page={2}
        totalPages={3}
        pageSize={20}
        pageSizeOptions={[10, 20, 50]}
        pageSizeLabel="每页模板数"
        onPageSizeChange={onPageSizeChange}
        onPageChange={onPageChange}
        navigationDisabled
      />,
    )
    const picker = button('每页模板数')
    expect(picker.getAttribute('role')).toBe('combobox')
    expect(picker.textContent).toContain('20 条 / 页')
    expect(picker.disabled).toBe(false)
    expect(button('下一页').disabled).toBe(true)
    vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {})
    await act(async () => picker.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
    const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(
      (item) => item.textContent === '50 条 / 页',
    )!
    await act(async () => {
      option.focus()
      option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(onPageSizeChange).toHaveBeenCalledExactlyOnceWith(50)
    expect(onPageChange).not.toHaveBeenCalled()
  })
})

describe('Table primitives', () => {
  it('exposes sorting and selection without changing native table semantics', () => {
    const onSort = vi.fn()
    render(
      <TableContainer loading>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead sortable sortDirection="asc" onSort={onSort}>
                名称
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow data-selected>
              <TableCell>产品文档</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>,
    )
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(container.querySelector('th')?.getAttribute('aria-sort')).toBe('ascending')
    expect(container.querySelector('tbody tr')?.hasAttribute('data-selected')).toBe(true)
    expect(container.querySelector('td')?.textContent).toBe('产品文档')
    act(() => container.querySelector<HTMLButtonElement>('th button')!.click())
    expect(onSort).toHaveBeenCalledOnce()
  })

  it('renders a spanning empty row, supports custom content and clears loading', () => {
    render(
      <TableContainer>
        <Table>
          <TableBody>
            <TableEmptyRow colSpan={4} title="暂无记录" />
          </TableBody>
        </Table>
      </TableContainer>,
    )
    expect(container.querySelector('td')?.colSpan).toBe(4)
    expect(container.querySelector('h2')?.textContent).toBe('暂无记录')
    expect(container.querySelector('[aria-busy="true"]')).toBeNull()
    render(
      <Table>
        <TableBody>
          <TableEmptyRow colSpan={2}>请调整筛选条件</TableEmptyRow>
        </TableBody>
      </Table>,
    )
    expect(container.querySelector('td')?.textContent).toBe('请调整筛选条件')
  })
})

describe('FormField', () => {
  it('links a required label and stable message to its control', () => {
    const field = (error?: string) => (
      <FormField
        label="组名称"
        htmlFor="group-name"
        required
        errorId="group-name-error"
        error={error}
        hint="填写组名称"
      >
        <input id="group-name" aria-describedby="group-name-error" aria-invalid={Boolean(error)} />
      </FormField>
    )
    render(field())
    const message = container.querySelector('#group-name-error')!
    expect(container.querySelector('label')?.htmlFor).toBe('group-name')
    expect(container.querySelector('label')?.textContent).toBe('组名称')
    expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe('*')
    expect(message.textContent).toBe('填写组名称')
    render(field('请输入组名称'))
    expect(container.querySelector('#group-name-error')).toBe(message)
    expect(message.getAttribute('role')).toBe('alert')
    expect(message.textContent).toBe('请输入组名称')
  })

  it('focuses and scrolls the first enabled, visible invalid control within its root', () => {
    render(
      <form>
        <div aria-invalid="true" />
        <input aria-invalid="true" type="hidden" />
        <input aria-invalid="true" disabled />
        <div hidden>
          <input aria-invalid="true" />
        </div>
        <input id="first-invalid" aria-invalid="true" />
        <textarea aria-invalid="true" />
      </form>,
    )
    const first = container.querySelector<HTMLInputElement>('#first-invalid')!
    const scroll = vi.spyOn(first, 'scrollIntoView').mockImplementation(() => {})
    focusFirstInvalidField(container.querySelector('form'))
    expect(document.activeElement).toBe(first)
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest' })
    expect(() => focusFirstInvalidField(null)).not.toThrow()
    expect(() => focusFirstInvalidField(document.createElement('div'))).not.toThrow()
  })
})
