import fs from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import * as glyphs from './index'
import type { PlatformIcon } from './index'

const root = path.resolve(__dirname, '../..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/icons/ragvia/manifest.json'), 'utf8')) as {
  icons: {
    name: string
    aliases: string[]
    file: string
    style?: 'swiss'
    tone?: string
    colorFile?: string
    category: string
  }[]
  pages: Record<string, string>
}

const expansionNames = [
  'Activity',
  'Blocks',
  'Layout',
  'Settings2',
  'ExternalBridge',
  'Gauge',
  'Server',
  'Cloud',
  'Globe',
  'KeyRound',
  'Lock',
  'FolderOpen',
  'Box',
  'BarChart',
  'LineChart',
  'Braces',
  'Workflow',
  'ClipboardList',
  'GitBranch',
  'GitCompare',
  'Route',
  'FlaskConical',
  'Target',
  'ShieldCheck',
  'FilePdf',
  'FileType',
  'FileSpreadsheet',
  'FileMarkdown',
  'FileCode',
  'FileJson',
  'Presentation',
  'FileImage',
  'FileArchive',
  'FileStack',
  'Archive',
  'Tag',
  'Link',
  'UploadCloud',
  'CloudCog',
  'LockKeyhole',
  'Folder',
  'FolderTree',
  'Shield',
  'ShieldAlert',
  'Image',
  'Tags',
  'File',
] as const

describe('Ragvia functional icon family', () => {
  it('ships a renderable component and self-contained vector for every master and alias', () => {
    const exports = glyphs as Record<string, PlatformIcon>
    for (const entry of manifest.icons) {
      const svg = fs.readFileSync(path.join(root, 'public/icons/ragvia', entry.file), 'utf8')
      expect(svg, entry.name).toContain('viewBox="0 0 24 24"')
      expect(svg, entry.name).toContain('stroke="currentColor"')
      expect(svg, entry.name).not.toMatch(/<(?:image|script|foreignObject)\b|(?:href|src)=/)
      for (const name of [entry.name, ...entry.aliases]) {
        const markup = renderToStaticMarkup(createElement(exports[name]))
        expect(markup, name).toContain('data-platform-icon=')
        expect(markup, name).toContain('aria-hidden="true"')
        expect(markup, name).toContain('stroke-width="1.7"')
      }
    }
  })

  it('preserves named graphics, dimensions, stroke and SVG props for existing controls', () => {
    const named = renderToStaticMarkup(
      createElement(glyphs.Retrieval, {
        size: 20,
        strokeWidth: 2,
        absoluteStrokeWidth: true,
        className: 'text-primary',
        'aria-label': '检索资料',
        'data-testid': 'retrieval',
      } as React.ComponentProps<typeof glyphs.Retrieval>),
    )
    expect(named).toContain('role="img"')
    expect(named).toContain('aria-label="检索资料"')
    expect(named).not.toContain('aria-hidden')
    expect(named).toContain('width="20"')
    expect(named).toContain('stroke-width="2.4"')
    expect(named).toContain('text-primary')
    expect(named).toContain('data-testid="retrieval"')
  })

  it('renders Swiss bodies and a single accent group in both appearances without painted cutouts', () => {
    const exports = glyphs as Record<string, PlatformIcon>
    const swiss = manifest.icons.filter((entry) => entry.style === 'swiss')
    expect(swiss.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'Dataset',
        'KnowledgeBase',
        'Document',
        'Ingestion',
        'Parsing',
        'DataGovernance',
        'Chunking',
        'Retrieval',
        'Precheck',
        'DatasetProfile',
        'Ontology',
        'KnowledgeGraph',
        'Quarantine',
        'Feedback',
        'RuleSet',
        'IngestionMonitor',
        'Prompts',
        'Conversation',
        'ConversationAdd',
        'ConversationHistory',
        'Evaluation',
        'GraphEvaluation',
        'GraphSnapshot',
        'RetrievalAblation',
        'RagVisualization',
        'Reports',
        'Usage',
        'Diagnostics',
        'AuditLog',
        'AccessReview',
        'Members',
        'Groups',
        'ProfileDiscovery',
        'Settings',
        'Automation',
        'Processor',
        'LocalModel',
        'Reranker',
        'Model',
        'Table2',
        'Database',
        ...expansionNames,
      ]),
    )
    for (const entry of swiss) {
      for (const appearance of ['monochrome', 'color'] as const) {
        const markup = renderToStaticMarkup(createElement(exports[entry.name], { appearance }))
        expect(markup, entry.name).toContain('data-icon-style="swiss"')
        expect(markup, entry.name).toContain(`data-icon-appearance="${appearance}"`)
        expect(markup.match(/data-icon-accent="true"/g), entry.name).toHaveLength(1)
        expect(markup, entry.name).toContain('data-icon-body="true" fill="currentColor" stroke="none"')
        expect(markup, entry.name).not.toMatch(/fill="(?:#fff(?:fff)?|white)"|data-icon-fill=|opacity=/i)
      }
      const svg = fs.readFileSync(path.join(root, 'public/icons/ragvia', entry.colorFile!), 'utf8')
      expect(svg, entry.name).toContain('<style>')
      expect(svg, entry.name).toContain('color:hsl(218 18% 15%)')
      expect(svg, entry.name).toContain('color:hsl(36 16% 91%)')
      expect(svg, entry.name).toContain('@media(prefers-color-scheme:dark)')
      expect(svg, entry.name).toContain('[data-icon-accent="true"]')
      expect(svg, entry.name).not.toMatch(/fill="(?:#fff(?:fff)?|white)"/i)
    }
  })

  it('keeps micro controls linear and file-format accents independent of Swiss body ink', () => {
    const exports = glyphs as Record<string, PlatformIcon>
    expect(
      manifest.icons
        .filter(({ category, style }) => category === 'controls' && style === 'swiss')
        .map(({ name }) => name),
    ).toEqual(['Settings2', 'Layout'])
    for (const entry of manifest.icons.filter(
      ({ category, style }) => ['controls', 'status'].includes(category) && style !== 'swiss',
    )) {
      const markup = renderToStaticMarkup(createElement(exports[entry.name], { appearance: 'color' }))
      expect(markup, entry.name).toContain('stroke-width="1.7"')
      expect(markup, entry.name).not.toMatch(/data-icon-style=|data-icon-accent=/)
    }
    for (const [name, tone] of Object.entries({
      FilePdf: 'pdf',
      FileType: 'word',
      FileSpreadsheet: 'sheet',
      FileMarkdown: 'process',
      FileCode: 'code',
      FileJson: 'code',
      FileArchive: 'code',
      FileImage: 'media',
      Presentation: 'slides',
    })) {
      const markup = renderToStaticMarkup(createElement(exports[name], { appearance: 'color' }))
      expect(markup, name).toContain(`data-icon-tone="${tone}"`)
      expect(markup, name).toContain('data-icon-style="swiss"')
    }
    expect(manifest.pages).toMatchObject({
      ontology: 'Ontology',
      'dataset-profile': 'DatasetProfile',
      precheck: 'Precheck',
    })
  })

  it('keeps expansion bounds and color inheritance correct in real Chrome at 16, 24 and 48px', async () => {
    const browser = await chromium.launch({
      headless: true,
      ...(process.platform === 'win32'
        ? { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }
        : {}),
    })
    try {
      const page = await browser.newPage()
      const exports = glyphs as Record<string, PlatformIcon>
      const markup = expansionNames
        .flatMap((name) =>
          [16, 24, 48].map((size) =>
            renderToStaticMarkup(
              createElement(exports[name], {
                size,
                appearance: 'color',
                style: { color: 'rgb(210, 0, 180)' },
              }),
            ),
          ),
        )
        .join('')
      const css = fs.readFileSync(path.join(root, 'public/icons/ragvia/colors.css'), 'utf8')
      await page.setContent('<style>' + css + '</style>' + markup)
      for (const theme of ['', 'dark']) {
        await page.evaluate((value) => {
          document.documentElement.className = value
        }, theme)
        const results = await page.locator('svg').evaluateAll((elements) =>
          elements.map((element) => {
            const svg = element as SVGSVGElement
            const box = svg.getBBox()
            const probe = document.createElement('span')
            document.body.append(probe)
            probe.style.color = 'hsl(var(--icon-ink))'
            const ink = getComputedStyle(probe).color
            probe.style.color = 'hsl(var(--icon-' + svg.dataset.iconTone + '))'
            const accent = getComputedStyle(probe).color
            probe.remove()
            return {
              name: svg.dataset.platformIcon,
              size: svg.getAttribute('width'),
              x: box.x,
              y: box.y,
              right: box.x + box.width,
              bottom: box.y + box.height,
              ink,
              accent,
              body: getComputedStyle(svg.querySelector('[data-icon-body="true"]')!).color,
              actualAccent: getComputedStyle(svg.querySelector('[data-icon-accent="true"]')!).color,
            }
          }),
        )
        for (const result of results) {
          const label = result.name + ' / ' + result.size + ' / ' + theme
          expect(result.x, label).toBeGreaterThanOrEqual(2.49)
          expect(result.y, label).toBeGreaterThanOrEqual(2.49)
          expect(result.right, label).toBeLessThanOrEqual(21.51)
          expect(result.bottom, label).toBeLessThanOrEqual(21.51)
          expect(result.body, label).toBe(result.ink)
          expect(result.actualAccent, label).toBe(result.accent)
        }
      }
      const mono = await page.locator('svg').evaluateAll((elements) =>
        elements.map((svg) => {
          ;(svg as SVGSVGElement).dataset.iconAppearance = 'monochrome'
          return Array.from(svg.querySelectorAll('[data-icon-body], [data-icon-accent]')).map(
            (group) => getComputedStyle(group).color,
          )
        }),
      )
      for (const colors of mono) expect(colors).toEqual(['rgb(210, 0, 180)', 'rgb(210, 0, 180)'])
    } finally {
      await browser.close()
    }
  }, 30000)

  it('keeps production UI on the shared family without legacy raster marks or library imports', () => {
    const forbidden = /from\s+['"]lucide-react['"]|\/brand\/mimirq-[^'"\s]+\.png|\/page-title-icons\/[^'"\s]+\.png/
    for (const directory of ['app', 'components', 'lib', 'hooks']) {
      for (const file of fs.readdirSync(path.join(root, directory), { recursive: true }) as string[]) {
        if (!/\.[tj]sx?$/.test(file) || /\.test\./.test(file)) continue
        const source = fs.readFileSync(path.join(root, directory, file), 'utf8')
        expect(source, `${directory}/${file}`).not.toMatch(forbidden)
      }
    }
  })
})
