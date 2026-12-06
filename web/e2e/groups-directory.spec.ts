import fs from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { groupFixture, openGroups, reloadGroups, selectedGroupId, evidence } from './groups-directory.helpers'

const detail = (page: Page, name = '检索研发') => page.getByRole('region', { name: `组详情 ${name}`, exact: true })
const memberArea = (page: Page, name = '检索研发') => page.getByRole('region', { name: `组成员 ${name}`, exact: true })
async function shot(page: Page, name: string) {
  fs.mkdirSync(evidence, { recursive: true })
  await page.screenshot({ path: `${evidence}/${name}.png` })
}

test('B keeps selected group, search and member context through a reload and old deep links', async ({ page }) => {
  const state = await groupFixture(page)
  await openGroups(page)
  await expect(detail(page).getByRole('heading', { name: '检索研发', exact: true })).toBeVisible()
  await expect(memberArea(page)).toContainText('林澈')
  await expect(memberArea(page)).toContainText('江屿')
  await shot(page, 'desktop-b')
  const input = page.getByRole('searchbox', { name: '搜索组', exact: true })
  await input.pressSequentially('ragvia-content')
  await expect(page.getByRole('button', { name: '打开组 内容运营', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '打开组 内容运营', exact: true }).click()
  await expect(memberArea(page, '内容运营')).toContainText('季禾')
  await reloadGroups(page)
  await expect(input).toHaveValue('ragvia-content')
  await expect(detail(page, '内容运营')).toBeVisible()
  await openGroups(page, `/settings/groups/${state.groups[2].id}`)
  await expect(page).toHaveURL(new RegExp(`settings/groups\\?group=${state.groups[2].id}`))
  await expect(detail(page, '数据维护')).toBeVisible()
  expect(state.writes).toEqual([])
  expect(state.blocked).toEqual([])
  expect(state.errors).toEqual([])
})

test('create and edit preserve failed drafts and explicitly clear the external ID after reload', async ({ page }) => {
  const state = await groupFixture(page)
  await openGroups(page)
  await page.getByRole('button', { name: '新建组', exact: true }).click()
  let editor = page.getByRole('dialog', { name: '新建组', exact: true })
  await editor.getByRole('textbox', { name: '组名称', exact: true }).fill('资料协作')
  await editor.getByRole('textbox', { name: /外部组 ID/ }).fill('team-docs')
  state.failSave = true
  const failedSave = page.waitForRequest(
    (request) => new URL(request.url()).pathname === '/api/v1/groups' && request.method() === 'POST',
  )
  await editor.getByRole('button', { name: '创建组', exact: true }).click()
  await expect(editor.getByRole('alert')).toContainText('组信息暂时无法保存')
  const requestId = (await failedSave).headers()['x-request-id']
  expect(requestId).toBeTruthy()
  const requestDetails = editor.locator('details')
  await expect(requestDetails.locator('p')).not.toBeVisible()
  await requestDetails.locator('summary').click()
  await expect(requestDetails.locator('p')).toHaveText('request_id=' + requestId)
  await expect(requestDetails.locator('p')).toBeVisible()
  await expect(editor.getByRole('textbox', { name: '组名称', exact: true })).toHaveValue('资料协作')
  state.failSave = false
  await editor.getByRole('button', { name: '创建组', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(detail(page, '资料协作')).toContainText('team-docs')
  await reloadGroups(page)
  await expect(detail(page, '资料协作')).toBeVisible()
  await page.getByRole('button', { name: '编辑组信息', exact: true }).click()
  editor = page.getByRole('dialog', { name: '编辑组信息', exact: true })
  await editor.getByRole('textbox', { name: /外部组 ID/ }).fill('')
  await editor.getByRole('button', { name: '保存修改', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(detail(page, '资料协作').getByText('外部组 ID', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '打开组 资料协作', exact: true })).not.toContainText('未填写外部 ID')
  expect(state.writes.findLast((item) => item.method === 'PATCH')?.body).toMatchObject({ external_id: '' })
  await reloadGroups(page)
  await expect(detail(page, '资料协作').getByText('外部组 ID', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '打开组 资料协作', exact: true })).not.toContainText('未填写外部 ID')
  expect(state.errors).toEqual([])
  expect(state.blocked).toEqual([])
})

test('field messages and loading actions preserve their measured geometry', async ({ page }, testInfo) => {
  const state = await groupFixture(page)
  await openGroups(page)
  await page.getByRole('button', { name: '编辑组信息', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑组信息', exact: true })
  await editor.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)))
  const nameInput = editor.getByRole('textbox', { name: '组名称', exact: true })
  const externalInput = editor.getByRole('textbox', { name: /外部组 ID/ })
  const nameMessage = editor.locator('#group-name-error')
  const externalMessage = editor.locator('#group-external-hint')
  await externalMessage.evaluate((node) => node.setAttribute('data-layout-probe', 'stable'))
  const initialNameMessage = (await nameMessage.boundingBox())!
  const initialExternalInput = (await externalInput.boundingBox())!

  await nameInput.fill('')
  await externalInput.fill('x'.repeat(256))
  await editor.getByRole('button', { name: '保存修改', exact: true }).click()
  await expect(nameMessage).toHaveAttribute('role', 'alert')
  await expect(externalMessage).toHaveAttribute('role', 'alert')
  await expect(externalMessage).toHaveAttribute('data-layout-probe', 'stable')
  expect((await nameMessage.boundingBox())!.y).toBeCloseTo(initialNameMessage.y, 1)
  expect((await externalInput.boundingBox())!.y).toBeCloseTo(initialExternalInput.y, 1)
  await editor.screenshot({ path: testInfo.outputPath('field-message-error.png'), animations: 'disabled' })

  await nameInput.fill('检索研发')
  await externalInput.fill('')
  const saveButton = editor.getByRole('button', { name: '保存修改', exact: true })
  const restingButton = (await saveButton.boundingBox())!
  let release = () => {}
  state.saveGate = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await saveButton.click()
    await expect(saveButton).toHaveAttribute('aria-busy', 'true')
    await expect(saveButton).toBeDisabled()
    await expect(saveButton.locator('svg')).toBeVisible()
    expect((await saveButton.boundingBox())!.width).toBeCloseTo(restingButton.width, 1)
    await editor.screenshot({ path: testInfo.outputPath('loading-button.png'), animations: 'disabled' })
  } finally {
    release()
    state.saveGate = null
  }
  await expect(editor).toHaveCount(0)
  expect(state.errors).toEqual([])
})

test('adding members preserves failure choices, locks pending inputs and supports remove with undo', async ({
  page,
}) => {
  const state = await groupFixture(page)
  await openGroups(page)
  await page.getByRole('button', { name: '添加成员', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '添加成员', exact: true })
  await dialog.getByRole('searchbox', { name: '搜索可添加成员', exact: true }).fill('季禾')
  await dialog.getByRole('checkbox', { name: '选择 季禾', exact: true }).check()
  state.failAdd = true
  await dialog.getByRole('button', { name: '添加成员', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('成员暂时无法添加')
  await expect(dialog.getByRole('checkbox', { name: '选择 季禾', exact: true })).toBeChecked()
  state.failAdd = false
  let release = () => {}
  state.saveGate = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await dialog.getByRole('button', { name: '添加成员', exact: true }).click()
    await expect(dialog.getByRole('button', { name: '添加成员', exact: true })).toBeDisabled()
    await expect(dialog.getByRole('button', { name: '添加成员', exact: true })).toHaveAttribute('aria-busy', 'true')
    await expect(dialog.getByRole('searchbox', { name: '搜索可添加成员', exact: true })).toBeDisabled()
    expect(state.writes.filter((item) => item.path.endsWith('/members'))).toHaveLength(2)
  } finally {
    release()
    state.saveGate = null
  }
  await expect(dialog).toHaveCount(0)
  await expect(memberArea(page)).toContainText('季禾')
  await page.getByRole('button', { name: '成员操作 季禾', exact: true }).click()
  await page.getByRole('menuitem', { name: '从组中移除', exact: true }).click()
  await expect(memberArea(page).getByRole('rowheader').filter({ hasText: '季禾' })).toHaveCount(0)
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(memberArea(page)).toContainText('季禾')
  await reloadGroups(page)
  await expect(memberArea(page)).toContainText('季禾')
  expect(
    state.writes.filter((item) => item.path.includes('/members')).every((item) => item.path.includes(selectedGroupId)),
  ).toBe(true)
  expect(state.errors).toEqual([])
  expect(state.blocked).toEqual([])
})

test('group deletion names the object, keeps failures open and removes only that group', async ({ page }) => {
  const state = await groupFixture(page)
  await openGroups(page)
  await page.getByRole('button', { name: '组操作 检索研发', exact: true }).click()
  await page.getByRole('menuitem', { name: '删除组', exact: true }).click()
  const dialog = page.getByRole('alertdialog', { name: '删除组？', exact: true })
  await expect(dialog).toContainText('检索研发')
  await expect(dialog).toContainText('成员账号不受影响')
  state.failDelete = true
  await dialog.getByRole('button', { name: '删除组', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('该组暂时无法删除')
  state.failDelete = false
  await dialog.getByRole('button', { name: '删除组', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: '打开组 检索研发', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '打开组 内容运营', exact: true })).toBeVisible()
  await reloadGroups(page)
  await expect(page.getByRole('button', { name: '打开组 检索研发', exact: true })).toHaveCount(0)
  expect(state.groups).toHaveLength(11)
  expect(state.people).toHaveLength(7)
  expect(state.errors).toEqual([])
  expect(state.blocked).toEqual([])
})

test('read-only access and source failures never become an empty or writable directory', async ({ page }) => {
  const state = await groupFixture(page)
  state.canManage = false
  state.failList = true
  await openGroups(page)
  const directory = page.getByRole('complementary', { name: '组目录', exact: true })
  await expect(directory.getByRole('alert')).toContainText('组目录暂不可用')
  await expect(page.getByRole('button', { name: '新建组', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '编辑组信息', exact: true })).toHaveCount(0)
  state.failList = false
  await directory.getByRole('button', { name: '重试', exact: true }).click()
  await expect(page.getByRole('button', { name: '打开组 检索研发', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '成员操作 林澈', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: '复制成员 ID', exact: true })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: '从组中移除', exact: true })).toHaveCount(0)
  await page.keyboard.press('Escape')
  expect(state.writes).toEqual([])
  expect(state.blocked).toEqual([])
})

test('late group reads do not replace the newly selected group or member list', async ({ page }) => {
  const state = await groupFixture(page)
  let release = () => {}
  state.detailGates[selectedGroupId] = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await page.goto(`/settings/groups?group=${selectedGroupId}`, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('button', { name: '打开组 内容运营', exact: true })).toBeVisible({ timeout: 60000 })
    await page.getByRole('button', { name: '打开组 内容运营', exact: true }).click()
    await expect(memberArea(page, '内容运营')).toContainText('季禾')
  } finally {
    release()
    delete state.detailGates[selectedGroupId]
  }
  await expect(detail(page, '内容运营')).toBeVisible()
  await expect(memberArea(page, '内容运营')).not.toContainText('林澈')
  expect(state.writes).toEqual([])
  expect(state.errors).toEqual([])
})

test('unavailable identity enrichment still supports explicit existing member IDs with error recovery', async ({
  page,
}) => {
  const state = await groupFixture(page)
  state.failIdentities = true
  await openGroups(page)
  await expect(memberArea(page)).toContainText('member-lin')
  await page.getByRole('button', { name: '添加成员', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '添加成员', exact: true }),
    input = dialog.getByRole('textbox', { name: '成员 ID', exact: true })
  await expect(input).toBeVisible()
  await input.fill('unknown-user')
  await dialog.getByRole('button', { name: '添加成员', exact: true }).click()
  await expect(dialog.getByRole('alert').last()).toContainText('Unknown tenant members')
  await expect(input).toHaveValue('unknown-user')
  await input.fill('member-gu')
  await dialog.getByRole('button', { name: '添加成员', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(memberArea(page)).toContainText('member-gu')
  expect(state.errors).toEqual([])
  expect(state.blocked).toEqual([])
})

test('phone dark view keeps directory return, editable dialogs and long-object deletion reachable', async ({
  page,
}) => {
  const state = await groupFixture(page, 'dark')
  await page.setViewportSize({ width: 390, height: 844 })
  await openGroups(page, '/settings/groups')
  await page.getByRole('button', { name: '打开组 检索研发', exact: true }).click()
  await expect(detail(page)).toBeVisible()
  await expect(page.getByRole('button', { name: '返回组目录', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: '组目录每页数量', exact: true })).not.toBeVisible()
  await shot(page, 'phone-dark-detail')
  await page.getByRole('button', { name: '编辑组信息', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑组信息', exact: true })
  await expect(editor.getByRole('textbox', { name: '组名称', exact: true })).toHaveCSS('font-size', '16px')
  await editor.getByRole('button', { name: '取消', exact: true }).click()
  await page.getByRole('button', { name: '返回组目录', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '组目录每页数量', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '打开组 检索研发', exact: true })).toBeInViewport()
  await shot(page, 'phone-dark-directory')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  state.groups[0].name = '很长的资料协作组名称'.repeat(22)
  await page.setViewportSize({ width: 320, height: 568 })
  await reloadGroups(page)
  await page.getByRole('button', { name: `打开组 ${state.groups[0].name}`, exact: true }).click()
  await page.getByRole('button', { name: `组操作 ${state.groups[0].name}`, exact: true }).click()
  await page.getByRole('menuitem', { name: '删除组', exact: true }).click()
  const dialog = page.getByRole('alertdialog', { name: '删除组？', exact: true })
  await expect(dialog.getByRole('button', { name: '取消', exact: true })).toBeInViewport()
  await expect(dialog.getByRole('button', { name: '删除组', exact: true })).toBeInViewport()
  await shot(page, 'phone-long-delete')
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  expect(state.writes).toEqual([])
  expect(state.errors).toEqual([])
  expect(state.blocked).toEqual([])
})

test('API pagination beyond 500 and both directory and member filters survive reload', async ({ page }) => {
  const state = await groupFixture(page),
    base = state.groups[0],
    person = state.people[0]
  state.groups = Array.from({ length: 507 }, (_, i) => ({
    ...base,
    id: `5ed48c72-6419-4eac-a538-${String(i + 1).padStart(12, '0')}`,
    name: `组${String(i + 1).padStart(4, '0')}`,
  }))
  state.people = Array.from({ length: 507 }, (_, i) => ({
    ...person,
    id: `record-${i}`,
    user_id: `user-${i}`,
    username: `成员${i}`,
    email: `user${i}@example.com`,
  }))
  state.memberships[selectedGroupId] = state.people.map((person) => ({
    user_id: person.user_id!,
    created_at: '2026-09-08T10:20:00+08:00',
  }))
  await openGroups(page)
  for (const path of ['/api/v1/groups', '/api/v1/rbac/members', `/api/v1/groups/${selectedGroupId}/members`])
    expect(state.reads.some((read) => read.path === path && read.skip === 500)).toBe(true)
  await page.getByRole('combobox', { name: '组目录每页数量', exact: true }).click()
  await page.getByRole('option', { name: '每页 10 个组', exact: true }).click()
  await page.getByRole('button', { name: '下一页组', exact: true }).click()
  await expect(page.getByRole('button', { name: '打开组 组0011', exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: '搜索组成员', exact: true }).fill('成员506')
  await expect(page.getByRole('table', { name: '组0001 的成员', exact: true })).toContainText('成员506')
  await reloadGroups(page)
  await expect(page.getByText('2 / 51', { exact: true })).toBeVisible()
  await expect(page.getByRole('searchbox', { name: '搜索组成员', exact: true })).toHaveValue('成员506')
  await expect(page.getByRole('table', { name: '组0001 的成员', exact: true })).toContainText('user506@example.com')
  expect(state.writes).toEqual([])
  expect(state.errors).toEqual([])
  expect(state.blocked).toEqual([])
})

test('empty, dark and 200-percent-equivalent views keep the workspace readable', async ({ browser }) => {
  for (const view of [
    { name: 'empty-desktop', width: 1600, height: 1000, scale: 1, theme: 'light' as const, empty: true },
    { name: 'desktop-dark', width: 1600, height: 1000, scale: 1, theme: 'dark' as const, empty: false },
    { name: 'zoom-equivalent', width: 800, height: 500, scale: 2, theme: 'light' as const, empty: false },
    { name: 'phone-light-320', width: 320, height: 844, scale: 1, theme: 'light' as const, empty: false },
  ]) {
    const context = await browser.newContext({
      baseURL: `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT || 3100}`,
      viewport: { width: view.width, height: view.height },
      deviceScaleFactor: view.scale,
    })
    try {
      const page = await context.newPage(),
        state = await groupFixture(page, view.theme)
      if (view.empty) state.groups = []
      await page.setViewportSize({ width: view.width, height: view.height })
      await openGroups(page, view.empty ? '/settings/groups' : undefined)
      await expect(page.getByRole('button', { name: '新建组', exact: true })).toBeInViewport()
      if (view.empty) await expect(page.getByRole('heading', { name: '还没有组', exact: true })).toBeVisible()
      else await expect(detail(page)).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
      await shot(page, view.name)
      expect(state.errors).toEqual([])
      expect(state.writes).toEqual([])
    } finally {
      await context.close()
    }
  }
})

test('consecutive additions keep the latest failure distinct from the earlier success', async ({ page }) => {
  const state = await groupFixture(page)
  await openGroups(page)
  await page.getByRole('button', { name: '添加成员', exact: true }).click()
  let dialog = page.getByRole('dialog', { name: '添加成员', exact: true })
  await dialog.getByRole('checkbox', { name: '选择 季禾', exact: true }).check()
  await dialog.getByRole('button', { name: '添加成员', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const success = page.getByText('已向「检索研发」添加 1 名成员', { exact: true })
  await expect(success).toBeVisible()
  await page.getByRole('button', { name: '添加成员', exact: true }).click()
  dialog = page.getByRole('dialog', { name: '添加成员', exact: true })
  await dialog.getByRole('checkbox', { name: '选择 顾言', exact: true }).check()
  state.failAdd = true
  await dialog.getByRole('button', { name: '添加成员', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('成员暂时无法添加')
  await expect(success).toBeHidden({ timeout: 750 })
  await expect(dialog.getByRole('checkbox', { name: '选择 顾言', exact: true })).toBeChecked()
  expect(state.errors).toEqual([])
  expect(state.blocked).toEqual([])
})
