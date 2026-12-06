import { readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), 'utf8')

describe('global interaction and typography contracts', () => {
  it('owns one tooltip delay group at the root', () => {
    const layout = read('app/layout.tsx')
    expect(layout.match(/<TooltipProvider\b/g)).toHaveLength(1)
    expect(layout).toContain('delayDuration={500} skipDelayDuration={400}')
    for (const file of [
      'components/navbar.tsx',
      'components/evaluation/retrieval-ablations-page.tsx',
      'components/evaluation/regression-tab.tsx',
      'app/knowledge/ingestion/operation-page-client.tsx',
    ]) {
      expect(read(file)).not.toContain('<TooltipProvider')
    }
    expect(layout).toContain('lang={locale}')
  })

  it('enhances CJK spacing without applying it to code, numeric or editable text', () => {
    const css = postcss.parse(read('app/globals.css'))
    const spacing: string[] = []
    css.walkRules((rule) => {
      if (rule.nodes.some((node) => node.type === 'decl' && node.prop === 'text-autospace' && node.value === 'normal'))
        spacing.push(rule.selector)
    })
    expect(spacing).toHaveLength(1)
    expect(spacing[0]).toContain(':lang(zh)')
    for (const excluded of [
      'code',
      'pre',
      'kbd',
      'samp',
      'input',
      'textarea',
      "[class*='font-mono']",
      '.tabular',
      '.num',
    ])
      expect(spacing[0]).toContain(excluded)
    expect(css.toString()).toContain('font-synthesis: none')
    expect(css.toString()).toContain('text-spacing-trim: trim-start')
    expect(css.toString()).toContain('-webkit-tap-highlight-color: transparent')
    expect(css.toString()).toContain('@supports (corner-shape: superellipse(1.25))')
    expect(css.toString()).toContain("[role='switch'] > span")
    expect(css.toString()).toContain('corner-shape: round')
  })

  it('keeps visual hover rules off touch devices without hiding keyboard feedback', () => {
    const files = [
      'components/ui/tabs.module.css',
      'components/datasets/datasets-page.module.css',
      'components/knowledge/knowledge-page.module.css',
      ...['settings', 'ontology', 'history', 'audit', 'prompts', 'usage', 'diagnostics', 'reports'].map(
        (name) => `app/${name}/${name}.module.css`,
      ),
      'app/knowledge/quarantine/quarantine.module.css',
      'app/knowledge/ingestion/operation.module.css',
      'components/ui/operational-workspace.module.css',
      'app/settings/rbac/members.module.css',
      'app/settings/groups/groups.module.css',
      'components/parsing/parsing-compare.module.css',
      'components/data-governance/governance-inbox.module.css',
      'components/chunk-preview/components/workbench/compare.module.css',
    ]
    for (const file of files) {
      postcss.parse(read(file)).walkRules((rule) => {
        if (!rule.selector.includes(':hover')) return
        let parent: postcss.Container | postcss.Document | undefined = rule.parent
        let gated = false
        while (parent) {
          if (
            parent instanceof postcss.AtRule &&
            parent.name === 'media' &&
            /hover:\s*hover|prefers-reduced-motion/.test(parent.params)
          )
            gated = true
          parent = parent.parent
        }
        expect(gated, `${file}: ${rule.selector}`).toBe(true)
      })
    }
    expect(read('components/datasets/datasets-page.module.css')).toContain('.toolLink:focus-visible > svg:last-child')
  })

  it('delays only the skeleton paint and disables the pulse under reduced motion', () => {
    const css = read('components/ui/skeleton.module.css')
    expect(css).toContain('300ms')
    expect(css).toContain('visibility: hidden')
    expect(css).toContain('prefers-reduced-motion: reduce')
    expect(css).toContain('animation: none')
    const tooltipCss = read('app/globals.css')
    expect(tooltipCss).toContain('tooltip-in 140ms')
    expect(tooltipCss).toContain('tooltip-out 60ms')
    expect(tooltipCss).toContain('animation-name: tooltip-fade-in')
  })
})
