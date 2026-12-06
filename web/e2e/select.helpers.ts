import type { Locator, Page } from '@playwright/test'

export async function chooseSelectOption(page: Page, trigger: Locator, label: string | RegExp) {
  await trigger.click()
  await page.getByRole('option', { name: label, exact: true }).click()
}
