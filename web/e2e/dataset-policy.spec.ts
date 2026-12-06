import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import {
  datasetPolicyFixture,
  openPolicy,
  policyDatasetId,
  policyEvidence,
  policyRoute,
  policyShot,
} from './dataset-policy.helpers'

const workspace = '[data-policy-workspace]'
test('continuous rules preserve parameters through edit, failed save, lock and reload', async ({ page }) => {
  const state = await datasetPolicyFixture(page)
  await openPolicy(page)
  const table = page.getByRole('table', { name: '入库规则', exact: true })
  await expect(table.getByRole('row')).toHaveCount(5)
  await expect(page.getByRole('button', { name: '保存策略', exact: true })).toBeDisabled()
  await policyShot(page, 'desktop-policy')
  await page.getByRole('button', { name: '编辑规则 网页正文', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑规则', exact: true })
  await editor.getByLabel('规则名称', { exact: true }).fill('网页正文清洗')
  await editor.getByRole('tab', { name: '参数覆盖', exact: true }).click()
  await editor.getByLabel(/处理参数覆盖/).fill('[]')
  await editor.getByRole('button', { name: '应用修改', exact: true }).click()
  await expect(editor.getByRole('alert')).toContainText('JSON 对象')
  await editor.getByLabel(/处理参数覆盖/).fill('{"governance_enabled":true}')
  await editor.getByRole('tab', { name: '匹配与处理', exact: true }).click()
  await editor.getByLabel('规则 ID', { exact: true }).fill('pdf-text')
  await editor.getByRole('button', { name: '应用修改', exact: true }).click()
  await expect(editor.getByRole('alert')).toContainText('ID 已存在')
  await editor.getByLabel('规则 ID', { exact: true }).fill('web-html')
  await editor.getByRole('tab', { name: '解析前预处理', exact: true }).click()
  await expect(editor.getByRole('checkbox', { name: /压缩连续空行/ })).toBeChecked()
  await policyShot(page, 'editor-preprocess')
  await editor.getByRole('button', { name: '应用修改', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(page.getByRole('button', { name: '编辑规则 网页正文清洗', exact: true })).toBeFocused()
  state.failSave = '策略写入被拒绝'
  await page.getByRole('button', { name: '保存策略', exact: true }).click()
  await expect(page.locator(workspace).getByRole('alert')).toContainText('修改已保留')
  await expect(table).toContainText('网页正文清洗')
  state.failSave = ''
  let release = () => {}
  state.gate = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await page.getByRole('button', { name: '重试保存', exact: true }).click()
    await expect(page.getByRole('button', { name: '保存策略', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: '新增规则', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: '返回数据集', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: '数据集操作', exact: true })).toBeDisabled()
    expect(state.writes).toHaveLength(2)
  } finally {
    release()
    state.gate = null
  }
  await expect(page.locator(workspace).getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '保存策略', exact: true })).toBeDisabled()
  expect(state.policy.rules![1].preprocess?.steps?.[1].params).toEqual({ max_blank_lines: 2 })
  expect(state.policy.rules![1].match?.filename_regex).toBe('(?i)article')
  await openPolicy(page)
  await expect(table).toContainText('网页正文清洗')
  expect(state.blocked).toEqual([])
  expect(state.errors).toEqual([])
})

test('templates, order, toggles, removal and discard edit one policy draft', async ({ page }) => {
  const state = await datasetPolicyFixture(page)
  await openPolicy(page)
  await page.getByRole('button', { name: '从模板添加', exact: true }).click()
  const templates = page.getByRole('dialog', { name: '从模板添加', exact: true })
  await policyShot(page, 'templates')
  await templates.getByRole('combobox', { name: '插入位置', exact: true }).click()
  await page.getByRole('option', { name: '添加到底部', exact: true }).click()
  await templates.getByRole('button', { name: '应用模板', exact: true }).click()
  const table = page.getByRole('table', { name: '入库规则', exact: true })
  await expect(table.getByRole('row')).toHaveCount(9)
  await page.getByRole('switch', { name: '启用规则 Markdown 与纯文本', exact: true }).check()
  await page.getByRole('button', { name: '规则操作 Office 文件', exact: true }).click()
  await page.getByRole('menuitem', { name: '上移一位', exact: true }).click()
  await expect(table.locator('tbody tr').nth(1)).toContainText('Office 文件')
  await page.getByRole('button', { name: '规则操作 网页正文', exact: true }).click()
  await page.getByRole('menuitem', { name: '移除规则', exact: true }).click()
  await expect(table.getByRole('row')).toHaveCount(8)
  expect(state.writes).toEqual([])
  await page.getByRole('button', { name: '返回数据集', exact: true }).click()
  const confirmation = page.getByRole('alertdialog', { name: '放弃未保存的修改？', exact: true })
  await expect(confirmation).toContainText('离开后')
  await confirmation.getByRole('button', { name: '继续编辑', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(policyRoute))
  await page.getByRole('button', { name: '放弃修改', exact: true }).click()
  await confirmation.getByRole('button', { name: '放弃修改', exact: true }).click()
  await expect(table.getByRole('row')).toHaveCount(5)
  await expect(page.getByRole('switch', { name: '启用规则 Markdown 与纯文本', exact: true })).not.toBeChecked()
  await page.getByRole('button', { name: '新增规则', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '新增规则', exact: true })
  await editor.getByLabel('规则名称', { exact: true }).fill('补充文档')
  await editor.getByRole('button', { name: '加入策略', exact: true }).click()
  await expect(table.locator('tbody tr').first()).toContainText('补充文档')
  await page.getByRole('button', { name: '保存策略', exact: true }).click()
  await expect(page.getByRole('button', { name: '保存策略', exact: true })).toBeDisabled()
  expect(state.policy.rules).toHaveLength(5)
  expect(state.writes).toHaveLength(1)
  expect(state.blocked).toEqual([])
  expect(state.errors).toEqual([])
})

test('preview uses saved policy, keeps failed file and shows real raw-clean differences', async ({ page }) => {
  const state = await datasetPolicyFixture(page)
  await openPolicy(page)
  await page.getByRole('switch', { name: '启用规则 Markdown 与纯文本', exact: true }).check()
  await page.getByRole('button', { name: '预览文件', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '文件预览', exact: true })
  await dialog
    .getByLabel('选择文件', { exact: true })
    .setInputFiles({ name: '产品手册.txt', mimeType: 'text/plain', buffer: Buffer.from('安装与使用说明。') })
  await expect(dialog).toContainText('先保存策略再预览')
  await expect(dialog.getByRole('button', { name: '生成预览', exact: true })).toBeDisabled()
  expect(state.previews).toEqual([])
  await dialog.getByRole('button', { name: '保存策略', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '生成预览', exact: true })).toBeEnabled()
  state.failPreview = '解析服务暂不可用'
  await dialog.getByRole('button', { name: '生成预览', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('文件已保留')
  expect(
    await dialog.getByLabel('选择文件', { exact: true }).evaluate((input: HTMLInputElement) => input.files?.[0]?.name),
  ).toBe('产品手册.txt')
  state.failPreview = ''
  await dialog.getByRole('button', { name: '生成预览', exact: true }).click()
  await expect(dialog).toContainText('命中：Markdown 与纯文本')
  await expect(dialog.getByRole('heading', { name: '解析后', exact: true })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: '治理后', exact: true })).toBeVisible()
  await policyShot(page, 'preview-compare')
  await dialog.getByRole('tab', { name: '文本差异', exact: true }).click()
  await expect(dialog).toContainText('-导航内容')
  expect(state.previews[0]).toContain(policyDatasetId)
  expect(state.previews[0]).toContain('产品手册.txt')
  await dialog
    .getByRole('button', { name: '关闭', exact: true })
    .and(dialog.getByText('关闭', { exact: true }))
    .click()
  await expect(page.getByRole('button', { name: '预览文件', exact: true })).toBeFocused()
  expect(state.blocked).toEqual([])
  expect(state.errors).toEqual([])
})

test('failed reads are distinct from empty rules and successful writes survive failed readback', async ({ page }) => {
  const state = await datasetPolicyFixture(page)
  state.failRead = true
  await openPolicy(page)
  await expect(page.locator(workspace).getByRole('alert')).toContainText('策略读取失败')
  await expect(page.getByRole('heading', { name: '还没有匹配规则', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '新增规则', exact: true })).toBeDisabled()
  state.failRead = false
  state.policy = { version: '1', rules: [] }
  await page.locator(workspace).getByRole('button', { name: '重新读取策略', exact: true }).click()
  await expect(page.getByRole('heading', { name: '还没有匹配规则', exact: true })).toBeVisible()
  await policyShot(page, 'empty-policy')
  await page.getByRole('button', { name: '新增规则', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '新增规则', exact: true })
  await editor.getByLabel('规则名称', { exact: true }).fill('文档规则')
  await editor.getByRole('button', { name: '加入策略', exact: true }).click()
  state.failReadAfterWrite = true
  await page.getByRole('button', { name: '保存策略', exact: true }).click()
  await expect(page.getByText('产品知识库的入库策略已保存', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '数据集操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '重新读取策略', exact: true }).click()
  await expect(page.locator(workspace).getByRole('alert')).toContainText('策略更新失败，保留上次数据')
  await expect(page.getByRole('table')).toContainText('文档规则')
  await expect(page.getByRole('button', { name: '重试保存', exact: true })).toHaveCount(0)
  state.failRead = false
  await page.locator(workspace).getByRole('button', { name: '重新读取策略', exact: true }).click()
  await expect(page.locator(workspace).getByRole('alert')).toHaveCount(0)
  expect(state.writes).toHaveLength(1)
  expect(state.errors).toEqual([])
})

test('dark, phone, template, long identities and error states retain usable controls', async ({ page }) => {
  const state = await datasetPolicyFixture(page, 'dark')
  await openPolicy(page)
  await policyShot(page, 'desktop-dark')
  state.policy.rules![0].name = '产品手册与复杂排版的 PDF 文件解析与清洗规则'
  await page.setViewportSize({ width: 390, height: 844 })
  await openPolicy(page)
  await policyShot(page, 'phone-dark')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: '编辑规则 产品手册与复杂排版的 PDF 文件解析与清洗规则', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑规则', exact: true })
  await expect(editor.getByLabel('规则名称', { exact: true })).toHaveValue(state.policy.rules![0].name)
  await policyShot(page, 'phone-editor')
  await editor.getByRole('tab', { name: '解析前预处理', exact: true }).click()
  await policyShot(page, 'phone-preprocess')
  await editor.getByRole('button', { name: '取消', exact: true }).click()
  await page.getByRole('button', { name: '从模板添加', exact: true }).click()
  await policyShot(page, 'phone-template')
  await page.keyboard.press('Escape')
  state.failStats = true
  await page.setViewportSize({ width: 320, height: 740 })
  await openPolicy(page)
  await policyShot(page, 'phone-320')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: '数据集操作', exact: true }).click()
  await page.getByRole('menuitem', { name: '入库概览', exact: true }).click()
  const overview = page.getByRole('dialog', { name: '入库概览', exact: true })
  await expect(overview.getByRole('alert')).toContainText('入库概览暂不可用')
  state.failStats = false
  await overview.getByRole('button', { name: '重新读取', exact: true }).click()
  await expect(overview).toContainText('1,240')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1600, height: 1000 })
  await openPolicy(page)
  fs.mkdirSync(policyEvidence, { recursive: true })
  const html = (await page.content())
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\b(href|src)="\/(?!\/)/g, '$1="http://127.0.0.1:3000/')
  fs.writeFileSync(path.join(policyEvidence, 'policy-rendered.html'), html)
  expect(state.writes).toEqual([])
  expect(state.previews).toEqual([])
  expect(state.blocked).toEqual([])
  expect(state.errors).toEqual([])
})
