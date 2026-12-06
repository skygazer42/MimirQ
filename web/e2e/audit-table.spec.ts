import fs from 'node:fs'
import { expect, test } from '@playwright/test'
import { auditEvidence, auditFixture, exactFilter, openAudit, seedAuditRows, waitAudit } from './audit-table.helpers'
import { chooseSelectOption } from './select.helpers'

test.use({ timezoneId: 'Asia/Shanghai' })

test('A shows a broad record table and opens complete details without permanent tools', async ({ page }) => {
  const state = await auditFixture(page)
  await openAudit(page)
  await waitAudit(page)
  const header = page.locator('[data-audit-table] > header')
  await expect(header.getByRole('button', { name: '访问审查', exact: true })).toHaveCount(0)
  await expect(header.getByText('当前租户', { exact: true })).toHaveCount(0)
  expect((await header.boundingBox())!.height).toBe(52)
  const ledger = page.locator('[data-audit-ledger]')
  expect((await ledger.boundingBox())!.y).toBeGreaterThan((await header.boundingBox())!.y + 52)
  await expect(ledger.getByRole('table')).toBeVisible()
  await expect(ledger.locator('footer')).toContainText('本页 20 条 · 统计 47 条')
  await expect(page.getByRole('columnheader', { name: '时间', exact: true })).not.toHaveAttribute('aria-sort')
  await expect(page.getByRole('columnheader', { name: '变更摘要', exact: true })).toBeVisible()
  await expect(ledger.locator('tbody tr').nth(1)).toContainText('权限：私有')
  await expect(page.locator('tbody tr')).toHaveCount(20)
  await expect(page.getByRole('heading', { name: '全部记录', exact: true })).toHaveClass('sr-only')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.screenshot({ path: `${auditEvidence}/desktop-a.png` })
  const opener = page.getByRole('button', { name: `查看审计记录 ${seedAuditRows[1].id}`, exact: true })
  await opener.click()
  const detail = page.getByRole('dialog', { name: '更新数据集', exact: true })
  await expect
    .poll(async () => {
      const bounds = await detail.boundingBox()
      return bounds === null ? null : Math.round(bounds.x + bounds.width)
    })
    .toBe(page.viewportSize()!.width)
  const detailBounds = (await detail.boundingBox())!
  expect(detailBounds.width).toBe(Math.min(540, page.viewportSize()!.width))
  expect(detailBounds.y).toBe(0)
  await expect(detail).toContainText('req-audit-1002')
  await expect(detail.locator('pre')).toContainText('"permission": "private"')
  await detail.getByRole('button', { name: '复制记录', exact: true }).click()
  expect(await page.evaluate(() => (window as Window & { auditCopied?: string }).auditCopied)).toContain(
    'req-audit-1002',
  )
  await page.screenshot({ path: `${auditEvidence}/record-sheet.png` })
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await ledger.locator('tbody tr').nth(1).locator('time').click()
  await expect(detail).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
  await page.getByRole('button', { name: '更多审计操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '原始响应', exact: true }).click()
  const raw = page.getByRole('dialog', { name: '原始响应', exact: true })
  await expect(raw.getByText(/"total": 47/)).toBeVisible()
  await raw.getByText('请求范围', { exact: true }).click()
  await expect(raw.locator('details pre')).toContainText('"limit": 20')
  expect(state.requests.every((request) => request.method === 'GET')).toBe(true)
  expect(state.errors).toEqual([])
})

test('filters are exact, survive reload and support custom identifiers beyond option samples', async ({ page }) => {
  const state = await auditFixture(page)
  await openAudit(page)
  await waitAudit(page)
  await chooseSelectOption(
    page,
    page.getByRole('combobox', { name: '动作', exact: true }),
    /^访问回溯\s*compliance\.access_graph\.export$/,
  )
  await waitAudit(page)
  await expect(page.locator('tbody tr')).toHaveCount(2)
  await exactFilter(page, '请求 ID', 'req-audit-1001')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await waitAudit(page)
  await expect(page).toHaveURL(/request_id=req-audit-1001/)
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await page.getByRole('button', { name: '清空审计筛选', exact: true }).click()
  await waitAudit(page)
  await exactFilter(page, '资源 ID', 'resource-not-in-options')
  await expect(page.getByRole('heading', { name: '没有符合筛选条件的记录', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '清空筛选', exact: true }).click()
  await waitAudit(page)
  await expect(page.locator('tbody tr')).toHaveCount(20)
  expect(
    state.requests.some(
      (r) => r.params.request_id === 'req-audit-1001' && r.params.action === 'compliance.access_graph.export',
    ),
  ).toBe(true)
  expect(state.errors).toEqual([])
})

test('the all-actions option clears the action while preserving exact identifier filters', async ({ page }) => {
  const state = await auditFixture(page)
  await openAudit(page)
  await waitAudit(page)
  await chooseSelectOption(
    page,
    page.getByRole('combobox', { name: '动作', exact: true }),
    /^访问回溯\s*compliance\.access_graph\.export$/,
  )
  await waitAudit(page)
  await exactFilter(page, '请求 ID', 'req-audit-1001')
  await chooseSelectOption(page, page.getByRole('combobox', { name: '动作', exact: true }), '全部动作')
  await waitAudit(page)
  await expect(page).toHaveURL(/request_id=req-audit-1001/)
  expect(new URL(page.url()).searchParams.has('action')).toBe(false)
  await expect(page.locator('tbody tr')).toHaveCount(1)
  expect(state.errors).toEqual([])
})

test('selection is explicit across pages and clears when filtering changes', async ({ page }) => {
  await auditFixture(page)
  await openAudit(page)
  await waitAudit(page)
  await page.getByRole('checkbox', { name: '选择当前页审计日志', exact: true }).check()
  await expect(page.getByRole('heading', { name: '已选 20 条', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '审计下一页', exact: true }).click()
  await waitAudit(page)
  await expect(page.getByText('本页 0 条，另有 20 条未显示', { exact: true })).toBeVisible()
  await page.getByRole('checkbox', { name: '选择当前页审计日志', exact: true }).check()
  await expect(page.getByRole('heading', { name: '已选 40 条', exact: true })).toBeVisible()
  await chooseSelectOption(
    page,
    page.getByRole('combobox', { name: '动作', exact: true }),
    /^索引审计\s*observability\.index_audit\.daily$/,
  )
  await waitAudit(page)
  await expect(page.getByRole('heading', { name: '筛选记录', exact: true })).toHaveClass('sr-only')
  await expect(page.getByRole('button', { name: '删除已选', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '清空审计筛选', exact: true }).click()
  await waitAudit(page)
  await page.getByRole('combobox', { name: '审计每页条数', exact: true }).click()
  await page.getByRole('option', { name: '50 条', exact: true }).click()
  await waitAudit(page)
  await expect(page.locator('tbody tr')).toHaveCount(47)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await waitAudit(page)
  await expect(page.getByRole('combobox', { name: '审计每页条数', exact: true })).toHaveText('50 条')
})

test('time validation prevents reversed requests and failed loads are not empty results', async ({ page }) => {
  const state = await auditFixture(page)
  state.fail.add('list')
  await openAudit(page)
  await expect(page.getByRole('button', { name: '重试读取', exact: true })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('heading', { name: '暂无审计记录', exact: true })).toHaveCount(0)
  state.fail.clear()
  await page.getByRole('button', { name: '重试读取', exact: true }).click()
  await waitAudit(page)
  await expect(page.locator('tbody tr')).toHaveCount(20)
  await page.getByRole('button', { name: '审计时间范围', exact: true }).click()
  await page.getByLabel('开始时间', { exact: true }).fill('2026-10-26T00:00')
  await page.getByLabel('结束时间', { exact: true }).fill('2026-10-25T00:00')
  await page.getByRole('button', { name: '应用时间', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: '开始时间不能晚于结束时间' })).toBeVisible()
  expect(state.requests.some((r) => r.params.since !== undefined || r.params.until !== undefined)).toBe(false)
  await page.getByLabel('开始时间', { exact: true }).fill('2026-10-25T00:00')
  await page.getByLabel('结束时间', { exact: true }).fill('2026-10-25T23:59')
  await page.getByRole('button', { name: '应用时间', exact: true }).click()
  await waitAudit(page)
  await expect(page.locator('tbody tr')).toHaveCount(12)
  const filtered = state.requests.filter((r) => r.params.since !== undefined)
  expect(filtered).toHaveLength(1)
  expect(filtered[0].params).toMatchObject({ since: '2026-10-24T16:00:00.000Z', until: '2026-10-25T15:59:00.000Z' })
  expect(state.errors).toEqual([])
})

test('export keeps applied filters, retries blob errors and reports a real downloaded file', async ({ page }) => {
  const state = await auditFixture(page)
  await openAudit(page)
  await waitAudit(page)
  await exactFilter(page, '请求 ID', 'req-audit-1002')
  await page.getByRole('button', { name: '导出审计日志', exact: true }).click()
  const d = page.getByRole('dialog', { name: '导出审计日志', exact: true })
  const sensitive = d.getByRole('checkbox', { name: '保留记录明细中的敏感值', exact: true })
  await expect(d).toContainText('req-audit-1002')
  await sensitive.check()
  state.fail.add('export')
  await d.getByRole('button', { name: '开始导出', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('导出服务暂不可用')
  await expect(sensitive).toBeChecked()
  state.fail.clear()
  const downloaded = page.waitForEvent('download')
  await d.getByRole('button', { name: '开始导出', exact: true }).click()
  const download = await downloaded
  expect(download.suggestedFilename()).toMatch(/\.ndjson$/)
  const saved = `${auditEvidence}/fixture-export.ndjson`
  await download.saveAs(saved)
  expect(fs.readFileSync(saved, 'utf8')).toContain('req-audit-1002')
  expect(state.requests.filter((r) => r.path.endsWith('/export')).at(-1)?.params).toMatchObject({
    request_id: 'req-audit-1002',
    include_sensitive: 'true',
    gzip: 'true',
    limit: '10000',
  })
  await expect(d).not.toBeVisible()
  expect(state.errors).toEqual([])
})

test('cleanup defaults to retention preview and filtered cleanup retains its exact scope', async ({ page }) => {
  const state = await auditFixture(page)
  await openAudit(page)
  await waitAudit(page)
  await exactFilter(page, '请求 ID', 'req-audit-1002')
  await page.getByRole('button', { name: '打开清理工具', exact: true }).click()
  const d = page.getByRole('dialog', { name: '清理工具', exact: true })
  const result = d.getByRole('region', { name: '上次清理结果', exact: true })
  const draftChanged = result.getByText('输入已变化，以下仍是上次请求的实际结果。', { exact: true })
  await expect(d.getByRole('radio', { name: '预演', exact: true })).toBeChecked()
  await d.getByRole('button', { name: '预演清理', exact: true }).click()
  await expect(result.getByText('0 条', { exact: true })).toHaveCount(2)
  const retention = state.requests.find((r) => r.path.endsWith('/purge'))!
  expect(retention.params).toMatchObject({
    purge_scope: 'retention',
    retention_days: '90',
    max_delete: '1000',
    dry_run: 'true',
  })
  expect(retention.params).not.toHaveProperty('request_id')
  await d.getByRole('radio', { name: '按当前筛选', exact: true }).check()
  await expect(draftChanged).toBeVisible()
  await expect(result.getByText('0 条', { exact: true })).toHaveCount(2)
  state.fail.add('purge')
  await d.getByRole('button', { name: '预演清理', exact: true }).click()
  await expect(d.getByRole('alert')).toContainText('清理服务暂不可用')
  state.fail.clear()
  await d.getByRole('button', { name: '预演清理', exact: true }).click()
  await expect(result.getByText('1 条', { exact: true })).toBeVisible()
  await expect(result).toContainText('req-audit-1002')
  await expect(draftChanged).toHaveCount(0)
  await page.screenshot({ path: `${auditEvidence}/purge-preview.png` })
  await d.getByRole('radio', { name: '真实清理', exact: true }).check()
  await d.getByRole('button', { name: '清理日志', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: '确认清理审计日志', exact: true })
  await expect(confirm).toContainText('req-audit-1002')
  const before = state.requests.filter((r) => r.path.endsWith('/purge')).length
  await confirm.getByRole('button', { name: '取消', exact: true }).click()
  expect(state.requests.filter((r) => r.path.endsWith('/purge'))).toHaveLength(before)
  await d.getByRole('button', { name: '清理日志', exact: true }).click()
  await confirm.getByRole('button', { name: '确认清理', exact: true }).click()
  await expect(result.getByRole('heading', { name: '上次清理结果', exact: true })).toBeVisible()
  await expect(result.getByText('1 条', { exact: true })).toHaveCount(2)
  await d
    .getByRole('button', { name: '关闭', exact: true })
    .filter({ hasNot: page.locator('.sr-only') })
    .click()
  await waitAudit(page)
  await expect(page.getByRole('heading', { name: '没有符合筛选条件的记录', exact: true })).toBeVisible()
  expect(state.requests.filter((r) => r.path.endsWith('/purge')).at(-1)?.params).toMatchObject({
    request_id: 'req-audit-1002',
    dry_run: 'false',
  })
  expect(state.errors).toEqual([])
})

test('deletion is confirmed, locks duplicates and preserves failed selections for retry', async ({ page }) => {
  const state = await auditFixture(page)
  await openAudit(page)
  await waitAudit(page)
  await page.getByRole('checkbox', { name: `选择审计日志 ${seedAuditRows[0].id}`, exact: true }).check()
  await page.getByRole('checkbox', { name: `选择审计日志 ${seedAuditRows[1].id}`, exact: true }).check()
  await page.getByRole('button', { name: '删除已选', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: '确认删除审计日志', exact: true })
  await confirm.getByRole('button', { name: '取消', exact: true }).click()
  expect(state.rows).toHaveLength(47)
  state.fail.add('delete')
  await page.getByRole('button', { name: '删除已选', exact: true }).click()
  await confirm.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect(confirm.getByRole('alert')).toContainText('删除服务暂不可用')
  await confirm.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.getByRole('heading', { name: '已选 2 条', exact: true })).toBeVisible()
  state.fail.clear()
  await page.getByRole('button', { name: '删除已选', exact: true }).click()
  await confirm.getByRole('button', { name: '确认删除', exact: true }).click()
  await expect(confirm).not.toBeVisible()
  await waitAudit(page)
  expect(state.rows).toHaveLength(45)
  await expect(page.getByRole('heading', { name: '全部记录', exact: true })).toHaveClass('sr-only')
  expect(state.requests.filter((r) => r.path.endsWith('/bulk-delete')).at(-1)?.body).toEqual({
    ids: [seedAuditRows[0].id, seedAuditRows[1].id],
  })
  expect(state.errors).toEqual([])
})

test('auditors can read and export but cannot select, delete or clean logs', async ({ page }) => {
  const state = await auditFixture(page, { authenticated: true, manage: false })
  await openAudit(page)
  await waitAudit(page)
  await expect(page.getByRole('button', { name: '打开清理工具', exact: true })).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: '选择当前页审计日志', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: `查看审计记录 ${seedAuditRows[1].id}`, exact: true }).click()
  await expect(
    page
      .getByRole('dialog', { name: '更新数据集', exact: true })
      .getByRole('button', { name: '删除记录', exact: true }),
  ).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '导出审计日志', exact: true })).toBeEnabled()
  expect(state.requests.every((r) => r.method === 'GET')).toBe(true)
})

test('phone and laptop keep detail actions readable with dark appearance and long payloads', async ({ page }) => {
  const state = await auditFixture(page, { dark: true })
  state.rows[1].details = { name: '工程资料'.repeat(30), note: '完整证据文本\n'.repeat(150) }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await openAudit(page)
    await waitAudit(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false)
    await expect(page.getByRole('button', { name: `查看审计记录 ${seedAuditRows[1].id}`, exact: true })).toBeVisible()
    await page.screenshot({ path: `${auditEvidence}/${width === 390 ? 'phone-dark' : 'laptop-dark'}.png` })
    await page.getByRole('button', { name: `查看审计记录 ${seedAuditRows[1].id}`, exact: true }).click()
    const d = page.getByRole('dialog')
    await expect(
      d.getByRole('button', { name: '关闭', exact: true }).filter({ hasNot: page.locator('.sr-only') }),
    ).toBeInViewport()
    await d
      .getByRole('button', { name: '关闭', exact: true })
      .filter({ hasNot: page.locator('.sr-only') })
      .click()
  }
  expect(state.errors).toEqual([])
})

test('a user without audit.read does not mount audit data queries', async ({ page }) => {
  const state = await auditFixture(page, { authenticated: true, allowed: false })
  await page.goto('/audit', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: '无权限访问', exact: true })).toBeVisible({ timeout: 60_000 })
  expect(state.requests).toHaveLength(0)
})
