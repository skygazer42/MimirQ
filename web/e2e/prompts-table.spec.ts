import { expect, test } from '@playwright/test'
import { choose, openPrompts, promptFixture, reloadPrompts } from './prompts-table.helpers'

test('A keeps filters and bulk selection scoped to the visible template collection', async ({ page }) => {
  const state = await promptFixture(page)
  await openPrompts(page)
  await expect(page.getByRole('button', { name: '企业本体', exact: true })).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('desktop.png') })
  const table = page.getByRole('table', { name: '提示词模板', exact: true })
  await expect(table).toBeVisible({ timeout: 10000 })
  await expect(table.locator('tbody tr')).toHaveCount(20)
  await expect(table).toContainText('RAG 主答案')
  await choose(page, '模板来源', '自定义模板')
  await expect(table.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('checkbox', { name: '选择 技术文档问答', exact: true }).check()
  await expect(page.getByText('已选择 1 个模板', { exact: true })).toBeVisible()
  await choose(page, '模板来源', '全部来源')
  await expect(page.getByText('已选择 1 个模板', { exact: true })).toHaveCount(0)
  await page.getByRole('searchbox', { name: '搜索模板', exact: true }).fill('证据')
  await expect(table).toContainText('RAG 主答案')
  expect(state.writes).toEqual([])
  expect(state.errors).toEqual([])
})

test('built-ins remain read-only and a copied custom template persists after reload', async ({ page }) => {
  const state = await promptFixture(page)
  await openPrompts(page)
  const builtin = state.items[0],
    row = page.getByRole('row').filter({ hasText: builtin.name })
  await expect(row.getByRole('checkbox')).toBeDisabled()
  await row.getByRole('button', { name: `更多操作 ${builtin.name}`, exact: true }).click()
  await expect(page.getByRole('menuitem', { name: '编辑模板', exact: true })).toHaveCount(0)
  await expect(page.getByRole('menuitem', { name: '停用模板', exact: true })).toHaveCount(0)
  await expect(page.getByRole('menuitem', { name: '删除模板', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await row.getByRole('button', { name: `预览 ${builtin.name}`, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: builtin.name, exact: true })
  await expect(dialog.getByText('内置 · 只读', { exact: true })).toBeVisible()
  await expect(dialog.locator('pre')).toHaveText(builtin.content)
  await expect(dialog.getByText('{format_instructions}', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: '编辑模板', exact: true })).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('preview.png') })
  await dialog.getByRole('button', { name: '复制为自定义模板', exact: true }).click()
  await expect.poll(() => state.items.length).toBe(35)
  await dialog
    .getByRole('button', { name: '关闭', exact: true })
    .filter({ hasNot: page.locator('.sr-only') })
    .click()
  await expect(page.getByRole('button', { name: builtin.name, exact: true })).toBeFocused()
  await choose(page, '模板来源', '自定义模板')
  await expect(page.getByRole('table', { name: '提示词模板' })).toContainText(`${builtin.name} (副本)`)
  await reloadPrompts(page)
  await expect(page.getByRole('table', { name: '提示词模板' })).toContainText(`${builtin.name} (副本)`)
  expect(state.writes).toHaveLength(1)
  expect(state.errors).toEqual([])
})

test('saving keeps a failed draft and raw comma input, then persists create and edit', async ({ page }) => {
  const state = await promptFixture(page)
  await openPrompts(page)
  await page.getByRole('button', { name: '创建模板', exact: true }).click()
  const form = page.getByRole('dialog', { name: '创建模板', exact: true })
  await form.getByLabel('模板名称', { exact: true }).fill('保存流程核对')
  await form.getByLabel('模板正文', { exact: true }).fill('请根据 {context} 回答 {question}。')
  await form.getByLabel(/^变量/).pressSequentially('context, question, history')
  await form.getByLabel(/^标签/).fill('技术, 中文, 技术')
  await expect(form.getByLabel(/^变量/)).toHaveValue('context, question, history')
  state.failSave = true
  await form.getByRole('button', { name: '保存模板', exact: true }).click()
  await expect(form.getByRole('alert')).toContainText('模板暂时无法保存')
  await expect(form.getByLabel('模板名称', { exact: true })).toHaveValue('保存流程核对')
  state.failSave = false
  let release = () => {}
  state.saveGate = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await form.getByRole('button', { name: '保存模板', exact: true }).click()
    const pendingSave = form.getByRole('button', { name: '保存模板', exact: true })
    await expect(pendingSave).toBeDisabled()
    await expect(pendingSave).toHaveAttribute('aria-busy', 'true')
    await expect.poll(() => state.writes.length).toBe(2)
  } finally {
    release()
    state.saveGate = null
  }
  await expect(form).toBeHidden()
  expect(state.writes.at(-1)?.body).toMatchObject({ description: null, category: null })
  const created = state.items.find((t) => t.name === '保存流程核对')!
  expect(created.variables).toEqual(['context', 'question', 'history'])
  expect(created.tags).toEqual(['技术', '中文'])
  await reloadPrompts(page)
  await expect(page.getByRole('table', { name: '提示词模板' })).toContainText('保存流程核对')
  await page.getByRole('button', { name: '更多操作 保存流程核对', exact: true }).click()
  await page.getByRole('menuitem', { name: '编辑模板', exact: true }).click()
  const edit = page.getByRole('dialog', { name: '编辑模板', exact: true })
  await expect(edit.getByLabel('模板名称', { exact: true })).toBeFocused()
  await edit.getByLabel(/^用途说明/).fill('更新后的用途')
  const writesBeforeToggle = state.writes.length
  const activeCheckbox = edit.getByRole('checkbox', { name: '启用模板', exact: true })
  await activeCheckbox.click()
  await expect(activeCheckbox).not.toBeChecked()
  expect(state.writes).toHaveLength(writesBeforeToggle)
  await edit.getByRole('button', { name: '保存模板', exact: true }).click()
  await expect(edit).toBeHidden()
  expect(state.writes.at(-1)?.body).toMatchObject({ description: '更新后的用途', is_active: false })
  expect(state.writes.at(-1)?.body).not.toHaveProperty('category')
  await reloadPrompts(page)
  const row = page.getByRole('row').filter({ hasText: '保存流程核对' })
  await expect(row).toContainText('更新后的用途')
  await expect(row).toContainText('停用')
  expect(state.errors).toEqual([])
})

test('bulk partial failures retain only failed selections and failed deletion remains recoverable', async ({
  page,
}) => {
  const state = await promptFixture(page),
    first = state.items.find((t) => !t.is_system)!
  state.items.push({ ...first, id: 'custom-two', name: '运维文档问答' })
  await openPrompts(page)
  await choose(page, '模板来源', '自定义模板')
  await page.getByRole('checkbox', { name: '选择本页自定义模板', exact: true }).check()
  state.failId = 'custom-two'
  await page.getByRole('button', { name: '批量停用', exact: true }).click()
  await expect(page.locator('[data-prompts-workbench]').getByRole('alert')).toContainText('1 个模板未停用')
  await expect(page.getByRole('checkbox', { name: '选择 运维文档问答', exact: true })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: `选择 ${first.name}`, exact: true })).not.toBeChecked()
  await expect(page.getByText('已选择 1 个模板', { exact: true })).toBeVisible()
  state.failId = ''
  await page.getByRole('button', { name: '批量停用', exact: true }).click()
  await expect(page.getByText('已选择 1 个模板', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '更多操作 运维文档问答', exact: true }).click()
  await page.getByRole('menuitem', { name: '删除模板', exact: true }).click()
  const confirm = page.getByRole('alertdialog')
  state.failId = 'custom-two'
  await confirm.getByRole('button', { name: '删除模板', exact: true }).click()
  await expect(confirm.getByRole('alert')).toContainText('未删除')
  await expect(confirm).toContainText('运维文档问答')
  state.failId = ''
  await confirm.getByRole('button', { name: '删除模板', exact: true }).click()
  await expect(confirm).toBeHidden()
  await expect(page.getByRole('table', { name: '提示词模板' })).not.toContainText('运维文档问答')
  await expect(page.getByRole('button', { name: '创建模板', exact: true })).toBeFocused()
  expect(state.writes.every((w) => !state.items.find((t) => t.id === w.path.split('/')[4])?.is_system)).toBe(true)
  expect(state.errors).toEqual([])
})

test('content search and pagination include API pages after the first hundred templates', async ({ page }) => {
  const state = await promptFixture(page),
    base = state.items.find((t) => !t.is_system)!
  for (let i = 0; i < 150; i++)
    state.items.push({
      ...base,
      id: `extra-${i}`,
      name: i === 149 ? '末页规则模板' : `自定义规则 ${String(i).padStart(3, '0')}`,
      category: 'private_case',
      content: i === 149 ? '唯一正文内容第184条' : '内部内容',
      updated_at: i === 149 ? '2010-01-01T00:00:00Z' : base.updated_at,
    })
  await openPrompts(page)
  await expect.poll(() => state.reads.includes(100)).toBe(true)
  await page.getByRole('tab', { name: /^其他/ }).click()
  await page.getByRole('button', { name: '第 8 页', exact: true }).click()
  await expect(page.getByRole('table', { name: '提示词模板' })).toContainText('末页规则模板')
  await page.getByRole('searchbox', { name: '搜索模板', exact: true }).fill('唯一正文内容第184条')
  await expect(page.getByRole('table', { name: '提示词模板' }).locator('tbody tr')).toHaveCount(1)
  await expect(page.getByRole('button', { name: '上一页', exact: true })).toBeDisabled()
  expect(state.errors).toEqual([])
  expect(state.writes).toEqual([])
})

test('load failures retry and an empty collection keeps its starting actions', async ({ page }) => {
  const state = await promptFixture(page)
  state.failList = true
  await openPrompts(page)
  await expect(page.getByRole('heading', { name: '提示词加载失败', exact: true })).toBeVisible({ timeout: 30000 })
  state.failList = false
  await page.getByRole('button', { name: '重新加载', exact: true }).click()
  await expect(page.getByRole('table', { name: '提示词模板' }).locator('tbody tr')).toHaveCount(20)
  state.items = []
  await reloadPrompts(page)
  await expect(page.getByRole('heading', { name: '还没有提示词模板', exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('empty.png') })
  await expect(page.locator('header').getByRole('button', { name: '创建模板', exact: true })).toBeEnabled()
  expect(state.writes).toEqual([])
})

test('phone dark layout keeps actions, keyboard tabs and readable preview available', async ({ page }) => {
  const state = await promptFixture(page, 'dark')
  await page.setViewportSize({ width: 390, height: 844 })
  await openPrompts(page)
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByRole('table', { name: '提示词模板' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  const all = page.getByRole('tab', { name: /^全部/ })
  await all.focus()
  await all.press('ArrowRight')
  await expect(page.getByRole('tab', { name: /^问答/ })).toHaveAttribute('aria-selected', 'true')
  await page.screenshot({ path: test.info().outputPath('phone-dark.png') })
  const name = state.items[0].name
  await page.getByRole('button', { name: `预览 ${name}`, exact: true }).click()
  const dialog = page.getByRole('dialog', { name, exact: true })
  await expect(dialog.locator('pre')).toContainText('<instructions>')
  await expect(
    dialog.getByRole('button', { name: '关闭', exact: true }).filter({ hasNot: page.locator('.sr-only') }),
  ).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('phone-preview.png') })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: '模板管理操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '场景绑定', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '场景绑定', exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: '关系词表', exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('phone-bindings.png'), animations: 'disabled' })
  await page.getByRole('tab', { name: '关系词表', exact: true }).click()
  await expect(page.getByText('加载关系词表…', { exact: true })).toBeHidden({ timeout: 60000 })
  await expect(page.getByText('belongs_to', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('phone-predicates.png'), animations: 'disabled' })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '模板管理操作', exact: true })).toBeFocused()
  await page.getByRole('button', { name: '创建模板', exact: true }).click()
  const form = page.getByRole('dialog', { name: '创建模板', exact: true })
  await expect(form).toHaveCSS('opacity', '1')
  const box = await form.boundingBox()
  expect(box!.y).toBeGreaterThanOrEqual(8)
  expect(box!.y + box!.height).toBeLessThanOrEqual(836)
  await expect(form.getByRole('button', { name: '保存模板', exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('phone-editor.png'), animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 620 })
  await expect
    .poll(async () => {
      const saveBounds = await form.getByRole('button', { name: '保存模板', exact: true }).boundingBox()
      return saveBounds!.y + saveBounds!.height
    })
    .toBeLessThanOrEqual(620)
  await page.screenshot({ path: test.info().outputPath('phone-editor-short.png'), animations: 'disabled' })
  expect(state.writes).toEqual([])
  expect(state.errors).toEqual([])
})

test('read-only members can read templates without unusable write controls', async ({ page }) => {
  const state = await promptFixture(page)
  state.canManage = false
  await openPrompts(page)
  await expect(page.getByRole('table', { name: '提示词模板' }).locator('tbody tr')).toHaveCount(20)
  await expect(page.getByRole('button', { name: '创建模板', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '同步内置模板', exact: true })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: '选择 技术文档问答', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: `预览 ${state.items[0].name}`, exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('pre')).toHaveText(state.items[0].content)
  await expect(dialog.getByRole('button', { name: '复制为自定义模板', exact: true })).toHaveCount(0)
  expect(state.writes).toEqual([])
})

test('saving waits for a slow list refresh and returns keyboard focus after unlock', async ({ page }) => {
  const state = await promptFixture(page)
  await openPrompts(page)
  await page.getByRole('button', { name: '创建模板', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '创建模板', exact: true })
  await dialog.getByLabel('模板名称', { exact: true }).fill('慢刷新焦点')
  await dialog.getByLabel('模板正文', { exact: true }).fill('核对关闭后的键盘位置')
  let release = () => {}
  state.listGate = new Promise<void>((resolve) => {
    release = resolve
  })
  await dialog.getByRole('button', { name: '保存模板', exact: true }).click()
  try {
    await expect.poll(() => state.items.some((t) => t.name === '慢刷新焦点')).toBe(true)
    await expect.poll(() => state.reads.length).toBeGreaterThan(1)
    await expect(dialog).toHaveAttribute('data-state', 'open')
  } finally {
    release()
    state.listGate = null
  }
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: '创建模板', exact: true })).toBeFocused()
})

test('long descriptions and names stay inside a scrollable preview on phones', async ({ page }) => {
  const state = await promptFixture(page)
  state.items[0].description = '说明正文'.repeat(210)
  state.items[0].name = '超长模板名称'.repeat(30)
  await page.setViewportSize({ width: 390, height: 844 })
  await openPrompts(page)
  await page.getByRole('button', { name: `预览 ${state.items[0].name}`, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: state.items[0].name, exact: true })
  await expect(dialog).toHaveCSS('opacity', '1')
  const closeBox = await dialog
    .getByRole('button', { name: '关闭', exact: true })
    .filter({ hasNot: page.locator('.sr-only') })
    .boundingBox()
  expect(closeBox!.y + closeBox!.height).toBeLessThanOrEqual(836)
  expect(
    await dialog
      .locator('pre')
      .locator('..')
      .evaluate((element) => element.clientHeight),
  ).toBeGreaterThan(150)
  await dialog
    .getByRole('button', { name: '关闭', exact: true })
    .filter({ hasNot: page.locator('.sr-only') })
    .click()
  expect(state.writes).toEqual([])
})

test('overlapping API pages fail visibly instead of silently hiding a template', async ({ page }) => {
  const state = await promptFixture(page),
    base = state.items[0]
  for (let i = 0; i < 105; i++) state.items.push({ ...base, id: `overlap-${i}`, name: `核对规则 ${i}` })
  state.inconsistentPages = true
  await openPrompts(page)
  await expect(page.getByRole('heading', { name: '提示词加载失败', exact: true })).toBeVisible({ timeout: 30000 })
  state.inconsistentPages = false
  await page.getByRole('button', { name: '重新加载', exact: true }).click()
  await expect(page.getByRole('tab', { name: /^全部/ })).toContainText('139')
  expect(state.writes).toEqual([])
})

for (const view of [
  { width: 1440, height: 900, theme: 'light' as const },
  { width: 390, height: 844, theme: 'dark' as const },
]) {
  test(`empty prompts has one primary starter and restores filters after sync at ${view.width}`, async ({ page }) => {
    const state = await promptFixture(page, view.theme)
    const builtins = state.items
    state.items = []
    await page.setViewportSize({ width: view.width, height: view.height })
    await openPrompts(page)
    const card = page.getByRole('heading', { name: '还没有提示词模板', exact: true }).locator('..')
    await expect(card).toBeVisible()
    await expect(page.getByRole('searchbox', { name: '搜索模板', exact: true })).toHaveCount(0)
    await expect(page.getByRole('combobox', { name: '模板状态', exact: true })).toHaveCount(0)
    await expect(page.getByRole('combobox', { name: '模板来源', exact: true })).toHaveCount(0)
    await expect(page.getByRole('tablist', { name: '提示词场景', exact: true })).toHaveCount(0)
    await card.getByRole('button', { name: '创建模板', exact: true }).click()
    await expect(page.getByRole('dialog', { name: '创建模板', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-prompt-create]')).toBeFocused()
    const sync = card.getByRole('button', { name: '同步内置模板', exact: true })
    const primary = await sync.evaluate((element) => getComputedStyle(element).backgroundColor)
    expect(await page.locator('[data-prompt-create]').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(
      primary,
    )
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    await page.screenshot({ path: test.info().outputPath('wave-d-prompts-empty.png'), animations: 'disabled' })
    let release!: () => void
    state.saveGate = new Promise<void>((resolve) => {
      release = resolve
    })
    try {
      await sync.click()
      await expect(card.getByRole('button', { name: '同步中', exact: true })).toBeDisabled()
      await expect(card.getByRole('button', { name: '创建模板', exact: true })).toBeDisabled()
      await expect.poll(() => state.writes.length).toBe(1)
      state.items = builtins
    } finally {
      release()
      state.saveGate = null
    }
    await expect(page.getByRole('table', { name: '提示词模板', exact: true }).locator('tbody tr')).toHaveCount(20)
    await expect(page.getByRole('searchbox', { name: '搜索模板', exact: true })).toBeVisible()
    await expect(page.getByRole('combobox', { name: '模板状态', exact: true })).toBeVisible()
    expect(state.writes[0]).toMatchObject({ method: 'POST', path: '/api/v1/prompt-templates/builtins/sync' })
    expect(state.errors).toEqual([])
  })
}

test('active filters remain available when the underlying prompt collection becomes empty', async ({ page }) => {
  const state = await promptFixture(page)
  await openPrompts(page)
  await page.getByRole('searchbox', { name: '搜索模板', exact: true }).fill('不存在的模板')
  state.items = []
  await page.locator('header').getByRole('button', { name: '同步内置模板', exact: true }).click()
  await expect.poll(() => state.reads.length).toBeGreaterThan(1)
  await expect(page.getByRole('heading', { name: '没有匹配的模板', exact: true })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: '搜索模板', exact: true })).toHaveValue('不存在的模板')
  await expect(page.getByRole('combobox', { name: '模板来源', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '清除筛选', exact: true }).click()
  await expect(page.getByRole('heading', { name: '还没有提示词模板', exact: true })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: '搜索模板', exact: true })).toHaveCount(0)
  expect(state.writes).toEqual([{ method: 'POST', path: '/api/v1/prompt-templates/builtins/sync', body: null }])
})
