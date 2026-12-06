import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { installCommonApiMocks } from './enterprise-quality-telemetry.helpers'
import { templates } from './prompts-table.helpers'
import type { Dataset } from '../types/datasets'
import type { Message } from '../types/chat'

const out =
  'C:/Users/jiahuanl/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/46c015c3-7fd6-42f7-a3d9-eba7522429ae/kubai-design-tips-rollout'
fs.mkdirSync(out, { recursive: true })
const conversationId = '10000000-0000-4000-8000-000000000091'
const stamp = new Date().toISOString()
const diagnostics = new WeakMap<Page, { errors: string[]; console: string[] }>()
const data: Dataset[] = [
  '产品资料 Product Docs',
  '运维手册 Operations',
  'API 接口与权限说明',
  '质量与合规资料',
  '设计与交付规范',
  '跨部门协作手册',
].map((name, index) => ({
  id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
  tenant_id: '30000000-0000-4000-8000-000000000001',
  name,
  description: '团队共享的文档、操作规范与交付记录',
  permission: 'only_me',
  pipeline: null,
  operational_status: 'active',
  ingestion_summary: {
    total_documents: 12 + index,
    total_chunks: 120 + index * 8,
    total_size: 24000,
    total_characters: 36000,
    by_status: { completed: 12 + index },
    last_processed_at: null,
  },
}))
const citations = ['权限管理规范.pdf', '数据集接入说明.md', '发布检查清单.xlsx', '审计留存要求.pdf'].map(
  (name, index) => ({
    document_id: `40000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    document_name: name,
    chunk_id: `chunk-${index}`,
    chunk_content: '数据集仅向授权成员开放，访问与变更记录应按制度留存。',
    relevance_score: 0.92 - index * 0.05,
    page_number: index + 1,
  }),
)
const messages: Message[] = [
  {
    id: 'question-1',
    role: 'user',
    content: 'Ragvia 的 RAG 数据集上线前，需要确认哪些权限与审计要求？',
    created_at: stamp,
  },
  {
    id: 'answer-1',
    role: 'assistant',
    content: '先确认数据集授权范围，再核对 API 接入与文档来源，并保存审计记录。',
    citations,
    created_at: stamp,
    message_metadata: {
      claim_evidence: [
        {
          claim: '生产资料应限制在已授权成员范围内。',
          evidence: [
            {
              document_id: citations[0].document_id,
              chunk_id: 'chunk-0',
              start_char: 0,
              end_char: 18,
              quote: '数据集仅向授权成员开放。',
              score: 0.92,
            },
          ],
        },
      ],
    },
  },
  { id: 'question-2', role: 'user', content: '如果后续增加外部协作组，是否需要重新核查？', created_at: stamp },
  {
    id: 'answer-2',
    role: 'assistant',
    content: '需要。先复核外部组的成员与文档授权，再保存权限变更记录，便于后续追溯。',
    created_at: stamp,
  },
]

function record(name: string, value: unknown) {
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(value, null, 2))
}
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: path.join(out, name), animations: 'disabled' })
}

async function cls(page: Page) {
  return page.evaluate(() =>
    (window as Window & { kubaiShifts?: Array<{ value: number; recentInput: boolean }> })
      .kubaiShifts!.filter((entry) => !entry.recentInput)
      .reduce((sum, entry) => sum + entry.value, 0),
  )
}

async function fixture(page: Page, theme: 'light' | 'dark' = 'light') {
  await installCommonApiMocks(page, { uploaded: false })
  const state = {
    datasetGate: null as Promise<void> | null,
    initialDelay: 0,
    longPromptTemplates: false,
    createGate: null as Promise<void> | null,
    items: [...data],
  }
  await page.addInitScript((mode) => {
    localStorage.setItem('theme', mode)
    localStorage.setItem('mimirq.surfaceTheme', 'ocean')
    localStorage.setItem('ragvia.datasets.viewMode', 'cards')
    localStorage.removeItem('mimirq.themeColor')
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } })
    const shifts: Array<{ value: number; recentInput: boolean }> = []
    new PerformanceObserver((entries) =>
      entries.getEntries().forEach((entry) => {
        const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
        shifts.push({ value: shift.value, recentInput: shift.hadRecentInput })
      }),
    ).observe({ type: 'layout-shift', buffered: true })
    Object.assign(window, { kubaiShifts: shifts })
  }, theme)
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      name = url.pathname.replace(/\/$/, '')
    if (name === '/api/v1/rbac/me')
      return route.fulfill({
        json: {
          tenant_id: 'tenant-fixture',
          account_id: 'kubai-review',
          role: 'owner',
          permissions: ['settings.read', 'settings.write', 'audit.read', 'observability.read'],
          is_active: true,
          is_current: true,
        },
      })
    if (name === '/api/v1/meta/details')
      return route.fulfill({
        json: {
          name: 'Ragvia API',
          api_version: 'kubai-verification',
          build: { sha: 'ui-review' },
          time: stamp,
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
          runtime: { python: '3.12', platform: 'isolated-ui-verification' },
        },
      })
    if (name === '/api/v1/dataset-categories') return route.fulfill({ json: { items: [], total: 0 } })
    if (name === '/api/v1/datasets' && request.method() === 'GET') {
      if (state.datasetGate) await state.datasetGate
      return route.fulfill({
        json: {
          items: state.items,
          total: state.items.length,
          facets: {
            scope_total: state.items.length,
            filtered_total: state.items.length,
            status_counts: { active: state.items.length },
          },
        },
      })
    }
    if (name === '/api/v1/datasets' && request.method() === 'POST') {
      if (state.createGate) await state.createGate
      const created = { ...data[0], ...request.postDataJSON(), id: '20000000-0000-4000-8000-000000000099' }
      state.items = [...state.items, created]
      return route.fulfill({
        status: 201,
        json: created,
      })
    }
    if (name === '/api/v1/chat/conversations') {
      if (state.initialDelay) await new Promise((resolve) => setTimeout(resolve, state.initialDelay))
      return route.fulfill({
        json: {
          items: [
            {
              id: conversationId,
              title: '数据集上线检查与协作权限',
              last_message: '复核授权范围并保存审计记录。',
              message_count: 4,
              created_at: stamp,
              updated_at: stamp,
              last_message_at: stamp,
            },
          ],
          total: 1,
          returned: 1,
          has_more: false,
          next_skip: null,
        },
      })
    }
    if (name.endsWith('/messages'))
      return route.fulfill({
        json: { conversation_id: conversationId, returned: messages.length, has_more: false, messages },
      })
    if (name === '/api/v1/prompt-templates') {
      if (state.initialDelay) await new Promise((resolve) => setTimeout(resolve, state.initialDelay))
      const items = templates().slice(0, state.longPromptTemplates ? 24 : 6)
      return route.fulfill({ json: { items, total: items.length } })
    }
    if (name === '/api/v1/documents') {
      if (state.initialDelay) await new Promise((resolve) => setTimeout(resolve, state.initialDelay))
      return route.fulfill({
        json: {
          items: [
            {
              id: citations[0].document_id,
              dataset_id: data[0].id,
              filename: '权限管理规范.pdf',
              file_type: 'pdf',
              file_size: 24000,
              status: 'completed',
              chunk_count: 12,
              processing_progress: 100,
              current_stage: 'indexed',
              created_at: stamp,
              updated_at: stamp,
              archived_at: null,
              disabled_at: null,
              metadata: {},
            },
          ],
          total: 1,
        },
      })
    }
    if (name === '/api/v1/settings') {
      if (state.initialDelay) await new Promise((resolve) => setTimeout(resolve, state.initialDelay))
      return route.fulfill({
        json: {
          llm: { api_key: '', api_base: '', model: '', temperature: 0.7, timeout: 60, max_retries: 1 },
          embedding: { provider: 'openai_compatible', model: '', api_base: '', api_key: '' },
          feature_flags: { kg_enabled: false },
          governance: { enabled: false, pii_anonymize: false, secrets_redact: false, quarantine_on_drop: false },
          rag: { retrieval_top_k: 5, similarity_threshold: 0.7 },
          navigation: { user_visible_modules: [] },
          chat: { stream_heartbeat_sec: 10, stream_cancel_on_disconnect: true },
        },
      })
    }
    return route.fallback()
  })
  return state
}

test.beforeEach(async ({ page }) => {
  const messages = { errors: [] as string[], console: [] as string[] }
  diagnostics.set(page, messages)
  page.on('pageerror', (error) => messages.errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') messages.console.push(message.text())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
})
test.afterEach(({ page }, info) => {
  const messages = diagnostics.get(page)!
  record(`diagnostics-${info.title.replace(/[^a-zA-Z0-9]+/g, '-')}`, messages)
  expect(messages.errors).toEqual([])
})

for (const theme of ['light', 'dark'] as const) {
  test(`history message material ${theme}`, async ({ page, browser }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await fixture(page, theme)
    await page.goto(`/history?id=${conversationId}`)
    await expect(page.locator('[data-message-bubble="user"]')).toHaveCount(2)
    await expect(page.locator('[data-message-bubble="assistant"]')).toHaveCount(2)
    await page.locator('[data-history-messages-scroll]').evaluate((element) => {
      element.scrollTop = 0
    })
    const source = page.getByRole('region', { name: '引用来源' }).first()
    await expect(source.getByRole('button')).toHaveCount(4)
    await expect(page.getByRole('button', { name: '查看全部 4 条来源' })).toBeVisible()
    await expect(page.locator('[data-message-arrival]')).toHaveCount(0)
    const style = await page
      .locator('[data-message-bubble="user"]')
      .first()
      .evaluate((element) => {
        const css = getComputedStyle(element)
        return {
          radius: css.borderRadius,
          shape: css.getPropertyValue('corner-shape'),
          surface: css.backgroundColor,
          width: element.getBoundingClientRect().width,
        }
      })
    await shot(page, theme === 'light' ? '01-chat-bubbles-light.png' : '02-chat-bubbles-dark.png')
    await page.getByRole('button', { name: '查看全部 4 条来源' }).click()
    await expect(source.getByRole('button')).toHaveCount(5)
    await page.getByRole('button', { name: '收起', exact: true }).click()
    expect(errors).toEqual([])
    record(`metrics-chat-${theme}`, {
      browser: browser.version(),
      style,
      historicalArrivals: 0,
      sourcePreview: 3,
      expandedSources: 4,
      errors,
    })
  })
}

test('datasets structure, loading delay, stable filters and mobile toast', async ({ page: desktop, browser }) => {
  let page = desktop
  let state = await fixture(page)
  let release!: () => void
  state.datasetGate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.goto('/datasets')
  const region = page.locator('[data-dataset-catalog-scroll] [data-skeleton-region]')
  await expect(region).toHaveCount(1)
  await expect(region.locator('[data-skeleton]').first()).toBeVisible()
  const loading = await region.locator('article').first().boundingBox()
  const headerTop = await page.locator('h1').boundingBox()
  await shot(page, '03a-datasets-skeleton.png')
  release()
  state.datasetGate = null
  await expect(page.locator('[data-dataset-card]')).toHaveCount(6)
  const loaded = await page.locator('[data-dataset-card]').first().boundingBox()
  const headerAfter = await page.locator('h1').boundingBox()
  await shot(page, '03b-datasets-loaded.png')
  expect(headerTop!.y).toBe(headerAfter!.y)
  expect(loading!.x).toBe(loaded!.x)
  expect(loading!.width).toBe(loaded!.width)
  expect(loading!.height).toBe(loaded!.height)
  const desktopCLS = await cls(page)
  expect(desktopCLS).toBeLessThan(0.1)
  const tabs = page.getByRole('button', { name: '全部', exact: true })
  const firstWidth = await tabs.evaluate((element) => element.getBoundingClientRect().width)
  await page.getByRole('button', { name: '常规', exact: true }).click()
  await expect.poll(() => tabs.evaluate((element) => element.getBoundingClientRect().width)).toBe(firstWidth)
  await shot(page, '06a-datasets-corners-and-type.png')
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  page = await mobileContext.newPage()
  state = await fixture(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/datasets')
  await expect(page.locator('[data-dataset-card]')).toHaveCount(6)
  await shot(page, '07-mobile-390-datasets.png')
  const before = await page.locator('#main-content').evaluate((element) => ({
    top: element.getBoundingClientRect().top,
    padding: getComputedStyle(element).paddingTop,
  }))
  const refresh = page.getByRole('button', { name: '刷新数据集', exact: true })
  const restingBackground = await refresh.evaluate((element) => getComputedStyle(element).backgroundColor)
  await refresh.tap()
  await expect(refresh).toBeEnabled()
  const tappedBackground = await refresh.evaluate((element) => getComputedStyle(element).backgroundColor)
  expect(tappedBackground).toBe(restingBackground)
  await page.getByRole('button', { name: '新建数据集', exact: true }).click()
  await page.locator('#ds-name').fill('协作组资料 RAG')
  let finishCreate!: () => void
  state.createGate = new Promise<void>((resolve) => {
    finishCreate = resolve
  })
  const create = page.getByRole('button', { name: '确认创建', exact: true })
  const widthBefore = await create.evaluate((element) => element.getBoundingClientRect().width)
  await create.click()
  await expect(create).toHaveAttribute('aria-busy', 'true')
  const widthBusy = await create.evaluate((element) => element.getBoundingClientRect().width)
  expect(widthBusy).toBe(widthBefore)
  finishCreate()
  await expect(page.locator('[data-sonner-toast][data-visible="true"]').first()).toBeVisible()
  const after = await page.locator('#main-content').evaluate((element) => ({
    top: element.getBoundingClientRect().top,
    padding: getComputedStyle(element).paddingTop,
  }))
  expect(after.top - before.top).toBe(0)
  expect(after.padding).toBe(before.padding)
  await shot(page, '05-mobile-toast-zero-cls.png')
  const touch = await page.evaluate(() => ({
    hover: matchMedia('(hover: hover)').matches,
    tapHighlight: getComputedStyle(document.documentElement).getPropertyValue('-webkit-tap-highlight-color'),
    overflow: document.documentElement.scrollWidth - innerWidth,
  }))
  expect(touch.hover).toBe(false)
  expect(touch.tapHighlight).toBe('rgba(0, 0, 0, 0)')
  const mobileCLS = await cls(page)
  expect(mobileCLS).toBeLessThan(0.1)
  record('metrics-datasets-mobile', {
    browser: browser.version(),
    loading,
    loaded,
    headerShift: headerAfter!.y - headerTop!.y,
    desktopCLS,
    mobileCLS,
    button: { widthBefore, widthBusy },
    toast: { before, after, delta: after.top - before.top },
    touch: { ...touch, restingBackground, tappedBackground },
  })
  await page.getByRole('button', { name: '新建数据集', exact: true }).focus()
  await page.keyboard.press('Enter')
  await page.locator('[data-sonner-toast] [data-close-button]').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await mobileContext.close()
})

test('tooltip group timing, anchor, type switches and reduced motion', async ({ page }) => {
  await fixture(page)
  await page.goto(`/knowledge/ingestion?dataset=${data[0].id}`)
  await page.getByRole('button', { name: '导入文档', exact: true }).click()
  const triggers = page.locator('label[data-state]')
  const first = triggers.first(),
    next = triggers.nth(1)
  await expect(first).toBeVisible()
  await page.evaluate(() => {
    const events: Array<{ text: string; state: string | null; time: number }> = []
    const entries: Array<{ index: number; time: number }> = []
    document.addEventListener(
      'pointerover',
      (event) => {
        const trigger = (event.target as Element).closest('label[data-state]')
        if (trigger && !trigger.contains(event.relatedTarget as Node | null)) {
          entries.push({
            index: Array.from(document.querySelectorAll('label[data-state]')).indexOf(trigger),
            time: performance.now(),
          })
        }
      },
      true,
    )
    new MutationObserver(() =>
      document.querySelectorAll('.ragvia-tooltip').forEach((element) => {
        const state = element.getAttribute('data-state')
        if (state !== 'closed' && !events.some((event) => event.text === element.textContent && event.state === state))
          events.push({ text: element.textContent!, state, time: performance.now() })
      }),
    ).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] })
    Object.assign(window, { kubaiTooltipEvents: events, kubaiTooltipEntries: entries })
  })
  const start = await page.evaluate(() => performance.now())
  await first.hover()
  await expect(page.locator('.ragvia-tooltip')).toHaveCount(0, { timeout: 250 })
  await expect(page.locator('.ragvia-tooltip').first()).toBeVisible()
  const open = await page.evaluate(() => performance.now())
  const overlay = page.locator('.ragvia-tooltip').first()
  const origin = await overlay.evaluate((element) => {
    const css = getComputedStyle(element)
    return {
      computed: css.transformOrigin,
      radix: css.getPropertyValue('--radix-tooltip-content-transform-origin'),
      side: element.getAttribute('data-side'),
      animation: css.animationName,
      duration: css.animationDuration,
    }
  })
  const swapStart = await page.evaluate(() => performance.now())
  const neighbour = await next.boundingBox()
  await page.mouse.move(neighbour!.x + neighbour!.width / 2, neighbour!.y + neighbour!.height / 2, { steps: 12 })
  await expect(next).toHaveAttribute('data-state', 'instant-open')
  const swapEnd = await page.evaluate(() => performance.now())
  await shot(page, '04-tooltip-origin-and-timing.png')
  const timing = await page.evaluate(() => {
    const state = window as Window & {
      kubaiTooltipEvents?: Array<{ time: number }>
      kubaiTooltipEntries?: Array<{ index: number; time: number }>
    }
    return {
      firstDwellMs:
        state.kubaiTooltipEvents![0].time - state.kubaiTooltipEntries!.find((entry) => entry.index === 0)!.time,
      neighbourResponseMs:
        state.kubaiTooltipEvents![1].time - state.kubaiTooltipEntries!.find((entry) => entry.index === 1)!.time,
    }
  })
  expect(timing.firstDwellMs).toBeGreaterThanOrEqual(490)
  expect(timing.firstDwellMs).toBeLessThan(700)
  expect(timing.neighbourResponseMs).toBeLessThan(100)
  await page.mouse.move(900, 700, { steps: 12 })
  await expect(page.locator('.ragvia-tooltip')).toHaveCount(0)
  await page.waitForTimeout(410)
  await first.hover()
  await expect(first).toHaveAttribute('data-state', 'closed')
  await expect(first).toHaveAttribute('data-state', 'delayed-open')
  await page.mouse.move(900, 700, { steps: 12 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await first.locator('input').focus()
  await expect(first).toHaveAttribute('data-state', 'instant-open')
  const reduced = await page
    .locator('.ragvia-tooltip')
    .first()
    .evaluate((element) => ({
      transform: getComputedStyle(element).transform,
      animation: getComputedStyle(element).animationName,
    }))
  expect(reduced.transform).toBe('none')
  await page.keyboard.press('Escape')
  await page.goto('/settings')
  await expect(page.getByRole('tab', { name: '通用与状态' })).toBeVisible()
  const type = await page.locator('h1').evaluate((element) => ({
    synthesis: getComputedStyle(element).fontSynthesis,
    autospace: getComputedStyle(element).getPropertyValue('text-autospace'),
    trim: getComputedStyle(element).getPropertyValue('text-spacing-trim'),
  }))
  const input = await page
    .locator('input')
    .first()
    .evaluate((element) => ({
      autospace: getComputedStyle(element).getPropertyValue('text-autospace'),
      trim: getComputedStyle(element).getPropertyValue('text-spacing-trim'),
    }))
  await shot(page, '06b-settings-corners-and-type.png')
  record('metrics-tooltip-and-type', {
    firstOpenMs: open - start,
    neighbourSwapMs: swapEnd - swapStart,
    ...timing,
    origin,
    reduced,
    type,
    input,
  })
})

test('long prompt template options are searchable inside retrieval settings', async ({ page }) => {
  const state = await fixture(page)
  state.longPromptTemplates = true
  await page.goto('/')
  await page.getByRole('button', { name: '检索设置', exact: true }).click()
  await page.locator('summary').filter({ hasText: '高级选项' }).click()
  const prompt = page.getByRole('combobox', { name: '选择 Prompt 模板', exact: true })
  await prompt.click()
  const search = page.getByRole('combobox', { name: '搜索 Prompt 模板', exact: true })
  const target = templates()[20]
  await expect(search).toBeFocused()
  await search.fill(target.name)
  await expect(page.getByRole('option', { name: target.name, exact: true })).toBeVisible()
  await shot(page, '08-long-prompt-options.png')
  await page.getByRole('option', { name: target.name, exact: true }).click()
  await expect(prompt).toContainText(target.name)
  await expect(prompt).toHaveAttribute('aria-expanded', 'false')
})

test('slow workbenches retain their real structure and loading semantics', async ({ page }) => {
  const state = await fixture(page)
  state.initialDelay = 1600
  const results = []
  for (const [route, loading] of [
    ['/knowledge', '[role="status"][aria-label="加载文档…"]'],
    ['/history', '[data-skeleton-region]'],
    ['/prompts', '[role="status"]'],
    ['/settings', '[aria-label="正在加载设置"]'],
  ] as const) {
    await page.goto(route)
    await expect(page.locator(loading).first()).toBeAttached()
    const loadingRegion =
      route === '/knowledge'
        ? page.locator('[aria-label="文档表格"]')
        : route === '/prompts'
          ? page.getByRole('table', { name: '提示词模板' })
          : page.locator(loading).first()
    const shape = loadingRegion.locator('[data-skeleton]').first()
    await expect(shape).toBeVisible()
    const box = await shape.boundingBox()
    await shot(page, `loading-${route.slice(1)}.png`)
    if (route === '/knowledge') await expect(page.locator('[data-document-row]')).toHaveCount(1)
    if (route === '/history')
      await expect(
        page.locator('#history-conversations').getByRole('button', { name: /数据集上线检查与协作权限/ }),
      ).toHaveCount(1)
    if (route === '/prompts') await expect(page.locator('[data-prompt-open]')).toHaveCount(6)
    if (route === '/settings') await expect(page.getByRole('tab', { name: '通用与状态' })).toBeVisible()
    results.push({ route, box })
  }
  record('metrics-workbench-skeletons', results)
})

test('new chat arrivals run once and reduced motion stays static', async ({ page }) => {
  await fixture(page)
  await page.goto('/')
  await page.evaluate(() => {
    const arrivals: Array<{ role: string | undefined; name: string }> = []
    document.addEventListener('animationstart', (event) => {
      if (event.animationName.includes('message-arrive'))
        arrivals.push({ role: (event.target as HTMLElement).dataset.chatMessageRole, name: event.animationName })
    })
    Object.assign(window, { kubaiArrivals: arrivals })
  })
  await page.locator('#chat-composer').fill('请说明授权检查的范围。')
  await page.getByRole('button', { name: '发送', exact: true }).click()
  await expect(page.locator('[data-message-bubble="assistant"]')).toHaveCount(1)
  await expect
    .poll(() => page.evaluate(() => (window as Window & { kubaiArrivals?: unknown[] }).kubaiArrivals!.length))
    .toBeGreaterThan(0)
  const firstCount = await page.evaluate(() => (window as Window & { kubaiArrivals?: unknown[] }).kubaiArrivals!.length)
  await page.locator('#chat-composer').fill('只更新输入内容，不重新发送。')
  const rerenderCount = await page.evaluate(
    () => (window as Window & { kubaiArrivals?: unknown[] }).kubaiArrivals!.length,
  )
  expect(rerenderCount).toBe(firstCount)
  await shot(page, '08-home-new-message.png')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('#chat-composer').fill('静态显示这一条新消息。')
  await page.getByRole('button', { name: '发送', exact: true }).click()
  await expect(page.locator('[data-message-bubble="assistant"]')).toHaveCount(1)
  await expect(page.locator('[data-message-arrival]')).toHaveCount(0)
  record('metrics-chat-arrival', { firstCount, rerenderCount, reducedMotionArrivals: 0 })
})
