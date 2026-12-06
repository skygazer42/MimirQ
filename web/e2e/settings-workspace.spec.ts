import { expect, test, type Locator, type Page } from '@playwright/test'
import type { BackendMetaDetails } from '@/lib/api/meta'
import { installCommonApiMocks } from './enterprise-quality-telemetry.helpers'

test('parser validation retains invalid numeric edits and focuses the field before saving', async ({ page }) => {
  const state = await fixture(page)
  await page.goto('/settings#sec-parsers')
  const opener = page.locator('#sec-parsers').getByRole('button', { name: 'Docling Serve', exact: true })
  await opener.click()
  const dialog = page.getByRole('dialog', { name: 'Docling Serve 解析服务配置', exact: true })
  const timeout = dialog.getByLabel('转换超时（秒）', { exact: true })
  await timeout.fill('0')
  await dialog.getByRole('button', { name: '保存配置', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(timeout).toHaveAttribute('aria-invalid', 'true')
  await expect(timeout).toBeFocused()
  await expect(dialog.getByRole('alert')).toBeVisible()
  expect(state.writes).toEqual([])
  await page.screenshot({ path: test.info().outputPath('parser-inline-validation.png'), animations: 'disabled' })
  await timeout.fill('601')
  await dialog.getByRole('button', { name: '保存配置', exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect.poll(() => state.saved.docling.request_timeout_sec).toBe(601)
  await expect(opener).toBeFocused()
})

const sections = [
  ['sec-status', '系统状态', '通用与状态'],
  ['sec-models', '模型接入', '通用与状态'],
  ['sec-flags', '功能开关', '通用与状态'],
  ['sec-navigation', '导航显示', '通用与状态'],
  ['sec-frontend', '处理偏好', '内容与检索'],
  ['sec-parsers', '解析服务', '内容与检索'],
  ['sec-rag', '检索与生成', '内容与检索'],
  ['sec-dify', 'Dify 外部知识库', '集成与运行'],
  ['sec-governance', '数据治理', '治理与规则'],
  ['sec-industry-rules', '行业规则', '治理与规则'],
  ['sec-observability', '监控与审计', '集成与运行'],
  ['sec-runtime', '运行控制', '集成与运行'],
] as const

for (const width of [1920, 390]) {
  test(`configured models lead the provider groups with responsive alternatives at ${width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 })
    const state = await fixture(page)
    Object.assign(state.saved.llm, {
      api_key: 'fixture-key',
      api_base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-plus',
    })
    Object.assign(state.saved.embedding, {
      api_key: 'fixture-key',
      api_base: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'text-embedding-v3',
    })
    await page.route('**/api/v1/settings/status', (route) =>
      route.fulfill({
        json: {
          database: { connected: true, message: 'connected' },
          milvus: { connected: false, message: '连接超时' },
          llm: { configured: true, model: 'qwen-plus' },
          embedding: { configured: true, model: 'text-embedding-v3' },
          parsers: {},
        },
      }),
    )
    await page.goto('/settings#tab-general')
    const status = page.getByLabel('核心服务与模型状态', { exact: true })
    await expect(status.getByText('已配置', { exact: true })).toHaveCount(2)
    await expect(status.getByText('已连接', { exact: true })).toHaveCount(1)
    await expect(status.getByText('未连接', { exact: true })).toHaveCount(1)
    for (const category of ['model', 'embedding']) {
      const group = page.locator(`[data-provider-category="${category}"]`)
      await expect(group.locator('button[data-configured]').first()).toHaveAttribute('data-configured', 'true')
      const configuredCard = group.locator('button[data-configured="true"]')
      await expect(configuredCard).toContainText(category === 'model' ? 'qwen-plus' : 'text-embedding-v3')
      await expect(configuredCard.locator('.bg-success')).toBeVisible()
      await expect(group.locator('button[data-configured="false"] .bg-destructive')).toHaveCount(0)
      await expect(configuredCard).not.toContainText('已配置 ·')
      const disclosure = group.getByRole('button', { name: /^其他可选服务商/ })
      if (width === 390) {
        await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
        await expect(group.locator('button[data-configured="false"]').first()).toBeHidden()
      } else {
        await expect(disclosure).toBeHidden()
        await expect(group.locator('button[data-configured="false"]').last()).toBeVisible()
      }
    }
    if (width === 390) {
      const group = page.locator('[data-provider-category="model"]')
      await group.getByRole('button', { name: /^其他可选服务商/ }).click()
      const search = group.getByRole('searchbox', { name: '搜索语言模型服务商', exact: true })
      await search.fill('OpenAI')
      await expect(group.locator('button[data-configured="false"]')).toHaveCount(1)
      await expect(group.locator('button[data-configured="false"]')).toContainText('OpenAI')
      await search.fill('不存在的服务商')
      await expect(group.getByRole('status')).toHaveText('没有匹配的服务商')
      await search.fill('')
      await expect(group.locator('button[data-configured="false"]')).toHaveCount(12)
    }
    await assertNoHorizontalOverflow(page, `模型配置与连通态 ${width}`)
    await page.screenshot({ path: testInfo.outputPath(`model-status-${width}.png`), fullPage: true })
    expect(state.writes).toEqual([])
  })
}

async function fixture(page: Page, theme: 'light' | 'dark' = 'light') {
  await installCommonApiMocks(page, { uploaded: false, parsingDocuments: [] })
  await page.addInitScript((theme) => {
    localStorage.setItem('theme', theme)
    localStorage.setItem('mimirq.surfaceTheme', 'ocean')
    localStorage.removeItem('mimirq.themeColor')
  }, theme)
  const state = {
    failRead: false,
    failSave: false,
    reads: 0,
    writes: [] as Record<string, unknown>[],
    saved: {
      llm: { api_key: '', api_base: '', model: '', temperature: 0.7, timeout: 60, max_retries: 1 },
      embedding: { provider: 'openai_compatible', model: '', api_base: '', api_key: '' },
      feature_flags: { kg_enabled: false },
      governance: { enabled: false, pii_anonymize: false, secrets_redact: false, quarantine_on_drop: false },
      rag: { retrieval_top_k: 5, similarity_threshold: 0.7, bm25_index_enabled: false },
      navigation: { user_visible_modules: [] },
      chat: { stream_heartbeat_sec: 10, stream_cancel_on_disconnect: true },
      mineru: {
        api_base: 'https://mineru.net/api/v4',
        api_token: '',
        local_server_url: 'http://127.0.0.1:30001',
        backend: 'pipeline',
        model_version: 'vlm',
        vl_server: '',
      },
      docling: {
        api_url: 'http://127.0.0.1:5001',
        api_key: '',
        request_timeout_sec: 600,
        health_timeout_sec: 5,
        http_trust_env: false,
        ocr_enabled: true,
      },
    },
  }
  await page.route('**/api/v1/pipeline/capabilities', (route) =>
    route.fulfill({
      json: {
        default_parser_backend: 'auto',
        default_chunk_strategy: 'langchain_recursive',
        pdf_backends: [
          { name: 'auto', available: true },
          { name: 'basic', available: true },
          { name: 'docling', available: true },
          { name: 'markitdown', available: true },
        ],
        chunk_strategies: [
          { name: 'langchain_recursive', available: true },
          { name: 'langchain_token', available: true },
          { name: 'pdf_layout', available: true },
        ],
      },
    }),
  )
  await page.route('**/api/v1/meta/details', (route) =>
    route.fulfill({
      json: {
        name: 'Ragvia API',
        api_version: 'ui95-e2e',
        build: { sha: 'ui95e2e' },
        time: '2026-11-23T00:00:00Z',
        features: {
          auth_mode: 'header',
          vector_backend: 'memory',
          kg_enabled: false,
          task_queue_enabled: false,
          embedding_cache_enabled: false,
          minio_enabled: false,
          use_langgraph_pipeline: false,
          gzip_enabled: false,
          rate_limit_enabled: false,
          cors_origins: [],
        },
        runtime: { python: '3.12', platform: 'isolated-ui-test' },
      } satisfies BackendMetaDetails,
    }),
  )
  await page.route('**/api/v1/industry-rules/rulesets', (route) =>
    route.fulfill({
      json: {
        schema: 'ragvia.industry_rules.v1',
        count: 0,
        rulesets: [],
      },
    }),
  )
  await page.route('**/api/v1/rbac/members**', (route) => route.fulfill({ json: { total: 0, items: [] } }))
  await page.route('**/api/v1/rbac/me', (route) =>
    route.fulfill({
      json: {
        tenant_id: '00000000-0000-0000-0000-000000000000',
        account_id: 'settings-review',
        role: 'owner',
        permissions: ['settings.read', 'settings.write', 'observability.read', 'audit.read'],
        is_active: true,
        is_current: true,
      },
    }),
  )
  await page.route('**/api/v1/settings', async (route) => {
    if (route.request().method() === 'GET') {
      state.reads++
      return route.fulfill({
        status: state.failRead ? 503 : 200,
        json: state.failRead ? { detail: '设置读取暂不可用' } : state.saved,
      })
    }
    if (route.request().method() === 'PUT') {
      const patch = route.request().postDataJSON() as Record<string, unknown>
      state.writes.push(patch)
      if (state.failSave) return route.fulfill({ status: 503, json: { detail: '设置保存暂不可用' } })
      state.saved = { ...state.saved, ...structuredClone(patch) }
      return route.fulfill({ json: { success: true, message: '已保存', updated_keys: Object.keys(patch) } })
    }
    return route.fallback()
  })
  return state
}

async function selectSection(page: Page, id: string, label: string) {
  const category = sections.find(([sectionId]) => sectionId === id)![2]
  const tab = page
    .getByRole('tablist', { name: '设置分组', exact: true })
    .getByRole('tab', { name: category, exact: true })
  const changedCategory = (await tab.getAttribute('aria-selected')) !== 'true'
  await tab.click()
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  const heading = page.locator(`#${id}`).getByRole('heading', { level: 2, name: label, exact: true })
  await heading.scrollIntoViewIfNeeded()
  await expect(heading).toBeVisible()
  if (changedCategory) await expect(page).toHaveURL(new RegExp(`#${await tab.getAttribute('id')}$`))
}
async function assertNoHorizontalOverflow(page: Page, label: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label).toBe(true)
  expect(
    await page
      .locator('[data-settings-section]:visible')
      .evaluateAll((elements) =>
        elements.filter((element) => element.scrollWidth > element.clientWidth + 1).map((element) => element.id),
      ),
    label,
  ).toEqual([])
}
async function shot(page: Page, name: string) {
  await expect
    .poll(() =>
      page.evaluate(() =>
        Array.from(document.images)
          .filter((image) => {
            const rect = image.getBoundingClientRect()
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              rect.top < innerHeight &&
              rect.bottom > 0 &&
              rect.left < innerWidth &&
              rect.right > 0 &&
              (!image.complete || image.naturalWidth === 0)
            )
          })
          .map((image) => image.getAttribute('src')),
      ),
    )
    .toEqual([])
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' })
}

async function ruleFixture(page: Page) {
  const state = {
    writes: [] as { section: string; payload: Record<string, unknown> }[],
    ruleset: {
      name: 'industrial_control',
      glossary_count: 3,
      pattern_count: 1,
      intent_count: 1,
      glossary: { PLC: ['可编程逻辑控制器'], HMI: ['人机界面'], '485': ['RS-485', '串行通信'] },
      patterns: [{ markers: ['通信异常'], followup: '请提供设备型号与报警码', enabled: true, weight: 0 }],
      intents: [{ name: '故障诊断', keywords: ['故障', '排查'], route: 'default', threshold: 0 }],
    } as Record<string, unknown>,
  }
  await page.route('**/api/v1/industry-rules/rulesets', (route) =>
    route.fulfill({
      json: {
        schema: 'mimirq.industry_rules_index.v1',
        count: 1,
        rulesets: [
          {
            name: state.ruleset.name,
            glossary_count: state.ruleset.glossary_count,
            pattern_count: state.ruleset.pattern_count,
            intent_count: state.ruleset.intent_count,
          },
        ],
      },
    }),
  )
  await page.route('**/api/v1/industry-rules/rulesets/industrial_control', (route) =>
    route.fulfill({
      json: {
        schema: 'mimirq.industry_rules_ruleset.v1',
        ruleset: state.ruleset,
      },
    }),
  )
  await page.route('**/api/v1/industry-rules/rulesets/industrial_control/*', (route) => {
    const section = new URL(route.request().url()).pathname.split('/').at(-1)!
    const payload = route.request().postDataJSON() as Record<string, unknown>
    state.writes.push({ section, payload })
    state.ruleset = { ...state.ruleset, ...payload }
    return route.fulfill({
      json: { schema: 'mimirq.industry_rules_update.v1', ruleset: 'industrial_control', section, updated_count: 1 },
    })
  })
  return state
}

for (const width of [1920, 390]) {
  test(`settings keeps zero states quiet and shows populated counts at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 })
    await fixture(page)
    const rules = await ruleFixture(page)
    Object.assign(rules.ruleset, { pattern_count: 0, intent_count: 0, patterns: [], intents: [] })
    await page.route('**/api/v1/datasets/?*', (route) =>
      route.fulfill({
        json: {
          items: [{ id: 'dataset-product', name: '产品文档知识库', tenant_id: 'test', permission: 'all' }],
          total: 1,
        },
      }),
    )
    await page.goto('/settings#tab-general')
    await expect(page.locator('#sec-models').getByRole('heading', { name: '语言模型', exact: true })).toBeVisible()
    await expect(page.locator('#sec-models').getByText(/^0\s*\/\s*\d+$/)).toHaveCount(0)
    await selectSection(page, 'sec-dify', 'Dify 外部知识库')
    const dify = page.locator('#sec-dify')
    const dataset = dify.getByRole('checkbox', { name: '产品文档知识库', exact: true })
    await expect(dataset).toBeVisible()
    await expect(dify.getByRole('heading', { name: '已有绑定', exact: true })).toHaveCount(0)
    await expect(dify.getByText('尚未创建绑定', { exact: true })).toHaveCount(0)
    await expect(dify.getByText('已选 0 项', { exact: true })).toHaveCount(0)
    await expect(dify.getByRole('button', { name: '生成绑定', exact: true })).toBeDisabled()
    await shot(page, `quiet-dify-${width}`)
    await dataset.check()
    await expect(dify.getByText('已选 1 项', { exact: true })).toBeVisible()
    await dify.getByRole('textbox', { name: 'knowledge_id', exact: true }).fill('kb_quiet')
    await dify.getByRole('button', { name: '生成绑定', exact: true }).click()
    await expect(dify.getByRole('heading', { name: '已有绑定', exact: true })).toBeVisible()
    await dify.getByRole('button', { name: '删除 kb_quiet 绑定', exact: true }).click()
    await expect(dify.getByRole('heading', { name: '已有绑定', exact: true })).toHaveCount(0)
    await dataset.uncheck()
    await expect(dify.getByText('已选 0 项', { exact: true })).toHaveCount(0)

    await selectSection(page, 'sec-industry-rules', '行业规则')
    const industry = page.locator('#sec-industry-rules')
    const glossary = industry.getByRole('tab', { name: /^术语词库/ })
    await expect(glossary).toBeVisible()
    await expect(glossary.locator('[data-rule-count]')).toHaveText('3')
    await expect(industry.getByText('使用已保存的术语词库。', { exact: true })).toHaveCount(0)
    await expect(industry.getByText('先保存术语词库，再测试。', { exact: true })).toHaveCount(0)
    for (const [title, message] of [
      ['匹配规则', '暂无匹配规则'],
      ['意图规则', '暂无意图规则'],
    ] as const) {
      const tab = industry.getByRole('tab', { name: title, exact: true })
      await expect(tab.locator('[data-rule-count]')).toHaveCount(0)
      await tab.click()
      await expect(industry.getByText(message, { exact: true })).toBeVisible()
      await industry.getByRole('searchbox', { name: `搜索${title}`, exact: true }).fill('missing')
      await expect(industry.getByText('没有找到符合条件的规则。', { exact: true })).toBeVisible()
    }
    await industry.getByRole('searchbox', { name: '搜索意图规则', exact: true }).fill('')
    await assertNoHorizontalOverflow(page, `克制零态 ${width}`)
    await shot(page, `quiet-industry-${width}`)
  })

  test(`focused settings operations preserve layout, drafts and focus at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 })
    const state = await fixture(page)
    const rules = await ruleFixture(page)
    await page.goto('/settings#tab-pipeline')
    const advanced = page.getByRole('button', { name: /管线高级选项/ })
    await expect(advanced).toBeVisible()
    const before = await page.locator('#sec-frontend').evaluate((element) => element.getBoundingClientRect().height)
    await advanced.click()
    const pipeline = page.getByRole('dialog', { name: '管线高级选项', exact: true })
    await expect(pipeline).toBeVisible()
    const customPipeline = pipeline.getByRole('switch', { name: '切换自定义管线', exact: true })
    await expect(customPipeline).toBeVisible()
    expect(
      await page.locator('#sec-frontend').evaluate((element) => element.getBoundingClientRect().height),
    ).toBeCloseTo(before, 2)
    await customPipeline.click()
    await expect(customPipeline).toHaveAttribute('aria-checked', 'true')
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('mimirq_pipeline_options')!).enabled))
      .toBe(true)
    await pipeline.getByRole('button', { name: '完成', exact: true }).click()
    await expect(advanced).toBeFocused()
    await advanced.click()
    await page.keyboard.press('Escape')
    await expect(pipeline).toHaveCount(0)
    await expect(advanced).toBeFocused()
    await advanced.click()
    await page.mouse.click(4, 4)
    await expect(pipeline).toHaveCount(0)
    await expect(advanced).toBeFocused()

    await page.reload()
    await advanced.click()
    await expect(customPipeline).toHaveAttribute('aria-checked', 'true')
    await pipeline.getByRole('button', { name: '完成', exact: true }).click()

    await page.getByRole('tab', { name: '治理与规则', exact: true }).click()
    const rtbfTrigger = page.getByRole('button', { name: '删除个人数据 (RTBF)', exact: true })
    await rtbfTrigger.click()
    const rtbf = page.getByRole('dialog', { name: '删除个人数据 (RTBF)', exact: true })
    await expect(rtbf.getByRole('button', { name: '开始安全预演', exact: true })).toBeEnabled()
    await page.keyboard.press('Escape')
    await expect(rtbfTrigger).toBeFocused()
    const presetTrigger = page.getByRole('button', { name: '切块预设删除', exact: true })
    await presetTrigger.click()
    const preset = page.getByRole('dialog', { name: '切块预设删除', exact: true })
    await preset.getByLabel('切块预设 ID', { exact: true }).fill('fixture-preset')
    await preset.getByRole('button', { name: '删除切块预设', exact: true }).click()
    const confirmation = page.getByRole('alertdialog')
    await expect(confirmation).toContainText('fixture-preset')
    await confirmation.getByRole('button', { name: '返回', exact: true }).click()
    await preset.getByRole('button', { name: '取消', exact: true }).click()
    await expect(presetTrigger).toBeFocused()

    const industry = page.locator('#sec-industry-rules')
    const jsonTrigger = industry.getByRole('button', { name: 'JSON 编辑', exact: true })
    await jsonTrigger.click()
    const json = page.getByRole('dialog', { name: '术语词库 JSON 编辑', exact: true })
    const editor = json.getByLabel('术语词库 JSON', { exact: true })
    await editor.fill('{"cancelled":["discard"]}')
    await json.getByRole('button', { name: '取消', exact: true }).click()
    await expect(jsonTrigger).toBeFocused()
    await expect(industry.getByRole('textbox', { name: '术语 / 缩写', exact: true }).first()).toHaveValue('485')
    await jsonTrigger.click()
    await editor.fill('{broken')
    await expect(editor).toHaveAttribute('aria-invalid', 'true')
    await expect(json.getByRole('button', { name: '应用更改', exact: true })).toBeDisabled()
    await editor.fill('{"PLC":["控制器"]}')
    await json.getByRole('button', { name: '应用更改', exact: true }).click()
    await expect(jsonTrigger).toBeFocused()
    expect(rules.writes).toEqual([])
    await expect(industry.getByRole('status')).toContainText('有未保存的修改')
    await industry.getByRole('button', { name: '保存词库', exact: true }).click()
    await expect.poll(() => rules.writes).toEqual([{ section: 'glossary', payload: { glossary: { PLC: ['控制器'] } } }])
    await expect(industry.getByRole('button', { name: '保存词库', exact: true })).toBeDisabled()
    await page.reload()
    await expect(industry.getByRole('textbox', { name: '术语 / 缩写', exact: true })).toHaveValue('PLC')
    await assertNoHorizontalOverflow(page, '聚焦设置弹窗')
    expect(state.writes).toEqual([])
  })
}

test('RTBF preview keeps its dialog locked until the isolated result arrives', async ({ page }) => {
  await fixture(page)
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  const requests: Record<string, unknown>[] = []
  await page.route('**/api/v1/rtbf/request', async (route) => {
    const payload = route.request().postDataJSON() as Record<string, unknown>
    requests.push(payload)
    await pending
    await route.fulfill({
      json: {
        schema: 'mimirq.rtbf_cascade.v1',
        subject_account_id: payload.subject_account_id,
        dry_run: true,
        eligible: 3,
        deleted: 0,
        errors: 0,
        cache_invalidations: 0,
      },
    })
  })
  await page.goto('/settings#tab-governance')
  const trigger = page.getByRole('button', { name: '删除个人数据 (RTBF)', exact: true })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: '删除个人数据 (RTBF)', exact: true })
  await dialog.getByRole('button', { name: '开始安全预演', exact: true }).click()
  await expect.poll(() => requests.length).toBe(1)
  expect(requests[0]).toMatchObject({ subject_account_id: 'settings-review', dry_run: true })
  await expect(dialog.getByLabel('指定账号 ID', { exact: true })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: '取消', exact: true })).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.mouse.click(4, 4)
  await expect(dialog).toBeVisible()
  release()
  await expect(dialog.getByTestId('rtbf-result-summary')).toContainText('命中 3 个候选文档，未执行删除')
  await dialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(trigger).toBeFocused()
})

test('general and pipeline keep their complete desktop content above the fold', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  const state = await fixture(page)
  await page.goto('/settings')
  await expect(page.locator('#sec-models')).toBeVisible()
  await expect(page.getByLabel('核心服务与模型状态', { exact: true })).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })

  const statusHeight = await page.locator('#sec-status').evaluate((element) => element.getBoundingClientRect().height)
  expect(statusHeight).toBeGreaterThanOrEqual(44)
  expect(statusHeight).toBeLessThanOrEqual(56)
  const coreWidth = await page
    .getByLabel('核心服务与模型状态', { exact: true })
    .evaluate((element) => element.getBoundingClientRect().width)
  expect(coreWidth).toBeLessThan(800)
  await expect(page.locator('#sec-models button[data-configured]')).toHaveCount(16)
  await expect(page.getByRole('button', { name: '配置重排服务', exact: true })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('switch', { name: '普通用户显示数据报告导出', exact: true })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('switch', { name: '普通用户显示提示词', exact: true })).toBeInViewport({ ratio: 1 })

  for (const label of ['通用与状态', '内容与检索']) {
    await page.getByRole('tab', { name: label, exact: true }).click()
    await assertNoHorizontalOverflow(page, label)
    const belowFold = await page
      .locator('[data-settings-section]:visible')
      .evaluateAll((elements) =>
        Math.max(0, ...elements.map((element) => element.getBoundingClientRect().bottom - innerHeight)),
      )
    expect(belowFold, label).toBe(0)
  }
  const preferencesHeight = await page
    .locator('#sec-frontend')
    .evaluate((element) => element.getBoundingClientRect().height)
  expect(preferencesHeight).toBeGreaterThanOrEqual(105)
  expect(preferencesHeight).toBeLessThanOrEqual(120)
  expect(state.writes).toEqual([])
})

test('operations keeps a complete desktop ledger and readable phone parameters', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  const state = await fixture(page)
  Object.assign(state.saved, {
    dify_external_knowledge: {
      enabled: true,
      api_keys: '',
      account_id: 'system:dify',
      top_k_max: 50,
      endpoint_path: '/api/v1/integrations/dify/retrieval',
      knowledge_map_json: JSON.stringify({ kb_product: ['dataset-product'], kb_operations: ['dataset-operations'] }),
    },
    cache: {
      upload_dedup_enabled: false,
      chat_response_cache_enabled: true,
      chat_response_cache_ttl_sec: 300,
      chat_response_cache_max_value_bytes: 200000,
      chat_response_cache_require_empty_history: true,
    },
    observability: { tool_call_log_enabled: false, agent_log_enabled: false, metrics_log_enabled: false },
  })
  await page.route('**/api/v1/datasets/?*', (route) =>
    route.fulfill({
      json: {
        items: [
          { id: 'dataset-product', name: '产品文档知识库', tenant_id: 'test', permission: 'all' },
          { id: 'dataset-operations', name: '运营资料库', tenant_id: 'test', permission: 'all' },
        ],
        total: 2,
      },
    }),
  )
  await page.goto('/settings#tab-operations')
  await expect(page.locator('#dify-api-key')).toBeVisible()
  await expect(page.getByRole('button', { name: '删除 kb_product 绑定', exact: true })).toBeVisible()
  await expect(page.getByLabel('缓存时长（秒）', { exact: true })).toHaveValue('300')
  for (const label of ['切换工具调用记录', '切换工作流运行记录', '切换 RAG 过程指标记录']) {
    await expect(page.getByRole('switch', { name: label, exact: true })).toBeInViewport({ ratio: 1 })
  }
  const belowFold = await page
    .locator('[data-settings-section]:visible')
    .evaluateAll((elements) =>
      Math.max(0, ...elements.map((element) => element.getBoundingClientRect().bottom - innerHeight)),
    )
  expect(belowFold).toBe(0)
  const apiKey = (await page.locator('#dify-api-key').boundingBox())!
  const account = (await page.locator('#dify-account').boundingBox())!
  const limit = (await page.locator('#dify-top-k').boundingBox())!
  expect(account.x).toBe(apiKey.x)
  expect(account.y).toBe(limit.y)
  expect(limit.x).toBeGreaterThan(account.x + account.width)
  const row = page.locator('#sec-runtime h3').filter({ hasText: '上传去重' })
  const heartbeat = page.getByLabel('心跳间隔', { exact: true })
  expect((await row.boundingBox())!.x).toBeLessThan((await heartbeat.boundingBox())!.x)
  await assertNoHorizontalOverflow(page, '集成与运行台账')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#sec-runtime').scrollIntoViewIfNeeded()
  const clippedValues = await page.locator('#sec-runtime input[type="number"]').evaluateAll((inputs) => {
    const context = document.createElement('canvas').getContext('2d')!
    return inputs.flatMap((element) => {
      const input = element as HTMLInputElement
      const style = getComputedStyle(input)
      context.font = style.fontSize + ' ' + style.fontFamily
      const required = context.measureText(input.value).width
      const available = input.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
      return required > available + 1 ? [input.value] : []
    })
  })
  expect(clippedValues).toEqual([])
  await assertNoHorizontalOverflow(page, '手机运行参数')
  expect(state.writes).toEqual([])
})

test('settings keeps all sections reachable and reads saved retrieval values back', async ({ page }) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const state = await fixture(page)
  await page.goto('/settings')
  await expect(page.locator('#sec-models')).toBeVisible({ timeout: 60000 })
  await expect(page.getByRole('tablist', { name: '设置分组', exact: true }).locator('..')).toHaveCSS('height', '52px')
  await shot(page, 'preferences-desktop')
  for (const [id, label] of sections) {
    await selectSection(page, id, label)
    if (id === 'sec-status') await expect(page.getByText('ui95-e2e', { exact: true })).toBeVisible()
    await assertNoHorizontalOverflow(page, label)
    await shot(page, id)
  }
  await selectSection(page, 'sec-models', '模型接入')
  await page.locator('#sec-models').getByRole('button', { name: '配置重排服务', exact: true }).click()
  await expect(page).toHaveURL(/#sec-rag$/)
  await expect(page.locator('#tab-pipeline')).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('#sec-rag-title')).toBeFocused()
  await expect(page.getByRole('button', { name: '重试保存', exact: true })).toHaveCount(0)
  await selectSection(page, 'sec-models', '模型接入')
  await page
    .locator('#sec-models')
    .getByRole('button', { name: /OpenAI/ })
    .first()
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await shot(page, 'model-dialog-desktop')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await selectSection(page, 'sec-rag', '检索与生成')
  const slider = page.getByRole('slider', { name: '召回 Top K', exact: true })
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => state.saved.rag.retrieval_top_k).toBe(6)
  await expect.poll(() => state.reads).toBeGreaterThan(1)
  await page.reload()
  await expect(slider).toHaveValue('6')
  await expect(page.locator('#sec-rag')).toBeVisible()
})

test('RAG inline help uses the shared tooltip without moving the settings form', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await fixture(page)
  await page.goto('/settings#tab-pipeline')
  await selectSection(page, 'sec-rag', '检索与生成')
  const section = page.locator('#sec-rag')
  const trigger = section.getByRole('button', { name: 'BM25 检索模式说明', exact: true })
  const initialBounds = await section.boundingBox()
  await trigger.hover()
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  const tooltip = page.getByRole('tooltip').filter({ hasText: '对应 hybrid / keyword 模式' })
  await expect(tooltip).toBeVisible({ timeout: 1500 })
  expect(await section.boundingBox()).toEqual(initialBounds)
  await shot(page, 'rag-inline-help-desktop')
  await page.keyboard.press('Escape')
  await expect(tooltip).toHaveCount(0)
  await trigger.focus()
  await expect(tooltip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})

test.describe('touch RAG inline help', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('opens a collision-aware popover on tap', async ({ page }) => {
    await fixture(page)
    await page.goto('/settings#tab-pipeline')
    await selectSection(page, 'sec-rag', '检索与生成')
    const trigger = page.getByRole('button', { name: 'BM25 检索模式说明', exact: true })
    await trigger.tap()
    const help = page.getByText(/对应 hybrid \/ keyword 模式/)
    await expect(help).toBeVisible()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    const bounds = await help.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(16)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(374)
    await shot(page, 'rag-inline-help-touch')
  })
})

test('phone settings retains failed edits and retries while model dialog actions stay reachable', async ({ page }) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 390, height: 844 })
  const state = await fixture(page)
  state.failRead = true
  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: '首次读取设置失败', exact: true })).toBeVisible({ timeout: 60000 })
  await shot(page, 'read-error-phone')
  state.failRead = false
  await page.getByRole('button', { name: '重新读取设置', exact: true }).click()
  await expect(page.locator('#sec-models')).toBeVisible()
  await shot(page, 'preferences-phone')
  const title = await page.getByRole('heading', { name: '系统设置', level: 1, exact: true }).boundingBox()
  const menu = await page.locator('button[aria-controls="mimirq-sidebar"][aria-expanded="false"]').boundingBox()
  expect(menu!.x + menu!.width).toBeLessThanOrEqual(title!.x)
  for (const [id, label] of sections) {
    await selectSection(page, id, label)
    await assertNoHorizontalOverflow(page, label)
  }
  await selectSection(page, 'sec-rag', '检索与生成')
  state.failSave = true
  const slider = page.getByRole('slider', { name: '召回 Top K', exact: true })
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  const retry = page.getByRole('button', { name: '重试保存', exact: true })
  await expect(retry).toBeVisible()
  await expect(page.getByRole('heading', { name: '设置未保存', exact: true })).toBeVisible()
  await expect(page.getByText('设置保存暂不可用', { exact: true })).toBeVisible()
  await expect(slider).toHaveValue('6')
  expect(state.saved.rag.retrieval_top_k).toBe(5)
  await shot(page, 'save-error-phone')
  state.failSave = false
  await retry.click()
  await expect.poll(() => state.saved.rag.retrieval_top_k).toBe(6)
  await expect(retry).toHaveCount(0)
  await page.reload()
  await expect(slider).toHaveValue('6')
  await selectSection(page, 'sec-models', '模型接入')
  await page
    .locator('#sec-models')
    .getByRole('button', { name: /OpenAI/ })
    .first()
    .click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: '高级设置', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 620 })
  await dialog.evaluate(async (element) => {
    await Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished))
  })
  const temperature = dialog.getByRole('spinbutton', { name: 'Temperature', exact: true })
  await temperature.scrollIntoViewIfNeeded()
  await expect(dialog.getByRole('heading', { name: '配置 OpenAI', exact: true })).toBeInViewport()
  expect(
    await temperature.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
  ).toBeGreaterThanOrEqual(16)
  const save = await dialog.getByRole('button', { name: '保存配置', exact: true }).boundingBox()
  expect(save!.y).toBeGreaterThanOrEqual(0)
  expect(save!.y + save!.height).toBeLessThanOrEqual(620)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  await shot(page, 'model-dialog-phone')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('settings sections remain readable in a narrow dark workspace', async ({ page }) => {
  test.setTimeout(180000)
  await page.setViewportSize({ width: 1120, height: 850 })
  await fixture(page, 'dark')
  await page.goto('/settings')
  await expect(page.locator('#sec-models')).toBeVisible({ timeout: 60000 })
  await expect(page.locator('html')).toHaveClass(/dark/)
  await shot(page, 'preferences-dark')
  for (const [id, label] of sections) {
    await selectSection(page, id, label)
    await assertNoHorizontalOverflow(page, label)
  }
  await shot(page, 'runtime-dark')
})

test('settings search filters across categories and keeps the mounted preference editor', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await fixture(page)
  await page.goto('/settings')
  const tabs = page.getByRole('tablist', { name: '设置分组', exact: true })
  await expect(tabs.getByRole('tab')).toHaveCount(4)
  await expect(page.locator('[data-settings-section]:visible')).toHaveCount(4)
  await tabs.getByRole('tab', { name: '内容与检索', exact: true }).click()
  await expect(page.locator('[data-settings-section]:visible')).toHaveCount(3)
  await page.getByRole('button', { name: '选择切块策略', exact: true }).click()
  const chunkListbox = page.getByRole('listbox', { name: '切块策略', exact: true })
  await expect(chunkListbox).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(chunkListbox).toHaveCount(0)
  const search = page.getByRole('searchbox', { name: '搜索设置项', exact: true })
  await search.fill('重排')
  await expect(page.locator('[data-settings-section]:visible')).toHaveCount(2)
  await expect(page.locator('#sec-models')).toBeVisible()
  await expect(page.locator('#sec-rag')).toBeVisible()
  await assertNoHorizontalOverflow(page, '跨分组搜索')
  await shot(page, 'search-desktop')
  await search.fill('Docling')
  await expect(page.locator('#sec-frontend')).toBeVisible()
  await expect(page.locator('#sec-parsers')).toBeVisible()
  await search.fill('术语')
  await expect(page.locator('#sec-industry-rules')).toBeVisible()
  await expect(page.locator('#sec-frontend')).toBeHidden()
  await search.fill('no matching setting')
  await expect(page.getByText('未找到匹配的设置项', { exact: true })).toBeVisible()
  await page.locator('[data-page-scroll-container]').getByRole('button', { name: '清空搜索', exact: true }).click()
  await expect(search).toHaveValue('')
  await expect(page.getByRole('button', { name: '选择切块策略', exact: true })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await search.fill('重排')
  await expect(page.locator('#sec-models')).toBeVisible()
  await expect(page.locator('#sec-rag')).toBeVisible()
  await assertNoHorizontalOverflow(page, '手机跨分组搜索')
  await shot(page, 'search-phone')
  await search.locator('..').getByRole('button', { name: '清空搜索', exact: true }).click()
  await expect(search).toHaveValue('')
  await search.fill('OpenAI')
  await tabs.getByRole('tab', { name: '治理与规则', exact: true }).click()
  await expect(search).toHaveValue('')
  await expect(page.locator('#sec-governance')).toBeVisible()
  await expect(page.locator('#sec-industry-rules')).toBeVisible()
})

test('settings search and mounted provider credentials use separate autofill scopes', async ({ page }) => {
  await fixture(page)
  await page.goto('/settings')
  await expect(page.locator('#sec-models')).toBeVisible()
  const search = page.locator('input[name="settings-search-query"]')
  await expect(search).toHaveAttribute('autocomplete', 'off')
  await expect(page.locator('form[role="search"][autocomplete="off"] input')).toHaveAttribute(
    'name',
    'settings-search-query',
  )

  const assertCredentialScope = async (key: Locator) => {
    await expect(key).toHaveAttribute('autocomplete', 'new-password')
    expect(
      await key.evaluate((input: HTMLInputElement) => {
        const query = document.querySelector<HTMLInputElement>('input[name="settings-search-query"]')!
        return (
          input.form !== null &&
          input.form === input.closest('form[autocomplete="off"]') &&
          query.form !== null &&
          input.form !== query.form &&
          input.form.parentElement!.closest('form') === null
        )
      }),
    ).toBe(true)
  }

  await expect(page.locator('#sec-dify')).toBeHidden()
  await assertCredentialScope(page.locator('#dify-api-key'))
  await page
    .locator('#sec-models')
    .getByRole('button', { name: /OpenAI/ })
    .first()
    .click()
  const model = page.getByRole('dialog', { name: '配置 OpenAI', exact: true })
  const modelKey = model.locator('input[name="provider-api-key"]')
  await assertCredentialScope(modelKey)
  await model.getByRole('button', { name: '显示 API Key', exact: true }).click()
  await expect(modelKey).toHaveAttribute('type', 'text')
  await assertCredentialScope(modelKey)
  await expect(search).toHaveValue('')
  await page.keyboard.press('Escape')

  await selectSection(page, 'sec-parsers', '解析服务')
  for (const [name, label] of [
    ['MinerU', '在线 API 令牌'],
    ['Docling Serve', 'API Key（可选）'],
    ['TextIn xParse', 'Secret Code'],
  ]) {
    await page.locator('#sec-parsers').getByRole('button', { name, exact: true }).click()
    const dialog = page.getByRole('dialog')
    if (name === 'MinerU') await dialog.getByRole('button', { name: '在线 API', exact: true }).click()
    const key = dialog.getByLabel(label, { exact: true })
    await assertCredentialScope(key)
    if (name === 'MinerU') {
      await dialog.getByRole('button', { name: '显示在线 API 令牌', exact: true }).click()
      await expect(key).toHaveAttribute('type', 'text')
      await assertCredentialScope(key)
    }
    await expect(search).toHaveValue('')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  await expect(page.getByText('未找到匹配的设置项', { exact: true })).toHaveCount(0)
})

test('settings preserves saved values when readback fails and recovers without losing the editor', async ({ page }) => {
  const state = await fixture(page)
  await page.goto('/settings#sec-rag')
  const slider = page.getByRole('slider', { name: '召回 Top K', exact: true })
  await expect(slider).toHaveValue('5')
  state.failRead = true
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', { name: '设置同步异常', exact: true })).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: '配置已保存，读取最新配置失败' })).toBeVisible()
  await expect(slider).toHaveValue('6')
  expect(state.saved.rag.retrieval_top_k).toBe(6)
  await shot(page, 'readback-error-desktop')
  state.failRead = false
  await page.getByRole('button', { name: '重新读取设置', exact: true }).click()
  await expect(page.getByRole('heading', { name: '设置同步异常', exact: true })).toHaveCount(0)
  await expect(slider).toHaveValue('6')
  await page.reload()
  await expect(slider).toHaveValue('6')
})

for (const view of [
  { width: 1440, height: 900, theme: 'light' as const },
  { width: 390, height: 844, theme: 'dark' as const },
]) {
  test(`unavailable pipeline options never look selected on hover at ${view.width}`, async ({ page }) => {
    await page.setViewportSize({ width: view.width, height: view.height })
    const state = await fixture(page, view.theme)
    await page.goto('/settings#sec-frontend')
    const trigger = page.getByRole('button', { name: '选择解析方式', exact: true })
    await expect(trigger).toBeEnabled({ timeout: 60000 })
    await trigger.click()
    const choices = page.getByRole('listbox', { name: '解析方式', exact: true })
    await expect(choices).toBeVisible()
    await choices.locator('summary').click()
    const unavailable = choices.locator('button[data-disabled="true"]').filter({ hasText: 'PaddleOCR-VL' })
    await expect(unavailable).toBeVisible()
    await expect(unavailable).toBeDisabled()
    await expect(unavailable).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await unavailable.hover()
    await expect(unavailable).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(unavailable).toHaveCSS('cursor', 'not-allowed')
    const selected = choices.locator('button[data-selected="true"]')
    await expect(selected).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(selected).toHaveAttribute('aria-selected', 'true')
    expect(await unavailable.locator('svg[data-platform-icon="check"]').count()).toBe(0)
    await page.screenshot({ path: test.info().outputPath('wave-d-settings-disabled.png'), animations: 'disabled' })
    expect(state.writes).toEqual([])
  })
}

for (const width of [1920, 390]) {
  test(`parser dialogs stage, discard and save real fields with focus return at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 })
    const state = await fixture(page)
    await page.goto('/settings#tab-pipeline')
    const directory = page.locator('#sec-parsers')
    const mineru = directory.getByRole('button', { name: 'MinerU', exact: true })
    await expect(mineru).toBeVisible()
    await expect(directory.locator('button[data-parser]')).toHaveCount(7)
    await expect(directory.locator('details, input')).toHaveCount(0)
    expect(
      await directory
        .getByText(/未配置|未设置/)
        .evaluateAll((elements) => elements.filter((element) => !element.classList.contains('sr-only')).length),
    ).toBe(0)
    await expect(mineru.locator('[data-configuration-dot]')).toHaveCount(1)
    await expect(mineru).toContainText('http://127.0.0.1:30001')
    await mineru.click()
    const dialog = page.getByRole('dialog', { name: 'MinerU 解析服务配置', exact: true })
    await expect(dialog.getByLabel('VLM 模型服务地址', { exact: true })).toHaveCount(0)
    await dialog.getByLabel('本地 MinerU API 地址', { exact: true }).fill('http://draft:30001')
    await expect(dialog.getByRole('combobox', { name: '本地后端模式', exact: true })).toHaveCSS('border-radius', '8px')
    await dialog.getByRole('combobox', { name: '本地后端模式', exact: true }).click()
    await expect(page.getByRole('listbox')).toHaveCSS('border-radius', '12px')
    if (width === 390) {
      await expect
        .poll(async () => (await page.getByRole('option', { name: 'VLM HTTP', exact: true }).boundingBox())!.height)
        .toBeGreaterThanOrEqual(44)
    }
    await page.screenshot({ path: test.info().outputPath('parser-select-light.png'), animations: 'disabled' })
    await page.evaluate(() => {
      localStorage.setItem('theme', 'dark')
      window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'dark' }))
    })
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.screenshot({ path: test.info().outputPath('parser-select-dark.png'), animations: 'disabled' })
    await page.evaluate(() => {
      localStorage.setItem('theme', 'light')
      window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'light' }))
    })
    await page.getByRole('option', { name: 'VLM HTTP', exact: true }).click()
    await dialog.getByLabel('VLM 模型服务地址', { exact: true }).fill('http://vlm:30002')
    await dialog.getByRole('button', { name: '在线 API', exact: true }).click()
    await dialog.getByLabel('在线 API 令牌', { exact: true }).fill('fixture-token')
    await dialog.getByRole('button', { name: '显示在线 API 令牌', exact: true }).click()
    await expect(dialog.getByLabel('在线 API 令牌', { exact: true })).toHaveAttribute('type', 'text')
    await dialog.getByRole('button', { name: '本地服务', exact: true }).click()
    await expect(dialog.getByLabel('本地 MinerU API 地址', { exact: true })).toHaveValue('http://draft:30001')
    await expect(dialog.getByLabel('VLM 模型服务地址', { exact: true })).toHaveValue('http://vlm:30002')
    expect(state.writes).toEqual([])
    await dialog.getByRole('button', { name: '取消', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(mineru).toBeFocused()
    await mineru.click()
    await expect(dialog.getByLabel('本地 MinerU API 地址', { exact: true })).toHaveValue('http://127.0.0.1:30001')
    await dialog.getByLabel('本地 MinerU API 地址', { exact: true }).fill('http://discard:30001')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(mineru).toBeFocused()
    await mineru.click()
    await dialog.getByLabel('本地 MinerU API 地址', { exact: true }).fill('http://outside:30001')
    await page.mouse.click(4, 4)
    await expect(dialog).toHaveCount(0)
    await expect(mineru).toBeFocused()
    expect(state.writes).toEqual([])
    await mineru.click()
    await dialog.getByLabel('本地 MinerU API 地址', { exact: true }).fill('http://saved:30001')
    await dialog.getByRole('button', { name: '保存配置', exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(mineru).toBeFocused()
    await expect.poll(() => state.saved.mineru.local_server_url).toBe('http://saved:30001')
    await expect.poll(() => state.reads).toBeGreaterThan(1)
    await page.reload()
    await expect(mineru).toContainText('http://saved:30001')
    await directory.getByRole('button', { name: 'Docling Serve', exact: true }).click()
    const docling = page.getByRole('dialog', { name: 'Docling Serve 解析服务配置', exact: true })
    await docling.getByLabel('服务基础地址', { exact: true }).fill('http://saved-docling:5001')
    await docling.getByRole('switch', { name: '切换 Docling OCR', exact: true }).click()
    await docling.getByRole('button', { name: '保存配置', exact: true }).click()
    await expect.poll(() => state.saved.docling.api_url).toBe('http://saved-docling:5001')
    expect(state.saved.docling.ocr_enabled).toBe(false)
    await assertNoHorizontalOverflow(page, '解析器弹窗保存')
  })
}

test('operations keeps the non-admin development workspace in one bounded column', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await fixture(page)
  await page.route('**/api/v1/rbac/me', (route) =>
    route.fulfill({
      json: {
        tenant_id: '00000000-0000-0000-0000-000000000000',
        account_id: 'settings-member',
        role: 'member',
        permissions: [],
        is_active: true,
        is_current: true,
      },
    }),
  )
  await page.goto('/settings#tab-operations')
  await expect(page.locator('#sec-runtime')).toBeVisible()
  await expect(page.locator('#sec-dify, #sec-observability')).toHaveCount(0)
  const panel = page.locator('#settings-panel-operations')
  expect((await panel.boundingBox())!.width).toBeLessThanOrEqual(1120)
  const centered = await panel.evaluate((element) => {
    const bounds = element.getBoundingClientRect()
    const available = element.parentElement!.getBoundingClientRect()
    return Math.abs(bounds.left + bounds.width / 2 - (available.left + available.width / 2))
  })
  expect(centered).toBeLessThanOrEqual(1)
  await assertNoHorizontalOverflow(page, '非管理员运行控制')
})
