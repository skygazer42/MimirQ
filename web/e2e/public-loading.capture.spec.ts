import fs from 'node:fs'
import path from 'node:path'
import { NextIntlClientProvider } from 'next-intl'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { jsx } from 'react/jsx-runtime'
import { test, expect } from '@playwright/test'
import commonMessages from '../i18n/messages/zh-CN/common'
import { openPublicState, publicStateFixture, publicStateShot } from './public-states.helpers'

const loadings = {
  root: '/app/loading.tsx',
  dataset: '/app/datasets/loading.tsx',
  knowledge: '/app/knowledge/loading.tsx',
  evaluation: '/app/evaluation/loading.tsx',
  graph: '/app/graph/loading.tsx',
  settings: '/app/settings/loading.tsx',
}

const loadingGeometry = {
  root: { layout: 'neutral' },
  dataset: { layout: 'table', row: { desktop: 48, phone: 64 }, footer: 44 },
  knowledge: { layout: 'knowledge', row: { desktop: 44, phone: 44 }, footer: 44 },
  evaluation: { layout: 'matrix', row: { desktop: 72, phone: 72 }, footer: 36 },
  graph: { layout: 'directory', directory: 264, footer: 42 },
  settings: { layout: 'settings' },
} as const

const skeletonModuleCss = fs.readFileSync(path.resolve(__dirname, '../components/ui/skeleton.module.css'), 'utf8')

async function renderLoadings() {
  const { createServer } = await import('vite')
  const root = path.resolve(__dirname, '..')
  const imageModule = 'virtual:next-image'
  const vite = await createServer({
    configFile: false,
    root,
    publicDir: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { '@': root, 'next/image': imageModule } },
    server: { middlewareMode: true, hmr: false, watch: null },
    plugins: [
      {
        name: 'next-image-interop',
        resolveId(id) {
          if (id === imageModule) return id
        },
        load(id) {
          // Next exposes its image component through a CommonJS default export.
          if (id === imageModule) return "import image from 'next/image.js'; export default image.default;"
        },
      },
    ],
  })
  try {
    return await Promise.all(
      Object.entries(loadings).map(async ([name, file]) => {
        const { default: Loading } = (await vite.ssrLoadModule(file)) as { default: ComponentType }
        const body = renderToStaticMarkup(
          jsx(NextIntlClientProvider, {
            locale: 'zh-CN',
            messages: commonMessages,
            timeZone: 'UTC',
            children: createElement(Loading),
          }),
        )
        return [name, body] as const
      }),
    )
  } finally {
    await vite.close()
  }
}

test('capture actual loading component outputs in desktop and phone layouts', async ({ page }) => {
  await publicStateFixture(page)
  await openPublicState(page, '/settings/rbac', '无权限访问')
  const css = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href))
  const inline = await page.locator('html').getAttribute('style')
  const stylesheets = css.map((href) => `<link rel="stylesheet" href="${href}">`).join('')
  for (const [name, body] of await renderLoadings()) {
    const skeletonClasses = body.match(/data-skeleton="true" class="([^"]+)"/)?.[1].split(/\s+/) ?? []
    const shapeClass = skeletonClasses.find((className) => className.includes('shape'))
    if (!shapeClass) throw new Error(`Missing skeleton shape class in ${name}`)
    const moduleStyles = `<style>${skeletonModuleCss.replaceAll('.shape', `.${shapeClass}`)}</style>`
    const html = `<!doctype html><html lang="zh-CN" data-surface-theme="ocean" style="${inline ?? ''}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${stylesheets}${moduleStyles}</head><body class="font-sans">${body}</body></html>`
    await page.route(`**/__boundary-evidence__/loading-${name}.html`, (route) =>
      route.fulfill({ contentType: 'text/html', body: html }),
    )
  }
  for (const size of [
    { width: 1600, height: 1000, name: 'desktop' },
    { width: 390, height: 844, name: 'phone' },
  ] as const) {
    await page.setViewportSize(size)
    for (const name of Object.keys(loadings) as Array<keyof typeof loadings>) {
      await page.goto(`/__boundary-evidence__/loading-${name}.html`, { waitUntil: 'load' })
      const status = page.getByRole('status')
      const geometry = loadingGeometry[name]
      await expect(status).toBeVisible()
      await expect(status).toHaveAttribute('data-page-skeleton', geometry.layout)
      const skeletonBackground = await page
        .locator('[data-skeleton]')
        .first()
        .evaluate((element) => getComputedStyle(element).backgroundColor)
      expect(skeletonBackground === 'transparent' || /rgba\(0, 0, 0, 0\)/.test(skeletonBackground)).toBe(false)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      if (name !== 'root') {
        await expect(page.locator('[data-workspace-header]')).toHaveCSS('height', '52px')
      }
      if ('row' in geometry) {
        const rowHeight = geometry.row[size.name]
        expect(
          await page
            .locator('[data-skeleton-row]')
            .evaluateAll(
              (rows, expectedHeight) =>
                rows.every((row) => Math.round(row.getBoundingClientRect().height) === expectedHeight),
              rowHeight,
            ),
        ).toBe(true)
      }
      if ('footer' in geometry) {
        await expect(page.locator('[data-skeleton-footer]')).toHaveCSS('height', `${geometry.footer}px`)
      }
      if ('directory' in geometry && size.name === 'desktop') {
        await expect(page.locator('[data-directory-skeleton]')).toHaveCSS('width', `${geometry.directory}px`)
      }
      await publicStateShot(page, `after-loading-${name}-${size.name}`)
    }
  }

  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/__boundary-evidence__/loading-graph.html', { waitUntil: 'load' })
  await page.locator('html').evaluate((element) => element.classList.add('dark'))
  await expect(page.locator('html')).toHaveClass(/dark/)
  expect(
    await page
      .locator('[data-skeleton]')
      .first()
      .evaluate((element) => getComputedStyle(element).animationName),
  ).toBe('none')
  await publicStateShot(page, 'after-loading-graph-dark-reduced')
})
