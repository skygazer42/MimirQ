import { expect, type Locator, type Page } from '@playwright/test'

export async function assertUnderlineGeometry(page: Page, list: Locator) {
  await expect(list).toHaveAttribute('data-variant', 'underline')
  await expect(list.getByRole('tab', { selected: true })).toBeVisible()
  const geometry = await list.evaluate((element) => {
    const active = element.querySelector('[role="tab"][data-state="active"]')!
    const line = getComputedStyle(active, '::after')
    return {
      bottomGap: Math.abs(element.getBoundingClientRect().bottom - active.getBoundingClientRect().bottom),
      lineBottom: line.bottom,
      lineHeight: line.height,
      hairlineHeight: getComputedStyle(element, '::before').height,
      shadow: getComputedStyle(active).boxShadow,
      overflowing: document.documentElement.scrollWidth > innerWidth + 1,
    }
  })
  expect(geometry.bottomGap).toBeLessThanOrEqual(1)
  expect(geometry.lineBottom).toBe('0px')
  expect(geometry.lineHeight).toBe('2px')
  expect(geometry.hairlineHeight).toBe('1px')
  expect(geometry.shadow).toBe('none')
  expect(geometry.overflowing).toBe(false)
  const tabs = list.getByRole('tab')
  await tabs.first().focus()
  await page.keyboard.press('End')
  await expect(tabs.last()).toBeFocused()
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
  expect(await tabs.last().evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid')
}
