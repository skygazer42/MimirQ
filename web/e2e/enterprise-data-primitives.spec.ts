import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { promptFixture, openPrompts } from './prompts-table.helpers'
import { groupFixture, openGroups } from './groups-directory.helpers'
import { installCommonApiMocks } from './enterprise-quality-telemetry.helpers'
import { similarityFixture } from './remaining-similarity.helpers'
import { openRemaining } from './remaining-pages.helpers'
import { chooseSelectOption } from './select.helpers'

const evidence = path.resolve(__dirname, '../../artifacts/ui-wave4-2026-12-04/screenshots')

async function capture(page: Page, name: string) {
  fs.mkdirSync(evidence, { recursive: true })
  await page.screenshot({ path: path.join(evidence, `${name}.png`), animations: 'disabled' })
}

for (const width of [1440, 390]) {
  test(`shared pagination, sorting, loading and prompt validation at ${width}`, async ({ page }) => {
    const state = await promptFixture(page)
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
    const base = state.items[0]
    for (let index = 0; index < 206; index++) {
      state.items.push({ ...base, id: `wave4-${index}`, name: `扩展模板 ${index}`, is_system: false })
    }
    await openPrompts(page)
    const table = page.getByRole('table', { name: '提示词模板', exact: true })
    await expect(table.locator('tbody tr')).toHaveCount(20)
    const pagination = page.getByRole('navigation', { name: '分页', exact: true })
    const size = pagination.getByRole('combobox', { name: '每页模板数', exact: true })
    expect((await size.boundingBox())!.height).toBe(width === 390 ? 44 : 32)
    for (let index = 0; index < 4; index++)
      await pagination.getByRole('button', { name: '下一页', exact: true }).click()
    if (width === 1440) {
      await expect(pagination.getByRole('button', { name: '第 5 页', exact: true })).toHaveAttribute(
        'aria-current',
        'page',
      )
      expect(await pagination.innerText()).toContain('…')
      await table.getByRole('button', { name: '模板名称', exact: true }).click()
      await expect(table.getByRole('columnheader', { name: '模板名称', exact: true })).toHaveAttribute(
        'aria-sort',
        'ascending',
      )
      const cell = table.locator('tbody tr').first().locator('td').first()
      const before = await cell.evaluate((element) => getComputedStyle(element).backgroundColor)
      await cell.hover()
      await expect.poll(() => cell.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(before)
    } else {
      await expect(pagination.getByLabel('第 5 页，共 12 页', { exact: true })).toBeVisible()
      for (const button of await pagination.getByRole('button').all()) {
        if (await button.isVisible()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
    }
    await capture(page, `prompt-table-${width}`)
    await chooseSelectOption(page, size, '50 条 / 页')
    await expect(table.locator('tbody tr')).toHaveCount(50)
    await expect(pagination.getByRole('button', { name: '上一页', exact: true })).toBeDisabled()

    if (width === 1440) {
      let release!: () => void
      state.listGate = new Promise<void>((resolve) => {
        release = resolve
      })
      try {
        await page.getByRole('button', { name: '同步内置模板', exact: true }).click()
        await expect(page.getByRole('status').filter({ hasText: '正在加载表格' })).toBeAttached()
        await capture(page, 'prompt-table-refreshing')
      } finally {
        state.listGate = null
        release()
      }
      await expect(page.getByRole('status').filter({ hasText: '正在加载表格' })).toHaveCount(0)
    }

    await page.getByRole('button', { name: '创建模板', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '创建模板', exact: true })
    await dialog.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)))
    const name = dialog.getByLabel('模板名称', { exact: true })
    const fieldHeight = await name.locator('..').evaluate((element) => getComputedStyle(element).height)
    await dialog.getByRole('button', { name: '保存模板', exact: true }).click()
    await expect(name).toBeFocused()
    await expect(name).toHaveAttribute('aria-invalid', 'true')
    await expect(dialog.getByText('请填写模板名称。', { exact: true })).toBeVisible()
    await expect(name.locator('..')).toHaveCSS('height', fieldHeight)
    await expect(dialog.getByRole('heading', { name: '创建模板', exact: true })).toBeInViewport({ ratio: 1 })
    await expect(dialog.getByRole('button', { name: '保存模板', exact: true })).toBeInViewport({ ratio: 1 })
    await capture(page, `prompt-validation-${width}`)
    await name.fill('Wave 4 表单回归')
    await dialog.getByRole('button', { name: '保存模板', exact: true }).click()
    await expect(dialog.getByLabel('模板正文', { exact: true })).toBeFocused()
    await dialog.getByLabel('模板正文', { exact: true }).fill('依据 {context} 回答 {question}')
    await dialog.getByRole('button', { name: '保存模板', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect(state.writes.filter((item) => item.path === '/api/v1/prompt-templates')).toHaveLength(1)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(state.errors).toEqual([])
  })
}

test('group validation focuses its first error and retains the original save contract', async ({ page }) => {
  const state = await groupFixture(page)
  await openGroups(page)
  const opener = page.getByRole('button', { name: '新建组', exact: true })
  await opener.click()
  const dialog = page.getByRole('dialog', { name: '新建组', exact: true })
  await dialog.getByRole('button', { name: '创建组', exact: true }).click()
  const name = dialog.getByRole('textbox', { name: '组名称', exact: true })
  await expect(name).toBeFocused()
  await expect(name).toHaveAttribute('aria-invalid', 'true')
  expect(state.writes).toEqual([])
  await capture(page, 'group-inline-validation')
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(opener).toBeFocused()
})

test('dataset creation validates its required name before requesting a save', async ({ page }) => {
  await installCommonApiMocks(page, { uploaded: false })
  const writes: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.replace(/\/$/, '') === '/api/v1/datasets')
      writes.push(request.method())
  })
  await page.route('**/api/v1/pipeline/governance-profiles**', (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  )
  await page.goto('/datasets')
  await page.getByRole('button', { name: '新建数据集', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新建数据集', exact: true })
  await dialog.getByRole('button', { name: '确认创建', exact: true }).click()
  await expect(dialog.getByLabel('名称', { exact: true })).toBeFocused()
  await expect(dialog.getByText('请填写数据集名称。', { exact: true })).toBeVisible()
  await capture(page, 'dataset-create-validation')
  await dialog.getByLabel('名称', { exact: true }).fill('治理预设按钮检查')
  await dialog.getByRole('checkbox', { name: '数据集默认管线', exact: true }).check()
  const refresh = dialog.getByRole('button', { name: '刷新治理预设', exact: true })
  await expect(refresh).toBeEnabled()
  await refresh.click()
  await expect(refresh).toBeEnabled()
  expect(writes).toEqual([])
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  expect(writes).toEqual([])
})

test('migrated similarity selects keep original values in dark phone mode', async ({ page }) => {
  const state = await similarityFixture(page, 'dark')
  state.fail = false
  await page.setViewportSize({ width: 390, height: 844 })
  await openRemaining(page, '/knowledge/similarity', '向量相似度诊断')
  await page.getByRole('button', { name: '数据源与计算', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const x = dialog.getByRole('combobox', { name: '横轴数据源 1', exact: true })
  await x.click()
  const option = page.getByRole('option', { name: '设备手册（2 项）', exact: true })
  await expect.poll(async () => (await option.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await capture(page, 'similarity-select-dark-phone')
  await option.click()
  await chooseSelectOption(
    page,
    dialog.getByRole('combobox', { name: '纵轴数据源 1', exact: true }),
    '维护规范（2 项）',
  )
  await dialog.getByRole('button', { name: '计算相似度', exact: true }).click()
  await expect.poll(() => state.requests.length).toBe(1)
  expect(state.requests[0]).toMatchObject({ x_collection: 'source-a', y_collection: 'source-b' })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
