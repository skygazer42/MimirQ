import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import type { BackendMetaDetails } from '@/lib/api/meta'
import type { Dataset, DatasetUpdate } from '../types/datasets'
import { installCommonApiMocks } from './enterprise-quality-telemetry.helpers'
import { promptFixture } from './prompts-table.helpers'
import { assertUnderlineGeometry } from './tabs-geometry.helpers'

const out =
  'C:/Users/jiahuanl/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/46c015c3-7fd6-42f7-a3d9-eba7522429ae/refero-tactile-polish'
fs.mkdirSync(out, { recursive: true })
const diagnostics = new WeakMap<Page, { errors: string[]; console: string[] }>()
test.beforeEach(({ page }) => {
  const messages = { errors: [] as string[], console: [] as string[] }
  diagnostics.set(page, messages)
  page.on('pageerror', (error) => messages.errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') messages.console.push(message.text())
  })
})
test.afterEach(({ page }, info) => {
  const messages = diagnostics.get(page)!
  record(`diagnostics-${info.title.replace(/[^a-zA-Z0-9]+/g, '-')}`, messages)
  expect(messages.errors).toEqual([])
})

async function ready(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
}
async function shot(page: Page, name: string) {
  await ready(page)
  await page.screenshot({ path: path.join(out, name), animations: 'disabled' })
}
function record(name: string, data: unknown) {
  fs.writeFileSync(path.join(out, `metrics-${name}.json`), JSON.stringify(data, null, 2))
}
async function travel(list: Locator, target: Locator) {
  await expect(list).toHaveAttribute('data-indicator-ready', 'true')
  const position = () =>
    list.evaluate((element) => {
      const rect = element.querySelector('[data-tabs-indicator]')!.getBoundingClientRect()
      return { x: rect.x - element.getBoundingClientRect().x, width: rect.width }
    })
  const start = await position()
  const framesPromise = list.evaluate(
    (element) =>
      new Promise<Array<{ x: number; width: number; t: number }>>((resolve) => {
        const samples: Array<{ x: number; width: number; t: number }> = []
        element.addEventListener(
          'mousedown',
          () => {
            const startTime = performance.now()
            const sample = () => {
              const rect = element.querySelector('[data-tabs-indicator]')!.getBoundingClientRect()
              samples.push({
                x: rect.x - element.getBoundingClientRect().x,
                width: rect.width,
                t: performance.now() - startTime,
              })
              if (performance.now() - startTime < 300) requestAnimationFrame(sample)
              else resolve(samples)
            }
            requestAnimationFrame(sample)
          },
          { once: true },
        )
      }),
  )
  await target.click()
  const frames = await framesPromise
  const end = await position()
  record(`motion-${await list.getAttribute('aria-label')}`, { start, end, frames })
  expect(
    frames.some((frame) => frame.x > Math.min(start!.x, end!.x) + 0.2 && frame.x < Math.max(start!.x, end!.x) - 0.2),
  ).toBe(true)
  expect(frames.every((frame) => frame.width > 0)).toBe(true)
  const geometry = await list.evaluate((element) => {
    const active = element.querySelector('[role="tab"][data-state="active"]')!
    const indicator = element.querySelector('[data-tabs-indicator]')!
    const line = getComputedStyle(element, '::before')
    return {
      bottomGap: element.getBoundingClientRect().bottom - indicator.getBoundingClientRect().bottom,
      activeBottomGap: element.getBoundingClientRect().bottom - active.getBoundingClientRect().bottom,
      hairlineHeight: line.height,
      lineHeight: getComputedStyle(indicator).height,
      transition: getComputedStyle(indicator).transitionDuration,
      indicatorCount: element.querySelectorAll('[data-tabs-indicator]').length,
    }
  })
  expect(geometry.bottomGap).toBe(0)
  expect(geometry.activeBottomGap).toBe(0)
  expect(geometry.indicatorCount).toBe(1)
  expect(geometry.hairlineHeight).toBe('1px')
  expect(geometry.lineHeight).toBe('2px')
  return { geometry, frames }
}
async function surface(content: Locator) {
  await expect(content).toBeVisible()
  const style = await content.evaluate((element) => {
    const css = getComputedStyle(element)
    return {
      animation: css.animationName,
      duration: css.animationDuration,
      easing: css.animationTimingFunction,
      clip: css.clipPath,
      border: css.borderWidth,
      shadow: css.boxShadow,
    }
  })
  expect(style.duration).toBe('0.15s')
  expect(style.clip).toBe('none')
  return style
}
async function dismiss(page: Page, content: Locator, immediate = false) {
  await content.evaluate((element) => {
    ;(window as Window & { referoExit?: Promise<string> }).referoExit = new Promise<string>((resolve) => {
      const observer = new MutationObserver(() => {
        if (element.getAttribute('data-state') === 'closed') {
          const duration = getComputedStyle(element).animationDuration
          observer.disconnect()
          resolve(duration)
        } else if (!element.isConnected) {
          observer.disconnect()
          resolve('immediate-unmount')
        }
      })
      observer.observe(element, { attributes: true, attributeFilter: ['data-state'] })
      observer.observe(document.body, { childList: true, subtree: true })
    })
  })
  await page.keyboard.press('Escape')
  const duration = await page.evaluate(() => (window as Window & { referoExit?: Promise<string> }).referoExit)
  expect(duration).toBe(immediate ? 'immediate-unmount' : '0.1s')
  await expect(content).toBeHidden()
  return duration
}
async function owner(page: Page) {
  await page.route('**/api/v1/rbac/me', (route) =>
    route.fulfill({
      json: {
        account_id: 'refero-fixture',
        tenant_id: 'tenant-fixture',
        role: 'owner',
        is_active: true,
        is_current: true,
        permissions: ['settings.read', 'settings.write', 'audit.read', 'observability.read'],
      },
    }),
  )
}

test('Refero tactile home and navbar', async ({ page, browser }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await fixture(page)
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/')
  await expect(page.locator('section[aria-label] button').filter({ hasText: '查找相关规定' }).first()).toBeVisible()
  const toggle = page.locator('button[aria-controls="sidebar-section-knowledge"]')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const expanded = await page.locator('#sidebar-section-knowledge').evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    transition: getComputedStyle(element).transitionDuration,
  }))
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('#sidebar-section-knowledge')).toHaveAttribute('inert', '')
  await expect
    .poll(() =>
      page.locator('#sidebar-section-knowledge').evaluate((element) => element.getBoundingClientRect().height),
    )
    .toBe(0)
  await toggle.click()
  await page.getByRole('button', { name: '入库流程', exact: true }).click()
  await page.getByRole('button', { name: '分析工具', exact: true }).click()
  await page.getByRole('button', { name: '系统', exact: true }).click()
  const starter = page.locator('section[aria-label] button').filter({ hasText: '查找相关规定' }).first()
  await starter.hover()
  await expect
    .poll(() =>
      starter
        .locator('svg')
        .last()
        .evaluate((element) => getComputedStyle(element).translate),
    )
    .toMatch(/^3px/)
  await shot(page, '01-home-light.png')
  record('home', { chrome: browser.version(), expanded, errors })
  expect(errors).toEqual([])
})

for (const theme of ['light', 'dark'] as const) {
  test(`Refero tactile datasets ${theme}`, async ({ page }) => {
    await mockDatasets(page)
    await owner(page)
    await page.addInitScript((mode) => {
      localStorage.setItem('theme', mode)
      localStorage.setItem('mimirq.surfaceTheme', 'ocean')
    }, theme)
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.goto('/datasets')
    await page.getByRole('button', { name: '查看 产品资料 详情', exact: true }).click()
    const inspector = page.getByRole('complementary', { name: '数据集详情', exact: true })
    const toggle = inspector.getByRole('switch')
    await expect(toggle).toBeVisible()
    const switchBefore = await toggle.getAttribute('aria-checked')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', switchBefore === 'true' ? 'false' : 'true')
    const switchStyle = await toggle.evaluate((element) => ({
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
      thumb: element.firstElementChild!.getBoundingClientRect().width,
      background: getComputedStyle(element).backgroundColor,
      thumbColor: getComputedStyle(element.firstElementChild!).backgroundColor,
    }))
    await shot(page, theme === 'light' ? '02-datasets-light.png' : '03-datasets-dark.png')
    const select = page.getByRole('combobox', { name: '排序方式', exact: true })
    await select.click()
    const selectStyle = await surface(page.getByRole('listbox'))
    if (theme === 'light') await shot(page, '04-datasets-dropdown-open.png')
    const selectExit = await dismiss(page, page.getByRole('listbox'), true)
    await expect(select).toBeFocused()
    await page.getByRole('button', { name: '产品资料的更多操作', exact: true }).click()
    const menuStyle = await surface(page.getByRole('menu'))
    const menuExit = await dismiss(page, page.getByRole('menu'))
    await page.getByRole('button', { name: '列表视图', exact: true }).click()
    await page.getByRole('button', { name: '切换分类目录', exact: true }).click()
    const popoverStyle = await surface(page.getByLabel('数据分类', { exact: true }).last())
    const popoverExit = await dismiss(page, page.getByLabel('数据分类', { exact: true }).last())
    record(`datasets-${theme}`, {
      switchStyle,
      selectStyle,
      selectExit,
      menuStyle,
      menuExit,
      popoverStyle,
      popoverExit,
    })
    expect(switchStyle).toMatchObject({ width: 36, height: 20, thumb: 16 })
  })

  test(`Refero tactile settings ${theme}`, async ({ page }) => {
    const state = await fixture(page, theme)
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page.goto('/settings')
    const list = page.getByRole('tablist', { name: '设置分组', exact: true })
    await ready(page)
    const movement = await travel(list, list.getByRole('tab', { name: '治理与规则', exact: true }))
    await list.getByRole('tab', { name: '集成与运行', exact: true }).click()
    const toggle = page.locator('button.peer[role="switch"]:visible').first()
    await toggle.click()
    await expect.poll(() => state.writes.length).toBeGreaterThan(0)
    await list.getByRole('tab', { name: '通用与状态', exact: true }).click()
    const model = page.locator('[data-provider-category="model"] button[data-configured]').first()
    await model.click()
    const dialog = page.getByRole('dialog')
    const dialogStyle = await surface(dialog)
    const dialogExit = await dismiss(page, dialog)
    await expect(model).toBeFocused()
    await shot(page, theme === 'light' ? '05-settings-light.png' : '06-settings-dark.png')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await list.getByRole('tab', { name: '内容与检索', exact: true }).click()
    const reduced = await list.evaluate((element) => ({
      x: new DOMMatrix(getComputedStyle(element.querySelector('[data-tabs-indicator]')!).transform).m41,
      targetX: (element.querySelector('[role="tab"][data-state="active"]') as HTMLElement).offsetLeft,
      width: element.querySelector('[data-tabs-indicator]')!.getBoundingClientRect().width,
      targetWidth: (element.querySelector('[role="tab"][data-state="active"]') as HTMLElement).offsetWidth,
      duration: getComputedStyle(element.querySelector('[data-tabs-indicator]')!).transitionDuration,
      animations: element.querySelector('[data-tabs-indicator]')!.getAnimations().length,
    }))
    expect(reduced.x).toBe(reduced.targetX)
    expect(reduced.width).toBe(reduced.targetWidth)
    expect(reduced.animations).toBe(0)
    const pressTarget = page.getByRole('button', { name: '新对话', exact: true })
    await pressTarget.hover()
    await page.mouse.down()
    const reducedPress = await pressTarget.evaluate((element) => ({
      scale: getComputedStyle(element).scale,
      translate: getComputedStyle(element).translate,
    }))
    await page.mouse.move(0, 0)
    await page.mouse.up()
    expect(parseFloat(reducedPress.scale)).toBe(1)
    expect(parseFloat(reducedPress.translate)).toBe(0)
    record(`settings-${theme}`, {
      movement,
      dialogStyle,
      dialogExit,
      reduced,
      reducedPress,
      writes: state.writes.length,
    })
  })
}

test('Refero tactile ontology and evaluation tabs', async ({ page }) => {
  await promptFixture(page)
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.route(/\/api\/v1\/kg\/ontologies$/, (route) => route.fulfill({ json: [] }))
  await page.goto('/ontology')
  const ontology = page.getByRole('tablist', { name: '本体生命周期', exact: true })
  await ready(page)
  const ontologyMotion = await travel(ontology, ontology.getByRole('tab', { name: '校验', exact: true }))
  await assertUnderlineGeometry(page, ontology)
  await shot(page, '07-ontology-tabs.png')
  await installCommonApiMocks(page, { uploaded: true })
  await owner(page)
  await page.goto('/evaluations')
  const evaluations = page.getByRole('tablist', { name: '评测类型', exact: true })
  await ready(page)
  const evaluationMotion = await travel(evaluations, evaluations.getByRole('tab', { name: '检索测试', exact: true }))
  await assertUnderlineGeometry(page, evaluations)
  record('workbench-tabs', { ontologyMotion, evaluationMotion })
})

test.describe('Refero tactile mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
  test('Refero tactile 44px phone switch and navigation', async ({ page }) => {
    const state = await fixture(page)
    await page.goto('/settings#tab-operations')
    const toggle = page.locator('button.peer[role="switch"]:visible').first()
    await expect(toggle).toBeVisible()
    await toggle.scrollIntoViewIfNeeded()
    const hit = await toggle.evaluate((element) => {
      const box = element.getBoundingClientRect()
      const css = getComputedStyle(element, '::after')
      return {
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        hitWidth: parseFloat(css.width),
        hitHeight: parseFloat(css.height),
        border: getComputedStyle(element).borderWidth,
      }
    })
    expect(hit).toMatchObject({ width: 36, height: 20, hitWidth: 44, hitHeight: 44 })
    const before = await toggle.getAttribute('aria-checked')
    await page.touchscreen.tap(hit.x - 3, hit.y + 10)
    await expect(toggle).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true')
    await expect.poll(() => state.writes.length).toBeGreaterThan(0)
    await page.getByRole('tab', { name: '通用与状态', exact: true }).click()
    const model = page.locator('[data-provider-category="model"] button[data-configured]').first()
    await model.click()
    const close = page
      .getByRole('dialog')
      .getByRole('button', { name: '关闭', exact: true })
      .filter({ has: page.locator('.sr-only') })
    const dialogClose = await close.evaluate((element) => ({
      width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height,
    }))
    expect(dialogClose).toEqual({ width: 44, height: 44 })
    await close.click()
    await expect(model).toBeFocused()
    await page.getByRole('searchbox', { name: '搜索设置项', exact: true }).fill('功能开关')
    await shot(page, '08-mobile-390-settings.png')
    const opener = page.locator('button[aria-controls="mimirq-sidebar"][aria-expanded="false"]')
    await opener.click()
    const group = page.locator('button[aria-controls="sidebar-section-knowledge"]')
    await group.click()
    await expect(group).toHaveAttribute('aria-expanded', 'true')
    const navigation = await page.locator('#mimirq-sidebar').evaluate((element) =>
      Array.from(element.querySelectorAll('a,button[aria-controls^="sidebar-section-"]'))
        .filter((node) => node.getBoundingClientRect().height > 0)
        .map((node) => ({ name: node.textContent?.trim(), height: node.getBoundingClientRect().height })),
    )
    expect(navigation.every((item) => item.height >= 44)).toBe(true)
    await group.click()
    await expect(group).toHaveAttribute('aria-expanded', 'false')
    record('mobile', { hit, dialogClose, navigation, writes: state.writes.length })
  })
})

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

function dataset(id: number, name: string, documents: number, chunks: number): Dataset {
  return {
    id: '10000000-0000-4000-8000-' + String(id).padStart(12, '0'),
    tenant_id: '20000000-0000-4000-8000-000000000001',
    name,
    description: '团队共享的产品与运维资料',
    permission: 'only_me',
    pipeline: null,
    operational_status: 'active',
    ingestion_summary: {
      total_documents: documents,
      total_chunks: chunks,
      total_size: 0,
      total_characters: 0,
      by_status: { completed: documents },
      last_processed_at: null,
    },
  }
}

async function mockDatasets(page: Page) {
  await installCommonApiMocks(page, { uploaded: false })
  const state = {
    items: [dataset(1, '产品资料', 0, 0), dataset(2, '运维手册', 2, 0), dataset(3, '接口文档', 3, 24)],
    patches: [] as Array<{ id: string; updates: DatasetUpdate }>,
    categoryIds: [] as string[],
    holdPatch: null as Promise<void> | null,
    failNextPatch: false,
    failList: false,
  }
  state.items[2].permission = 'partial_members'
  state.items[2].partial_member_list = ['member-1']
  const categoryId = '30000000-0000-4000-8000-000000000001'
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } })
  })
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const pathname = url.pathname.replace(/\/$/, '')
    if (pathname === '/api/v1/dataset-categories') {
      return route.fulfill({
        json: {
          total: 2,
          items: [
            {
              id: categoryId,
              name: '生产文档',
              depth: 0,
              datasets: 3,
              children: [{ id: categoryId + '-child', name: '技术规范', depth: 1, datasets: 1, children: [] }],
            },
          ],
        },
      })
    }
    if (pathname === '/api/v1/datasets' && request.method() === 'GET') {
      if (state.failList) return route.fulfill({ status: 503, json: { detail: '数据集服务暂时不可用' } })
      const empty = url.searchParams.get('operational_status') === 'testing'
      const skip = Number(url.searchParams.get('skip') || 0)
      const limit = Number(url.searchParams.get('limit') || 20)
      return route.fulfill({
        json: {
          items: empty ? [] : state.items.slice(skip, skip + limit),
          total: empty ? 0 : state.items.length,
          facets: {
            scope_total: state.items.length,
            filtered_total: empty ? 0 : state.items.length,
            status_counts: { active: state.items.length, testing: 0 },
          },
        },
      })
    }
    if (pathname === '/api/v1/datasets' && request.method() === 'POST') {
      const created = dataset(4, request.postDataJSON().name, 0, 0)
      state.items.unshift(created)
      return route.fulfill({ status: 201, json: created })
    }
    const assigned = /^\/api\/v1\/datasets\/([^/]+)\/categories$/.exec(pathname)
    if (assigned) {
      if (request.method() === 'PUT') state.categoryIds = request.postDataJSON().category_ids
      return route.fulfill({ json: { dataset_id: assigned[1], category_ids: state.categoryIds } })
    }
    const update = /^\/api\/v1\/datasets\/([^/]+)$/.exec(pathname)
    if (update && request.method() === 'PATCH') {
      const updates: DatasetUpdate = request.postDataJSON()
      state.patches.push({ id: update[1], updates })
      const gate = state.holdPatch
      state.holdPatch = null
      if (gate) await gate
      if (state.failNextPatch) {
        state.failNextPatch = false
        return route.fulfill({ status: 503, json: { detail: '保存服务暂时不可用' } })
      }
      const index = state.items.findIndex((item) => item.id === update[1])
      expect(index).toBeGreaterThanOrEqual(0)
      const next = { ...state.items[index], ...updates } as Dataset
      if (updates.pipeline && Object.keys(updates.pipeline).length === 0) next.pipeline = null
      state.items[index] = next
      return route.fulfill({ json: next })
    }
    return route.fallback()
  })
  return state
}
